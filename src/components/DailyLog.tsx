'use client';
import { useMemo, useState } from 'react';
import type { SetLog, WorkoutSession } from '@/lib/types';
import { fmtDate, todayISO } from '@/lib/utils';
import { fmtDuration, setDone } from '@/lib/workout';
import { setText } from './History';

type Log = SetLog & { created_at?: string };
type Ex = { key: string; name: string; sets: Log[]; first: string };
type Entry = {
  date: string;
  title: string;
  sessions: WorkoutSession[];
  exercises: Ex[];
  done: number;
  skipped: number;
  volume: number;
};

const kg = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
const PAGE = 14;

function dayLabel(d: string) {
  const today = todayISO();
  const y = new Date(new Date(today + 'T12:00:00').getTime() - 86400000).toISOString().slice(0, 10);
  const long = fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' });
  const withYear = d.slice(0, 4) !== today.slice(0, 4) ? `${long} ${d.slice(0, 4)}` : long;
  return d === today ? `Hoy · ${withYear}` : d === y ? `Ayer · ${withYear}` : withYear.charAt(0).toUpperCase() + withYear.slice(1);
}

const END: Record<string, { text: string; cls: string }> = {
  completo: { text: 'completo', cls: 'green' },
  manual: { text: 'finalizado antes', cls: 'amber' },
  olvidado: { text: 'sin finalizar', cls: 'red' },
};

/**
 * Registro diario: cada día que entrenó, con lo que hizo en cada ejercicio.
 * `dayTitles` (opcional) completa el nombre del día para series sin sesión registrada.
 */
