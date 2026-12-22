/**
 * Motor del plan de 12 semanas (guía de Fede). Puro: lo usan el servidor (para guardar el
 * objetivo de cada semana) y el navegador (proyección al armar la rutina y la decisión al instante).
 *
 * Modelos:
 *  - lineal  (principiante, todos los ejercicios): si completa todo sube el salto; si no, repite; 2 semanas sin llegar → −10 %.
 *  - ola     (compuestos):   3 semanas con reps máx → medio → mín y más peso; la 4.ª la decide el chequeo.
 *  - doble   (aislamiento):  mismo peso sumando reps hasta el techo del rango; ahí sube y vuelve al mínimo.
 *  - bloque  (básicos de un avanzado): 6 semanas de acumulación, 4 de intensificación, 1 para afinar y 1 de marcas.
 *             Cada básico va 3 veces por semana (hipertrofia, técnica con singles y fuerza) y cada día progresa distinto.
 *  - manual: lo maneja el profe como antes (sin objetivos semanales).
 */

export type Level = 'principiante' | 'intermedio' | 'avanzado';
export type Goal = 'hipertrofia' | 'fuerza';
export const GOAL_LABEL: Record<Goal, string> = { hipertrofia: 'Hipertrofia / estética', fuerza: 'Fuerza' };
export type Model = 'lineal' | 'ola' | 'doble' | 'bloque' | 'manual';
export type ExKind = 'compuesto' | 'aislamiento' | 'otro';
/** keep = repite porque no llegó; hold = el plan mantiene el peso a propósito (no es un fallo). */
export type TargetKind = 'start' | 'up' | 'keep' | 'hold' | 'reps' | 'repeat' | 'adjust' | 'deload' | 'taper' | 'amrap' | 'max';

export interface Target {
  weight: number | null;
  reps: number;
  reps_max: number | null;
  sets: number;
  kind: TargetKind;
  note: string;
  /** Sólo en proyecciones de doble progresión: reps por serie que se supone que hace esa semana. */
  proj?: number;
}

export interface ExInfo { name: string; muscle_group: string; equipment: string; kind?: ExKind | null }
export interface RexCfg {
  sets: number;
  rep_min: number;
  rep_max: number;
  target_weight: number | null;
  progression?: Model | null;
  increment?: number | null;
  exercise: ExInfo;
}
export interface LogLite { set_number: number; reps: number | null; weight: number | null; skipped?: boolean }

export type Status = 'hit' | 'fail' | 'missed';
/** total = reps hechas con el peso pautado (o más); light = series hechas con menos peso (no suman). */
export interface Outcome {
  status: Status; weight: number | null; total: number; reps: number[]; light?: number; bySet?: Record<number, number>;
  /** Lineal y ola: si cumplió y al menos 2 series salieron con más peso que el pautado, el más alto de esos pesos (sigue desde ahí). */
  eff?: number | null;
  /** Una serie suelta con todavía más peso (no alcanza para mover la base, pero conviene que el profe la mire). */
  top?: number | null;
  /** Doble: con el peso pautado no llegó al piso del rango en ninguna serie → 1RM estimado de su mejor serie (para bajar el peso). */
  under?: number | null;
}
/** Aviso de una serie suelta con más peso: no cambia el plan, queda para que el profe decida. */
const topTxt = (o: Outcome) => (o.top != null ? `. También movió ${fmtW(o.top)} kg: si le resultó cómodo, el profe puede subirlo más` : '');
/** 1RM estimado (Epley): sirve para comparar series con distinto peso y reps. */
const e1 = (w: number, r: number) => w * (1 + r / 30);
/**
 * ¿Esta serie cumple el objetivo? Con el peso pautado (o más) y las reps pedidas; en lineal y ola también vale
 * una serie con más peso y algunas reps menos si el esfuerzo equivale o supera al pedido (mismo 1RM estimado o más).
 */
// Una serie con más peso cuenta como cumplida si equivale a lo pedido o más (1RM estimado).
// Ej. doble: pedía 12,5 × 20 e hizo 15 × 12 → cuenta (15 × 12 ≈ 21 kg de 1RM, 12,5 × 20 ≈ 20,8).
const setOk = (model: Model, tw: number, need: number, w: number, r: number) =>
  w >= tw - 0.01 && (r >= need || ((model === 'lineal' || model === 'ola' || model === 'doble') && w > tw + 0.01 && e1(w, r) >= e1(tw, need) - 0.01));
/**
 * Series cerradas que alcanzan para cumplir. En doble progresión con 3 series o más alcanza con todas
 * menos una (y haber hecho todas las series): si casi todas llegan al techo, sube el peso y vuelve al piso.
 */
/** "20 reps en 3 de 4 series" (o "2×20" con menos de 3 series): lo que le falta cerrar en doble progresión. */
const closeTxt = (sets: number, need: number) => (sets >= 3 ? `${need} reps en ${sets - 1} de ${sets} series` : `${sets}×${need}`);
/**
 * Doble progresión: peso para entrar en el piso del rango dejando ~1 en el tanque, a partir del 1RM estimado.
 * Redondea hacia abajo al salto del ejercicio y baja al menos un salto. Ej.: 25 × 7 (≈30,8) y rango 12–15 → 20 kg.
 */
export function adjustDown(best: number, repMin: number, w: number, inc: number, rir = 1) {
  const step = inc > 0 ? inc : 2.5;
  const x = Math.floor(best / (1 + (repMin + rir) / 30) / step + 1e-9) * step;
  return Math.max(step, Math.min(x, w - step));
}
/** El peso le queda pesado: doble, ninguna serie llega al piso del rango; lineal y ola, la mejor queda 3 reps o más abajo. */
const isUnder = (model: Model, best: number, reps: number) => (model === 'doble' ? best < reps : best <= reps - 3);
/** Reps en el tanque que se buscan al bajar el peso (como el consejo de esfuerzo de cada modelo). */
const rirOf = (model: Model) => (model === 'doble' ? 1 : 2);
/**
 * Piso para bajar el peso: lo que completó la semana anterior a la que le quedó pesada. Bajar por debajo de eso
 * sería un retroceso (ej.: hizo 40 × 15 y con 45 sólo 8 reps → vuelve a 40 × 15, no a 35).
 */
export interface Floor { w: number; r: number }
export function floorOf(t: Target | null | undefined, o: Outcome | null | undefined): Floor | null {
  if (!t || !o || o.status !== 'hit' || t.weight == null || ['deload', 'taper', 'amrap', 'max'].includes(t.kind)) return null;
  return { w: o.eff ?? t.weight, r: t.reps };
}
const enough = (model: Model, nSets: number, ok: number, done: number) =>
  ok >= nSets || (model === 'doble' && nSets >= 3 && done >= nSets && ok >= nSets - 1);

/**
 * Lineal y ola: el peso más alto con el que hizo al menos 2 series que cumplen (o todas, si le tocaban menos).
 * Ej.: pautado 110×10 y hizo 110×10, 130×10, 130×10 → 130. Una sola serie más pesada no mueve la base.
 */
export function liftBase(model: Model, sets: { w: number; r: number }[], need: number, nSets: number) {
  const min = Math.min(2, nSets);
  const ws = [...new Set(sets.map((x) => x.w))].sort((a, b) => b - a);
  for (const W of ws) if (sets.filter((x) => setOk(model, W, need, x.w, x.r)).length >= min) return W;
  return null;
}

/**
 * Reps sumadas respecto de la semana anterior, serie por serie y sólo con el peso pautado:
 * una serie hecha con menos peso (en cualquiera de las dos semanas) no se compara.
 */
export function repsGained(cur: Record<number, number>, prev: Record<number, number>) {
  let d = 0;
  for (const k of Object.keys(cur)) if (k in prev) d += cur[+k] - prev[+k];
  return d;
}
const bySetOf = (sets: { n: number; r: number }[]) => Object.fromEntries(sets.map((x) => [x.n, x.r])) as Record<number, number>;

export interface Phase { week: number; step: number | null; deload: boolean; wave: number; label: PhaseLabel; checkin: boolean }
export type PhaseLabel = 'lineal' | 'ola' | 'descarga' | 'acumulacion' | 'intensificacion' | 'realizacion';

