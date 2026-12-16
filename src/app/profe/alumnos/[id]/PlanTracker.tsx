'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { FullRoutine, Measurement, PlanCheckin, PlanWeek, SetLog, WeekTarget, WorkoutSession } from '@/lib/types';
import {
  CHECKIN_QUESTIONS, LEVEL_LABEL, PHASE_LABEL, checkinResult, evaluate, fmtW, modelOf, weekMonday, weekOf,
  type Level, type Phase, type Target, type TargetKind,
} from '@/lib/plan/engine';
import { KIND_SHORT, cellParts } from '@/lib/plan/view';
import { approveWeek, resetWeekTarget, saveWeekTarget } from '@/app/plan-actions';
import PlanStrip from '@/components/PlanStrip';
import Modal from '@/components/Modal';
import { fmtDate, num } from '@/lib/utils';
import LineChart from '@/components/LineChart';
import { sessionsOf, setText, weekly } from '@/components/History';

export interface PlanData {
  routineId: string; level: Level; weeks: number; start: string; current: number; phases: Phase[];
  targets: WeekTarget[]; planWeeks: PlanWeek[]; checkins: PlanCheckin[];
}
type Rex = FullRoutine['days'][number]['exercises'][number];
type Editing = { rex: Rex; week: number; t: WeekTarget } | null;

const toTarget = (w: WeekTarget): Target => ({ weight: w.weight == null ? null : Number(w.weight), reps: w.reps, reps_max: w.reps_max, sets: w.sets, kind: w.kind, note: w.note });

type Outcome = ReturnType<typeof evaluate>;
type Alert = { tone: 'amber' | 'red' | 'green'; title: string; text: string; rex?: Rex; week?: number; change?: boolean; done?: string };

/**
 * Progreso del alumno con plan: arriba lo que pide una decisión esta semana; en el medio la tabla
 * objetivo vs. lo que hizo (cada ejercicio se despliega con su gráfico y sus sesiones).
 */
