// Corre sesiones (semana por semana) contra el motor real: lo que ve el alumno al terminar cada ejercicio
// y lo que le toca la semana siguiente. Lo usan las pruebas de casos reales (engine-cases.test.ts).
import {
  computePhases, evaluate, floorOf, incrementOf, liveVerdict, modelOf, simulate,
  type Level, type Outcome, type RexCfg, type Target,
} from '../src/lib/plan/engine.ts';

export type Sets = [number, number][]; // [peso, reps] por serie; reps 0 = no la hizo
export interface Scenario {
  level: Level;
  cfg: RexCfg;
  weeks: Sets[]; // lo que hizo en las semanas 1, 2, …
}
export interface Step { week: number; target: Target; verdict: { tone: string; title: string; text: string } | null; status: string }
export interface Result { steps: Step[]; next: Target; plan: Target[] }

export function run(s: Scenario): Result {
  const model = modelOf(s.level, s.cfg);
  const inc = incrementOf(s.level, s.cfg);
  const phases = computePhases(s.level, 12, s.level !== 'principiante', []);
  const outcomes: Record<number, Outcome> = {};
  const steps: Step[] = [];
  let plan = simulate({ level: s.level, cfg: s.cfg, phases, upto: 12, outcomes })!;
  s.weeks.forEach((sets, i) => {
    const k = i + 1;
    const t = plan[k - 1];
    const prev = i > 0 ? s.weeks[i - 1] : null;
    // Como la sesión del alumno: reps de la vez anterior sólo de series con el peso de esta semana o más,
    // y no de las que hoy hace con menos peso que esa vez.
    const prevAt = prev ? prev.map(([w, r], j) => ({ n: j + 1, w, r })).filter((x) => x.r > 0 && x.w >= (t.weight ?? 0) - 0.01 && x.w <= (sets[x.n - 1]?.[0] ?? t.weight ?? 0) + 0.01) : [];
    const prevBySet = prevAt.length ? Object.fromEntries(prevAt.map((x) => [x.n, x.r])) : null;
    const lastWaveStep = model === 'ola' && phases[k - 1]?.step === 2;
    const verdict = liveVerdict(s.level, model, t, sets.map(([, r]) => r || null), sets.map(([w]) => w), prevBySet, lastWaveStep, inc, i > 0 ? floorOf(steps[i - 1].target, outcomes[k - 1]) : null);
    const o = evaluate(t, model, sets.map(([w, r], j) => ({ set_number: j + 1, weight: w, reps: r || null, skipped: !r })));
    outcomes[k] = o;
    steps.push({ week: k, target: t, verdict, status: o.status });
    plan = simulate({ level: s.level, cfg: s.cfg, phases, upto: 12, outcomes })!;
  });
  return { steps, next: plan[s.weeks.length], plan };
}

export const fmtT = (t: Target) => `${t.weight ?? '?'} × ${t.sets}×${t.reps}${t.reps_max ? `–${t.reps_max}` : ''} (${t.kind})`;
