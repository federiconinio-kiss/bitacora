'use client';
import { useState } from 'react';
import { PHASE_HINT, PHASE_LABEL, type Phase, type PhaseLabel } from '@/lib/plan/engine';

/**
 * Tira de semanas del plan, coloreada por fase. `current` marca la semana actual (0 = no arrancó).
 * Con `info` (vista del alumno) cada semana se puede tocar y abajo aparece de qué se trata;
 * por defecto muestra la semana actual. La leyenda dice qué significa cada fase.
 */
export default function PlanStrip({ phases, current = 0, done = [], info }: { phases: Phase[]; current?: number; done?: number[]; info?: { title: string; text: string }[] }) {
  const labels = [...new Set(phases.map((p) => p.label))] as PhaseLabel[];
  const doneSet = new Set(done);
  const [sel, setSel] = useState<number>(current);
  const shown = info && sel >= 1 ? info[sel - 1] : null;
  const cls = (p: Phase) => `plan-wk ph-${p.label} ${current && p.week < current ? 'past' : ''} ${p.week === current ? 'cur' : ''} ${current && p.week > current ? 'fut' : ''} ${doneSet.has(p.week) ? 'done' : ''} ${info && p.week === sel ? 'sel' : ''}`;
  return (
    <div>
      <div className="plan-strip" style={{ gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))` }} role="list" aria-label="Semanas del plan">
        {phases.map((p) => info ? (
          <button key={p.week} type="button" role="listitem" className={cls(p)} onClick={() => setSel(p.week)} aria-pressed={p.week === sel}
            aria-label={`Semana ${p.week}: ${PHASE_LABEL[p.label]}`} aria-current={p.week === current ? 'step' : undefined}>
            {p.week}
          </button>
        ) : (
          <div key={p.week} role="listitem" className={cls(p)} title={`Semana ${p.week}: ${PHASE_LABEL[p.label]}`} aria-current={p.week === current ? 'step' : undefined}>
            {p.week}
          </div>
        ))}
      </div>
      <div className="plan-legend">
        {labels.map((l) => <span key={l}><i className={`ph-${l}`} />{PHASE_LABEL[l]}{info && <span className="muted"> ({PHASE_HINT[l]})</span>}</span>)}
      </div>
      {info && (
        <div className="plan-wk-info" aria-live="polite">
          {shown ? (
            <>
              <p className="type" style={{ margin: 0 }}>
                {sel === current ? 'Esta semana' : `Semana ${sel}`}{sel !== current && current >= 1 && <> · <button type="button" className="linkish" onClick={() => setSel(current)}>volver a esta semana</button></>}
              </p>
              <p className="ink" style={{ fontSize: '1.5rem', margin: 0, lineHeight: 1.15 }}>{shown.title}</p>
              <p style={{ margin: '2px 0 0' }}>{shown.text}</p>
            </>
          ) : <p className="small muted" style={{ margin: 0 }}>Tocá una semana para ver de qué se trata.</p>}
          {shown && <p className="small muted" style={{ margin: '4px 0 0' }}>Tocá cualquier semana para ver de qué se trata.</p>}
        </div>
      )}
    </div>
  );
}
