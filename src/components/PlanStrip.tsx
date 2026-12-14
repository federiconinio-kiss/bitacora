import { PHASE_LABEL, type Phase, type PhaseLabel } from '@/lib/plan/engine';

/** Tira de semanas del plan, coloreada por fase. `current` marca la semana actual (0 = no arrancó). */
export default function PlanStrip({ phases, current = 0, done = [] }: { phases: Phase[]; current?: number; done?: number[] }) {
  const labels = [...new Set(phases.map((p) => p.label))] as PhaseLabel[];
  const doneSet = new Set(done);
  return (
    <div>
      <div className="plan-strip" style={{ gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))` }} role="list" aria-label="Semanas del plan">
        {phases.map((p) => (
          <div key={p.week} role="listitem"
            className={`plan-wk ph-${p.label} ${current && p.week < current ? 'past' : ''} ${p.week === current ? 'cur' : ''} ${current && p.week > current ? 'fut' : ''} ${doneSet.has(p.week) ? 'done' : ''}`}
            title={`Semana ${p.week}: ${PHASE_LABEL[p.label]}`} aria-current={p.week === current ? 'step' : undefined}>
            {p.week}
          </div>
        ))}
      </div>
      <div className="plan-legend">
        {labels.map((l) => <span key={l}><i className={`ph-${l}`} />{PHASE_LABEL[l]}</span>)}
      </div>
    </div>
  );
}
