'use client';
import type { FullRoutine } from '@/lib/types';
import { DAYS, fmtDate } from '@/lib/utils';
import { exLabels, supersets } from '@/lib/superset';
import { LEVEL_LABEL, modelOf, type Level } from '@/lib/plan/engine';

const MODEL_LABEL: Record<string, string> = { lineal: 'lineal', ola: 'olas', doble: 'doble progresión', bloque: 'por bloques', manual: 'manual' };
const fmtRest = (s: number | null) => (s == null ? '—' : s >= 60 ? `${+(s / 60).toFixed(1)}′` : `${s}″`);
const kg = (w: number | null) => (w == null ? 'a elegir' : `${String(Number(w)).replace('.', ',')} kg`);

/** La rutina como la ve el alumno, sin editar: días, ejercicios, superseries, cargas, pausas, notas y reemplazos. */
export default function RoutineView({ routine: r }: { routine: FullRoutine }) {
  const level = r.plan_level as Level | null;
  return (
    <div className="stack rv">
      <p className="type" style={{ margin: 0 }}>
        Desde {fmtDate(r.start_date, { day: 'numeric', month: 'short', year: 'numeric' })} · {r.days.length} días
        {level && ` · plan de ${r.plan_weeks ?? 12} semanas, ${LEVEL_LABEL[level].toLowerCase()}, ${r.plan_goal ?? 'hipertrofia'}`}
      </p>
      {r.goal && <p className="ink" style={{ margin: 0, fontSize: '1.3rem' }}>🎯 {r.goal}</p>}
      {r.notes && (
        <details className="rv-notes">
          <summary className="small"><b>Indicaciones generales</b> · ver</summary>
          <p className="small" style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{r.notes}</p>
        </details>
      )}
      {r.days.map((d) => {
        const groups = supersets(d.exercises);
        const labels = exLabels(d.exercises);
        return (
          <section key={d.id} className="rv-day">
            <div className="row between wrap">
              <h3 className="h-hand" style={{ margin: 0 }}>{d.title}</h3>
              <span className="type">{d.day_of_week ? DAYS[d.day_of_week - 1] : 'día libre'}</span>
            </div>
            {!d.exercises.length && <p className="muted small">Sin ejercicios.</p>}
            {d.exercises.map((e) => {
              const g = groups.get(e.id);
              return (
                <div key={e.id} className={`rv-ex ${g ? 'rv-ss' : ''} ${g?.first ? 'rv-ss-first' : ''}`}>
                  {g?.first && <div className="type rv-ss-tag">Superserie {g.letter} · alternados, pausa al cerrar la vuelta</div>}
                  <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
                    <span className="ex-num" style={{ fontSize: '1.3rem' }}>{labels.get(e.id)}</span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <b>{e.exercise.name}</b>
                      <div className="small">
                        <b>{e.sets} × {e.rep_min}{e.rep_max !== e.rep_min ? `–${e.rep_max}` : ''}</b>
                        {' · '}{level ? 'carga sem. 1 ' : 'carga '}<b>{kg(e.target_weight)}</b>{e.target_source === 'student' && e.target_weight != null ? ' (del alumno)' : ''}
                        {' · pausa '}<b>{g && !g.last ? 'sin pausa' : fmtRest(e.rest_seconds)}</b>
                        {level && <> · progresa: {MODEL_LABEL[modelOf(level, e)] ?? modelOf(level, e)}</>}
                      </div>
                      {e.notes && <div className="small note-hand" style={{ fontSize: '1.15rem' }}>{e.notes}</div>}
                      {e.alternatives.length > 0 && <div className="small muted">Si está ocupado: {e.alternatives.map((a) => a.name).join(', ')}</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
