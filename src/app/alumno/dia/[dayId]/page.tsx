import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getActiveRoutine } from '@/lib/data';
import type { ProgressionRequest, SetLog, WorkoutSession } from '@/lib/types';
import { DAYS, todayISO } from '@/lib/utils';
import { IconBack } from '@/components/Icons';
import WorkoutSheet, { type DayPlan } from './WorkoutSheet';
import { evaluate, floorOf, incrementOf } from '@/lib/plan/engine';
import { loadPlan, planWeekOf } from '@/lib/plan/load';

export default async function DayPage({ params, searchParams }: { params: Promise<{ dayId: string }>; searchParams: Promise<{ fecha?: string }> }) {
  const { dayId } = await params;
  const { fecha } = await searchParams;
  const { sb, me } = await requireUser('student');
  const routine = await getActiveRoutine(sb, me.id);
  const day = routine?.days.find((d) => d.id === dayId);
  if (!routine || !day) notFound();

  const date = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : todayISO();
  const ids = day.exercises.map((e) => e.id);
  const [{ data: logs }, { data: reqs }, { data: wsession }] = await Promise.all([
    ids.length
      ? sb.from('set_logs').select('*').in('routine_exercise_id', ids).lte('performed_on', date).order('performed_on', { ascending: false }).limit(600)
      : Promise.resolve({ data: [] }),
    ids.length
      ? sb.from('progression_requests').select('*').in('routine_exercise_id', ids).eq('status', 'pending')
      : Promise.resolve({ data: [] }),
    sb.from('workout_sessions').select('*').eq('student_id', me.id).eq('day_id', day.id).eq('performed_on', date).maybeSingle(),
  ]);
  // Plan semanal: el objetivo de la semana reemplaza series, reps y carga de la rutina base.
  const plan = await loadPlan(sb, routine);
  const week = plan ? planWeekOf(plan, date) : 0;
  let dayPlan: DayPlan | null = null;
  let shownDay = day;
  if (plan && week >= 1 && week <= plan.weeks) {
    const items = plan.forWeek(week);
    const ph = plan.phases[week - 1];
    const before = week > 1 ? plan.forWeek(week - 1) : {};
    // Lo que completó la semana pasada: si hoy le queda pesado, la app no le propone bajar de ahí.
    const floorFor = (id: string, model: (typeof items)[string]['model']) => {
      const pt = before[id]?.t;
      const ls = ((logs ?? []) as SetLog[]).filter((l) => l.routine_exercise_id === id && planWeekOf(plan, l.performed_on) === week - 1);
      if (!pt || !ls.length) return null;
      const last = ls.reduce((m, l) => (l.performed_on > m ? l.performed_on : m), ls[0].performed_on);
      return floorOf(pt, evaluate(pt, model, ls.filter((l) => l.performed_on === last).map((l) => ({ ...l, weight: l.weight == null ? null : Number(l.weight) }))));
    };
    dayPlan = { level: plan.level, week, weeks: plan.weeks, lastWaveStep: !!ph?.checkin, items: Object.fromEntries(Object.entries(items).map(([k, v]) => { const rx = day.exercises.find((e) => e.id === k); return [k, { t: v.t, model: v.model, inc: rx ? incrementOf(plan.level, rx) : 0, floor: floorFor(k, v.model) }]; })) };
    shownDay = {
      ...day,
      exercises: day.exercises.map((e) => {
        const it = items[e.id];
        if (!it) return e;
        const { t } = it;
        return { ...e, sets: t.sets, rep_min: t.reps, rep_max: t.reps_max ?? t.reps, target_weight: t.weight, target_source: t.weight == null ? e.target_source : 'trainer' };
      }),
    };
  }
  const all = (logs ?? []) as SetLog[];
  const current = all.filter((l) => l.performed_on === date);
  // Última sesión previa de cada ejercicio, como referencia en lápiz.
  const previous: Record<string, SetLog[]> = {};
  for (const id of ids) {
    const prevDate = all.find((l) => l.routine_exercise_id === id && l.performed_on < date)?.performed_on;
    previous[id] = prevDate ? all.filter((l) => l.routine_exercise_id === id && l.performed_on === prevDate) : [];
  }

  return (
    <div className="stack-lg">
      <div className="row">
        <Link href="/alumno" className="icon-btn" aria-label="Volver"><IconBack /></Link>
        <div className="grow">
          <p className="type" style={{ margin: 0 }}>{day.day_of_week ? DAYS[day.day_of_week - 1] : 'Día libre'}</p>
          <h1 className="h-hand">{day.title}</h1>
        </div>
      </div>
      <WorkoutSheet
        key={date}
        studentId={me.id}
        routineId={routine.id}
        initialSession={(wsession as WorkoutSession | null) ?? null}
        date={date}
        day={shownDay}
        plan={dayPlan}
        initial={current}
        previous={previous}
        pendingIds={((reqs ?? []) as ProgressionRequest[]).map((r) => r.routine_exercise_id)}
      />
    </div>
  );
}
