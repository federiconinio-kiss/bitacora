import type { PlanView } from '@/lib/plan/load';
import { checkinResult, weekGoal, weekMonday } from '@/lib/plan/engine';
import { fmtDate } from '@/lib/utils';
import PlanStrip from '@/components/PlanStrip';
import PlanLogic from '@/components/PlanLogic';
import type { FullRoutine } from '@/lib/types';
import { daysBetween, todayISO } from '@/lib/utils';
import WeekChanges from './WeekChanges';

/** Tarjeta "Mi plan" del inicio del alumno: en qué semana está y qué se busca. */
export default function PlanCard({ plan, doneWeeks, routine }: { plan: PlanView; doneWeeks: number[]; routine: FullRoutine }) {
  const { current: c, weeks, phases, level } = plan;
  const ph = c >= 1 && c <= weeks ? phases[c - 1] : undefined;
  const goal = weekGoal(level, ph, weeks, plan.goal);
  const last = plan.checkins.find((x) => x.week === c - 1);
  const lastRes = last ? checkinResult(last.answers) : null;
  // Cierre de la semana pasada: sólo al arrancar la semana (primeros 3 días o hasta que entrene), para no cargar la tarjeta.
  const showClose = c >= 2 && c <= weeks && (daysBetween(weekMonday(plan.start, c), todayISO()) < 3 || !doneWeeks.includes(c));
  return (
    <section className="sheet stack" aria-labelledby="mp-h">
      <div className="row between wrap">
        <h2 id="mp-h" className="h-hand" style={{ margin: 0 }}>Mi plan</h2>
        <span className="type">
          {c < 1 ? `Arranca el ${fmtDate(plan.start, { weekday: 'long', day: 'numeric', month: 'short' })}` : c > weeks ? 'Terminado' : `Semana ${c} de ${weeks}`}
        </span>
      </div>
      <PlanStrip phases={phases} current={c >= 1 && c <= weeks ? c : 0} done={doneWeeks} info={phases.map((p) => weekGoal(level, p, weeks, plan.goal))} />
      {c > weeks && <div><p className="ink" style={{ fontSize: '1.5rem', margin: 0, lineHeight: 1.15 }}>{goal.title}</p><p style={{ margin: '2px 0 0' }}>{goal.text}</p></div>}
      {showClose && <WeekChanges plan={plan} routine={routine} />}
      {ph?.deload && lastRes && (
        <p className="notice small" style={{ margin: 0 }}>Respondiste {lastRes.yes} “sí” en el chequeo: esta semana descansás para volver con todo.</p>
      )}
      {lastRes?.jointOnly && <p className="notice amber small" style={{ margin: 0 }}>Marcaste molestias en articulaciones: contale a tu profe para cambiar algún ejercicio.</p>}
      <PlanLogic level={level} goal={plan.goal} who="alumno" />
      {c >= 1 && c < weeks && <p className="type muted" style={{ margin: 0 }}>Semana que viene: desde el {fmtDate(weekMonday(plan.start, c + 1))}. Tu profe la revisa con lo que anotes.</p>}
    </section>
  );
}
