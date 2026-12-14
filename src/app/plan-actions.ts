'use server';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { syncPlan, currentWeek } from '@/lib/plan/sync';
import { mondayOf, type Goal } from '@/lib/plan/engine';
import { todayISO } from '@/lib/utils';
import type { Level } from '@/lib/types';

type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: (e as Error).message || 'No se pudo guardar.' });

/** Alumno: responde el chequeo de fin de ola (RLS: sólo su rutina publicada). */
export async function submitCheckin(routineId: string, week: number, answers: boolean[]): Promise<Result> {
  try {
    const { sb } = await requireUser('student');
    if (answers.length !== 5) return { ok: false, error: 'Faltan respuestas.' };
    const { error } = await sb.from('plan_checkins').upsert({ routine_id: routineId, week, answers }, { onConflict: 'routine_id,week' });
    if (error) throw error;
    await syncPlan(routineId, { force: true });
    revalidatePath('/alumno');
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Profe: cambia el objetivo de un ejercicio en una semana (queda fijo, no lo recalcula la app). */
export async function saveWeekTarget(routineId: string, rexId: string, week: number, input: { weight: number | null; reps: number; reps_max: number | null; sets: number; kind: string; note: string }): Promise<Result> {
  try {
    const { sb } = await requireUser('trainer');
    if (input.weight != null && (input.weight < 0 || input.weight > 1000)) return { ok: false, error: 'Peso fuera de rango.' };
    if (!(input.reps >= 1 && input.reps <= 100) || !(input.sets >= 1 && input.sets <= 12)) return { ok: false, error: 'Reps o series fuera de rango.' };
    const { error } = await sb.from('week_targets').upsert({
      routine_exercise_id: rexId, week, routine_id: routineId, ...input, source: 'trainer', updated_at: new Date().toISOString(),
    }, { onConflict: 'routine_exercise_id,week' });
    if (error) throw error;
    await syncPlan(routineId, { force: true });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Profe: vuelve a dejar que la app calcule ese objetivo. */
export async function resetWeekTarget(routineId: string, rexId: string, week: number): Promise<Result> {
  try {
    const { sb } = await requireUser('trainer');
    const { error } = await sb.from('week_targets').delete().eq('routine_exercise_id', rexId).eq('week', week);
    if (error) throw error;
    await sb.from('plan_weeks').update({ approved_at: null, auto_approved: false }).eq('routine_id', routineId).eq('week', week);
    await syncPlan(routineId, { force: true });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Profe: aprueba (o desaprueba) una semana. */
export async function approveWeek(routineId: string, week: number, approve: boolean): Promise<Result> {
  try {
    const { sb } = await requireUser('trainer');
    await syncPlan(routineId, { force: true });
    const { error } = await sb.from('plan_weeks').upsert({ routine_id: routineId, week, approved_at: approve ? new Date().toISOString() : null, auto_approved: false }, { onConflict: 'routine_id,week' });
    if (error) throw error;
    return { ok: true };
  } catch (e) { return fail(e); }
}

/**
 * Profe: activa o cambia el plan de una rutina. Si la rutina ya está en uso arranca esta semana;
 * si todavía no empezó, la semana 1 es la de su fecha de inicio.
 */
export async function setRoutinePlan(routineId: string, level: Level | null): Promise<Result & { plan_start?: string | null }> {
  try {
    const { sb } = await requireUser('trainer');
    const { data: r, error: e0 } = await sb.from('routines').select('id, start_date, plan_start, plan_level').eq('id', routineId).maybeSingle();
    if (e0 || !r) throw e0 ?? new Error('Rutina no encontrada');
    const thisMonday = mondayOf(todayISO());
    const start = r.plan_start && currentWeek(r.plan_start) >= 1 ? r.plan_start : (r.start_date > thisMonday ? mondayOf(r.start_date) : thisMonday);
    const { error } = await sb.from('routines').update({
      plan_level: level, plan_start: level ? start : r.plan_start, plan_synced_at: null, updated_at: new Date().toISOString(),
    }).eq('id', routineId);
    if (error) throw error;
    if (level) await syncPlan(routineId, { force: true, rebuild: true });
    return { ok: true, plan_start: level ? start : r.plan_start };
  } catch (e) { return fail(e); }
}

/** Profe: objetivo del plan (hipertrofia o fuerza); cambia la receta de progresión y recalcula. */
export async function setRoutineGoal(routineId: string, goal: Goal): Promise<Result> {
  try {
    const { sb } = await requireUser('trainer');
    if (goal !== 'hipertrofia' && goal !== 'fuerza') throw new Error('Objetivo inválido');
    const { data: r, error } = await sb.from('routines').update({ plan_goal: goal, plan_synced_at: null, updated_at: new Date().toISOString() }).eq('id', routineId).select('plan_level').maybeSingle();
    if (error) throw error;
    if (r?.plan_level) await syncPlan(routineId, { force: true, rebuild: true });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Recalcula después de cambiar la rutina (series, reps, carga, progresión). */
export async function resyncPlan(routineId: string): Promise<Result> {
  try {
    const { sb } = await requireUser('trainer');
    const { data } = await sb.from('routines').select('id, plan_level, start_date, plan_start').eq('id', routineId).maybeSingle();
    if (!data?.plan_level) return { ok: true };
    // Si todavía no arrancó, la semana 1 sigue a la fecha de inicio.
    if (data.plan_start && currentWeek(data.plan_start) < 1 && data.start_date && mondayOf(data.start_date) !== data.plan_start && data.start_date >= todayISO()) {
      await sb.from('routines').update({ plan_start: mondayOf(data.start_date) }).eq('id', routineId);
    }
    await syncPlan(routineId, { force: true, rebuild: true });
    return { ok: true };
  } catch (e) { return fail(e); }
}