export const MODEL_LABEL: Record<Model, string> = {
  lineal: 'Lineal', ola: 'Ola de 3 semanas', doble: 'Doble progresión', bloque: 'Bloques', manual: 'Manual (decido yo)',
};
export const PHASE_LABEL: Record<PhaseLabel, string> = {
  lineal: 'Lineal', ola: 'Ola', descarga: 'Descarga', acumulacion: 'Acumulación', intensificacion: 'Intensificación', realizacion: 'Realización',
};
/** Qué significa cada fase, en palabras del alumno (leyenda de la tira de semanas). */
export const PHASE_HINT: Record<PhaseLabel, string> = {
  lineal: 'sube un poco cada semana', ola: 'sube el peso, bajan las reps', descarga: 'semana liviana para recuperar',
  acumulacion: 'más series, peso moderado', intensificacion: 'más peso, menos reps', realizacion: 'afinar y medir marcas',
};
/** Doble progresión: la meta concreta de la semana ("3×12 con 20 kg → sube a 22 kg"). */
export function dobleGoal(t: Pick<Target, 'weight' | 'sets' | 'reps_max' | 'kind'>, inc: number) {
  if (!t.reps_max || t.weight == null || !['start', 'up', 'reps', 'keep', 'repeat', 'adjust'].includes(t.kind)) return null;
  const ofSets = t.sets >= 3 ? `${t.sets - 1} de las ${t.sets} series` : t.sets === 1 ? 'la serie' : `las ${t.sets} series`;
  return `Meta: ${t.reps_max} reps en ${ofSets} con ${fmtW(t.weight)} kg. Cuando lo logres, subís a ${fmtW(t.weight + inc)} kg.`;
}
export const LEVEL_LABEL: Record<Level, string> = { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' };

// ------------------------------ Clasificación ------------------------------
const ISO_RE = /(elevaci|apertura|cruce|pec deck|curl|extensi|pushdown|patada|face pull|pullover|p[áa]jaro|abducci|aducci|encogimiento|remo al ment|sissy|franc[ée]s)/i;
const LOWER = new Set(['Cuádriceps', 'Isquiotibiales', 'Glúteos', 'Aductores']);
const BASICS = /^(press de banca con barra|sentadilla libre|peso muerto convencional)$/i;

/** Compuesto / aislamiento / otro: el del catálogo, o deducido como en el SQL. */
export function exKind(e: ExInfo): ExKind {
  if (e.kind) return e.kind;
  if (e.muscle_group === 'Cardio' || e.muscle_group === 'Abdomen' || /plancha|paseo del granjero/i.test(e.name)) return 'otro';
  if (['Bíceps', 'Antebrazos', 'Gemelos', 'Aductores'].includes(e.muscle_group) || ISO_RE.test(e.name)) return 'aislamiento';
  return 'compuesto';
}
const isLower = (e: ExInfo) => LOWER.has(e.muscle_group) || /peso muerto|rack pull/i.test(e.name);

export function autoModel(level: Level, e: ExInfo): Model {
  const k = exKind(e);
  if (k === 'otro') return 'manual';
  // Helms (programas para principiantes, p. 284-286): todos los ejercicios progresan de forma lineal, cada sesión
  // por su cuenta. Aislamientos de intermedio y avanzado, doble progresión.
  if (level === 'principiante') return 'lineal';
  if (k === 'aislamiento') return 'doble';
  if (level === 'avanzado') return 'bloque';
  return 'ola';
}

export function autoIncrement(model: Model, e: ExInfo): number {
  const iso = exKind(e) === 'aislamiento';
  const db = e.equipment === 'Mancuernas';
  // Mancuernas: de a 2,5 kg (12,5 · 15 · 17,5…), como las del gimnasio. Si van de a 2 kg, el profe lo cambia en el ejercicio.
  if (model === 'doble') return 2.5;
  // Principiante (Helms): +5 kg sentadilla, peso muerto, bisagras y prensa; +2,5 kg el resto.
  if (model === 'lineal') return db || iso ? 2.5 : isLower(e) && e.equipment !== 'Polea' ? 5 : 2.5;
  // Helms (intermedio, hipertrofia): +5 kg sentadilla, peso muerto, bisagras y prensa; +2,5 kg el resto.
  if (model === 'ola') return db ? 2.5 : !iso && isLower(e) && e.equipment !== 'Polea' ? 5 : 2.5;
  if (model === 'bloque') return BASICS.test(e.name) ? 2.5 : db ? 2.5 : isLower(e) && e.equipment !== 'Barra' && e.equipment !== 'Polea' ? 5 : 2.5;
  return 2.5;
}

export const modelOf = (level: Level, r: Pick<RexCfg, 'progression' | 'exercise'>) => r.progression ?? autoModel(level, r.exercise);
export const incrementOf = (level: Level, r: Pick<RexCfg, 'progression' | 'increment' | 'exercise'>) =>
  Number(r.increment ?? autoIncrement(modelOf(level, r), r.exercise));
/** Cuánto arranca más arriba la ola siguiente (Helms): el salto entero sobre la semana 1 de la ola anterior; después de trabarse, la mitad. */
const waveInc = (inc: number, stalls: number) => (stalls > 0 && inc >= 5 ? inc / 2 : inc);

/**
 * Semana del bloque del avanzado: 0–5 acumulación, 6–9 intensificación (si dura 3 semanas: 6, 8, 9); -1 = otra fase.
 */
export function blockIdx(phases: Phase[], k: number) {
  const accW = phases.filter((p) => p.label === 'acumulacion').map((p) => p.week);
  const intW = phases.filter((p) => p.label === 'intensificacion').map((p) => p.week);
  const a = accW.indexOf(k);
  if (a >= 0) return Math.floor((a * 6) / accW.length);
  const b = intW.indexOf(k);
  if (b >= 0) return intW.length <= 1 ? 9 : 6 + Math.round((b * 3) / (intW.length - 1));
  return -1;
}
/**
 * Series del avanzado (Helms, igual para fuerza e hipertrofia): la acumulación sube el volumen semana a semana
 * (12 → 22 series por grupo) y la intensificación lo baja (18, 18, 15, 12). Como la app no agrega días, la suba va
 * en las series de cada ejercicio: las de la rutina son las de la semana 1, +1 en la 3.ª y +1 en la 5.ª de la
 * acumulación; en intensificación, +1, +1, base, base.
 */
const ADV_SETS = [0, 0, 1, 1, 2, 2, 1, 1, 0, 0];
export const advSets = (base: number, i: number) => (i < 0 ? base : base + ADV_SETS[Math.min(i, 9)]);

/**
 * Rol de un básico de avanzado según su rango de reps: singles = técnica, hasta 6 = fuerza, más = hipertrofia.
 * Así el mismo ejercicio en tres días distintos progresa como pide la guía (día A, B y C).
 */
export type BlockRole = 'hip' | 'tec' | 'fue';
export const blockRole = (c: Pick<RexCfg, 'rep_max'>): BlockRole => (c.rep_max <= 2 ? 'tec' : c.rep_max <= 6 ? 'fue' : 'hip');
/** Saltos acumulados (en múltiplos del salto) de las 10 semanas de acumulación + intensificación, por rol. */
const BLOCK_OFF: Record<BlockRole, number[]> = {
  hip: [0, 1, 2, 2, 3, 4, 5, 6, 7, 8],
  tec: [0, 1, 2, 2, 3, 4, 4, 5, 6, 7],
  fue: [0, 1, 2, 3, 4, 5, 3, 4, 5, 7], // Helms: al cambiar de bloque vuelve un escalón y sigue subiendo con 5 → 2 reps
};
/** Día de hipertrofia de un básico: % sobre la carga inicial (acumulación 4×10→4×8, intensificación pesada 5→4→3→3 reps). */
const HIP_PCT = [0, 0.03, 0.06, 0.06, 0.09, 0.12, 0.06, 0.11, 0.17, 0.22];
/** Intensificación con objetivo hipertrofia (Helms): series livianas de 10 → 6 reps y pesadas de 5 → 2. */
const HIP_INT_DROP = [0, 1, 3, 4];
const FUE_INT_DROP = [0, 1, 2, 3];
/** Levantamientos que se testean con AMRAP en la semana de marcas (Helms, hipertrofia: sentadilla, peso muerto, empuje horizontal y vertical). */
const TESTED_SEC = /^press militar/i;
/** Compuestos secundarios del avanzado: saltos acumulados (piernas y remos con barra suben más rápido; mancuernas, más lento). */
const SEC_OFF = { fast: [0, 1, 2, 3, 4, 5, 7, 8, 9, 10], mid: [0, 1, 1, 2, 2, 3, 4, 4, 5, 6], slow: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4] };
const secPace = (e: ExInfo): keyof typeof SEC_OFF =>
  e.equipment === 'Mancuernas' ? 'slow' : isLower(e) || (e.equipment === 'Barra' && e.muscle_group === 'Espalda') ? 'fast' : 'mid';
export const isBasic = (e: ExInfo) => BASICS.test(e.name);

// ------------------------------ Utilidades ------------------------------
export const roundW = (x: number) => Math.round(x * 2) / 2;
const round25 = (x: number) => Math.round(x / 2.5) * 2.5;
export const fmtW = (n: number | null | undefined) => (n == null ? '—' : (Math.round(Number(n) * 100) / 100).toLocaleString('es-AR'));
const roundTo = (x: number, step: number) => Math.round(x / step) * step;
const half = (n: number) => Math.max(1, Math.ceil(n / 2));
const mid = (a: number, b: number) => Math.round((a + b) / 2);

