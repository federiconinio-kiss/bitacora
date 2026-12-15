'use client';
import { useMemo, useState } from 'react';
import type { FullRoutine, Measurement, SetLog, WorkoutSession } from '@/lib/types';
import DailyLog from './DailyLog';
import { MeasurementsHistory, TrainingHistory, type NextTarget } from './History';

export default function HistoryTabs({ routine, logs, measurements, sessions, exerciseNames, next, light }: { routine: FullRoutine | null; logs: SetLog[]; measurements: Measurement[]; sessions: WorkoutSession[]; exerciseNames: Record<string, string>; next?: Record<string, NextTarget>; light?: Record<string, Record<string, string>> }) {
  const [tab, setTab] = useState<'dia' | 'ent' | 'med'>('dia');
  const dayTitles = useMemo(() => Object.fromEntries((routine?.days ?? []).flatMap((d) => d.exercises.map((e) => [e.id, d.title]))), [routine]);
  return (
    <div className="stack-lg">
      <div className="chips" role="tablist">
        <button role="tab" aria-selected={tab === 'dia'} className={`chip ${tab === 'dia' ? 'on' : ''}`} onClick={() => setTab('dia')}>Por día</button>
        <button role="tab" aria-selected={tab === 'ent'} className={`chip ${tab === 'ent' ? 'on' : ''}`} onClick={() => setTab('ent')}>Entrenamiento (semanal)</button>
        <button role="tab" aria-selected={tab === 'med'} className={`chip ${tab === 'med' ? 'on' : ''}`} onClick={() => setTab('med')}>Medidas (cada 2 semanas)</button>
      </div>
      {tab === 'dia' ? (
        <DailyLog logs={logs} sessions={sessions} exerciseNames={exerciseNames} dayTitles={dayTitles} />
      ) : tab === 'ent' ? (
        routine ? <TrainingHistory routine={routine} logs={logs} next={next} light={light} simple /> : <div className="sheet plain empty">Sin rutina publicada.</div>
      ) : (
        <MeasurementsHistory items={measurements} />
      )}
    </div>
  );
}
