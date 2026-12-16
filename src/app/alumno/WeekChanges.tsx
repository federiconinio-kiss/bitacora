import type { PlanView } from '@/lib/plan/load';
import { dobleGoal, fmtW, incrementOf, type Model, type Target } from '@/lib/plan/engine';
import type { FullRoutine } from '@/lib/types';

type Dir = 'up' | 'reps' | 'wave' | 'same' | 'down' | 'test';

/** Cómo cambia un ejercicio respecto de la semana anterior, para el resumen del alumno. */
function dirOf(prev: Target, t: Target): Dir {
  if (t.kind === 'amrap' || t.kind === 'max') return 'test';
  if (t.kind === 'deload' || t.kind === 'taper' || t.kind === 'adjust') return 'down';
  if (t.kind === 'keep' || t.kind === 'repeat' || t.kind === 'hold') return 'same';
  if (t.kind === 'reps') return 'reps';
  const pw = prev.weight ?? 0, w = t.weight ?? 0;
  if (w > pw + 0.01) return 'up';
  // Sube pero con menos peso: arranca otra ola (más reps) o el plan cambia de etapa.
  if (w < pw - 0.01) return 'wave';
  return t.reps > prev.reps || t.sets > prev.sets ? 'up' : 'same';
}

const ARROW: Record<Dir, string> = { up: '↑', reps: '↑', wave: '↻', same: '=', down: '↓', test: '★' };
const scheme = (t: Target) => (t.kind === 'amrap' ? 'máx. reps' : t.kind === 'max' ? '1RM' : `${t.sets}×${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}`);
const kgOf = (t: Target) => (t.weight == null ? 'a elegir' : fmtW(t.weight));

/** Por qué no sube, en palabras del alumno (las notas del motor están pensadas para el profe). */
function why(prev: Target, t: Target, dir: Dir, source: 'auto' | 'trainer', model: Model | null) {
  if (source === 'trainer') return 'Lo ajustó tu profe.';
  if (model === 'bloque' && dir === 'wave') return `Empieza la etapa de fuerza: ${t.reps} reps con un poco menos de peso; desde acá sube cada semana.`;
  if (model === 'bloque' && t.kind === 'hold') return 'El plan mantiene el peso esta semana: consolidá.';
  if (dir === 'test') return t.kind === 'max' ? 'Semana de marcas: probás tu máximo.' : 'Hacé todas las reps que puedas con buena técnica.';
  if (dir === 'wave') return `Arranca otra ola: menos peso y más reps (${prev.reps} → ${t.reps}), para volver a subir.`;
  if (t.kind === 'adjust') return `El peso te quedaba pesado: no llegabas a ${t.reps} reps. Bajás para trabajar dentro del rango y desde ahí sumás reps.`;
  if (dir === 'down') return t.kind === 'taper' ? 'Afinar: menos series para llegar fresco.' : /Dos semanas sin completar/.test(t.note) ? 'Descarga: dos semanas sin llegar. Bajás un poco y después volvés a ese peso.' : 'Semana de descarga: más liviano para recuperar.';
  if (t.kind === 'hold') return 'Repetís para que te cueste menos y después sube.';
  if (t.kind === 'repeat') return 'No se hizo la semana pasada: repetís.';
  if (dir === 'same') return 'No llegaste a todo la semana pasada: repetís el peso.';
  return '';
}

/**
 * Cierre de semana dentro de "Mi plan": qué cambia esta semana respecto de la anterior.
 * Muestra primero lo que no sube (con el motivo) y deja el resto plegado, para no abrumar.
 */
export default function WeekChanges({ plan, routine, fold = false }: { plan: PlanView; routine: FullRoutine; fold?: boolean }) {
  const c = plan.current;
  const now = plan.forWeek(c), before = plan.forWeek(c - 1);
  const rexes = routine.days.flatMap((d) => d.exercises.map((e) => ({ id: e.id, name: e.exercise.name, day: d.title, inc: incrementOf(plan.level, e) })));
  const dup = new Set(rexes.map((r) => r.name).filter((n, i, a) => a.indexOf(n) !== i));
  const rows = rexes
    .filter((r) => now[r.id] && before[r.id])
    .map((r) => {
      const prev = before[r.id].t, t = now[r.id].t, dir = dirOf(prev, t);
      return { ...r, prev, t, dir, why: why(prev, t, dir, now[r.id].source, plan.modelOf(r.id)) };
    });
  if (!rows.length) return null;

  const progress = rows.filter((r) => r.dir === 'up' || r.dir === 'reps').length;
  const deloadWeek = plan.phases[c - 1]?.deload;
  const notable = rows.filter((r) => r.why);
  // Plegado: en semana de descarga, todos; si no, sólo los que no se mostraron arriba.
  const rest = deloadWeek ? rows : rows.filter((r) => !r.why);
  const title = deloadWeek ? 'Semana de descarga' : progress === rows.length ? `¡Suben los ${rows.length} ejercicios!` : `${progress} de ${rows.length} ejercicios suben`;
  const sub = deloadWeek
    ? 'Todo más liviano para recuperar. La semana que viene volvés a subir.'
    : notable.length ? null : 'Completaste lo de la semana pasada: esta semana un poco más.';

  const Row = (r: (typeof rows)[number]) => (
    <li key={r.id} className="wk-row">
      <div className="wk-line">
        <span className="wk-name">{r.name}{dup.has(r.name) && <span className="type muted"> · {r.day}</span>}</span>
        <span className={`wk-val wk-${r.dir}`}>
          {r.dir === 'reps'
            ? <>{kgOf(r.t)} <b aria-hidden>+reps</b></>
            : <>{kgOf(r.prev)} <b aria-hidden>{ARROW[r.dir]}</b> {kgOf(r.t)}</>}
        </span>
      </div>
      <div className="wk-sub">
        <span className="type">{scheme(r.t)}</span>{r.why ? <> · {r.why}</> : null}
        {!r.why && plan.modelOf(r.id) === 'doble' && dobleGoal(r.t, r.inc) ? <> · {dobleGoal(r.t, r.inc)}</> : null}
      </div>
    </li>
  );

  const body = (
    <>
      {sub && <p style={{ margin: '2px 0 0' }}>{sub}</p>}
      {!deloadWeek && notable.length > 0 && <ul className="wk-list">{notable.map(Row)}</ul>}
      {rest.length > 0 && (
        <details className="wk-all">
          <summary>{deloadWeek || !notable.length ? `Ver los ${rows.length} ejercicios` : `Ver los que suben (${rest.length})`}</summary>
          <ul className="wk-list">{rest.map(Row)}</ul>
        </details>
      )}
    </>
  );
  // Plegado: una línea de aviso en el resumen del inicio; al tocarla se ven los cambios.
  if (fold)
    return (
      <details className="wk wk-fold">
        <summary>
          <span className="type">Cierre de la semana {c - 1}</span>
          <span className="wk-fold-line"><b className="wk-title">✨ {title}</b> <span className="linkish">ver cambios</span></span>
        </summary>
        {body}
      </details>
    );
  return (
    <div className="wk" aria-labelledby="wk-h">
      <p className="type" style={{ margin: 0 }}>Cierre de la semana {c - 1}</p>
      <p id="wk-h" className="ink wk-title">{title}</p>
      {body}
    </div>
  );
}