/** Semana del plan para una fecha (1 = la semana de plan_start). */
export function weekOf(planStart: string, dateISO: string) {
  const a = Date.UTC(+planStart.slice(0, 4), +planStart.slice(5, 7) - 1, +planStart.slice(8, 10));
  const b = Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10));
  return Math.floor((b - a) / (7 * 86400000)) + 1;
}
/** Lunes (ISO) de la semana `week` del plan. */
export function weekMonday(planStart: string, week: number) {
  const d = new Date(Date.UTC(+planStart.slice(0, 4), +planStart.slice(5, 7) - 1, +planStart.slice(8, 10)) + (week - 1) * 7 * 86400000);
  return d.toISOString().slice(0, 10);
}
/** Lunes de la semana de una fecha. */
export function mondayOf(dateISO: string) {
  const d = new Date(dateISO + 'T12:00:00Z');
  const wd = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - wd * 86400000).toISOString().slice(0, 10);
}

/** Cómo le fue en una semana a un ejercicio, comparado con su objetivo. */
export function evaluate(t: Target, model: Model, logs: LogLite[]): Outcome {
  const done = logs.filter((l) => !l.skipped && l.reps != null && l.reps > 0).sort((a, b) => a.set_number - b.set_number);
  if (!done.length) return { status: 'missed', weight: null, total: 0, reps: [] };
  const weight = Math.max(...done.map((l) => Number(l.weight ?? 0)));
  const need = model === 'doble' && t.kind !== 'deload' ? (t.reps_max ?? t.reps) : t.reps;
  const ref = t.weight ?? weight;
  const atW = done.filter((l) => Number(l.weight ?? 0) >= ref - 0.01);
  const okSets = atW.filter((l) => setOk(model, ref, need, Number(l.weight ?? 0), l.reps ?? 0));
  const hit = enough(model, t.sets, okSets.length, atW.length);
  const plain = atW.map((l) => ({ w: Number(l.weight ?? 0), r: l.reps ?? 0 }));
  // Lo que ya valía: todas las series pautadas cumplidas con más peso → el más bajo de esas series.
  const minW = hit ? Math.min(...okSets.slice().sort((a, b) => Number(b.weight ?? 0) - Number(a.weight ?? 0)).slice(0, t.sets).map((l) => Number(l.weight ?? 0))) : null;
  const lb0 = hit && model !== 'doble' && t.weight != null ? liftBase(model, plain, need, t.sets) : null;
  const lb = lb0 == null ? minW : minW == null ? lb0 : Math.max(lb0, minW);
  const effL = lb != null && lb > t.weight! + 0.01 ? lb : null;
  const okMax = okSets.length ? Math.max(...okSets.map((l) => Number(l.weight ?? 0))) : null;
  const top = model !== 'doble' && hit && okMax != null && okMax > (effL ?? t.weight ?? okMax) + 0.01 ? okMax : null;
  // Doble progresión: si hizo todas las series con más peso que el pautado (cumpla o no el techo), ese pasa a ser su peso.
  const heavy = model === 'doble' && t.weight != null && t.kind !== 'deload' && t.kind !== 'taper'
    ? done.filter((l) => Number(l.weight ?? 0) > t.weight! + 0.01).map((l) => Number(l.weight ?? 0)).sort((a, b) => b - a) : [];
  // Si hizo menos series que las pautadas pero todas (al menos 2) con más peso, también cuenta.
  const dEff = heavy.length >= t.sets ? heavy[t.sets - 1] : heavy.length >= 2 && heavy.length === done.length ? heavy[heavy.length - 1] : null;
  // Doble: con el peso pautado no llegó al piso del rango en ninguna serie → el peso le queda pesado.
  // Lineal y ola: ni la mejor serie con el peso pautado llegó a 3 reps de lo pedido → también le queda pesado.
  const atT = t.weight != null && !['deload', 'taper', 'amrap', 'max'].includes(t.kind) && !hit && dEff == null && (model === 'doble' || model === 'lineal' || model === 'ola')
    ? done.filter((l) => Math.abs(Number(l.weight ?? 0) - t.weight!) < 0.01) : [];
  const under = atT.length && isUnder(model, Math.max(...atT.map((l) => l.reps ?? 0)), t.reps) ? Math.max(...atT.map((l) => e1(t.weight!, l.reps ?? 0))) : null;
  return {
    under,
    // Doble con todas las series más pesadas: ese pasa a ser su peso y se juzga con él (15 × 12 con 12,5 pautado
    // no cierra el techo: sigue con 15 sumando reps).
    status: (dEff != null ? enough('doble', t.sets, done.filter((l) => Number(l.weight ?? 0) >= dEff - 0.01 && (l.reps ?? 0) >= need).length, done.filter((l) => Number(l.weight ?? 0) >= dEff - 0.01).length) : hit) ? 'hit' : 'fail',
    weight, eff: dEff ?? effL, top, total: atW.reduce((s, l) => s + (l.reps ?? 0), 0),
    reps: done.map((l) => l.reps ?? 0), light: done.length - atW.length, bySet: bySetOf(atW.map((l) => ({ n: l.set_number, r: l.reps ?? 0 }))),
  };
}

// ------------------------------ Fases de la rutina ------------------------------
export interface Checkin { week: number; answers: boolean[] }
/** Resultado del chequeo: descarga con 2 o más "sí"; sólo molestias articulares → seguir cambiando ejercicios. */
export function checkinResult(answers: boolean[] | null | undefined) {
  if (!answers) return { deload: true, yes: null as number | null, jointOnly: false };
  const yes = answers.filter(Boolean).length;
  const jointOnly = yes === 1 && !!answers[4];
  return { deload: yes >= 2, yes, jointOnly };
}

/**
 * Calendario de la rutina. Con ejercicios en ola (intermedio): olas de 3 semanas y, después de
 * cada ola, descarga salvo que el chequeo diga que está recuperado. Descarga obligatoria tras 9 semanas.
 * Sin respuesta al chequeo se asume descarga (lo conservador).
 */
export function computePhases(level: Level, weeks: number, waves: boolean, checkins: Checkin[]): Phase[] {
  const byWeek = new Map(checkins.map((c) => [c.week, c.answers]));
  const out: Phase[] = [];
  let step = 0, wave = 1, since = 0;
  for (let k = 1; k <= weeks; k++) {
    const block: PhaseLabel = level !== 'avanzado' ? (level === 'principiante' ? 'lineal' : 'ola')
      : k <= Math.round(weeks / 2) ? 'acumulacion' : k <= weeks - 2 ? 'intensificacion' : 'realizacion';
    if (!waves) { out.push({ week: k, step: null, deload: false, wave: 1, label: block, checkin: false }); continue; }
    if (level === 'avanzado') {
      // Bloques (Helms): acumulación > [descarga si el chequeo lo pide] > intensificación > afinar > marcas.
      const acc = Math.round(weeks / 2);
      const dl = weeks >= 8 && checkinResult(byWeek.get(acc)).deload && k === acc + 1;
      const taper = k === weeks - 1;
      out.push({ week: k, step: taper || dl ? 3 : (k - 1) % 3, deload: taper || dl, wave: Math.floor((k - 1) / 3) + 1, label: dl ? 'descarga' : block, checkin: weeks >= 8 && k === acc });
      continue;
    }
    const deload = step === 3;
    out.push({ week: k, step, deload, wave, label: deload ? 'descarga' : block, checkin: step === 2 });
    if (deload) { step = 0; wave++; since = 0; continue; }
    since++;
    if (step < 2) { step++; continue; }
    const r = checkinResult(byWeek.get(k));
    if (since >= 9 || r.deload) step = 3;
    else { step = 0; wave++; }
  }
  return out;
}

// ------------------------------ Simulación por ejercicio ------------------------------
export interface SimInput {
  level: Level;
  cfg: RexCfg;
  phases: Phase[];
  upto: number;
  /** Objetivos ya fijados (semanas pasadas o editados por el profe): se respetan. */
  fixed?: Record<number, Target>;
  /** Resultado real de cada semana. Si falta, se asume que la completó (proyección). */
  outcomes?: Record<number, Outcome>;
  /**
   * Qué suponer en las semanas sin resultado. 'hit': que cumple (lo usa la app para la semana que viene).
   * 'realistic': igual, salvo en doble progresión, donde suma 1 rep por serie por semana hasta el tope.
   */
  assume?: 'hit' | 'realistic';
  /** Los demás ejercicios de la rutina: en el avanzado, si un básico no tiene día de fuerza, el test AMRAP va en su día de hipertrofia. */
  peers?: Pick<RexCfg, 'rep_max' | 'exercise'>[];
  /** Objetivo del plan (Helms). Por defecto hipertrofia. */
  goal?: Goal;
}

