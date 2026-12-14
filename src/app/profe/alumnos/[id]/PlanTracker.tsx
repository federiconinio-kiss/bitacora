'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { FullRoutine, PlanCheckin, PlanWeek, SetLog, WeekTarget } from '@/lib/types';
import {
  CHECKIN_QUESTIONS, LEVEL_LABEL, PHASE_LABEL, checkinResult, evaluate, fmtW, modelOf, weekMonday, weekOf,
  type Level, type Phase, type Target, type TargetKind,
} from '@/lib/plan/engine';
import { KIND_SHORT, cellParts } from '@/lib/plan/view';
import { approveWeek, resetWeekTarget, saveWeekTarget } from '@/app/plan-actions';
import PlanStrip from '@/components/PlanStrip';
import Modal from '@/components/Modal';
import { fmtDate, num } from '@/lib/utils';

export interface PlanData {
  routineId: string; level: Level; weeks: number; start: string; current: number; phases: Phase[];
  targets: WeekTarget[]; planWeeks: PlanWeek[]; checkins: PlanCheckin[];
}
type Rex = FullRoutine['days'][number]['exercises'][number];
type Editing = { rex: Rex; week: number; t: WeekTarget } | null;

const toTarget = (w: WeekTarget): Target => ({ weight: w.weight == null ? null : Number(w.weight), reps: w.reps, reps_max: w.reps_max, sets: w.sets, kind: w.kind, note: w.note });

