/**
 * PDFs de rutinas e historiales (se arman en el navegador; este módulo se importa con import()).
 * Helvetica estándar: sólo caracteres de Windows-1252 (nada de flechas ni tildes de verificación).
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FullRoutine, Measurement, SetLog, WeekTarget, WorkoutSession } from './types';
import { LEVEL_LABEL, PHASE_LABEL, computePhases, fmtW, modelOf, simulate, type Level, type Target } from './plan/engine';
import { KIND_SHORT } from './plan/view';
import { exLabels, supersets } from './superset';

type PDay = FullRoutine['days'][number];
const labels = (d: PDay) => exLabels(d.exercises);
/** "Superserie A (con X)" debajo del nombre para que se entienda en papel. */
const ssNote = (d: PDay, e: PDay['exercises'][number]) => {
  const g = supersets(d.exercises).get(e.id);
  if (!g) return '';
  return `\nSuperserie ${g.letter}: ${g.last ? 'pausa al terminar la vuelta' : `sin pausa, sigue con ${g.members[g.index + 1].exercise.name}`}`;
};

const INK: [number, number, number] = [31, 61, 122];
const GRAY: [number, number, number] = [110, 106, 98];
const M = 14; // margen (mm)

const longDate = (iso: string) => {
  const s = new Date(iso + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const shortDate = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
/** Reemplaza lo que Helvetica no puede dibujar. */
const clean = (s: string | null | undefined) => (s ?? '')
  .replace(/[→⇒]/g, '->').replace(/[✓✔]/g, 'ok').replace(/[★☆]/g, '*').replace(/[‐-―]/g, (c) => (c === '—' || c === '–' ? c : '-'))
  // eslint-disable-next-line no-control-regex
  .replace(/[^\x00-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '');

function header(doc: jsPDF, title: string, sub: string) {
  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(...INK).text(clean(title), M, 18);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...GRAY).text(clean(sub), M, 24);
  doc.setDrawColor(...INK).setLineWidth(0.4).line(M, 27, doc.internal.pageSize.getWidth() - M, 27);
  return 33;
}

function footer(doc: jsPDF, brand: string) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...GRAY);
    doc.text(clean(brand), M, h - 8);
    doc.text(`Página ${i} de ${n}`, w - M, h - 8, { align: 'right' });
  }
}

const lastY = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

function paragraph(doc: jsPDF, y: number, label: string, text: string) {
  if (!text.trim()) return y;
  const w = doc.internal.pageSize.getWidth() - 2 * M;
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...INK).text(clean(label), M, y);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(30, 30, 30);
  const lines = doc.splitTextToSize(clean(text), w);
  doc.text(lines, M, y + 5);
  return y + 5 + lines.length * 4.6 + 3;
}

function ensureSpace(doc: jsPDF, y: number, need: number) {
  if (y + need > doc.internal.pageSize.getHeight() - 18) { doc.addPage(); return 18; }
  return y;
}

const fileName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

const tableStyle = {
  theme: 'grid' as const,
  styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.8, textColor: [30, 30, 30] as [number, number, number], lineColor: [200, 196, 186] as [number, number, number] },
  headStyles: { fillColor: INK, textColor: [255, 255, 255] as [number, number, number], fontStyle: 'bold' as const },
  margin: { left: M, right: M },
};

// ------------------------------ Rutina ------------------------------
export interface RoutinePdfInput {
  routine: FullRoutine;
  studentName: string;
  /** Objetivos guardados del plan semanal (si tiene). Lo que falta se proyecta suponiendo que completa. */
  planTargets?: WeekTarget[];
  checkins?: { week: number; answers: boolean[] }[];
}

