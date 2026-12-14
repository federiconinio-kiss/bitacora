import type { Level } from '@/lib/types';
import type { Goal } from '@/lib/plan/engine';
import { HELMS } from '@/lib/helms';
import { templateById } from '@/lib/templates';

const LV: Record<Level, string> = { principiante: 'principiante', intermedio: 'intermedio', avanzado: 'avanzado' };

/** Recomendaciones de Eric Helms para un objetivo y un nivel. */
export default function HelmsCard({ level, goal, onTemplate }: { level: Level; goal: Goal; onTemplate?: (id: string) => void }) {
  const h = HELMS[goal][level];
  const tpl = templateById(h.plantilla);
  const rows: [string, string][] = [
    ['Días y frecuencia', h.dias], ['Volumen', h.volumen], ['Repeticiones', h.reps], ['Esfuerzo', h.esfuerzo],
    ['Progresión', h.progresion], ['Descarga', h.descarga],
  ];
  return (
    <div className="notice green stack" style={{ gap: 6 }}>
      <b>Eric Helms recomienda para {goal === 'fuerza' ? 'fuerza' : 'hipertrofia'}, nivel {LV[level]}</b>
      <dl className="helms-dl small" style={{ margin: 0 }}>
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {tpl && (
        <p className="small" style={{ margin: 0 }}>
          Plantilla que cumple estas pautas: <b>{tpl.name}</b>
          {onTemplate && <> · <button type="button" className="btn ghost sm" onClick={() => onTemplate(tpl.id)}>Ver</button></>}
        </p>
      )}
      <p className="type" style={{ margin: 0 }}>Fuente: The Muscle &amp; Strength Pyramid: Entrenamiento. RPE = esfuerzo de 1 a 10 (10 = al fallo).</p>
    </div>
  );
}