/** Seguimiento semanal del profe: objetivo vs. lo que hizo, por ejercicio y semana; aprobar y editar la semana. */
export default function PlanTracker({ plan, routine, logs }: { plan: PlanData; routine: FullRoutine; logs: SetLog[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { current: c, weeks: N, start, level, phases } = plan;
  const next = Math.min(Math.max(c, 0) + 1, N);
  const lastCol = Math.min(Math.max(c + 1, 1), N);
  const cols = Array.from({ length: lastCol }, (_, i) => i + 1);

  const tg = useMemo(() => new Map(plan.targets.map((t) => [`${t.routine_exercise_id}:${t.week}`, t])), [plan.targets]);
  // Series del ejercicio principal, agrupadas por semana (la última sesión de la semana es la que cuenta).
  const actual = useMemo(() => {
    const m = new Map<string, SetLog[]>();
    for (const l of logs) {
      if (l.performed_on < start) continue;
      const w = weekOf(start, l.performed_on);
      const k = `${l.routine_exercise_id}:${w}`;
      const arr = m.get(k) ?? [];
      arr.push(l);
      m.set(k, arr);
    }
    for (const [k, arr] of m) {
      const last = arr.reduce((a, l) => (l.performed_on > a ? l.performed_on : a), '');
      m.set(k, arr.filter((l) => l.performed_on === last));
    }
    return m;
  }, [logs, start]);

  const pw = (w: number) => plan.planWeeks.find((x) => x.week === w);
  const lastCk = [...plan.checkins].sort((a, b) => b.week - a.week)[0];
  const ckRes = lastCk ? checkinResult(lastCk.answers) : null;

  async function run(p: Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setErr(null);
    const r = await p;
    setBusy(false);
    if (!r.ok) { setErr(r.error ?? 'No se pudo guardar.'); return false; }
    router.refresh();
    return true;
  }

  const rexes = routine.days.flatMap((d) => d.exercises);
  const approvedNext = !!pw(next)?.approved_at;
  const editedNext = plan.targets.filter((t) => t.week === next && t.source === 'trainer').length;
  // Ejercicios que todavía no hizo esta semana: su semana siguiente se sigue ajustando aunque la apruebes.
  const pendingNow = c >= 1 && next === c + 1 ? rexes.filter((e) => !(actual.get(`${e.id}:${c}`) ?? []).some((l) => l.exercise_id === e.exercise_id)).length : 0;
  // Revisión por partes: si entrenó de nuevo después de tu última revisión, se vuelve a pedir.
  const approvedAt = pw(next)?.approved_at ?? null;
  const thisWeekLogs = c >= 1 ? logs.filter((l) => l.performed_on >= weekMonday(start, c) && weekOf(start, l.performed_on) === c) : [];
  const newSince = approvedAt && !pw(next)?.auto_approved
    ? new Set(thisWeekLogs.filter((l) => ((l as SetLog & { created_at?: string }).created_at ?? '') > approvedAt).map((l) => l.routine_exercise_id)).size : 0;
  const partial = pendingNow > 0;
  const status = !approvedNext
    ? (partial ? 'La app la propone con lo que anotó hasta ahora.' : 'La app la propone con lo que anotó el alumno. Revisala y aprobala (si no, se aprueba sola a las 48 h de empezar).')
    : pw(next)?.auto_approved ? 'Se aprobó sola a las 48 h.'
    : newSince > 0 ? `Entrenó ${newSince} ejercicio${newSince > 1 ? 's' : ''} más desde tu última revisión.`
    : partial ? 'Revisaste lo entrenado hasta ahora.' : 'Aprobada por vos.';
  const btnLabel = newSince > 0 ? '✓ Revisar lo nuevo' : partial ? '✓ Revisé lo entrenado hasta hoy' : `✓ Aprobar semana ${next}`;
  const showBtn = !approvedNext || newSince > 0;

  return (
    <div className="stack-lg">
      <section className="sheet stack">
        <div className="row between wrap">
          <div>
            <h2 className="h-hand" style={{ margin: 0 }}>Plan de {N} semanas · {LEVEL_LABEL[level]}</h2>
            <span className="type">{routine.name} · {c < 1 ? `arranca el ${fmtDate(start)}` : c > N ? 'terminado' : `semana ${c} de ${N}`}</span>
          </div>
          <Link className="btn sm" href={`/profe/rutinas/${routine.id}`}>Editar rutina</Link>
        </div>
        <PlanStrip phases={phases} current={c >= 1 && c <= N ? c : 0} done={[...new Set([...actual.keys()].map((k) => Number(k.split(':')[1])))]} />
        {c <= N && (
          <div className="row wrap" style={{ alignItems: 'center' }}>
            <div className="grow">
              <b>Semana {next}</b> <span className="type">({fmtDate(weekMonday(start, next))}) · {PHASE_LABEL[phases[next - 1].label]}</span>
              <div className="small muted">
                {status}
                {editedNext > 0 && ` ${editedNext} objetivo${editedNext > 1 ? 's' : ''} editado${editedNext > 1 ? 's' : ''} por vos.`}
                {pendingNow > 0 && ` Le faltan ${pendingNow} ejercicio${pendingNow > 1 ? 's' : ''} esta semana: podés revisar por partes. Lo que propone la app se sigue ajustando con lo que haga; lo que editás vos queda fijo.`}
              </div>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {showBtn && <button className="btn green" disabled={busy} onClick={() => run(approveWeek(plan.routineId, next, true))}>{btnLabel}</button>}
              {approvedNext && <button className="btn ghost sm" disabled={busy} onClick={() => run(approveWeek(plan.routineId, next, false))}>{partial ? 'Deshacer revisión' : 'Deshacer aprobación'}</button>}
            </div>
          </div>
        )}
        {lastCk && ckRes && (
          <p className={`notice small ${ckRes.deload ? 'amber' : 'green'}`} style={{ margin: 0 }}>
            Chequeo de la semana {lastCk.week}: {ckRes.yes} “sí” → {ckRes.deload ? 'semana de descarga' : 'sigue sin descarga'}.
            {lastCk.answers.some(Boolean) && <> Marcó: {CHECKIN_QUESTIONS.filter((_, i) => lastCk.answers[i]).map((q) => q.replace(/[¿?]/g, '')).join(' · ')}.</>}
            {ckRes.jointOnly && ' Sólo molestias articulares: conviene cambiar algún ejercicio.'}
          </p>
        )}
        {err && <p className="notice red" role="alert">{err}</p>}
      </section>

      <section className="sheet plain">
        <h3 className="h-hand" style={{ marginTop: 0 }}>Objetivo vs. lo que hizo</h3>
        <div className="row wrap small" style={{ gap: 10, marginBottom: 8 }}>
          <span><i className="dot g" /> cumplió</span><span><i className="dot a" /> no llegó</span><span><i className="dot r" /> no entrenó</span><span><i className="dot p" /> por venir (tocá para editar)</span>
        </div>
        <div className="plan-scroll">
          <table className="ledger plan-table">
            <thead>
              <tr>
                <th scope="col">Ejercicio</th>
                {cols.map((w) => <th key={w} scope="col">S{w}{phases[w - 1]?.deload ? ' ·D' : ''}{w === c ? ' (hoy)' : ''}</th>)}
              </tr>
            </thead>
            <tbody>
              {routine.days.map((d) => (
                <Fragment key={d.id}>
                  <tr><th colSpan={cols.length + 1} scope="colgroup" className="type" style={{ textAlign: 'left' }}>{d.title}</th></tr>
                  {d.exercises.map((e) => {
                    const model = modelOf(level, e);
                    return (
                      <tr key={e.id}>
                        <th scope="row" style={{ whiteSpace: 'normal', minWidth: 140 }}>{e.exercise.name}{model === 'manual' && <div className="type">manual</div>}</th>
                        {model === 'manual' ? <td colSpan={cols.length} className="muted small">Lo manejás vos (sin objetivos semanales).</td> : cols.map((w) => {
                          const row = tg.get(`${e.id}:${w}`);
                          if (!row) return <td key={w} className="muted">—</td>;
                          const t = toTarget(row);
                          const cp = cellParts(t);
                          const sets = (actual.get(`${e.id}:${w}`) ?? []).filter((l) => l.exercise_id === e.exercise_id);
                          const editable = w >= Math.max(c, 1);
                          const o = w <= c ? evaluate(t, model, sets.map((l) => ({ set_number: l.set_number, reps: l.reps, weight: l.weight == null ? null : Number(l.weight), skipped: l.skipped }))) : null;
                          const st = !o ? 'p' : o.status === 'hit' ? 'g' : o.status === 'fail' ? (w === c ? 'p' : 'a') : (w === c ? 'p' : 'r');
                          const did = o && o.status !== 'missed' ? `${fmtW(o.weight)}×${o.reps.join('/')}` : null;
                          const body = (
                            <>
                              <b>{cp.w}</b>
                              <small>{cp.scheme} · {KIND_SHORT[t.kind as TargetKind]}{row.source === 'trainer' ? ' ✎' : ''}</small>
                              {did && <small>hizo {did}</small>}
                            </>
                          );
                          return (
                            <td key={w}>
                              {editable
                                ? <button type="button" className={`plan-cell st-${st}`} title={t.note} onClick={() => setEditing({ rex: e, week: w, t: row })} aria-label={`Editar ${e.exercise.name} semana ${w}`}>{body}</button>
                                : <span className={`plan-cell st-${st}`} title={t.note}>{body}</span>}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!rexes.length && <p className="muted">La rutina no tiene ejercicios.</p>}
      </section>

      {editing && (
        <EditTarget editing={editing} busy={busy} onClose={() => setEditing(null)}
          onSave={async (v) => { if (await run(saveWeekTarget(plan.routineId, editing.rex.id, editing.week, v))) setEditing(null); }}
          onReset={async () => { if (await run(resetWeekTarget(plan.routineId, editing.rex.id, editing.week))) setEditing(null); }} />
      )}
    </div>
  );
}

function EditTarget({ editing, busy, onClose, onSave, onReset }: {
  editing: NonNullable<Editing>; busy: boolean; onClose: () => void;
  onSave: (v: { weight: number | null; reps: number; reps_max: number | null; sets: number; kind: string; note: string }) => void; onReset: () => void;
}) {
  const { rex, week, t } = editing;
  const [f, setF] = useState({ weight: t.weight?.toString() ?? '', sets: String(t.sets), reps: String(t.reps), reps_max: t.reps_max?.toString() ?? '', note: t.note.replace(/^Si completa esta semana: /, '') });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const reps = Math.round(num(f.reps) ?? 0), sets = Math.round(num(f.sets) ?? 0), rm = num(f.reps_max);
    onSave({ weight: num(f.weight), reps, reps_max: rm == null || rm <= reps ? null : Math.round(rm), sets, kind: t.kind, note: f.note.trim() });
  }
  return (
    <Modal title={`${rex.exercise.name} · semana ${week}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {t.note && <p className="small muted" style={{ margin: 0 }}>La app propuso: {t.note}</p>}
        <div className="grid-2" style={{ gap: 10 }}>
          <div className="field"><label htmlFor="et-w">Peso (kg)</label><input id="et-w" className="input" inputMode="decimal" value={f.weight} onChange={set('weight')} placeholder="a elegir" /></div>
          <div className="field"><label htmlFor="et-s">Series</label><input id="et-s" className="input" inputMode="numeric" value={f.sets} onChange={set('sets')} required /></div>
          <div className="field"><label htmlFor="et-r">Reps</label><input id="et-r" className="input" inputMode="numeric" value={f.reps} onChange={set('reps')} required /></div>
          <div className="field"><label htmlFor="et-rm">Reps hasta (opcional)</label><input id="et-rm" className="input" inputMode="numeric" value={f.reps_max} onChange={set('reps_max')} placeholder="—" /></div>
        </div>
        <div className="field"><label htmlFor="et-n">Nota para el alumno</label><input id="et-n" className="input" value={f.note} onChange={set('note')} /></div>
        <div className="row wrap">
          <button className="btn primary" disabled={busy}>Guardar</button>
          {t.source === 'trainer' && <button type="button" className="btn ghost" disabled={busy} onClick={onReset}>Volver a lo que propone la app</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
        </div>
        <p className="type muted" style={{ margin: 0 }}>Lo que edites queda fijo: la app no lo recalcula.</p>
      </form>
    </Modal>
  );
}
