import 'server-only';
import { supabaseAdmin } from '../supabase/admin';
import { todayISO } from '../utils';
import type { Exercise, PlanCheckin, PlanWeek, RoutineExercise, WeekTarget } from '../types';
import {
  computePhases, evaluate, modelOf, simulate, weekMonday, weekOf,
  type Goal, type Level, type LogLite, type Outcome, type Target,
} from './engine';

type Rex = RoutineExercise & { exercise: Exercise };
const AUTO_APPROVE_MS = 48 * 3600 * 1000;

/** Semana actual del plan (0 = todavía no arrancó; > plan_weeks = terminado). */
export function currentWeek(planStart: string, today = todayISO()) {
  return weekOf(planStart, today);
}

/**
 * Calcula y guarda el objetivo de cada ejercicio hasta la semana que viene.
 * - Las semanas que ya empezaron, las editadas por el profe y las aprobadas no se tocan.
 * - La semana que viene se recalcula con lo que va cargando el alumno.
 * - Las semanas sin revisar se aprueban solas a las 48 h de empezar.
 * Se llama con permisos de servidor después de verificar que quien pide puede ver la rutina.
 */
export async function syncPlan(routineId: string, { force = false, rebuild = false } = {}) {
  const admin = supabaseAdmin();
  const { data: r } = await admin.from('routines').select('id, plan_level, plan_goal, plan_start, plan_weeks, plan_synced_at').eq('id', routineId).maybeSingle();
  if (!r?.plan_level || !r.plan_start) return null;
  if (!force && r.plan_synced_at && Date.now() - new Date(r.plan_synced_at).getTime() < 60_000) return null;
  const level = r.plan_level as Level;
  const N: number = r.plan_weeks ?? 12;
  const c = Math.min(currentWeek(r.plan_start), N + 1);
  const upto = Math.min(Math.max(c, 0) + 1, N);

  const { data: days } = await admin.from('routine_days').select('id, routine_exercises(*, exercise:exercises(*))').eq('routine_id', routineId);
  const rexes = ((days ?? []) as { routine_exercises: Rex[] }[]).flatMap((d) => d.routine_exercises);
  const ids = rexes.map((x) => x.id);
  const end = weekMonday(r.plan_start, N + 1);
  const [{ data: tg }, { data: pw }, { data: ck }, { data: lg }] = await Promise.all([
    admin.from('week_targets').select('*').eq('routine_id', routineId),
    admin.from('plan_weeks').select('*').eq('routine_id', routineId),
    admin.from('plan_checkins').select('*').eq('routine_id', routineId),
    ids.length
      ? admin.from('set_logs').select('routine_exercise_id, exercise_id, performed_on, set_number, reps, weight, skipped').in('routine_exercise_id', ids).gte('performed_on', r.plan_start).lt('performed_on', end).limit(10000)
      : Promise.resolve({ data: [] }),
  ]);
  const stored = (tg ?? []) as WeekTarget[];
  const weeks = (pw ?? []) as PlanWeek[];
  const approved = new Set(weeks.filter((w) => w.approved_at).map((w) => w.week));
  const phases = computePhases(level, N, level !== 'principiante', ((ck ?? []) as PlanCheckin[]).map((x) => ({ week: x.week, answers: x.answers })));

  const rows: Omit<WeekTarget, 'updated_at'>[] = [];
  for (const rex of rexes) {
    const model = modelOf(level, rex);
    if (model === 'manual') continue;
    const mine = stored.filter((t) => t.routine_exercise_id === rex.id);
    const fixed: Record<number, Target> = {};
    // Lo ya fijado: semanas pasadas, la actual si ya entrenó, lo editado por el profe y lo aprobado.
    // Con `rebuild` (el profe cambió la rutina) se recalcula también lo aprobado que todavía no se entrenó.
    const trainedIn = new Set(((lg ?? []) as { routine_exercise_id: string; exercise_id: string; performed_on: string }[])
      .filter((l) => l.routine_exercise_id === rex.id && l.exercise_id === rex.exercise_id).map((l) => weekOf(r.plan_start, l.performed_on)));
    // Aprobar la semana que viene no congela lo propuesto por la app: hasta que esa semana empiece se sigue
    // ajustando con lo que el alumno haga en la actual (las ediciones del profe sí quedan fijas siempre).
    const isFixed = (t: WeekTarget) => t.source === 'trainer' || t.week < c || (t.week === c && trainedIn.has(c))
      || (!rebuild && approved.has(t.week) && t.week <= c);
    for (const t of mine) if (isFixed(t)) fixed[t.week] = toTarget(t);
    // Series del ejercicio principal (los reemplazos no cuentan para la progresión).
    const byWeek = new Map<number, LogLite[]>();
    for (const l of (lg ?? []) as (LogLite & { routine_exercise_id: string; exercise_id: string; performed_on: string })[]) {
      if (l.routine_exercise_id !== rex.id || l.exercise_id !== rex.exercise_id) continue;
      const k = weekOf(r.plan_start, l.performed_on);
      byWeek.set(k, [...(byWeek.get(k) ?? []), l]);
    }
    const outcomes: Record<number, Outcome> = {};
    let targets: Target[] = [];
    for (let k = 1; k <= upto; k++) {
      targets = simulate({ level, cfg: rex, phases, upto: k, fixed, outcomes, peers: rexes, goal: (r.plan_goal ?? 'hipertrofia') as Goal })!;
      const t = targets[k - 1];
      fixed[k] = fixed[k] ?? t; // una vez calculada, la semana k queda como referencia de las siguientes
      const wl = lastSession(byWeek.get(k) ?? []);
      if (k < c) outcomes[k] = evaluate(t, model, wl);
      else if (k === c && wl.length) outcomes[k] = evaluate(t, model, wl);
    }
    for (let k = 1; k <= upto; k++) {
      const had = mine.find((t) => t.week === k);
      const frozen = had && isFixed(had);
      if (frozen) continue;
      const t = targets[k - 1];
      const assumed = k === c + 1 && c >= 1 && !outcomes[c];
      rows.push({
        routine_exercise_id: rex.id, week: k, routine_id: routineId,
        weight: t.weight, reps: t.reps, reps_max: t.reps_max, sets: t.sets, kind: t.kind,
        note: assumed && t.kind !== 'deload' && t.kind !== 'taper' && t.kind !== 'amrap' && t.kind !== 'max' ? `Si completa esta semana: ${lower(t.note)}` : t.note,
        source: 'auto',
      });
    }
  }
  if (rows.length) await admin.from('week_targets').upsert(rows.map((x) => ({ ...x, updated_at: new Date().toISOString() })), { onConflict: 'routine_exercise_id,week' });

  // Fases de cada semana + aprobación automática a las 48 h.
  const pwRows = [];
  for (let k = 1; k <= upto; k++) {
    const had = weeks.find((w) => w.week === k);
    const ph = phases[k - 1];
    if (had && (k <= c || had.approved_at)) continue;
    pwRows.push({ routine_id: routineId, week: k, phase: ph.label, step: ph.step, deload: ph.deload });
  }
  if (pwRows.length) await admin.from('plan_weeks').upsert(pwRows, { onConflict: 'routine_id,week' });
  const due = weeks.filter((w) => !w.approved_at && w.week <= c && Date.now() - new Date(weekMonday(r.plan_start, w.week) + 'T03:00:00Z').getTime() >= AUTO_APPROVE_MS);
  if (due.length) await admin.from('plan_weeks').update({ approved_at: new Date().toISOString(), auto_approved: true }).eq('routine_id', routineId).in('week', due.map((w) => w.week));

  await admin.from('routines').update({ plan_synced_at: new Date().toISOString() }).eq('id', routineId);
  return { week: c, rows: rows.length };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const toTarget = (t: WeekTarget): Target => ({ weight: t.weight == null ? null : Number(t.weight), reps: t.reps, reps_max: t.reps_max, sets: t.sets, kind: t.kind, note: t.note });

/** Si hizo el ejercicio más de una vez en la semana, cuenta la última sesión. */
function lastSession<T extends LogLite & { performed_on?: string }>(ls: T[]) {
  if (!ls.length) return [];
  const last = ls.reduce((m, l) => ((l.performed_on ?? '') > m ? (l.performed_on ?? '') : m), '');
  return ls.filter((l) => (l.performed_on ?? '') === last);
}
