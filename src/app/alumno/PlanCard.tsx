import type { PlanView } from '@/lib/plan/load';
import { checkinResult, weekGoal, weekMonday } from '@/lib/plan/engine';
import { fmtDate } from '@/lib/utils';
import PlanStrip from '@/components/PlanStrip';
import PlanLogic from '@/components/PlanLogic';

/** Tarjeta "Mi plan" del inicio del alumno: en qué semana está y qué se busca. */
export default function PlanCard({ plan, doneWeeks }: { plan: PlanView; doneWeeks: number[] }) {
  const { current: c, weeks, phases, level } = plan;
  const ph = c >= 1 && c <= weeks ? phases[c - 1] : undefined;
  const goal = weekGoal(level, ph, weeks, plan.goal);
  const last = plan.checkins.find((x) => x.week === c - 1);
  const lastRes = last ? checkinResult(last.answers) : null;
  return (
    <section className="sheet stack" aria-labelledby="mp-h">
      <div className="row between wrap">
        <h2 id="mp-h" className="h-hand" style={{ margin: 0 }}>Mi plan</h2>
        <span className="type">
          {c < 1 ? `Arranca el ${fmtDate(plan.start, { weekday: 'long', day: 'numeric', month: 'short' })}` : c > weeks ? 'Terminado' : `Semana ${c} de ${weeks}`}
        </span>
      </div>
      <PlanStrip phases={phases} current={c >= 1 && c <= weeks ? c : 0} done={doneWeeks} />
      {c >= 1 && (
        <div>
          <p className="ink" style={{ fontSize: '1.5rem', margin: 0, lineHeight: 1.15 }}>{goal.title}</p>
          <p style={{ margin: '2px 0 0' }}>{goal.text}</p>
        </div>
      )}
      {ph?.deload && lastRes && (
        <p className="notice small" style={{ margin: 0 }}>Respondiste {lastRes.yes} “sí” en el chequeo: esta semana descansás para volver con todo.</p>
      )}
      {lastRes?.jointOnly && <p className="notice amber small" style={{ margin: 0 }}>Marcaste molestias en articulaciones: contale a tu profe para cambiar algún ejercicio.</p>}
      <PlanLogic level={level} goal={plan.goal} who="alumno" />
      {c >= 1 && c < weeks && <p className="type muted" style={{ margin: 0 }}>Semana que viene: desde el {fmtDate(weekMonday(plan.start, c + 1))}. Tu profe la revisa con lo que anotes.</p>}
    </section>
  );
}
