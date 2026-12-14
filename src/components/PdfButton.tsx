'use client';
import { useState } from 'react';
import type { HistoryPdfInput, RoutinePdfInput } from '@/lib/pdf';

type Props =
  | { kind: 'routine'; data: RoutinePdfInput; label?: string; className?: string }
  | { kind: 'history'; data: HistoryPdfInput; label?: string; className?: string };

/** Descarga un PDF armado en el navegador (la librería se carga recién al tocar). */
export default function PdfButton(p: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  async function go() {
    setBusy(true); setErr(false);
    try {
      const m = await import('@/lib/pdf');
      if (p.kind === 'routine') m.routinePdf(p.data); else m.historyPdf(p.data);
    } catch (e) {
      console.error(e);
      setErr(true);
    } finally { setBusy(false); }
  }
  return (
    <button type="button" className={p.className ?? 'btn sm'} onClick={go} disabled={busy} title={err ? 'No se pudo generar el PDF. Probá de nuevo.' : undefined}>
      {busy ? 'Armando PDF…' : err ? 'Reintentar PDF' : (p.label ?? 'Descargar PDF')}
    </button>
  );
}
