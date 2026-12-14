import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FullRoutine, PlanCheckin, PlanWeek, WeekTarget } from '../types';
import { syncPlan, currentWeek } from './sync';
import { computePhases, modelOf, weekOf, type Goal, type Level, type Model, type Phase, type Target } from './engine';

export interface PlanItem { t: Target; model: Model; source: 'auto' | 'trainer' }
export interface PlanView {
  level: Level;
  goal: Goal;
  weeks: number;
  start: string;
  current: number;               // semana de hoy (0 = no arrancó, > weeks = terminó)
  phases: Phase[];
  checkins: PlanCheckin[];
  planWeeks: PlanWeek[];
  targets: WeekTarget[];
  /** Objetivo de cada ejercicio (id de routine_exercise) para una semana. */
  forWeek: (week: number) => Record<string, PlanItem>;
  /** Semana con chequeo pendiente de respuesta (sólo intermedio), o null. */
  checkinWeek: number | null;
  modelOf: (rexId: string) => Model | null;
}

const toTarget = (w: WeekTarget): Target => ({
  weight: w.weight == null ? null : Number(w.weight), reps: w.reps, reps_max: w.reps_max, sets: w.sets, kind: w.kind, note: w.note,
});

/**
 * Carga (y si hace falta actualiza) el plan de una rutina. `sb` es el cliente del usuario:
 * lo que se lee pasa por RLS; syncPlan usa permisos de servidor, por eso sólo se llama con
 * una rutina que el usuario ya pudo leer.
 */
export async function loadPlan(sb: SupabaseClient, routine: FullRoutine, opts: { sync?: boolean } = {}): Promise<PlanView | null> {
  if (!routine.plan_level || !routine.plan_start) return null;
  if (opts.sync !== false) await syncPlan(routine.id).catch(() => null);
  const [{ data: tg }, { data: pw }, { data: ck }] = await Promise.all([
    sb.from('week_targets').select('*').eq('routine_id', routine.id),
    sb.from('plan_weeks').select('*').eq('routine_id', routine.id).order('week'),
    sb.from('plan_checkins').select('*').eq('routine_id', routine.id).order('week'),
  ]);
  const level = routine.plan_level as Level;
  const weeks = routine.plan_weeks ?? 12;
  const targets = (tg ?? []) as WeekTarget[];
  const checkins = (ck ?? []) as PlanCheckin[];
  const phases = computePhases(level, weeks, level !== 'principiante', checkins.map((c) => ({ week: c.week, answers: c.answers })));
  const current = currentWeek(routine.plan_start);
  const rexes = new Map(routine.days.flatMap((d) => d.exercises).map((e) => [e.id, e]));
  const models = new Map<string, Model>();
  rexes.forEach((e, id) => models.set(id, modelOf(level, e)));
  const ph = phases[current - 1];
  const answered = checkins.some((c) => c.week === current);
  return {
    level, goal: routine.plan_goal ?? 'hipertrofia', weeks, start: routine.plan_start, current, phases, checkins, planWeeks: (pw ?? []) as PlanWeek[], targets,
    forWeek: (week) => {
      const out: Record<string, PlanItem> = {};
      for (const w of targets) {
        if (w.week !== week || !rexes.has(w.routine_exercise_id)) continue;
        const m = models.get(w.routine_exercise_id)!;
        if (m === 'manual') continue;
        out[w.routine_exercise_id] = { t: toTarget(w), model: m, source: w.source };
      }
      return out;
    },
    checkinWeek: ph?.checkin && !answered ? current : null,
    modelOf: (id) => models.get(id) ?? null,
  };
}

/** Semana del plan para una fecha cualquiera. */
export const planWeekOf = (p: PlanView, dateISO: string) => weekOf(p.start, dateISO);
