'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CHECKIN_QUESTIONS } from '@/lib/plan/engine';
import { submitCheckin } from '@/app/plan-actions';

/** Chequeo de fin de ola: 5 preguntas de sí / no. Con 2 o más "sí", la semana que viene es de descarga. */
export default function CheckinForm({ routineId, week }: { routineId: string; week: number }) {
  const router = useRouter();
  const [ans, setAns] = useState<(boolean | null)[]>(CHECKIN_QUESTIONS.map(() => null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ready = ans.every((a) => a != null);

  async function send() {
    setBusy(true); setErr(null);
    const r = await submitCheckin(routineId, week, ans as boolean[]);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    router.refresh();
  }

  return (
    <section className="sheet stack" aria-labelledby="ck-h">
      <span className="tape" />
      <div>
        <h2 id="ck-h" className="h-hand" style={{ margin: 0 }}>Cerraste un bloque: chequeo de 1 minuto</h2>
        <p className="muted" style={{ margin: '4px 0 0' }}>Respondelo después de tu último entrenamiento de la semana. Decide si la que viene es de descarga.</p>
      </div>
      <ol className="checkin" style={{ margin: 0, paddingLeft: 22 }}>
        {CHECKIN_QUESTIONS.map((q, i) => (
          <li key={q}>
            <span>{q}</span>
            <span className="row" style={{ gap: 6 }} role="group" aria-label={q}>
              {[true, false].map((v) => (
                <button key={String(v)} type="button" className={`chip ${ans[i] === v ? 'on' : ''}`} aria-pressed={ans[i] === v}
                  onClick={() => setAns((a) => a.map((x, j) => (j === i ? v : x)))}>{v ? 'Sí' : 'No'}</button>
              ))}
            </span>
          </li>
        ))}
      </ol>
      {err && <p className="notice red" role="alert">{err}</p>}
      <div><button className="btn primary" disabled={!ready || busy} onClick={send}>{busy ? 'Enviando…' : 'Enviar respuestas'}</button></div>
    </section>
  );
}
