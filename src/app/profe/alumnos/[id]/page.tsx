import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getRoutine, namesFor } from '@/lib/data';
import type { DietCheckin, DietPlan, FoodLog, FullRoutine, Measurement, Profile, SetLog, TrainingInfo, WorkoutSession } from '@/lib/types';
import StudentDetail from './StudentDetail';
import { loadPlan } from '@/lib/plan/load';
import type { PlanData } from './PlanTracker';

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const { sb, me } = await requireUser('trainer');
  const { data: student } = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
  if (!student || (student as Profile).trainer_id !== me.id) notFound();

  const { data: rlist } = await sb.from('routines').select('id').eq('student_id', id).order('start_date', { ascending: false }).order('created_at', { ascending: false });
  const routines = (await Promise.all((rlist ?? []).map((r: { id: string }) => getRoutine(sb, r.id)))).filter(Boolean) as FullRoutine[];
  const since = new Date(Date.now() - 35 * 86400000).toISOString().slice(0, 10);
  const [{ data: logs }, { data: meas }, { data: info }, { data: diets }, { data: foodLogs }, { data: checkins }, { data: sessions }] = await Promise.all([
    sb.from('set_logs').select('*').eq('student_id', id).order('performed_on').limit(5000),
    sb.from('measurements').select('*').eq('student_id', id).order('measured_on'),
    sb.from('student_training_info').select('*').eq('student_id', id).maybeSingle(),
    sb.from('diet_plans').select('*').eq('student_id', id).order('start_date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('food_logs').select('*').eq('student_id', id).gte('logged_on', since).order('logged_at', { nullsFirst: false }).order('created_at'),
    sb.from('diet_checkins').select('*').eq('student_id', id).gte('day', since).order('day', { ascending: false }),
    sb.from('workout_sessions').select('*').eq('student_id', id).order('performed_on', { ascending: false }).limit(1000),
  ]);
  const exerciseNames = await namesFor(sb, (logs ?? []) as SetLog[]);
  // Seguimiento semanal: la rutina publicada con plan (o, si no hay, la más reciente con plan).
  const planRoutine = routines.find((r) => r.published && r.plan_level) ?? routines.find((r) => r.plan_level) ?? null;
  const pv = planRoutine ? await loadPlan(sb, planRoutine) : null;
  const plan: PlanData | null = pv && planRoutine ? {
    routineId: planRoutine.id, level: pv.level, weeks: pv.weeks, start: pv.start, current: pv.current, phases: pv.phases,
    targets: pv.targets, planWeeks: pv.planWeeks, checkins: pv.checkins,
  } : null;

  return (
    <StudentDetail
      student={student as Profile}
      routines={routines}
      logs={(logs ?? []) as SetLog[]}
      measurements={(meas ?? []) as Measurement[]}
      trainingInfo={(info as TrainingInfo | null) ?? null}
      diets={(diets ?? []) as DietPlan[]}
      foodLogs={(foodLogs ?? []) as FoodLog[]}
      checkins={(checkins ?? []) as DietCheckin[]}
      sessions={(sessions ?? []) as WorkoutSession[]}
      exerciseNames={exerciseNames}
      plan={plan}
      initialTab={tab === 'historial' || tab === 'datos' || tab === 'nutricion' || (tab === 'seguimiento' && plan) ? tab : plan && !tab ? 'seguimiento' : 'rutinas'}
    />
  );
}