/** Objetivos de las semanas 1..upto. Devuelve null para ejercicios manuales. */
export function simulate({ level, cfg, phases, upto, fixed = {}, outcomes = {}, assume = 'hit', peers, goal = 'hipertrofia' }: SimInput): Target[] | null {
  const model = modelOf(level, cfg);
  if (model === 'manual') return null;
  const inc = incrementOf(level, cfg);
  let winc = waveInc(inc, 0);
  const out: Target[] = [];
  const res = (k: number, t: Target): Outcome => outcomes[k] ?? (t.proj != null
    ? { status: t.proj >= (t.reps_max ?? t.reps) ? 'hit' : 'fail', weight: t.weight, total: t.proj * t.sets, reps: [] }
    : { status: 'hit', weight: t.weight, total: (t.reps_max ?? t.reps) * t.sets, reps: [] });
  let projReps: number | null = null; // doble realista: reps por serie supuestas la última semana
  // estado
  let failW: number | null = null;      // lineal: peso con el que ya falló una vez
  let waveStart: number | null = null;  // ola: peso del primer paso de la ola
  let waveClean = true;                 // ola: completó todos los pasos de la ola
  const reals: { t: Target; o: Outcome; k: number }[] = []; // semanas que no fueron descarga
  const lastReal = () => reals[reals.length - 1] ?? null;
  let lineBack: number | null = null; // lineal: peso al que vuelve después de la descarga −10 %
  let stalls = 0; // lineal / ola: veces que se trabó (Helms: después, saltos más chicos)
  let lag = 0; // bloque: saltos de carga que no se hicieron por semanas incompletas

  for (let k = 1; k <= upto; k++) {
    const ph = phases[k - 1];
    const prev = out[k - 2];
    const po = prev ? res(k - 1, prev) : null;
    const base = (t: Target, o: Outcome | null) => t.weight ?? o?.weight ?? null; // si arrancó sin carga, la que usó
    // Lo que completó la semana anterior a la pasada: si la pasada le quedó pesada, no baja de ahí.
    const fl = k >= 3 ? floorOf(out[k - 3], res(k - 2, out[k - 3])) : null;
    let t: Target;

    if (model === 'lineal') {
      if (!prev) t = { weight: cfg.target_weight, reps: cfg.rep_max, reps_max: null, sets: cfg.sets, kind: 'start', note: cfg.target_weight == null ? 'Semana 1: elegí una carga con la que llegues cómodo' : 'Semana 1' };
      else {
        const w = base(prev, po);
        // Helms: después de trabarse dos veces, saltos de la mitad (o, si ya es el salto chico, subir cada dos semanas).
        const slow = stalls >= 2, incNow = slow && inc >= 5 ? inc / 2 : inc;
        if (po!.status === 'missed') t = { ...prev, kind: 'repeat', note: 'No se hizo la semana pasada: repite' };
        else if (prev.kind === 'deload' && lineBack != null) {
          t = { ...prev, weight: lineBack, kind: 'up', note: `Después de la descarga vuelve a ${fmtW(lineBack)} kg, el peso donde se había trabado` };
          lineBack = null;
        }
        else if (po!.status === 'hit' && slow && inc < 5 && prev.kind === 'up') { failW = null; t = { ...prev, weight: w, kind: 'hold', note: `Completó ${prev.sets}×${prev.reps} con ${fmtW(w)} kg: repite una semana para que cueste menos y después sube (ya se trabó dos veces)` }; }
        else if (po!.status === 'hit' && po!.eff != null) { failW = null; t = { ...prev, weight: po!.eff + incNow, kind: 'up', note: `Cumplió al menos 2 series con ${fmtW(po!.eff)} kg (le tocaban ${fmtW(w)}): el peso pautado le quedó liviano, sigue desde ${fmtW(po!.eff)} kg, +${fmtW(incNow)} kg${topTxt(po!)}` }; }
        else if (po!.status === 'hit') { failW = null; t = { ...prev, weight: w == null ? null : w + incNow, kind: 'up', note: `Completó ${prev.sets}×${prev.reps} con ${fmtW(w)} kg: +${fmtW(incNow)} kg` }; }
        else if (po!.under != null && w != null && !(fl && fl.w >= w - 0.01)) {
          failW = null;
          const nw = adjustDown(po!.under, prev.reps, w, inc, 2);
          t = fl && nw < fl.w - 0.01
            ? { ...prev, weight: fl.w, reps: fl.r, kind: 'adjust', note: `Con ${fmtW(w)} kg quedó lejos de ${prev.reps} reps: vuelve a ${fmtW(fl.w)} kg × ${fl.r}, lo que ya completó, y desde ahí vuelve a subir` }
            : { ...prev, weight: nw, kind: 'adjust', note: `Con ${fmtW(w)} kg quedó lejos de ${prev.reps} reps: baja a ${fmtW(nw)} kg para que salga con 2 en el tanque y desde ahí vuelve a subir` };
        }
        else if (failW != null && w != null && Math.abs(failW - w) < 0.01) {
          failW = null; stalls++; lineBack = w;
          t = { ...prev, weight: inc >= 2.5 ? round25(w * 0.9) : roundW(w * 0.9), kind: 'deload', note: `Dos semanas sin completar ${prev.sets}×${prev.reps} con ${fmtW(w)} kg: descarga −10 % y la semana siguiente vuelve a ${fmtW(w)} kg${stalls >= 3 ? '. Ya se trabó tres veces: conviene pasarlo a progresión de intermedio' : stalls === 2 ? '; desde ahí sube de a saltos más chicos' : ''}` };
        }
        else { failW = w; t = { ...prev, weight: w, kind: 'keep', note: `No completó ${prev.sets}×${prev.reps} con ${fmtW(w)} kg: repite el peso` }; }
      }
    } else if (model === 'doble') {
      // Avanzado: los aislamientos no bajan reps en intensificación; las series siguen el volumen del bloque (advSets);
      // la anteúltima semana afina (mitad de series, ~70 % del peso) y la última es mantenimiento moderado (~88 %).
      const adv = level === 'avanzado' && ph != null;
      const setsNow = adv ? advSets(cfg.sets, blockIdx(phases, k)) : cfg.sets;
      const dbase = (tt: Target, o: Outcome | null) => o?.eff ?? base(tt, o); // si subió el peso por su cuenta, sigue desde ese
      const cur = () => (lastReal() ? dbase(lastReal()!.t, lastReal()!.o) : dbase(prev, po));
      const rnd = (x: number) => (inc >= 2.5 ? round25(x) : inc >= 1 ? Math.round(x) : roundW(x));
      if (!prev) t = { weight: cfg.target_weight, reps: cfg.rep_min, reps_max: cfg.rep_max, sets: setsNow, kind: 'start', note: 'Semana 1' };
      else if (adv && ph!.label === 'realizacion' && (ph!.deload || k === phases.length)) {
        const w = cur(), test = k === phases.length;
        t = { weight: w == null ? null : rnd(w * (test ? 0.85 : 0.9)), reps: cfg.rep_min, reps_max: null, sets: half(cfg.sets), kind: 'taper',
          note: test ? 'Semana de marcas: mantenimiento moderado, que te queden 2 en el tanque' : 'Afinar: la mitad de las series con un peso parecido (se baja el volumen, no la intensidad)' };
      } else if (ph?.deload && adv) t = { weight: cur(), reps: cfg.rep_min, reps_max: null, sets: Math.max(1, Math.round((advSets(cfg.sets, 5) * 2) / 3)), kind: 'deload', note: 'Descarga entre bloques: 2/3 de las series, mismo peso y reps al piso del rango' };
      else if (ph?.deload) t = { weight: cur(), reps: cfg.rep_min, reps_max: null, sets: half(cfg.sets), kind: 'deload', note: 'Semana de descarga: 2/3 de las series en el piso del rango, mismo peso' };
      else {
        const ref = lastReal() ?? { t: prev, o: po!, k: k - 1 };
        const w = dbase(ref.t, ref.o);
        const own = ref.o.eff != null && ref.t.weight != null ? ref.t.weight : null; // peso pautado que superó
        const prevReal = { reps: cfg.rep_min, reps_max: cfg.rep_max, sets: setsNow };
        if (ref.o.status === 'missed') t = { ...prevReal, weight: w, kind: 'repeat', note: 'No se hizo la semana pasada: repite' };
        else if (ref.o.status === 'hit') t = { ...prevReal, weight: w == null ? null : w + inc, kind: 'up', note: `Cerró ${closeTxt(ref.t.sets, cfg.rep_max)} con ${fmtW(w)} kg: sube ${fmtW(inc)} kg y vuelve a ${cfg.rep_min} reps` };
        else if (ref.o.under != null && w != null && !(fl && fl.w >= w - 0.01)) {
          const nw = Math.max(adjustDown(ref.o.under, cfg.rep_min, w, inc), fl?.w ?? 0);
          t = { ...prevReal, weight: nw, kind: 'adjust', note: `Con ${fmtW(w)} kg no llegó a ${cfg.rep_min} reps en ninguna serie: ${fl && nw === fl.w ? `vuelve a ${fmtW(nw)} kg, el peso con el que ya cerraba el rango,` : `baja a ${fmtW(nw)} kg`} para trabajar dentro del rango (${cfg.rep_min}–${cfg.rep_max}) y desde ahí suma reps` };
        }
        else if (own != null) t = { ...prevReal, weight: w, kind: 'up', note: `Hizo todas las series con ${fmtW(w)} kg (le tocaban ${fmtW(own)}): sigue con ${fmtW(w)} kg hasta cerrar ${closeTxt(setsNow, cfg.rep_max)}` };
        else {
          const before = reals.length >= 2 ? reals[reals.length - 2] : null;
          const same = before && before.o.status !== 'missed' && dbase(before.t, before.o) === w;
          const more = !same ? 0 : ref.o.bySet && before!.o.bySet ? repsGained(ref.o.bySet, before!.o.bySet) : ref.o.total - before!.o.total;
          const light = ref.o.light ?? 0;
          const lightTxt = light ? ` (bajó el peso en ${light} serie${light > 1 ? 's' : ''}: para subir se miran las de ${fmtW(w)} kg)` : '';
          t = more > 0
            ? { ...prevReal, weight: w, kind: 'reps', note: `Sumó ${more} rep${more > 1 ? 's' : ''} con ${fmtW(w)} kg${lightTxt}: sigue con ese peso hasta cerrar ${closeTxt(setsNow, cfg.rep_max)}` }
            : { ...prevReal, weight: w, kind: 'keep', note: `${light ? `Bajó el peso en ${light} serie${light > 1 ? 's' : ''}` : 'No sumó reps'}: sigue con ${fmtW(w)} kg hasta cerrar ${closeTxt(setsNow, cfg.rep_max)}` };
        }
      }
    } else if (model === 'ola') {
      // La ola se juzga por su última semana (la más pesada): si la cumple, una semana floja antes (fatiga, máquina
      // ocupada) no frena la ola siguiente. Si no la cumple, la ola se trabó.
      // Si la semana pasada cumplió con más peso que el pautado, la ola entera se corre a ese peso (no vuelve atrás).
      const lift = po?.status === 'hit' && po.eff != null && prev?.weight != null && prev.kind !== 'deload' ? po.eff - prev.weight : 0;
      if (lift > 0 && waveStart != null) waveStart += lift;
      const reps = [cfg.rep_max, mid(cfg.rep_max, cfg.rep_min), cfg.rep_min];
      const step = ph?.step ?? (level === 'principiante' ? (k - 1) % 3 : (k - 1) % 4);
      if (!prev) { t = { weight: cfg.target_weight, reps: reps[0], reps_max: null, sets: cfg.sets, kind: 'start', note: 'Ola 1, semana liviana' }; }
      else if (step === 3) {
        if (po && po.status !== 'hit') waveClean = false;
        t = { weight: waveStart, reps: cfg.rep_min, reps_max: null, sets: half(cfg.sets), kind: 'deload', note: 'Semana de descarga: 2/3 de las series, las reps más bajas y el peso de la semana 1 de la ola' };
      } else if (step === 0) {
        if (po && prev.kind !== 'deload' && po.status !== 'hit') waveClean = false;
        if (!waveClean) stalls++;
        winc = waveInc(inc, stalls);
        const w = waveStart == null ? null : waveClean ? waveStart + winc : waveStart;
        t = { weight: w, reps: reps[0], reps_max: null, sets: cfg.sets, kind: waveClean ? 'up' : 'keep', note: waveClean ? `Ola ${ph.wave}: arranca ${fmtW(winc)} kg más arriba que la anterior` : `Ola ${ph.wave}: arranca con el mismo peso de la ola anterior, un 5–10 % por debajo de donde se trabó${inc >= 5 ? `; desde ahora sube de a ${fmtW(inc / 2)} kg` : ''}` };
      } else {
        const w = lift > 0 ? po!.eff! : base(prev, po);
        const incNow = stalls > 0 && inc >= 5 ? inc / 2 : inc; // Helms: después de trabarse, saltos más chicos
        if (po!.status === 'hit') t = { weight: w == null ? null : w + incNow, reps: reps[step], reps_max: null, sets: cfg.sets, kind: 'up',
          note: lift > 0 ? `Cumplió al menos 2 series con ${fmtW(w)} kg (le tocaban ${fmtW(prev.weight)}): el peso pautado le quedó liviano, la ola sigue desde ${fmtW(w)} kg, +${fmtW(incNow)} kg y ${reps[step]} reps${topTxt(po!)}` : `Ola: +${fmtW(incNow)} kg y ${reps[step]} reps${topTxt(po!)}` };
        else if (po!.under != null && w != null && !(fl && fl.w >= w - 0.01)) {
          const nw = adjustDown(po!.under, prev.reps, w, inc, 2);
          // La ola se trabó: la descarga y la ola siguiente parten del peso nuevo, sin salto (y después, saltos más chicos).
          waveClean = false;
          if (fl && nw < fl.w - 0.01) {
            waveStart = fl.w;
            t = { weight: fl.w, reps: fl.r, reps_max: null, sets: cfg.sets, kind: 'adjust', note: `Con ${fmtW(w)} kg quedó lejos de ${prev.reps} reps: el salto fue grande. Vuelve a ${fmtW(fl.w)} kg × ${fl.r}, lo que ya completó, y la ola sigue desde ahí` };
          } else {
            waveStart = nw;
            t = { weight: nw, reps: reps[step], reps_max: null, sets: cfg.sets, kind: 'adjust', note: `Con ${fmtW(w)} kg quedó lejos de ${prev.reps} reps: baja a ${fmtW(nw)} kg y la ola sigue desde ahí` };
          }
        }
        else if (po!.status === 'missed') t = { weight: w, reps: reps[step], reps_max: null, sets: cfg.sets, kind: 'repeat', note: 'No se hizo la semana pasada: sigue la ola con el mismo peso' };
        // Le faltaron pocas reps: repite el mismo objetivo (mismo peso y mismas reps) para que se vea si progresa.
        else t = { weight: w, reps: prev.reps, reps_max: null, sets: cfg.sets, kind: 'keep', note: `No completó ${prev.sets}×${prev.reps} con ${fmtW(w)} kg: repite el mismo objetivo y, cuando lo complete, la ola sigue subiendo` };
      }
    } else {
      // Bloques del avanzado (Helms, objetivo hipertrofia): acumulación, [descarga], intensificación, afinar y marcas.
      const N = phases.length;
      const idxOf = (kk: number) => blockIdx(phases, kk);
      const w0 = cfg.target_weight ?? outcomes[1]?.weight ?? null;
      const basic = isBasic(cfg.exercise);
      // Básicos: cada día progresa distinto según su rango (hipertrofia, técnica o fuerza). Secundarios: un solo esquema.
      const role: BlockRole | 'sec' = basic ? blockRole(cfg) : 'sec';
      const offs = role === 'sec' ? SEC_OFF[secPace(cfg.exercise)] : role === 'hip' ? null : BLOCK_OFF[role];
      const offAt = (i: number) => (offs ? offs[Math.min(i, 9)] : 0);
      const rndW = (x: number) => (inc >= 2.5 ? round25(x) : roundTo(x, inc));
      const at = (i: number) => (w0 == null ? null
        : role === 'hip' ? round25(w0 * (1 + HIP_PCT[Math.min(i, 9)])) - inc * lag
        : w0 + inc * (offAt(i) - lag));
      // Secundarios en intensificación: menos reps (8–10 → 6, 6–8 → 5, 10–12 → 8) bajando de a una.
      const secReps = cfg.rep_min >= 6 ? Math.max(cfg.rep_min - 2, Math.ceil(cfg.rep_min * 0.7)) : cfg.rep_min;
      const repsAt = (i: number, prevT?: Target, w?: number | null) => {
        if (role === 'tec') return 1;
        if (role === 'hip') return i < 6 ? Math.max(cfg.rep_min, cfg.rep_max - Math.floor(i / 2)) : Math.max(1, cfg.rep_max - HIP_INT_DROP[i - 6]);
        if (role === 'fue') return i < 6 ? Math.max(1, cfg.rep_max - [0, 0, 0, 1, 1, 2][i]) : Math.max(1, cfg.rep_max - FUE_INT_DROP[i - 6]);
        if (i >= 6) {
          const r = Math.min(cfg.rep_max, secReps + [2, 1, 0, 0][i - 6]);
          // Si el plan mantiene el peso, mantiene también las reps (no baja reps con el mismo peso).
          return prevT && prevT.kind !== 'deload' && w === (prevT.weight ?? null) && i > 6 ? Math.max(r, prevT.reps) : r;
        }
        // Secundarios que no suben todas las semanas: la semana que sube el peso hace 1 rep menos que el techo
        // y la que mantiene el peso suma esa rep (nunca mismo peso con menos reps).
        if (secPace(cfg.exercise) === 'fast') return Math.max(cfg.rep_min, cfg.rep_max - Math.floor(i / 2));
        return prevT && w === (prevT.weight ?? null) && prevT.kind !== 'deload' ? Math.min(cfg.rep_max, prevT.reps + 1) : Math.max(cfg.rep_min, cfg.rep_max - 1);
      };
      const tested = role === 'fue'
        || (role === 'hip' && !!peers && !peers.some((o) => o !== cfg && o.exercise.name === cfg.exercise.name && blockRole(o) === 'fue'))
        || (goal === 'hipertrofia' && role === 'sec' && TESTED_SEC.test(cfg.exercise.name)
          && !(peers ?? []).some((o) => o !== cfg && o.exercise.name === cfg.exercise.name && o.rep_max < cfg.rep_max)); // un solo AMRAP: en su día más pesado
      const e1rm = (iw: number) => { const w = at(iw); return w == null ? null : w * (1 + (repsAt(iw) + 1) / 30); }; // dejando ~1 en el tanque
      const i = idxOf(k);
      if (ph?.label === 'descarga') {
        // Descarga entre bloques (Helms): repetir la última semana con 2/3 de las series y −5 % de carga.
        const ref = prev ?? { weight: w0, reps: repsAt(5), sets: cfg.sets } as Target;
        t = { weight: ref.weight == null ? null : rndW(ref.weight * 0.95), reps: ref.reps, reps_max: null, sets: Math.max(1, Math.round((ref.sets * 2) / 3)), kind: 'deload',
          note: 'Descarga entre bloques: 2/3 de las series y un 5 % menos de peso, para llegar fresco a la intensificación' };
      } else if (i >= 0) {
        // Si la semana pasada no la completó, no avanza: mantiene el peso (y todo lo que sigue se corre).
        const prevI = idxOf(k - 1) >= 0 ? idxOf(k - 1) : idxOf(k - 2);
        if (prev && po && prev.kind !== 'deload' && po.status !== 'hit' && prevI >= 0) {
          const step = role === 'hip' ? (w0 == null ? 0 : Math.round(((at(i) ?? 0) - (at(prevI) ?? 0)) / inc)) : offAt(i) - offAt(prevI);
          if (step > 0) lag += step;
        }
        const w = at(i);
        const r = repsAt(i, prev, w);
        const sets = advSets(cfg.sets, i);
        const pw = prev?.weight ?? null;
        const phaseName = i < 6 ? 'Acumulación' : 'Intensificación';
        const dayName = role === 'hip' ? 'día de hipertrofia' : role === 'tec' ? 'día de técnica' : role === 'fue' ? 'día de fuerza' : 'compuesto secundario';
        const firstInt = i >= 6 && prevI >= 0 && prevI < 6;
        const kind: TargetKind = !prev ? 'start'
          : po && po.status === 'missed' && w === pw && prev.kind !== 'deload' ? 'repeat'
          : po && po.status === 'fail' && w === pw && prev.kind !== 'deload' ? 'keep'
          : firstInt && (prev.kind === 'deload' || (w != null && pw != null && w <= pw)) ? 'start'
          : w != null && pw != null && w > pw ? 'up'
          : w != null && pw != null && w < pw ? 'start'
          : r > (prev.reps ?? r) ? 'reps' : 'hold';
        const why = kind === 'repeat' ? 'no se hizo la semana pasada: repite el peso'
          : kind === 'keep' && po?.status === 'fail' ? 'no completó la semana pasada: repite el peso'
          : firstInt && kind === 'start' ? `arranca la intensificación con ${r} reps; desde acá sube la carga y bajan las reps semana a semana`
          : kind === 'up' ? `+${fmtW((w ?? 0) - (pw ?? 0))} kg${i >= 6 ? `, ${r} reps` : ''}`
          : kind === 'start' && prev ? `${r} reps con un poco menos de peso que la semana pasada; sube semana a semana`
          : kind === 'reps' ? `mismo peso, +${r - (prev?.reps ?? r)} rep`
          : kind === 'hold' ? 'el plan mantiene el peso esta semana: consolidá' : 'semana 1';
        const ps = prev && prev.kind !== 'deload' ? prev.sets : null;
        const setsTxt = ps != null && sets !== ps ? (sets > ps ? ` · +${sets - ps} serie (sube el volumen del bloque)` : ` · ${sets - ps} serie (baja el volumen mientras sube la carga)`) : '';
        t = { weight: w, reps: r, reps_max: null, sets, kind, note: `${phaseName}, ${dayName}: ${why}${setsTxt}` };
      } else if (k === N && tested && goal === 'fuerza') {
        // Fuerza (Helms): prueba de 1RM al final de la semana, después de singles livianos en los días anteriores.
        const m = e1rm(9);
        t = { weight: m == null ? null : rndW(m), reps: 1, reps_max: null, sets: 1, kind: 'max',
          note: 'Prueba de 1RM: subí con singles de a poco hasta un máximo con buena técnica. El peso es una referencia (1RM estimado con la última semana pesada); si sale fácil, probá un poco más' };
      } else if (k === N && tested) {
        // Hipertrofia (Helms): un AMRAP por levantamiento principal al ~85–90 % del 1RM estimado con la última semana pesada.
        const m = e1rm(9);
        t = { weight: m == null ? null : rndW(m * 0.875), reps: 1, reps_max: null, sets: 1, kind: 'amrap',
          note: 'Marcas: una sola serie con todas las reps que puedas con buena técnica (AMRAP); con eso se estima el 1RM nuevo' };
      } else if (k === N && goal === 'fuerza' && role !== 'sec') {
        // Fuerza: los demás días del básico en la semana del test, un par de singles livianos (RPE 5–7).
        const m = e1rm(9);
        t = { weight: m == null ? null : rndW(m * 0.8), reps: 1, reps_max: null, sets: 2, kind: 'taper',
          note: 'Semana del test de 1RM: dos singles livianos (que te queden 3–4 en el tanque) para llegar fresco al día de la prueba' };
      } else {
        // Afinar (Helms): ~mitad de las series, mismas reps que la última semana y no más de 10 % menos de carga.
        // En la semana de marcas, lo que no se testea va liviano y con la mitad de las series.
        const test = k === N, top = at(9);
        const f = test ? (role === 'sec' ? 0.8 : 0.85) : role === 'tec' ? 1 : role === 'sec' ? 0.9 : 0.95;
        // Fuerza (Helms): al afinar, reps bajas (1–3) con cargas de series de 4–6.
        const reps = role === 'tec' ? 1 : goal === 'fuerza' && role !== 'sec' ? Math.min(3, Math.max(1, repsAt(9))) : Math.max(1, repsAt(9));
        t = {
          weight: top == null ? null : rndW(top * f), reps, reps_max: null, sets: half(cfg.sets), kind: 'taper',
          note: test ? (role === 'sec' ? 'Semana de marcas: mantenimiento liviano, que te queden 3 en el tanque' : 'Semana de marcas: este día va liviano; el test se hace en otro día de la semana')
            : 'Afinar: la mitad de las series con un peso parecido al de las últimas semanas (se baja el volumen, no la intensidad)',
        };
      }
    }

    // Sin carga definida todavía: el texto no puede hablar de kilos concretos.
    if (t.weight == null && (t.kind === 'up' || t.kind === 'keep' || t.kind === 'hold' || t.kind === 'reps')) {
      t = { ...t, note: t.kind === 'up' ? `+${fmtW(model === 'ola' && (ph?.step ?? 1) === 0 ? winc : inc)} kg sobre la carga que usó` : 'Sigue con la carga que usó' };
    }
    // Lo fijado (semanas pasadas o editado por el profe) manda sobre lo calculado.
    if (fixed[k]) t = fixed[k];
    if (model === 'doble' && assume === 'realistic' && !outcomes[k] && t.kind !== 'deload' && t.kind !== 'taper') {
      const top = t.reps_max ?? t.reps;
      const before = projReps;
      projReps = t.kind === 'start' || t.kind === 'up' || t.kind === 'adjust' || projReps == null ? t.reps : Math.min(top, projReps + 1);
      t = { ...t, proj: projReps, kind: t.kind === 'keep' && before != null && projReps > before ? 'reps' : t.kind };
    }
    if (model === 'ola' && (ph?.step ?? (level === 'principiante' ? (k - 1) % 3 : (k - 1) % 4)) === 0) { waveStart = t.weight ?? (outcomes[k]?.weight ?? null); waveClean = true; }
    if (model === 'ola' && k === 1 && waveStart == null) waveStart = outcomes[1]?.weight ?? null;
    out.push(t);
    if (t.kind !== 'deload' && t.kind !== 'taper') reals.push({ t, o: res(k, t), k });
  }
  return out;
}

