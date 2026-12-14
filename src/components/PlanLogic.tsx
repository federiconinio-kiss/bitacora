import type { Level } from '@/lib/types';
import type { Goal } from '@/lib/plan/engine';
import { planLogic } from '@/lib/helms';

/** "¿Cómo calcula la app…?": la lógica de la proyección (series, reps y pesos) en palabras. */
export default function PlanLogic({ level, goal, who }: { level: Level; goal: Goal; who: 'profe' | 'alumno' }) {
  const items = planLogic(level, goal)[who];
  return (
    <details className="plan-logic">
      <summary>{who === 'profe' ? '¿Cómo calcula la app la proyección?' : '¿Cómo sube mi plan?'}</summary>
      <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 20 }}>
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
      {who === 'profe' && <p className="type" style={{ margin: '6px 0 0' }}>En la tabla de la proyección («Ver las semanas de cada ejercicio»), tocá cualquier celda: abajo del ejercicio aparece el motivo de esa semana.</p>}
      {who === 'alumno' && <p className="type" style={{ margin: '6px 0 0' }}>Con lo que anotás, la app propone la semana siguiente y tu profe la revisa.</p>}
    </details>
  );
}
