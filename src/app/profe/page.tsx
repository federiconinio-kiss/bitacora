import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import type { Profile, ProgressionRequest } from '@/lib/types';
import { daysBetween, fmtDate, todayISO } from '@/lib/utils';
import ProgressionInbox, { type InboxItem } from './ProgressionInbox';
import NutritionInbox, { type CheckinItem } from './NutritionInbox';
import SessionsInbox, { type SessionItem } from './SessionsInbox';
import PushToggle from '@/components/PushToggle';
import type { DietCheckin, PlanCheckin, PlanWeek, WorkoutSession } from '@/lib/types';
import { syncPlan, currentWeek } from '@/lib/plan/sync';
import { checkinResult, computePhases, weekOf, type Level } from '@/lib/plan/engine';

export default async function TrainerHome() {
  const { sb, me } = await requireUser('trainer');
  const [{ data: reqs }, { data: students }, { data: recentResolved }, { data: checkins }, { data: wsessions }] = await Promise.all([
    sb.from('progression_requests').select('*').eq('status', 'pending').order('created_at'),
    sb.from('profiles').select('*').eq('trainer_id', me.id).eq('active', true).order('full_name'),
    sb.from('progression_requests').select('*').neq('status', 'pending').order('resolved_at', { ascending: false }).limit(8),
    sb.from('diet_checkins').select('*').is('trainer_seen_at', null).order('day', { ascending: false }).limit(40),
    sb.from('workout_sessions').select('*').is('trainer_seen_at', null).not('ended_at', 'is', null).order('ended_at', { ascending: false }).limit(60),
  ]);
  const pending = (reqs ?? []) as ProgressionRequest[];
  const resolved = (recentResolved ?? []) as ProgressionRequest[];
  const studs = (students ?? []) as Profile[];
  const byId = new Map(studs.map((s) => [s.id, s]));

  // Datos de cada ejercicio involucrado
  const rexIds = [...new Set([...pending, ...resolved].map((r) => r.routine_exercise_id))];
  const { data: rexs } = rexIds.length
    ? await sb.from('routine_exercises').select('id,sets,rep_min,rep_max,target_weight,exercise:exercises(name,muscle_group)').in('id', rexIds)
    : { data: [] };
  type RexInfo = { id: string; sets: number; rep_min: number; rep_max: number; target_weight: number | null; exercise: { name: string; muscle_group: string } };
  const rexMap = new Map(((rexs ?? []) as unknown as RexInfo[]).map((r) => [r.id, r]));

  // Última actividad por alumno
  const today = todayISO();
  const { data: lastLogs } = studs.length
    ? await sb.from('set_logs').select('student_id,performed_on').in('student_id', studs.map((s) => s.id)).gte('performed_on', new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)).order('performed_on', { ascending: false }).limit(3000)
    : { data: [] };
  const lastBy = new Map<string, string>();
  (lastLogs ?? []).forEach((l: { student_id: string; performed_on: string }) => { if (!lastBy.has(l.student_id)) lastBy.set(l.student_id, l.performed_on); });
  const inactive = studs.filter((s) => { const d = lastBy.get(s.id); return !d || daysBetween(d, today) >= 7; });

  // Planes semanales: avisos por alumno.
  const { data: planRs } = studs.length
    ? await sb.from('routines').select('id, student_id, plan_level, plan_start, plan_weeks').in('student_id', studs.map((s) => s.id)).eq('published', true).not('plan_level', 'is', null).not('plan_start', 'is', null)
    : { data: [] };
  type PlanR = { id: string; student_id: string; plan_level: Level; plan_start: string; plan_weeks: number | null };
  const plansR = (planRs ?? []) as PlanR[];
  await Promise.all(plansR.map((r) => syncPlan(r.id).catch(() => null)));
  const pIds = plansR.map((r) => r.id);
  const [{ data: pws }, { data: pcs }] = pIds.length
    ? await Promise.all([sb.from('plan_weeks').select('*').in('routine_id', pIds), sb.from('plan_checkins').select('*').in('routine_id', pIds)])
    : [{ data: [] }, { data: [] }];
  const trainedWeeks = new Set<string>();
  const planAlerts = plansR.map((r) => {
    const st = byId.get(r.student_id);
    const N = r.plan_weeks ?? 12;
    const c = currentWeek(r.plan_start);
    const cks = ((pcs ?? []) as PlanCheckin[]).filter((x) => x.routine_id === r.id);
    const weeksRows = ((pws ?? []) as PlanWeek[]).filter((x) => x.routine_id === r.id);
    const phases = computePhases(r.plan_level, N, r.plan_level !== 'principiante', cks);
    (lastLogs ?? []).forEach((l: { student_id: string; performed_on: string }) => { if (l.student_id === r.student_id && l.performed_on >= r.plan_start) trainedWeeks.add(`${r.id}:${weekOf(r.plan_start, l.performed_on)}`); });
    const out: { tone: 'g' | 'a' | 'r' | 'i'; text: string }[] = [];
    if (c > N) out.push({ tone: 'i', text: 'Terminó el plan: armá el próximo bloque.' });
    else if (c >= 1) {
      const next = Math.min(c + 1, N);
      if (next > c && !weeksRows.find((w) => w.week === next)?.approved_at) out.push({ tone: 'a', text: `Semana ${next} para revisar y aprobar.` });
      if (c > 1 && !trainedWeeks.has(`${r.id}:${c - 1}`)) out.push({ tone: 'r', text: `No entrenó la semana ${c - 1}: repite el peso.` });
      if (phases[c - 1]?.deload) out.push({ tone: 'i', text: `Semana ${c}: descarga.` });
      const ck = cks.find((x) => x.week === c - 1) ?? cks.find((x) => x.week === c);
      if (ck) { const res = checkinResult(ck.answers); out.push({ tone: res.deload ? 'a' : 'g', text: `Chequeo: ${res.yes} “sí” → ${res.deload ? 'descarga' : 'sigue sin descarga'}${res.jointOnly ? ' (molestias articulares)' : ''}.` }); }
      else if (phases[c - 1]?.checkin) out.push({ tone: 'i', text: 'Cierra un bloque: falta su chequeo.' });
    } else out.push({ tone: 'i', text: `Arranca el ${fmtDate(r.plan_start)}.` });
    return { id: r.student_id, name: st?.full_name || st?.email || 'Alumno', week: c, weeks: N, alerts: out };
  });

  const items: InboxItem[] = pending
    .filter((r) => rexMap.has(r.routine_exercise_id))
    .map((r) => {
      const x = rexMap.get(r.routine_exercise_id)!;
      const s = byId.get(r.student_id);
      return {
        id: r.id, studentId: r.student_id, studentName: s?.full_name || s?.email || 'Alumno', exercise: x.exercise.name, group: x.exercise.muscle_group,
        scheme: `${x.sets}×${x.rep_min}–${x.rep_max}`, weightAt: r.weight_at, repsAt: r.reps_at, target: x.target_weight, date: r.triggered_on,
      };
    });

  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <div>
          <p className="type" style={{ margin: 0 }}>{fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="h-hand">Avisos</h1>
        </div>
        <Link className="btn primary" href="/profe/alumnos?nuevo=1">+ Nuevo alumno</Link>
      </div>

      <PushToggle compact />

      {planAlerts.length > 0 && (
        <section className="sheet plain">
          <h2 className="h-hand" style={{ marginTop: 0, marginBottom: 8 }}>Planes semanales</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {planAlerts.map((p) => (
              <li key={p.id} style={{ borderBottom: '1px solid var(--rule)', padding: '8px 0' }}>
                <div className="row between wrap">
                  <Link href={`/profe/alumnos/${p.id}?tab=seguimiento`}><b>{p.name}</b></Link>
                  <span className="type">{p.week >= 1 && p.week <= p.weeks ? `semana ${p.week} de ${p.weeks}` : ''}</span>
                </div>
                {p.alerts.length ? (
                  <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
                    {p.alerts.map((a, i) => <span key={i} className={`plan-alert ${a.tone}`}>{a.text}</span>)}
                  </div>
                ) : <span className="small muted">Todo en orden.</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="stack">
          <h2 className="h-hand">Entrenamientos incompletos</h2>
          <section className="sheet plain">
            <SessionsInbox items={((wsessions ?? []) as WorkoutSession[])
              .filter((w) => w.skipped_sets > 0 || w.done_sets + w.skipped_sets < w.total_sets)
              .map((w): SessionItem => ({ ...w, studentName: byId.get(w.student_id)?.full_name || byId.get(w.student_id)?.email || 'Alumno' }))} />
          </section>
          <h2 className="h-hand">Subidas de carga</h2>
          {items.length ? (
            <ProgressionInbox items={items} />
          ) : (
            <div className="sheet empty">
              <span className="tape" />
              <p className="ink">No hay subidas de carga pendientes.</p>
              <p className="muted small">Cuando un alumno complete todas las series en el tope del rango, te aparece acá para aprobar.</p>
            </div>
          )}
        </section>

        <aside className="stack-lg">
          <section className="sheet plain">
            <h2 className="h-hand" style={{ marginBottom: 8 }}>Nutrición: cierres del día</h2>
            <NutritionInbox items={((checkins ?? []) as DietCheckin[]).map((c): CheckinItem => ({ ...c, studentName: byId.get(c.student_id)?.full_name || byId.get(c.student_id)?.email || 'Alumno' }))} />
          </section>
          <section className="sheet plain">
            <h2 className="h-hand" style={{ marginBottom: 8 }}>Sin entrenar hace +7 días</h2>
            {inactive.length ? (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {inactive.map((s) => (
                  <li key={s.id} className="row between" style={{ borderBottom: '1px solid var(--rule)', minHeight: 44 }}>
                    <Link href={`/profe/alumnos/${s.id}`}>{s.full_name || s.email}</Link>
                    <span className="type">{lastBy.get(s.id) ? `último: ${fmtDate(lastBy.get(s.id)!)}` : 'sin registros'}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Todos tus alumnos entrenaron esta semana. 💪</p>}
          </section>

          <section className="sheet plain">
            <h2 className="h-hand" style={{ marginBottom: 8 }}>Resueltos recientemente</h2>
            {resolved.length ? (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {resolved.map((r) => {
                  const x = rexMap.get(r.routine_exercise_id);
                  const s = byId.get(r.student_id);
                  return (
                    <li key={r.id} style={{ borderBottom: '1px solid var(--rule)', padding: '6px 0' }}>
                      <span className={`tag ${r.status === 'approved' ? 'green' : 'red'}`}>{r.status === 'approved' ? `+${r.increment} kg` : 'mantiene'}</span>{' '}
                      <b>{s?.full_name || s?.email}</b> · {x?.exercise.name}
                      {r.status === 'approved' && <span className="type"> → {r.new_weight} kg</span>}
                      <span className="type muted"> {r.student_seen_at ? '· visto' : '· sin ver'}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">Nada todavía.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