// ------------------------------ Textos para el alumno ------------------------------
/** Cuánto esfuerzo pedir, en palabras (sin RPE). */
export function effortTip(level: Level, model: Model, t: Pick<Target, 'kind'> & { reps?: number }) {
  if (t.kind === 'deload') return 'Liviano: que te sobren 4 o más reps.';
  if (t.kind === 'taper') return 'Que te queden 4 en el tanque.';
  if (t.kind === 'amrap') return 'Todas las reps que puedas, sin perder técnica.';
  if (t.kind === 'max') return 'Singles subiendo de a poco hasta tu máximo con buena técnica.';
  if (model === 'doble') return 'Cerca del fallo: que te quede 1 en el tanque.';
  if (model === 'bloque' && 'reps' in t && t.reps === 1) return 'Single liviano: que te queden 4 en el tanque. Es técnica, no un máximo.';
  if (model === 'bloque' && 'reps' in t && (t.reps ?? 9) <= 5) return 'Pesado: que te quede 1 en el tanque.';
  if (level === 'principiante') return 'Que te queden 2 o 3 reps en el tanque.';
  return 'Que te queden 2 reps en el tanque.';
}

export const targetText = (t: Pick<Target, 'weight' | 'reps' | 'reps_max' | 'sets' | 'kind'>) =>
  t.kind === 'amrap' ? `${fmtW(t.weight)} kg × máx. reps` : t.kind === 'max' ? `1RM (referencia ${fmtW(t.weight)} kg)` : `${t.weight == null ? 'carga a elegir' : `${fmtW(t.weight)} kg`} × ${t.sets}×${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}`;