export default function PlanTracker({ plan, routine, logs, sessions, measurements }: { plan: PlanData; routine: FullRoutine; logs: SetLog[]; sessions: WorkoutSession[]; measurements: Measurement[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing>(null);
  const [open, setOpen] = useState<string | null>(null);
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

  const rexes = routine.days.flatMap((d) => d.exercises);
  const mainSets = (e: Rex, w: number) => (actual.get(`${e.id}:${w}`) ?? []).filter((l) => l.exercise_id === e.exercise_id);
  const outcome = (e: Rex, w: number): Outcome | null => {
    const row = tg.get(`${e.id}:${w}`);
    if (!row || w > c) return null;
    return evaluate(toTarget(row), modelOf(level, e), mainSets(e, w).map((l) => ({ set_number: l.set_number, reps: l.reps, weight: l.weight == null ? null : Number(l.weight), skipped: l.skipped })));
  };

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

  // Si ya revisaste el objetivo de un ejercicio para la semana w: lo editaste vos, o aprobaste la semana
  // después de que entrenara ese ejercicio (si entrenó de nuevo después, vuelve a quedar sin revisar).
  type Review = 'edited' | 'ok' | 'auto' | null;
  const reviewOf = (e: Rex, w: number): Review => {
    const row = tg.get(`${e.id}:${w}`);
    if (!row) return null;
    if (row.source === 'trainer') return 'edited';
    const p = pw(w);
    if (!p?.approved_at) return null;
    if (p.auto_approved) return 'auto';
    const prev = w - 1 >= 1 ? mainSets(e, w - 1) : [];
    if (w - 1 === c && c >= 1 && !prev.length) return null; // todavía no lo entrenó: se sigue ajustando
    if (prev.some((l) => ((l as SetLog & { created_at?: string }).created_at ?? '') > p.approved_at!)) return null;
    return 'ok';
  };
  const REVIEW_TXT: Record<Exclude<Review, null>, string> = { edited: 'editado por vos', ok: 'revisado', auto: 'se aprobó sola' };

  const approvedNext = !!pw(next)?.approved_at;
  const editedNext = plan.targets.filter((t) => t.week === next && t.source === 'trainer').length;
  // Ejercicios que todavía no hizo esta semana: su semana siguiente se sigue ajustando aunque la apruebes.
  const pendingNow = c >= 1 && next === c + 1 ? rexes.filter((e) => !mainSets(e, c).length).length : 0;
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

  // ------------------------------ Para decidir ------------------------------
  const decide = useMemo(() => {
    const alerts: Alert[] = [];
    const nm = (e: Rex) => e.exercise.name;
    let hits = 0, judged = 0;
    const evalWeek = c >= 2 ? c - 1 : c; // última semana cerrada (o la actual si es la primera)
    const missed: string[] = [];
    for (const e of rexes) {
      if (modelOf(level, e) === 'manual') continue;
      // La semana más reciente que entrenó este ejercicio (esta o la anterior).
      const w = mainSets(e, c).length ? c : c - 1;
      const o = w >= 1 ? outcome(e, w) : null;
      const ow = evalWeek >= 1 ? outcome(e, evalWeek) : null;
      if (ow && ow.status !== 'missed') { judged++; if (ow.status === 'hit') hits++; }
      if (c >= 2 && ow?.status === 'missed' && !mainSets(e, c).length) missed.push(nm(e));
      if (!o || o.status === 'missed') continue;
      const t = tg.get(`${e.id}:${w}`)!;
      const nt = tg.get(`${e.id}:${w + 1}`);
      const sets = mainSets(e, w).filter((l) => !l.skipped && l.reps).map((l) => setText(l.weight, l.reps)).join(' · ');
      const nextTxt = nt ? `Semana ${w + 1}: ${fmtW(nt.weight == null ? null : Number(nt.weight))} kg × ${nt.sets}×${nt.reps}${nt.source === 'trainer' ? ' (editada por vos)' : ''}.` : '';
      if (o.eff != null && t.weight != null && o.eff > Number(t.weight) + 0.01) {
        alerts.push({ tone: 'amber', title: `${nm(e)}: la carga le quedó liviana`, rex: e, week: w + 1,
          text: `Pautado ${fmtW(Number(t.weight))} kg × ${t.reps}. Hizo ${sets}. Como cumplió al menos 2 series con ${fmtW(o.eff)} kg, la app sigue desde ahí. ${nextTxt}${o.top ? ` También movió ${fmtW(o.top)} kg: si le resultó cómodo, podés subirlo más.` : ''}` });
      } else if (o.top != null) {
        alerts.push({ tone: 'amber', title: `${nm(e)}: una serie con más peso`, rex: e, week: w + 1,
          text: `Pautado ${fmtW(t.weight == null ? null : Number(t.weight))} kg × ${t.reps}. Hizo ${sets}. Una sola serie no mueve el plan. ${nextTxt} Si le resultó cómodo, podés subirlo.` });
      }
      if (o.under != null && t.weight != null) {
        alerts.push({ tone: 'amber', title: `${nm(e)}: el peso le quedó pesado`, rex: e, week: w + 1,
          text: `Pautado ${fmtW(Number(t.weight))} kg × ${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}. Hizo ${sets}. ${modelOf(level, e) === 'doble' ? `No llegó a ${t.reps} reps en ninguna serie: la app baja el peso para que entre en el rango.` : `Quedó lejos de ${t.reps} reps: la app baja el peso para que salga con 2 en el tanque.`} ${nextTxt}` });
      }
      const prevO = w >= 2 ? outcome(e, w - 1) : null;
      if (o.status === 'fail' && prevO?.status === 'fail') {
        alerts.push({ tone: 'red', title: `${nm(e)}: 2 semanas sin llegar al objetivo`, rex: e, week: w + 1, change: true,
          text: `Semana ${w}: pedía ${t.sets}×${t.reps} con ${fmtW(t.weight == null ? null : Number(t.weight))} kg e hizo ${sets}. Puede ser técnica, cansancio o un peso alto. ${nextTxt}` });
      }
    }
    if (missed.length) alerts.push({ tone: 'amber', title: `La semana ${c - 1} no hizo ${missed.length === 1 ? '1 ejercicio' : `${missed.length} ejercicios`}`, text: `${missed.join(', ')}. Para esos, la app repite lo pautado.` });
    // Series salteadas (esta semana y la anterior) con su motivo.
    const from = weekMonday(start, Math.max(1, c - 1));
    const sk = new Map<string, { n: number; reasons: Set<string> }>();
    for (const l of logs) if (l.skipped && l.performed_on >= from) {
      const e = rexes.find((x) => x.id === l.routine_exercise_id);
      if (!e) continue;
      const x = sk.get(e.id) ?? { n: 0, reasons: new Set<string>() };
      x.n++; if (l.skip_reason) x.reasons.add(l.skip_reason);
      sk.set(e.id, x);
    }
    for (const [id, x] of sk) {
      const e = rexes.find((y) => y.id === id)!;
      alerts.push({ tone: 'amber', title: `Salteó ${x.n === 1 ? '1 serie' : `${x.n} series`} de ${nm(e)}`, text: x.reasons.size ? `Motivo: “${[...x.reasons].join('”, “')}”.${[...x.reasons].some((r) => /dolor|molest|lesi/i.test(r)) ? ' Conviene preguntarle cómo sigue.' : ''}` : 'Sin motivo.' });
    }
    // KPIs
    const trainDays = routine.days.filter((d) => d.exercises.length).length;
    const daysThisWeek = c >= 1 ? new Set(thisWeekLogs.filter((l) => !l.skipped && l.reps).map((l) => l.performed_on)).size : 0;
    const since28 = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10);
    const recent = sessions.filter((s) => s.performed_on >= since28 && s.total_sets > 0);
    const tot = recent.reduce((a, s) => a + s.total_sets, 0), dn = recent.reduce((a, s) => a + s.done_sets, 0);
    const ms = measurements.filter((m) => m.weight != null);
    const m1 = ms[ms.length - 1], m0 = ms[ms.length - 2];
    // Lo que ya revisaste queda marcado y va al final de la lista.
    for (const a of alerts) if (a.rex && a.week) { const r = reviewOf(a.rex, a.week); if (r) a.done = REVIEW_TXT[r]; }
    alerts.sort((x, y) => Number(!!x.done) - Number(!!y.done));
    return { alerts, hits, judged, evalWeek, trainDays, daysThisWeek, pct: tot ? Math.round((dn / tot) * 100) : null, m0, m1 };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, logs, sessions, measurements, routine, c]);

  return (
    <div className="stack-lg">
      {/* ------- Para decidir esta semana ------- */}
      <section className="sheet stack">
        <div className="row between wrap">
          <div>
            <h2 className="h-hand" style={{ margin: 0 }}>Para decidir esta semana</h2>
            <span className="type">{routine.name} · {LEVEL_LABEL[level]} · {c < 1 ? `arranca el ${fmtDate(start)}` : c > N ? 'plan terminado' : `semana ${c} de ${N} · ${PHASE_LABEL[phases[c - 1].label]}`}</span>
          </div>
          <Link className="btn sm" href={`/profe/rutinas/${routine.id}`}>Editar rutina</Link>
        </div>
        <PlanStrip phases={phases} current={c >= 1 && c <= N ? c : 0} done={[...new Set([...actual.keys()].map((k) => Number(k.split(':')[1])))]} />

        {c >= 1 && (
          <div className="kpis">
            <div className="kpi"><b>{decide.daysThisWeek} de {decide.trainDays}</b><small>días entrenados esta semana</small></div>
            {decide.pct != null && <div className="kpi"><b>{decide.pct}%</b><small>de las series hechas en las últimas 4 semanas</small></div>}
            {decide.judged > 0 && <div className="kpi"><b>{decide.hits} de {decide.judged}</b><small>ejercicios cumplieron {decide.evalWeek === c ? 'esta semana' : `la semana ${decide.evalWeek}`}</small></div>}
            {decide.m1 && (
              <div className="kpi">
                <b>{decide.m0 ? `${Number(decide.m1.weight) - Number(decide.m0.weight) >= 0 ? '+' : ''}${fmtW(Math.round((Number(decide.m1.weight) - Number(decide.m0.weight)) * 10) / 10)} kg` : `${fmtW(Number(decide.m1.weight))} kg`}</b>
                <small>{decide.m0 ? `peso corporal desde el ${fmtDate(decide.m0.measured_on)}` : `peso corporal (${fmtDate(decide.m1.measured_on)})`}</small>
              </div>
            )}
          </div>
        )}

        {decide.alerts.length > 0 ? (
          <ul className="todo">
            {decide.alerts.map((a, i) => {
              const nt = a.rex && a.week ? tg.get(`${a.rex.id}:${a.week}`) : undefined;
              return (
                <li key={i} className={`${a.tone}${a.done ? ' done' : ''}`}>
                  <b>{a.done && <span className="rev-tag">✓ {a.done}</span>}{a.title}</b>
                  <p>{a.text}</p>
                  {a.rex && (
                    <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                      {nt && a.week! >= Math.max(c, 1) && <button className="btn sm" onClick={() => setEditing({ rex: a.rex!, week: a.week!, t: nt })}>Editar semana {a.week}</button>}
                      {a.change && <Link className="btn sm ghost" href={`/profe/rutinas/${routine.id}`}>Cambiar ejercicio</Link>}
                      <button className="btn sm ghost" onClick={() => { setOpen(a.rex!.id); setTimeout(() => document.getElementById(`ex-${a.rex!.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }}>Ver ejercicio</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : c >= 1 ? <p className="notice green small" style={{ margin: 0 }}>Todo va según el plan: nada para decidir.</p> : null}

        {lastCk && ckRes && (
          <p className={`notice small ${ckRes.deload ? 'amber' : 'green'}`} style={{ margin: 0 }}>
            Chequeo de la semana {lastCk.week}: {ckRes.yes} “sí” → {ckRes.deload ? 'semana de descarga' : 'sigue sin descarga'}.
            {lastCk.answers.some(Boolean) && <> Marcó: {CHECKIN_QUESTIONS.filter((_, i) => lastCk.answers[i]).map((q) => q.replace(/[¿?]/g, '')).join(' · ')}.</>}
            {ckRes.jointOnly && ' Sólo molestias articulares: conviene cambiar algún ejercicio.'}
          </p>
        )}

        {c <= N && (
          <div className="approve">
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
        {err && <p className="notice red" role="alert">{err}</p>}
      </section>

      {/* ------- Ejercicios ------- */}
      <section className="sheet plain">
        <h2 className="h-hand" style={{ marginTop: 0 }}>Ejercicios</h2>
        <div className="row wrap small" style={{ gap: 10, marginBottom: 8 }}>
          <span><i className="dot g" /> cumplió</span><span><i className="dot a" /> no llegó</span><span><i className="dot r" /> no entrenó</span><span><i className="dot p" /> por venir (tocá para editar)</span><span><i className="dot rv" /> ya revisado por vos</span>
          <span className="muted">· Tocá un ejercicio para ver su gráfico y sus sesiones.</span>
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
                    const isOpen = open === e.id;
                    return (
                      <Fragment key={e.id}>
                        <tr id={`ex-${e.id}`}>
                          <th scope="row" style={{ whiteSpace: 'normal', minWidth: 150 }}>
                            <button type="button" className="ex-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                              <span className="arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span> {e.exercise.name}
                            </button>
                            {model === 'manual' && <div className="type">manual</div>}
                          </th>
                          {model === 'manual' ? <td colSpan={cols.length} className="muted small">Lo manejás vos (sin objetivos semanales).</td> : cols.map((w) => {
                            const row = tg.get(`${e.id}:${w}`);
                            if (!row) return <td key={w} className="muted">—</td>;
                            const t = toTarget(row);
                            const cp = cellParts(t);
                            const editable = w >= Math.max(c, 1);
                            const o = outcome(e, w);
                            const st = !o ? 'p' : o.status === 'hit' ? 'g' : o.status === 'fail' ? (w === c ? 'p' : 'a') : (w === c ? 'p' : 'r');
                            const did = o && o.status !== 'missed' ? `${fmtW(o.weight)}×${o.reps.join('/')}` : null;
                            const rv = w === next && w > c ? reviewOf(e, w) : null;
                            const body = (
                              <>
                                <b>{cp.w}</b>
                                <small>{cp.scheme} · {KIND_SHORT[t.kind as TargetKind]}{row.source === 'trainer' ? ' ✎' : ''}</small>
                                {did && <small>hizo {did}</small>}
                                {rv && <small className="rev-txt">✓ {REVIEW_TXT[rv]}</small>}
                              </>
                            );
                            return (
                              <td key={w}>
                                {editable
                                  ? <button type="button" className={`plan-cell st-${st}${rv ? ` rev rev-${rv}` : ''}`} title={t.note} onClick={() => setEditing({ rex: e, week: w, t: row })} aria-label={`Editar ${e.exercise.name} semana ${w}`}>{body}</button>
                                  : <span className={`plan-cell st-${st}`} title={t.note}>{body}</span>}
                              </td>
                            );
                          })}
                        </tr>
                        {isOpen && (
                          <tr className="ex-detail-row">
                            <td colSpan={cols.length + 1}>
                              <ExerciseDetail rex={e} logs={logs} next={tg.get(`${e.id}:${next}`) ?? null} nextWeek={next} routineId={routine.id}
                                onEdit={() => { const nt = tg.get(`${e.id}:${next}`); if (nt) setEditing({ rex: e, week: next, t: nt }); }} />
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

/** Gráfico del peso por semana (con lo que viene) y las últimas sesiones de un ejercicio. */
export function ExerciseDetail({ rex, logs, next, nextWeek, routineId, onEdit }: { rex: Rex; logs: SetLog[]; next: WeekTarget | null; nextWeek?: number; routineId: string; onEdit?: () => void }) {
  const main = logs.filter((l) => l.routine_exercise_id === rex.id && l.exercise_id === rex.exercise_id);
  const pts = weekly(main, 'peso');
  const sess = sessionsOf(main).slice(0, 6);
  const nw = next?.weight == null ? null : Number(next.weight);
  return (
    <div className="ex-detail">
      <div style={{ minWidth: 0 }}>
        {pts.length ? (
          <LineChart data={pts} unit="kg" height={180} ariaLabel={`Peso máximo por semana de ${rex.exercise.name}`}
            minSpan={Math.max(10, Math.max(...pts.map((p) => p.y), nw ?? 0) * 0.4)}
            next={nw != null && next ? { y: nw, calm: nw < pts[pts.length - 1].y - 0.01, label: `sem. ${next.week}`, detail: `Semana ${next.week}: ${next.sets}×${next.reps}${next.reps_max ? `–${next.reps_max}` : ''}` } : undefined} />
        ) : <p className="muted small">Todavía no hay series cargadas.</p>}
        <p className="type muted" style={{ margin: '4px 0 0' }}>Peso más alto de cada semana. Punteado: lo que toca.</p>
      </div>
      <div style={{ minWidth: 0 }}>
        <h3 className="h-hand" style={{ fontSize: '1.4rem', margin: 0 }}>Últimas sesiones</h3>
        {sess.length ? (
          <table className="ledger sessions">
            <tbody>
              {sess.map((x) => (
                <tr key={x.day}>
                  <td className="type" style={{ whiteSpace: 'nowrap' }}>{fmtDate(x.day, { day: 'numeric', month: 'short' })}</td>
                  <td className="ink" style={{ whiteSpace: 'normal' }}>{x.sets.map((l) => (l.reps ? setText(l.weight, l.reps) : 'salteada')).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted small">Sin sesiones.</p>}
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {onEdit && next && <button className="btn sm" onClick={onEdit}>Editar semana {nextWeek}</button>}
          <Link className="btn sm ghost" href={`/profe/rutinas/${routineId}`}>Cambiar ejercicio</Link>
        </div>
      </div>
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
