/** Ayudas de presentación del plan (sin servidor): proyección, textos cortos de cada celda. */
import { autoIncrement, autoModel, blockRole, computePhases, fmtW, incrementOf, MODEL_LABEL, modelOf, simulate, type Level, type Model, type Phase, type RexCfg, type Target, type TargetKind } from './engine';

export const KIND_SHORT: Record<TargetKind, string> = {
  start: 'inicio', up: 'sube', keep: 'repite', reps: '+reps', repeat: 'repite', deload: 'descarga', taper: 'afina', amrap: 'marcas',
};

/** Texto compacto para una celda: "52,5 kg" + "3×8". */
export function cellParts(t: Pick<Target, 'weight' | 'reps' | 'reps_max' | 'sets' | 'kind' | 'proj'>) {
  const w = t.weight == null ? 'a elegir' : `${fmtW(t.weight)} kg`;
  const scheme = t.kind === 'amrap' ? 'máx. reps' : t.proj != null ? `${t.sets}×${t.proj}` : `${t.sets}×${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}`;
  return { w, scheme };
}

/** Fases que se muestran al armar la rutina (sin chequeos todavía: se asume descarga cada 4). */
export const projectedPhases = (level: Level, weeks: number): Phase[] => computePhases(level, weeks, level !== 'principiante', []);

/** Proyección asumiendo que completa todo. null = ejercicio manual. */
export function project(level: Level, cfg: RexCfg, phases: Phase[], upto = phases.length) {
  return simulate({ level, cfg, phases, upto, assume: 'realistic' });
}

/** Explicación en una línea de cómo progresa un ejercicio. */
export function modelWhy(level: Level, cfg: RexCfg) {
  const m: Model = modelOf(level, cfg);
  const inc = fmtW(incrementOf(level, cfg));
  const mid = Math.round((cfg.rep_min + cfg.rep_max) / 2);
  switch (m) {
    case 'lineal': return `Si completa ${cfg.sets}×${cfg.rep_max} sube ${inc} kg; si no, repite el peso.`;
    case 'ola': return `Olas de 3 semanas: ${cfg.rep_max} → ${mid} → ${cfg.rep_min} reps, +${inc} kg por semana.`;
    case 'doble': return `Mismo peso sumando reps hasta ${cfg.sets}×${cfg.rep_max}; ahí sube ${inc} kg.`;
    case 'bloque': {
      const r = blockRole(cfg);
      return r === 'tec' ? `Día de técnica: singles livianos (3×1), +${inc} kg cuando toca; la anteúltima semana afina.`
        : r === 'fue' ? `Día de fuerza: ${cfg.rep_max} → ${Math.max(1, cfg.rep_max - 2)} reps subiendo ${inc} kg; en intensificación vuelve a ${cfg.rep_max} y la última semana es el test AMRAP.`
        : `Día de hipertrofia: ${cfg.rep_max} → ${Math.max(cfg.rep_min, cfg.rep_max - 2)} reps subiendo ${inc} kg; en intensificación baja a 6 y 5 reps con una serie menos.`;
    }
    default: return 'Sin objetivos semanales: lo ajustás vos, como hasta ahora.';
  }
}

export const autoLabel = (level: Level, cfg: Pick<RexCfg, 'exercise'>) => `Automático: ${MODEL_LABEL[autoModel(level, cfg.exercise)]}`;
export const autoInc = (level: Level, cfg: Pick<RexCfg, 'exercise' | 'progression'>) => autoIncrement(modelOf(level, cfg), cfg.exercise);