export default function DailyLog({ logs, sessions, exerciseNames, dayTitles = {} }: {
  logs: Log[];
  sessions: WorkoutSession[];
  exerciseNames: Record<string, string>;
  dayTitles?: Record<string, string>; // routine_exercise_id -> título del día
}) {
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const entries = useMemo<Entry[]>(() => {
    const byDate = new Map<string, Log[]>();
    logs.forEach((l) => byDate.set(l.performed_on, [...(byDate.get(l.performed_on) ?? []), l]));
    const sessByDate = new Map<string, WorkoutSession[]>();
    sessions.forEach((s) => sessByDate.set(s.performed_on, [...(sessByDate.get(s.performed_on) ?? []), s]));
    const dates = new Set([...byDate.keys(), ...[...sessByDate.entries()].filter(([, ss]) => ss.some((s) => s.done_sets > 0 || s.skipped_sets > 0 || !s.ended_at)).map(([d]) => d)]);

    return [...dates].sort((a, b) => b.localeCompare(a)).map((date) => {
      const ls = byDate.get(date) ?? [];
      const groups = new Map<string, Ex>();
      ls.forEach((l) => {
        const key = `${l.routine_exercise_id}:${l.exercise_id}`;
        const g = groups.get(key) ?? { key, name: exerciseNames[l.exercise_id] ?? 'Ejercicio', sets: [], first: l.created_at ?? '' };
        g.sets.push(l);
        if (l.created_at && (!g.first || l.created_at < g.first)) g.first = l.created_at;
        groups.set(key, g);
      });
      const exercises = [...groups.values()]
        .map((g) => ({ ...g, sets: g.sets.sort((a, b) => a.set_number - b.set_number) }))
        .sort((a, b) => a.first.localeCompare(b.first));
      const ss = sessByDate.get(date) ?? [];
      const titles = ss.map((s) => s.day_title).filter(Boolean);
      if (!titles.length) {
        const t = [...new Set(ls.map((l) => dayTitles[l.routine_exercise_id]).filter(Boolean))];
        titles.push(...t);
      }
      return {
        date,
        title: titles.join(' + ') || 'Entrenamiento',
        sessions: ss,
        exercises,
        done: ls.filter(setDone).length,
        skipped: ls.filter((l) => l.skipped).length,
        volume: ls.filter(setDone).reduce((s, l) => s + (l.reps ?? 0) * Number(l.weight ?? 0), 0),
      };
    });
  }, [logs, sessions, exerciseNames, dayTitles]);

  const stats = useMemo(() => {
    const today = new Date(todayISO() + 'T12:00:00');
    const since = (days: number) => new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10);
    const dow = (today.getDay() + 6) % 7; // lunes = 0
    return {
      week: entries.filter((e) => e.date >= since(dow)).length,
      month: entries.filter((e) => e.date > since(30)).length,
      total: entries.length,
    };
  }, [entries]);

  if (!entries.length) return <div className="sheet plain empty">Todavía no hay entrenamientos registrados.</div>;

  return (
    <div className="stack-lg">
      <div className="row wrap" style={{ gap: 18 }}>
        <span className="note-hand"><b className="ink" style={{ fontSize: '1.5rem' }}>{stats.week}</b> esta semana</span>
        <span className="note-hand"><b className="ink" style={{ fontSize: '1.5rem' }}>{stats.month}</b> en los últimos 30 días</span>
        <span className="note-hand"><b className="ink" style={{ fontSize: '1.5rem' }}>{stats.total}</b> en total</span>
      </div>

      {entries.slice(0, shown).map((e, i) => {
        const isOpen = open[e.date] ?? i === 0;
        const durs = e.sessions.filter((s) => s.ended_at).map((s) => new Date(s.ended_at!).getTime() - new Date(s.started_at).getTime()).filter((d) => d > 0 && d < 6 * 3600000);
        const dur = durs.length ? durs.reduce((a, b) => a + b, 0) : null;
        const ends = e.sessions.map((s) => ({ id: s.id, who: e.sessions.length > 1 ? `${s.day_title}: ` : '', ...(s.ended_at ? END[s.end_reason ?? ''] ?? { text: 'finalizado', cls: 'ink' } : { text: 'en curso', cls: 'ink' }) }));
        const pending = e.sessions.flatMap((s) => s.summary?.pending ?? []);
        return (
          <section key={e.date} className="sheet daylog" aria-label={`Entrenamiento del ${dayLabel(e.date)}`}>
            <button className="daylog-head" onClick={() => setOpen({ ...open, [e.date]: !isOpen })} aria-expanded={isOpen}>
              <span style={{ minWidth: 0 }}>
                <span className="type" style={{ display: 'block' }}>{dayLabel(e.date)}</span>
                <span className="h-hand" style={{ fontSize: '1.6rem' }}>{e.title}</span>
              </span>
              <span className="daylog-meta">
                {ends.map((x) => <span key={x.id} className={`tag ${x.cls}`}>{x.who}{x.text}</span>)}
                <span className="type">
                  {e.done} {e.done === 1 ? 'serie' : 'series'}{e.skipped ? ` · ${e.skipped} salteada${e.skipped === 1 ? '' : 's'}` : ''}
                  {dur != null ? ` · ${fmtDuration(dur)}` : ''}
                </span>
                <span aria-hidden="true" className="daylog-caret">{isOpen ? '▴' : '▾'}</span>
              </span>
            </button>

            {isOpen && (
              <div className="stack" style={{ gap: 10, marginTop: 12 }}>
                {e.exercises.map((x) => {
                  const reasons = [...new Set(x.sets.filter((l) => l.skipped && l.skip_reason).map((l) => l.skip_reason))];
                  return (
                    <div key={x.key} className="daylog-ex">
                      <div className="h-hand" style={{ fontSize: '1.3rem' }}>{x.name}</div>
                      <div className="ink" style={{ fontSize: '1.15rem' }}>
                        {x.sets.map((l, k) => (
                          <span key={l.id}>
                            {k > 0 && <span className="muted"> · </span>}
                            {l.skipped ? <span className="muted">salteada</span> : setDone(l) ? setText(l.weight, l.reps) : <span className="muted">sin cargar</span>}
                          </span>
                        ))}
                      </div>
                      {reasons.length > 0 && <div className="type muted">Motivo: {reasons.join(', ')}</div>}
                    </div>
                  );
                })}
                {!e.exercises.length && <p className="muted" style={{ margin: 0 }}>Empezó el entrenamiento pero no cargó series.</p>}
                {pending.length > 0 && (
                  <p className="type muted" style={{ margin: 0 }}>
                    Quedó sin hacer: {pending.map((p) => `${p.exercise} (${p.sets.length} ${p.sets.length === 1 ? 'serie' : 'series'})`).join(', ')}
                  </p>
                )}
                {e.volume > 0 && <p className="type" style={{ margin: 0 }}>Volumen total: {kg(e.volume)} kg</p>}
              </div>
            )}
          </section>
        );
      })}

      {shown < entries.length && (
        <button className="btn" onClick={() => setShown(shown + PAGE)}>Ver días anteriores ({entries.length - shown})</button>
      )}
    </div>
  );
}
