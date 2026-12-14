import type { PlanView } from '@/lib/plan/load';
import { checkinResult, weekGoal, weekMonday, PHASE_LABEL } from '@/lib/plan/engine';
import type { ReactNode } from 'react';
import { fmtDate } from '@/lib/utils';
import PlanStrip from '@/components/PlanStrip';
import PlanLogic from '@/components/PlanLogic';
import type { FullRoutine } from '@/lib/types';
import { daysBetween, todayISO } from '@/lib/utils';
import WeekChanges from './WeekChanges';

/**
 * Resumen "Mi plan" arriba del inicio del alumno: en qué semana está, qué se busca y su objetivo, en pocas líneas.
 * Al tocarlo se despliega el detalle (semanas tocables, lógica del plan y objetivo completo con PDF).
 * El cierre de la semana aparece como un aviso aparte, sólo al arrancar la semana.
 */
export default function PlanCard({ plan, doneWeeks, routine, objective, children }: { plan: PlanView; doneWeeks: number[]; routine: FullRoutine; objective: string | null; children?: ReactNode }) {
  const { current: c, weeks, phases, level } = plan;
  const ph = c >= 1 && c <= weeks ? phases[c - 1] : undefined;
  const goal = weekGoal(level, ph, weeks, plan.goal);
  const last = plan.checkins.find((x) => x.week === c - 1);
  const lastRes = last ? checkinResult(last.answers) : null;
  // Cierre de la semana pasada: sólo al arrancar la semana (primeros 3 días o hasta que entrene), para no cargar la tarjeta.
  const showClose = c >= 2 && c <= weeks && (daysBetween(weekMonday(plan.start, c), todayISO()) < 3 || !doneWeeks.includes(c));
  const status = c < 1 ? `Arranca el ${fmtDate(plan.start, { weekday: 'long', day: 'numeric', month: 'short' })}` : c > weeks ? 'Plan terminado' : `Semana ${c} de ${weeks}${ph ? ` · ${PHASE_LABEL[ph.label]}` : ''}`;
  return (
    <section className="sheet plan-sum" aria-label="Mi plan y objetivo">
      <details className="plan-sum-d">
        <summary>
          <span className="row between wrap" style={{ gap: 6 }}>
            <span className="type">{status}</span>
            {doneWeeks.length > 0 && c >= 1 && <span className="type muted">{Math.min(doneWeeks.length, weeks)} entrenadas</span>}
          </span>
          {c >= 1 && <span className="ink plan-sum-goal">{goal.title}</span>}
          <span className="plan-mini" aria-hidden>
            {phases.map((p) => <i key={p.week} className={`ph-${p.label} ${c >= 1 && p.week < c ? 'past' : ''} ${p.week === c ? 'cur' : ''} ${p.week > c ? 'fut' : ''}`} />)}
          </span>
          {objective && <span className="plan-sum-obj">🎯 <b>Objetivo:</b> {objective}</span>}
          <span className="plan-sum-more"><span className="linkish when-closed">Ver plan y objetivo ▾</span><span className="linkish when-open">Cerrar ▴</span></span>
        </summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <h2 className="h-hand" style={{ margin: 0 }}>Mi plan</h2>
          <PlanStrip phases={phases} current={c >= 1 && c <= weeks ? c : 0} done={doneWeeks} info={phases.map((p) => weekGoal(level, p, weeks, plan.goal))} />
          {c > weeks && <div><p className="ink" style={{ fontSize: '1.5rem', margin: 0, lineHeight: 1.15 }}>{goal.title}</p><p style={{ margin: '2px 0 0' }}>{goal.text}</p></div>}
          <PlanLogic level={level} goal={plan.goal} who="alumno" />
          {c >= 1 && c < weeks && <p className="type muted" style={{ margin: 0 }}>Semana que viene: desde el {fmtDate(weekMonday(plan.start, c + 1))}. Tu profe la revisa con lo que anotes.</p>}
          {children}
        </div>
      </details>
      {ph?.deload && lastRes && (
        <p className="notice small" style={{ margin: '10px 0 0' }}>Respondiste {lastRes.yes} “sí” en el chequeo: esta semana descansás para volver con todo.</p>
      )}
      {lastRes?.jointOnly && <p className="notice amber small" style={{ margin: '10px 0 0' }}>Marcaste molestias en articulaciones: contale a tu profe para cambiar algún ejercicio.</p>}
      {showClose && <WeekChanges plan={plan} routine={routine} fold />}
    </section>
  );
}