/** Decisión al instante mientras carga las series (lo que pasaría la semana que viene). */
export function liveVerdict(level: Level, model: Model, t: Target, reps: (number | null)[], weights: (number | null)[], prevBySet: Record<number, number> | null, lastWaveStep: boolean, inc = 0, floor: Floor | null = null) {
  const done = reps.map((r, i) => ({ n: i + 1, r: r ?? 0, w: weights[i] ?? t.weight ?? 0 })).filter((x) => x.r > 0);
  if (t.kind === 'deload') return { tone: 'i', title: 'Semana de descarga', text: 'Tomalo liviano: sirve para recuperarte y volver más fuerte.' };
  if (t.kind === 'taper') return { tone: 'i', title: 'Semana para afinar', text: 'Pocas reps y livianas: llegás descansado a las marcas.' };
  if (t.kind === 'max') return done.length
    ? { tone: 'g', title: `Marca: ${fmtW(Math.max(...done.map((x) => x.w)))} kg`, text: 'Tu nuevo 1RM. Anotá el single más pesado que salió con buena técnica.' }
    : { tone: 'i', title: 'Día de prueba de 1RM', text: 'Singles subiendo de a poco; el peso pautado es una referencia.' };
  if (t.kind === 'amrap') return done.length
    ? { tone: 'g', title: `1RM estimado: ${fmtW(Math.round(done[0].w * (1 + done[0].r / 30)))} kg`, text: `Con ${fmtW(done[0].w)} kg × ${done[0].r} reps.` }
    : { tone: 'i', title: 'Día de marcas', text: 'Hacé todas las reps que puedas y anotalas.' };
  if (done.length < t.sets) return null;
  const need = model === 'doble' ? (t.reps_max ?? t.reps) : t.reps;
  const okSets = done.filter((x) => setOk(model, t.weight ?? 0, need, x.w, x.r));
  const hit = enough(model, t.sets, okSets.length, done.filter((x) => x.w >= (t.weight ?? 0) - 0.01).length);
  // Cumplió con más peso que el pautado: la semana que viene sigue desde el peso más bajo de esas series.
  const atW0 = done.filter((x) => x.w >= (t.weight ?? 0) - 0.01);
  const eff = hit && t.weight != null && (model === 'lineal' || model === 'ola')
    ? Math.max(liftBase(model, atW0, need, t.sets) ?? 0, Math.min(...okSets.slice().sort((a, b) => b.w - a.w).slice(0, t.sets).map((x) => x.w))) : null;
  const more = eff != null && eff > (t.weight ?? 0) + 0.01
    ? { tone: 'g', title: inc ? `¡Cumplido, y con más peso! La semana que viene: ${fmtW(eff + inc)} kg` : '¡Cumplido, y con más peso!',
        text: `Te pedía ${t.sets}×${t.reps} con ${fmtW(t.weight)} kg y hiciste al menos 2 series con ${fmtW(eff)} kg. Ese pasa a ser tu punto de partida: la semana que viene sube desde ${fmtW(eff)} kg${inc ? ` (+${fmtW(inc)} kg)` : ''}, no vuelve a ${fmtW(t.weight)}.` }
    : null;
  // Sólo suman las reps hechas con el peso pautado (o más).
  const atW = done.filter((x) => x.w >= (t.weight ?? 0) - 0.01);
  const total = atW.reduce((s, x) => s + x.r, 0);
  const light = done.length - atW.length;
  const w = t.weight ?? Math.max(...done.map((x) => x.w));
  // Le queda pesado: ni la mejor serie con el peso pautado se acercó a lo pedido → la próxima baja.
  const atT0 = t.weight != null && !hit && (model === 'lineal' || model === 'ola' || model === 'doble') ? done.filter((x) => Math.abs(x.w - t.weight!) < 0.01) : [];
  const heavy0 = model === 'doble' && t.weight != null ? done.filter((x) => x.w > t.weight! + 0.01).length : 0;
  if (atT0.length && !(heavy0 >= 2 && heavy0 === done.length) && !(model === 'ola' && lastWaveStep) && !(floor && floor.w >= t.weight! - 0.01) && isUnder(model, Math.max(...atT0.map((x) => x.r)), t.reps)) {
    const nw0 = adjustDown(Math.max(...atT0.map((x) => e1(t.weight!, x.r))), t.reps, t.weight!, inc || 2.5, rirOf(model));
    const range = model === 'doble' ? ` (${t.reps}–${need})` : '';
    const hiciste = atT0.map((x) => x.r).join(', ');
    // No baja de lo que ya completó la semana anterior: eso sería un retroceso.
    if (floor && nw0 < floor.w - 0.01) return model === 'doble'
      ? { tone: 'a', title: `La próxima: volvé a ${fmtW(floor.w)} kg`,
          text: `Con ${fmtW(t.weight)} kg no llegaste a ${t.reps} reps en ninguna serie (hiciste ${hiciste}). Volvés a ${fmtW(floor.w)} kg, el peso con el que ya cerrabas el rango, y sumás reps hasta cerrar ${closeTxt(t.sets, need)}. Ahí sube otra vez.` }
      : { tone: 'a', title: `La próxima: volvé a ${fmtW(floor.w)} kg × ${floor.r}`,
          text: `Con ${fmtW(t.weight)} kg quedaste lejos de ${t.reps} reps (hiciste ${hiciste}): el salto fue grande. Volvés a lo que ya completaste (${fmtW(floor.w)} kg × ${floor.r}) para afianzarlo, y desde ahí ${model === 'ola' ? 'la ola vuelve a subir' : 'volvés a subir'}.` };
    const nw = nw0;
    return { tone: 'a', title: `La próxima: bajá a ${fmtW(nw)} kg`,
      text: `Con ${fmtW(t.weight)} kg ${model === 'doble' ? `no llegaste a ${t.reps} reps en ninguna serie` : `quedaste lejos de ${t.reps} reps`} (hiciste ${atT0.map((x) => x.r).join(', ')}). Con ${fmtW(nw)} kg vas a ${model === 'doble' ? `entrar en el rango${range} y desde ahí sumás reps` : 'poder hacerlas bien y desde ahí volvés a subir'}.` };
  }
  if (more && !lastWaveStep) return more;
  // Lineal y ola: usó menos peso que el pautado. No cuenta como cumplido, pero la semana que viene vuelve al pautado (sube desde lo de hoy).
  if (!hit && light > 0 && (model === 'lineal' || (model === 'ola' && !lastWaveStep)) && t.weight != null) {
    const lw = Math.min(...done.map((x) => x.w));
    const allReps = done.length >= t.sets && done.every((x) => x.r >= t.reps);
    const which = light === done.length ? 'todas las series' : `${light === 1 ? '1 serie' : `${light} series`}`;
    // Tono: el esfuerzo de hoy vale; sólo se aclara con qué peso sigue el plan.
    return allReps
      ? { tone: 'a', title: `¡Buen trabajo! La semana que viene: ${fmtW(t.weight)} kg`,
          text: `Completaste las ${t.reps} reps en todas las series. ${light === done.length ? `Hoy usaste ${fmtW(lw)} kg y el plan pedía ${fmtW(t.weight)}` : `Hiciste ${which} con menos peso que los ${fmtW(t.weight)} kg del plan`}: con esta base, la semana que viene vas con ${fmtW(t.weight)} kg y desde ahí seguís avanzando.` }
      : { tone: 'a', title: `La semana que viene: ${fmtW(t.weight)} kg (hoy usaste ${fmtW(lw)})`,
          text: `Hoy bajaste el peso en ${which}. La semana que viene volvés a los ${fmtW(t.weight)} kg del plan y seguís desde ahí.` };
  }
  if (model === 'lineal') {
    if (hit) return { tone: 'g', title: '¡Superado! La semana que viene sube el peso', text: `Completaste ${t.sets}×${t.reps} con ${fmtW(w)} kg.` };
    if (t.kind === 'keep') return { tone: 'r', title: 'La semana que viene: descarga −10 %', text: `Segunda semana sin llegar a ${t.reps} con ${fmtW(w)} kg. Bajamos un poco para recuperar y a la semana siguiente volvés a ${fmtW(w)} kg.` };
    return { tone: 'a', title: `La semana que viene repetís ${fmtW(w)} kg`, text: `No llegaste a ${t.reps} en todas las series. No pasa nada: repetimos para afianzar.` };
  }
  if (model === 'doble') {
    // Todas las series con más peso que el pautado: ese pasa a ser su peso (no vuelve al pautado).
    const heavy = t.weight != null ? done.map((x) => x.w).filter((x) => x > t.weight! + 0.01).sort((a, b) => b - a) : [];
    const dEff = heavy.length >= t.sets ? heavy[t.sets - 1] : heavy.length >= 2 && heavy.length === done.length ? heavy[heavy.length - 1] : null;
    if (dEff != null) {
      const atD = done.filter((x) => x.w >= dEff - 0.01);
      return enough('doble', t.sets, atD.filter((x) => x.r >= need).length, atD.length)
        ? { tone: 'g', title: `¡Techo cerrado con ${fmtW(dEff)} kg!${inc ? ` La próxima: ${fmtW(dEff + inc)} kg` : ' La próxima sube el peso'}`, text: `Cerraste ${need} reps con más peso que el pautado: subís desde ${fmtW(dEff)} kg y volvés a ${t.reps} reps.` }
        : { tone: 'g', title: `Subiste a ${fmtW(dEff)} kg: seguís con ese peso`, text: `La semana que viene vas con ${fmtW(dEff)} kg y sumás reps hasta cerrar ${closeTxt(t.sets, need)}. Ahí sube otra vez.` };
    }
    if (hit) {
      const nextW = t.weight != null && inc ? ` La próxima: ${fmtW(t.weight + inc)} kg` : ' La próxima sube el peso';
      const plainTop = okSets.filter((x) => x.r >= need).length;
      return okSets.length >= t.sets && plainTop >= t.sets
        ? { tone: 'g', title: `¡Techo cerrado!${nextW}`, text: `Hiciste ${t.sets}×${need}: subís y volvés a ${t.reps} reps.` }
        : { tone: 'g', title: `¡Alcanza para subir!${nextW}`, text: `Cerraste ${okSets.length} de ${t.sets} series${plainTop < okSets.length ? ` (contando la${okSets.length - plainTop > 1 ? 's' : ''} que hiciste con más peso)` : ''}. Subís el peso y volvés a ${t.reps} reps.` };
    }
    const lightTxt = light ? ` Para subir se miran las series hechas con ${fmtW(w)} kg.` : '';
    const gained = prevBySet ? repsGained(bySetOf(atW), prevBySet) : 0;
    if (gained > 0) return { tone: 'i', title: `+${gained} rep${gained > 1 ? 's' : ''} con ${fmtW(w)} kg. Seguís con ese peso`, text: `Cuando cierres ${closeTxt(t.sets, need)}, sube el peso.${lightTxt}` };
    if (light && light === done.length) {
      const lw = Math.max(...done.map((x) => x.w));
      return { tone: 'a', title: `La semana que viene: ${fmtW(w)} kg (hoy usaste ${fmtW(lw)})`, text: `Hoy entrenaste con ${fmtW(lw)} kg y el plan pedía ${fmtW(w)}. La semana que viene volvés a ${fmtW(w)} kg y desde ahí sumás reps.` };
    }
    if (light) return { tone: 'a', title: `Seguís con ${fmtW(w)} kg`, text: `Bajaste el peso en ${light === 1 ? '1 serie' : `${light} series`}: para subir se miran las series hechas con ${fmtW(w)} kg. Seguí sumando reps con ese peso.` };
    return { tone: 'a', title: `Seguís con ${fmtW(w)} kg`, text: `Sumá reps hasta cerrar ${closeTxt(t.sets, need)}.` };
  }
  if (hit) return lastWaveStep
    ? { tone: 'g', title: '¡Cerraste la ola!', text: 'Respondé el chequeo de 1 minuto en Mi plan: decide si la semana que viene descansás.' }
    : model === 'bloque' ? { tone: 'g', title: '¡Cumplido! Seguís el bloque como está planeado', text: 'La semana que viene te toca lo que marca el plan para este día.' }
    : { tone: 'g', title: '¡Cumplido! La semana que viene: más peso, menos reps', text: 'Así avanza la ola.' };
  if (lastWaveStep && model === 'ola') return { tone: 'a', title: 'No cerraste la ola', text: `No llegaste a ${t.reps} en todas las series con ${fmtW(w)} kg. Respondé el chequeo de 1 minuto en Mi plan. La próxima ola arranca con el mismo peso que esta, sin subir.` };
  if (model === 'ola') {
    const miss = Math.max(0, t.sets * t.reps - atW.reduce((s, x) => s + Math.min(x.r, t.reps), 0));
    return { tone: 'a', title: `La semana que viene repetís ${fmtW(w)} kg × ${t.sets}×${t.reps}`,
      text: `Te faltaron ${miss} rep${miss === 1 ? '' : 's'} (hiciste ${done.map((x) => x.r).join(', ')}). Repetís el mismo objetivo para ver cuánto sumás: cuando completes las ${t.sets} series de ${t.reps}, la ola sigue subiendo.` };
  }
  return { tone: 'a', title: `La semana que viene repetís ${fmtW(w)} kg`, text: 'No llegaste en todas las series: seguimos con el mismo peso.' };
}