export function routinePdf({ routine: r, studentName, planTargets = [], checkins = [] }: RoutinePdfInput) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = header(doc, r.name, `${studentName} · desde el ${shortDate(r.start_date)}${r.published ? '' : ' · borrador'}`);
  y = paragraph(doc, y, 'Objetivo', r.goal);
  y = paragraph(doc, y, 'Indicaciones generales', r.notes);
  const level = (r.plan_level ?? null) as Level | null;

  for (const d of r.days) {
    y = ensureSpace(doc, y, 30);
    const dow = d.day_of_week ? ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][d.day_of_week - 1] : 'Día libre';
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...INK).text(clean(`${d.title}`), M, y);
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GRAY).text(clean(dow), doc.internal.pageSize.getWidth() - M, y, { align: 'right' });
    autoTable(doc, {
      ...tableStyle,
      startY: y + 2,
      head: [['#', 'Ejercicio', 'Series × reps', level ? 'Carga sem. 1' : 'Carga', 'Pausa', 'Indicaciones / reemplazos']],
      body: d.exercises.map((e) => [
        labels(d).get(e.id) ?? '',
        clean(`${e.exercise.name}\n${e.exercise.muscle_group} · ${e.exercise.equipment}${ssNote(d, e)}`),
        `${e.sets} × ${e.rep_min}${e.rep_max !== e.rep_min ? `–${e.rep_max}` : ''}`,
        e.target_weight == null ? 'a elegir' : `${fmtW(e.target_weight)} kg`,
        supersets(d.exercises).get(e.id)?.last === false ? 'sin pausa' : e.rest_seconds ? `${e.rest_seconds >= 60 ? `${+(e.rest_seconds / 60).toFixed(1)} min` : `${e.rest_seconds} s`}` : '—',
        clean([e.notes, e.alternatives.length ? `Si está ocupado: ${e.alternatives.map((a) => a.name).join(', ')}` : '', level ? `Progresa: ${modelOf(level, e) === 'manual' ? 'manual' : modelOf(level, e)}` : ''].filter(Boolean).join('\n')),
      ]),
      columnStyles: { 0: { cellWidth: 9, halign: 'center' }, 1: { cellWidth: 52 }, 2: { cellWidth: 24 }, 3: { cellWidth: 22 }, 4: { cellWidth: 16 } },
    });
    y = lastY(doc) + 9;
  }

  // Plan de N semanas: una tabla por día, en hoja apaisada.
  if (level) {
    const N = r.plan_weeks ?? 12;
    const phases = computePhases(level, N, level !== 'principiante', checkins);
    doc.addPage('a4', 'landscape');
    let py = header(doc, `Plan de ${N} semanas · ${LEVEL_LABEL[level]}`, `${r.name} · ${studentName}${r.plan_start ? ` · semana 1: ${shortDate(r.plan_start)}` : ''}`);
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GRAY)
      .text('Estimación: supone que completás cada semana (en doble progresión, 1 rep más por serie por semana). Si no llegás, se repite el peso o se descarga. D = descarga.', M, py);
    py += 4;
    for (const d of r.days) {
      const rows = d.exercises.map((e) => {
        const fixed: Record<number, Target> = {};
        planTargets.filter((t) => t.routine_exercise_id === e.id).forEach((t) => {
          fixed[t.week] = { weight: t.weight == null ? null : Number(t.weight), reps: t.reps, reps_max: t.reps_max, sets: t.sets, kind: t.kind, note: t.note };
        });
        const ts = simulate({ level, cfg: e, phases, upto: N, fixed, assume: 'realistic', peers: r.days.flatMap((x) => x.exercises), goal: r.plan_goal ?? 'hipertrofia' });
        if (!ts) return [clean(e.exercise.name), { content: 'Manual: lo ajusta el profe', colSpan: N }];
        return [clean(e.exercise.name), ...ts.map((t) => `${t.weight == null ? '?' : fmtW(t.weight)}\n${t.kind === 'amrap' ? 'máx' : t.kind === 'max' ? '1RM' : t.proj != null ? `${t.sets}×${t.proj}` : `${t.sets}×${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}`}\n${KIND_SHORT[t.kind]}`)];
      });
      if (!rows.length) continue;
      autoTable(doc, {
        ...tableStyle,
        startY: py + 2,
        styles: { ...tableStyle.styles, fontSize: 7.5, cellPadding: 1.2, halign: 'center' },
        head: [[clean(d.title), ...phases.map((p) => `S${p.week}${p.deload ? ' D' : ''}`)]],
        body: rows,
        columnStyles: { 0: { cellWidth: 44, halign: 'left' } },
      });
      py = lastY(doc) + 6;
    }
    const legend = [...new Set(phases.map((p) => PHASE_LABEL[p.label]))].join(' · ');
    doc.setFontSize(8).setTextColor(...GRAY).text(clean(`Fases: ${legend}`), M, Math.min(py + 2, doc.internal.pageSize.getHeight() - 14));
  }

  footer(doc, `Entrená con Fede · ${shortDate(new Date().toISOString().slice(0, 10))}`);
  doc.save(`rutina-${fileName(studentName)}-${fileName(r.name)}.pdf`);
}

// ------------------------------ Historial ------------------------------
export interface HistoryPdfInput {
  studentName: string;
  logs: SetLog[];
  sessions: WorkoutSession[];
  exerciseNames: Record<string, string>;
  /** routine_exercise_id → título del día */
  dayTitles: Record<string, string>;
  measurements: Measurement[];
  from?: string | null;
  to?: string | null;
}

