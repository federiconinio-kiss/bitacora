import { requireUser } from '@/lib/auth';
import { getActiveRoutine } from '@/lib/data';
import type { Measurement, SetLog, WorkoutSession } from '@/lib/types';
import HistoryTabs from '@/components/HistoryTabs';
import { namesFor } from '@/lib/data';
import PdfButton from '@/components/PdfButton';
import { loadPlan, planWeekOf } from '@/lib/plan/load';
import type { NextTarget } from '@/components/History';
import { weekMonday } from '@/lib/plan/engine';
import { weekStart } from '@/lib/utils';

export default async function StudentHistory() {
  const { sb, me } = await requireUser('student');
  const routine = await getActiveRoutine(sb, me.id);
  const [{ data: logs }, { data: meas }, { data: sessions }] = await Promise.all([
    sb.from('set_logs').select('*').eq('student_id', me.id).order('performed_on').limit(5000),
    sb.from('measurements').select('*').eq('student_id', me.id).order('measured_on'),
    sb.from('workout_sessions').select('*').eq('student_id', me.id).order('performed_on', { ascending: false }).limit(1000),
  ]);
  const exerciseNames = await namesFor(sb, (logs ?? []) as SetLog[]);
  // Lo que viene en cada ejercicio: el objetivo de esta semana si todavía no lo entrenó; si ya lo hizo, el de la que viene.
  const plan = routine ? await loadPlan(sb, routine) : null;
  const next: Record<string, NextTarget> = {};
  if (plan && plan.current <= plan.weeks) {
    const c = Math.max(1, plan.current);
    const doneNow = new Set(((logs ?? []) as SetLog[]).filter((l) => l.reps && planWeekOf(plan, l.performed_on) === c).map((l) => l.routine_exercise_id));
    const cur = plan.forWeek(c), nxt = c < plan.weeks ? plan.forWeek(c + 1) : {};
    for (const [id, it] of Object.entries(cur)) {
      const pick = doneNow.has(id) ? nxt[id] : it;
      if (!pick || pick.t.weight == null || pick.t.kind === 'max') continue;
      next[id] = { weight: pick.t.weight, sets: pick.t.sets, reps: pick.t.reps, repsMax: pick.t.reps_max, kind: pick.t.kind, when: doneNow.has(id) ? 'La semana que viene' : plan.current < 1 ? 'Semana 1' : 'Esta semana' };
    }
  }
  // Semanas livianas a propósito (descarga o afinar) ya pasadas o en curso: en los gráficos van en gris.
  const light: Record<string, Record<string, string>> = {};
  if (plan) {
    for (const t of plan.targets) {
      if (t.week > plan.current || (t.kind !== 'deload' && t.kind !== 'taper')) continue;
      (light[t.routine_exercise_id] ??= {})[weekStart(weekMonday(plan.start, t.week))] = t.kind;
    }
  }
  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <h1 className="h-hand">Mi historial</h1>
        <PdfButton kind="history" label="Descargar historial (PDF)" data={{
          studentName: me.full_name || me.email, logs: (logs ?? []) as SetLog[], sessions: (sessions ?? []) as WorkoutSession[], exerciseNames,
          dayTitles: Object.fromEntries((routine?.days ?? []).flatMap((d) => d.exercises.map((e) => [e.id, d.title]))), measurements: (meas ?? []) as Measurement[],
        }} />
      </div>
      <HistoryTabs routine={routine} logs={(logs ?? []) as SetLog[]} measurements={(meas ?? []) as Measurement[]} sessions={(sessions ?? []) as WorkoutSession[]} exerciseNames={exerciseNames} next={next} light={light} />
    </div>
  );
}