/** Consejo dentro de la sesión (avanzados) según cómo salió la primera serie. */
export function feelAdvice(feel: 'sobrado' | 'justo' | 'limite', w: number | null) {
  if (w == null) return null;
  if (feel === 'sobrado') return { tone: 'g', title: `Subí a ${fmtW(roundW(w * 1.025))} kg en las que quedan`, text: 'Te sobró más de lo pedido: +2,5 %.' };
  if (feel === 'limite') return { tone: 'r', title: `Bajá a ${fmtW(roundW(w * 0.95))} kg en las que quedan`, text: 'Te costó más de lo pedido: −5 % para no llegar al fallo.' };
  return { tone: 'i', title: `Seguí con ${fmtW(w)} kg`, text: 'Es justo lo que buscábamos.' };
}

/** Objetivo de la semana en palabras simples. */
export function weekGoal(level: Level, ph: Phase | undefined, weeks: number, goal: Goal = 'hipertrofia') {
  if (!ph) return { title: 'Plan terminado', text: 'Completaste las semanas del plan. Tu profe arma el próximo bloque.' };
  if (ph.deload) return { title: 'Semana de descarga', text: 'La mitad de las series y todo liviano. Es parte del plan: recuperás para la próxima ola.' };
  if (level === 'principiante') return { title: 'Subir de a poco', text: 'Si completás todas las reps, la semana que viene sumamos un poquito de peso. Si no llegás, repetimos el peso: no pasa nada.' };
  if (level === 'avanzado') {
    if (ph.label === 'acumulacion') return { title: 'Bloque de acumulación', text: 'Volumen alto con pesos moderados, lejos del fallo. Los básicos van 3 veces: día de hipertrofia, día de técnica (singles livianos) y día de fuerza. Al terminar el bloque te hago 5 preguntas para ver si toca descarga.' };
    if (ph.label === 'intensificacion') return { title: 'Bloque de intensificación', text: 'Cada semana un poco más de peso y menos reps. El esfuerzo sube: las últimas series quedan cerca del límite.' };
    if (goal === 'fuerza') return ph.week === weeks
      ? { title: 'Semana de prueba de 1RM', text: 'Los primeros días, singles livianos para llegar fresco. El último día de cada básico, subís con singles hasta tu máximo con buena técnica. El resto va liviano.' }
      : { title: 'Afinar', text: 'La mitad de las series, con pocas reps (1–3) y pesos parecidos a los de las últimas semanas: llegás descansado a la prueba de 1RM.' };
    return ph.week === weeks ? { title: 'Semana de marcas', text: 'Una sola serie a tope (AMRAP) en los ejercicios principales para medir cuánto progresaste; el resto va liviano.' } : { title: 'Afinar', text: 'La mitad de las series con pesos parecidos a los de las últimas semanas: llegás descansado a las marcas.' };
  }
  const s = ph.step ?? 0;
  return [
    { title: 'Ola: semana liviana', text: 'Más repeticiones con un peso cómodo. Las próximas dos semanas sube el peso y bajan las reps.' },
    { title: 'Ola: semana media', text: 'Un poco más de peso y menos repeticiones.' },
    { title: 'Ola: semana pesada', text: 'Menos repeticiones y más kilos. Al terminar te hago 5 preguntas para ver si toca descansar.' },
  ][s] ?? { title: 'Ola', text: '' };
}

export const CHECKIN_QUESTIONS = [
  '¿Bajó tu motivación para entrenar?',
  '¿Dormís peor que antes?',
  '¿Los pesos o las reps bajaron sin razón?',
  '¿Tenés más estrés en tu vida diaria?',
  '¿Sentís más molestias en articulaciones?',
];