export function historyPdf({ studentName, logs, sessions, exerciseNames, dayTitles, measurements, from = null, to = null }: HistoryPdfInput) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);
  const L = logs.filter((l) => inRange(l.performed_on));
  const dates = [...new Set(L.map((l) => l.performed_on))].sort().reverse();
  const range = dates.length ? `${shortDate(dates[dates.length - 1])} al ${shortDate(dates[0])}` : 'sin entrenamientos';
  let y = header(doc, `Historial de ${studentName}`, `${dates.length} día${dates.length === 1 ? '' : 's'} entrenado${dates.length === 1 ? '' : 's'} · ${range}`);

  if (!dates.length) {
    doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(30, 30, 30).text('Todavía no hay entrenamientos registrados.', M, y + 4);
    y += 12;
  }

  for (const date of dates) {
    const dayLogs = L.filter((l) => l.performed_on === date);
    const ses = sessions.filter((s) => s.performed_on === date);
    const titles = [...new Set([...ses.map((s) => s.day_title), ...dayLogs.map((l) => dayTitles[l.routine_exercise_id]).filter(Boolean)])].filter(Boolean);
    const done = dayLogs.filter((l) => !l.skipped && l.reps != null);
    const volume = done.reduce((a, l) => a + Number(l.weight ?? 0) * (l.reps ?? 0), 0);
    // Sólo sesiones cerradas con una duración creíble (las olvidadas quedan abiertas por horas).
    const dur = ses.filter((s) => s.ended_at && s.end_reason !== 'olvidado').map((s) => new Date(s.ended_at!).getTime() - new Date(s.started_at).getTime())
      .filter((ms) => ms > 0 && ms < 5 * 3600000).reduce((a, ms) => a + ms, 0);

    y = ensureSpace(doc, y, 28);
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...INK).text(clean(longDate(date)), M, y);
    const meta = [titles.join(' + '), `${done.length} series`, volume ? `${Math.round(volume).toLocaleString('es-AR')} kg de volumen` : '', dur > 60000 ? `${Math.round(dur / 60000)} min` : ''].filter(Boolean).join(' · ');
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GRAY).text(clean(meta), M, y + 5);

    // Ejercicios en el orden en que los hizo.
    const order: string[] = [];
    const sorted = [...dayLogs].sort((a, b) => ((a as SetLog & { created_at?: string }).created_at ?? '').localeCompare((b as SetLog & { created_at?: string }).created_at ?? '') || a.set_number - b.set_number);
    for (const l of sorted) { const k = `${l.routine_exercise_id}:${l.exercise_id}`; if (!order.includes(k)) order.push(k); }
    autoTable(doc, {
      ...tableStyle,
      startY: y + 8,
      head: [['Ejercicio', 'Series (kg × reps)']],
      body: order.map((k) => {
        const [rexId, exId] = k.split(':');
        const sets = dayLogs.filter((l) => l.routine_exercise_id === rexId && l.exercise_id === exId).sort((a, b) => a.set_number - b.set_number);
        return [
          clean(exerciseNames[exId] ?? 'Ejercicio'),
          clean(sets.map((s) => (s.skipped ? `${s.set_number}) salteada${s.skip_reason ? ` (${s.skip_reason})` : ''}` : `${s.set_number}) ${s.weight == null ? '—' : fmtW(s.weight)} × ${s.reps ?? '—'}`)).join('   ')),
        ];
      }),
      columnStyles: { 0: { cellWidth: 62 } },
    });
    y = lastY(doc) + 8;
  }

  const meas = measurements.filter((m) => inRange(m.measured_on));
  if (meas.length) {
    y = ensureSpace(doc, y, 40);
    doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(...INK).text('Medidas', M, y);
    const v = (n: number | null) => (n == null ? '—' : fmtW(n));
    autoTable(doc, {
      ...tableStyle,
      startY: y + 3,
      head: [['Fecha', 'Peso (kg)', 'Cintura', 'Pecho', 'Cadera', 'Brazo', 'Muslo', '% grasa', 'Notas']],
      body: [...meas].sort((a, b) => b.measured_on.localeCompare(a.measured_on)).map((m) => [
        shortDate(m.measured_on), v(m.weight), v(m.waist), v(m.chest), v(m.hips), v(m.arm), v(m.thigh), v(m.body_fat), clean(m.notes),
      ]),
      styles: { ...tableStyle.styles, halign: 'center' },
      columnStyles: { 0: { halign: 'left', cellWidth: 24 }, 8: { halign: 'left' } },
    });
  }

  footer(doc, `Entrená con Fede · ${shortDate(new Date().toISOString().slice(0, 10))}`);
  doc.save(`historial-${fileName(studentName)}.pdf`);
}
