'use client';
import { Fragment, useMemo, useState } from 'react';
import type { FullRoutine, Level } from '@/lib/types';
import { GOAL_LABEL, LEVEL_LABEL, MODEL_LABEL, PHASE_LABEL, fmtW, type Goal, type Model, type RexCfg } from '@/lib/plan/engine';
import { KIND_SHORT, autoInc, autoLabel, cellParts, modelWhy, project, projectedPhases } from '@/lib/plan/view';
import { setRoutineGoal, setRoutinePlan } from '@/app/plan-actions';
import HelmsCard from '@/components/HelmsCard';
import PlanLogic from '@/components/PlanLogic';
import PlanStrip from '@/components/PlanStrip';
import { fmtDate, num } from '@/lib/utils';

type Rex = FullRoutine['days'][number]['exercises'][number];
const cfgOf = (e: Rex): RexCfg => ({
  sets: e.sets, rep_min: e.rep_min, rep_max: e.rep_max, target_weight: e.target_weight == null ? null : Number(e.target_weight),
  progression: e.progression ?? null, increment: e.increment == null ? null : Number(e.increment), exercise: e.exercise,
});

/** Panel "Plan de 12 semanas" del armado de rutina: activar, nivel, fases y la proyección completa. */
export function PlanPanel({ r, suggested, onChange }: { r: FullRoutine; suggested: Level | null; onChange: (f: Partial<FullRoutine>) => void }) {
  const [pick, setPick] = useState<Level>(r.plan_level ?? suggested ?? 'principiante');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [why, setWhy] = useState<{ rex: string; i: number } | null>(null);
  const level = r.plan_level ?? null;
  const goal: Goal = r.plan_goal ?? 'hipertrofia';
  const weeks = r.plan_weeks ?? 12;
  const phases = useMemo(() => projectedPhases(level ?? pick, weeks), [level, pick, weeks]);

  async function apply(lv: Level | null) {
    if (lv == null && !confirm('¿Desactivar el seguimiento semanal? La rutina vuelve a funcionar como antes (los objetivos guardados quedan en el historial).')) return;
    setBusy(true); setErr(null);
    const res = await setRoutinePlan(r.id, lv);
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onChange({ plan_level: lv, plan_start: res.plan_start ?? r.plan_start });
  }

  async function changeGoal(g: Goal) {
    setBusy(true); setErr(null);
    const res = await setRoutineGoal(r.id, g);
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onChange({ plan_goal: g });
  }

  const goalField = (
    <div className="field" style={{ width: 190 }}>
      <label htmlFor="plan-goal">Objetivo</label>
      <select id="plan-goal" className="select" value={goal} disabled={busy} onChange={(e) => changeGoal(e.target.value as Goal)}>
        {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => <option key={g} value={g}>{GOAL_LABEL[g]}</option>)}
      </select>
    </div>
  );

  if (!level) {
    return (
      <section className="sheet plain stack" aria-labelledby="plan-h">
        <h2 id="plan-h" className="h-hand" style={{ margin: 0 }}>Plan de {weeks} semanas</h2>
        <p style={{ margin: 0 }}>
          Cada ejercicio progresa solo semana a semana según la guía: el alumno ve qué peso le toca, la app propone la semana siguiente con lo que anotó y vos la aprobás (o se aprueba sola a las 48 h).
          {r.published ? ' Esta rutina ya está publicada: si lo activás, la semana 1 es esta.' : ''}
        </p>
        <div className="row wrap" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ width: 190 }}>
            <label htmlFor="plan-lv">Nivel del alumno</label>
            <select id="plan-lv" className="select" value={pick} onChange={(e) => setPick(e.target.value as Level)}>
              {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}{l === suggested ? ' (su ficha)' : ''}</option>)}
            </select>
          </div>
          {goalField}
          <button className="btn primary" disabled={busy} onClick={() => apply(pick)}>{busy ? 'Activando…' : 'Activar seguimiento semanal'}</button>
        </div>
        <PlanStrip phases={phases} />
        <HelmsCard level={pick} goal={goal} />
        <PlanLogic level={pick} goal={goal} who="profe" />
        {err && <p className="notice red" role="alert">{err}</p>}
      </section>
    );
  }

  const start = r.plan_start;
  const rexes = r.days.flatMap((d) => d.exercises.map((e) => ({ d, e })));
  return (
    <section className="sheet plain stack" aria-labelledby="plan-h">
      <div className="row wrap" style={{ alignItems: 'flex-end' }}>
        <div className="grow">
          <h2 id="plan-h" className="h-hand" style={{ margin: 0 }}>Plan de {weeks} semanas <span className="stamp green" style={{ fontSize: '.8rem', verticalAlign: 'middle' }}>Activo</span></h2>
          <span className="type">{start ? `Semana 1: del ${fmtDate(start)} al ${fmtDate(addDays(start, 6))}` : ''}</span>
        </div>
        <div className="field" style={{ width: 170 }}>
          <label htmlFor="plan-lv">Nivel</label>
          <select id="plan-lv" className="select" value={level} disabled={busy} onChange={(e) => apply(e.target.value as Level)}>
            {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
        </div>
        {goalField}
        <button className="btn ghost sm" disabled={busy} onClick={() => apply(null)}>Desactivar</button>
      </div>
      <PlanStrip phases={phases} />
      <p className="muted" style={{ margin: 0 }}>
        {level === 'principiante' && 'Progresión lineal: si completa, sube; si no, repite. Dos semanas sin llegar → descarga −10 %.'}
        {level === 'intermedio' && 'Olas de 3 semanas. Al cerrar cada ola el alumno responde 5 preguntas: si hace falta, la 4.ª semana es de descarga. A las 9 semanas sin descanso, descarga sí o sí.'}
        {level === 'avanzado' && (goal === 'fuerza'
          ? 'Bloques: volumen, intensidad, una semana para afinar y la prueba de 1RM. En la sesión puede ajustar el peso según cómo le salió la primera serie.'
          : 'Bloques: volumen, intensidad, una semana para afinar y una de marcas (AMRAP). En la sesión puede ajustar el peso según cómo le salió la primera serie.')}
        {' '}La carga de cada ejercicio es la de la semana 1; abajo ves cómo sigue.
      </p>
      <PlanLogic level={level} goal={goal} who="profe" />
      <details>
        <summary className="small" style={{ cursor: 'pointer' }}>Recomendaciones de Eric Helms para este objetivo y nivel</summary>
        <div style={{ marginTop: 6 }}><HelmsCard level={level} goal={goal} /></div>
      </details>
      <div><button className="btn sm" onClick={() => setFull((x) => !x)} aria-expanded={full}>{full ? 'Ocultar proyección' : `Ver las ${weeks} semanas de cada ejercicio`}</button></div>
      {full && (
        <div className="plan-scroll">
          <table className="ledger plan-table">
            <thead>
              <tr>
                <th scope="col">Ejercicio</th>
                {phases.map((p) => <th key={p.week} scope="col" title={PHASE_LABEL[p.label]}>S{p.week}{p.deload ? ' ·D' : ''}</th>)}
              </tr>
            </thead>
            <tbody>
              {r.days.map((d) => (
                <Fragment key={d.id}>
                  <tr><th colSpan={phases.length + 1} scope="colgroup" className="type" style={{ textAlign: 'left' }}>{d.title}</th></tr>
                  {d.exercises.map((e) => {
                    const ts = project(level, cfgOf(e), phases, phases.length, r.days.flatMap((x) => x.exercises).map(cfgOf), goal);
                    const sel = why?.rex === e.id && ts ? ts[why.i] : null;
                    return (
                      <Fragment key={e.id}>
                        <tr>
                          <th scope="row" style={{ whiteSpace: 'normal', minWidth: 140 }}>{e.exercise.name}</th>
                          {ts ? ts.map((t, i) => {
                            const c = cellParts(t);
                            const on = why?.rex === e.id && why.i === i;
                            return (
                              <td key={i}>
                                <button type="button" className={`plan-cell k-${t.kind}`} title={t.note} aria-pressed={on}
                                  aria-label={`Semana ${i + 1}: ${c.w} ${c.scheme}. Ver el motivo`}
                                  onClick={() => setWhy(on ? null : { rex: e.id, i })}>
                                  <b>{c.w}</b><small>{c.scheme} · {KIND_SHORT[t.kind]}</small>
                                </button>
                              </td>
                            );
                          }) : <td colSpan={phases.length} className="muted">Manual: lo ajustás vos</td>}
                        </tr>
                        {sel && why && (
                          <tr>
                            <td colSpan={phases.length + 1} style={{ padding: '2px 0 8px' }}>
                              <div className="notice small plan-why" role="status">
                                <b>{e.exercise.name} · semana {why.i + 1} ({PHASE_LABEL[phases[why.i].label]}{phases[why.i].deload ? ', descarga' : ''}):</b>{' '}
                                {sel.note || 'Sin cambios respecto de la semana anterior.'}
                                {' '}<button type="button" className="btn ghost sm" onClick={() => setWhy(null)}>Cerrar</button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
          {rexes.some(({ e }) => e.target_weight == null) && <p className="type" style={{ color: 'var(--amber)' }}>Los ejercicios sin carga la definen en la primera sesión; desde ahí progresan solos.</p>}
          <p className="type">Proyección suponiendo que completa cada semana (en doble progresión, que suma 1 rep por serie por semana). Si no llega, la app repite el peso o descarga.</p>
        </div>
      )}
      {err && <p className="notice red" role="alert">{err}</p>}
    </section>
  );
}

function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00Z');
  return new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10);
}

/** Fila de progresión de un ejercicio dentro del armado (sólo con el plan activo). */
export function RexPlan({ level, goal, rex, weeks, onSave }: { level: Level; goal?: Goal; rex: Rex; weeks: number; onSave: (f: { progression?: Model | null; increment?: number | null }) => void }) {
  const cfg = cfgOf(rex);
  const phases = useMemo(() => projectedPhases(level, weeks), [level, weeks]);
  const peek = project(level, cfg, phases, Math.min(4, weeks));
  return (
    <div className="plan-prog">
      <div className="field">
        <label htmlFor={`pp-${rex.id}`}>Progresa por</label>
        <select id={`pp-${rex.id}`} className="select" value={rex.progression ?? ''} onChange={(e) => onSave({ progression: (e.target.value || null) as Model | null })}>
          <option value="">{autoLabel(level, cfg)}</option>
          {(Object.keys(MODEL_LABEL) as Model[]).map((m) => <option key={m} value={m}>{MODEL_LABEL[m]}</option>)}
        </select>
      </div>
      {peek ? (
        <div className="field">
          <label htmlFor={`pi-${rex.id}`}>Salto (kg)</label>
          <input key={`${rex.progression}-${rex.increment}`} id={`pi-${rex.id}`} className="input" inputMode="decimal" defaultValue={rex.increment ?? ''} placeholder={fmtW(autoInc(level, cfg))}
            onBlur={(e) => {
              const v = num(e.target.value);
              if (v === (rex.increment == null ? null : Number(rex.increment))) return;
              if (v != null && (v <= 0 || v > 50)) { e.target.value = String(rex.increment ?? ''); return; }
              onSave({ increment: v });
            }} />
        </div>
      ) : <span />}
      <p className="type why" style={{ margin: 0 }}>{modelWhy(level, cfg, goal)}</p>
      {peek && (
        <div className="plan-peek" aria-label="Primeras 4 semanas">
          {peek.map((t, i) => { const c = cellParts(t); return <span key={i} className={`k-${t.kind}`} title={t.note}>S{i + 1} {c.w} · {c.scheme}</span>; })}
          <span className="k-plan">…</span>
        </div>
      )}
    </div>
  );
}
