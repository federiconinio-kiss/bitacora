/** Ayudas de presentación del plan (sin servidor): proyección, textos cortos de cada celda. */
import { autoIncrement, autoModel, blockRole, isBasic, computePhases, fmtW, incrementOf, MODEL_LABEL, modelOf, simulate, type Goal, type Level, type Model, type Phase, type RexCfg, type Target, type TargetKind } from './engine';

export const KIND_SHORT: Record<TargetKind, string> = {
  start: 'inicio', up: 'sube', keep: 'repite', hold: 'mantiene', reps: '+reps', repeat: 'repite', adjust: 'baja', deload: 'descarga', taper: 'afina', amrap: 'marcas', max: '1RM',
};

/** Texto compacto para una celda: "52,5 kg" + "3×8". */
export function cellParts(t: Pick<Target, 'weight' | 'reps' | 'reps_max' | 'sets' | 'kind' | 'proj'>) {
  const w = t.weight == null ? 'a elegir' : `${fmtW(t.weight)} kg`;
  const scheme = t.kind === 'amrap' ? 'máx. reps' : t.kind === 'max' ? 'prueba 1RM' : t.proj != null ? `${t.sets}×${t.proj}` : `${t.sets}×${t.reps}${t.reps_max && t.reps_max !== t.reps ? `–${t.reps_max}` : ''}`;
  return { w, scheme };
}

/** Fases que se muestran al armar la rutina (sin chequeos todavía: se asume descarga cada 4). */
export const projectedPhases = (level: Level, weeks: number): Phase[] => computePhases(level, weeks, level !== 'principiante', []);

/** Proyección asumiendo que completa todo. null = ejercicio manual. */
export function project(level: Level, cfg: RexCfg, phases: Phase[], upto = phases.length, peers?: RexCfg[], goal?: Goal) {
  return simulate({ level, cfg, phases, upto, assume: 'realistic', peers, goal });
}

/** Explicación en una línea de cómo progresa un ejercicio. */
export function modelWhy(level: Level, cfg: RexCfg, goal: Goal = 'hipertrofia') {
  const test = goal === 'fuerza' ? 'la prueba de 1RM' : 'el test AMRAP';
  const sets = ` Series: ${cfg.sets} → ${cfg.sets + 2} en la acumulación y ${cfg.sets + 1} → ${cfg.sets} en la intensificación.`;
  const m: Model = modelOf(level, cfg);
  const inc = fmtW(incrementOf(level, cfg));
  const mid = Math.round((cfg.rep_min + cfg.rep_max) / 2);
  switch (m) {
    case 'lineal': return `Si completa ${cfg.sets}×${cfg.rep_max} sube ${inc} kg; si no, repite el peso.`;
    case 'ola': return `Olas de 3 semanas: ${cfg.rep_max} → ${mid} → ${cfg.rep_min} reps, +${inc} kg por semana.`;
    case 'doble': return `Mismo peso sumando reps hasta ${cfg.sets}×${cfg.rep_max}; ahí sube ${inc} kg.${level === 'avanzado' ? ' Las series suben en la acumulación (+1 en las semanas 3 y 5) y bajan en la intensificación; mantiene las reps altas, afina con la mitad de las series y un peso parecido, y la última semana es mantenimiento.' : ''}`;
    case 'bloque': {
      if (!isBasic(cfg.exercise)) {
        const ir = cfg.rep_min >= 6 ? Math.max(cfg.rep_min - 2, Math.ceil(cfg.rep_min * 0.7)) : cfg.rep_min;
        return `Compuesto secundario: sube ${inc} kg en acumulación dentro de su rango; en intensificación baja hasta ${ir} reps con más peso; afina y la última semana es ${goal === 'hipertrofia' && /^press militar/i.test(cfg.exercise.name) ? 'el test AMRAP' : 'mantenimiento'}.${sets}`;
      }
      const r = blockRole(cfg);
      return (r === 'tec' ? `Día de técnica: singles livianos, +${inc} kg cuando toca; la anteúltima semana afina.`
        : r === 'fue' ? `Día de fuerza: ${cfg.rep_max} → ${Math.max(1, cfg.rep_max - 2)} reps subiendo ${inc} kg; en intensificación vuelve un escalón y sube con ${cfg.rep_max} → ${Math.max(1, cfg.rep_max - 3)} reps; afina y la última semana es ${test}.`
        : `Día de hipertrofia: ${cfg.rep_max} → ${Math.max(cfg.rep_min, cfg.rep_max - 2)} reps subiendo ${inc} kg; en intensificación ${cfg.rep_max} → ${Math.max(1, cfg.rep_max - 4)} reps con más carga cada semana (si no tiene día de fuerza, acá se hace ${test}).`) + sets;
    }
    default: return 'Sin objetivos semanales: lo ajustás vos, como hasta ahora.';
  }
}

export const autoLabel = (level: Level, cfg: Pick<RexCfg, 'exercise'>) => `Automático: ${MODEL_LABEL[autoModel(level, cfg.exercise)]}`;
export const autoInc = (level: Level, cfg: Pick<RexCfg, 'exercise' | 'progression'>) => autoIncrement(modelOf(level, cfg), cfg.exercise);
