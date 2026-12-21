/**
 * Recomendaciones de Eric Helms (The Muscle & Strength Pyramid: Entrenamiento) por objetivo y nivel,
 * y la explicación en palabras de cómo la app proyecta el plan.
 */
import type { Level } from './types';
import type { Goal } from './plan/engine';

export const GOALS: { key: Goal; label: string }[] = [
  { key: 'hipertrofia', label: 'Hipertrofia / estética' },
  { key: 'fuerza', label: 'Fuerza' },
];

export interface HelmsRec {
  dias: string;
  volumen: string;
  reps: string;
  esfuerzo: string;
  progresion: string;
  descarga: string;
  /** Plantilla que cumple estas recomendaciones. */
  plantilla: string;
}

export const HELMS: Record<Goal, Record<Level, HelmsRec>> = {
  hipertrofia: {
    principiante: {
      dias: '3–4 días; cada grupo 2–3 veces por semana (por ejemplo torso / pierna).',
      volumen: '10–12 series semanales por grupo muscular.',
      reps: 'Alrededor de 2/3 del volumen en 6–12 reps y el resto en rangos más altos (12–15) o más bajos.',
      esfuerzo: 'Compuestos lejos del fallo (RPE 5–8, quedan 2–5 reps); aislamientos más cerca (RPE 7–10).',
      progresion: 'Lineal en todos los ejercicios, cada sesión por su cuenta: +5 kg en sentadilla, peso muerto, bisagras y prensa; +2,5 kg en el resto (también con mancuernas).',
      descarga: 'Sin descargas programadas: dos semanas sin completar → −10 % y volver al peso donde se trabó.',
      plantilla: 'hipertrofia-principiante',
    },
    intermedio: {
      dias: '4–5 días; cada grupo 2–3 veces por semana.',
      volumen: '13–15 series semanales por grupo muscular.',
      reps: 'Mayoría en 6–12 reps; algo de trabajo pesado (3–6) en los compuestos y de 12–20 en aislamientos.',
      esfuerzo: 'Compuestos RPE 6–9; aislamientos RPE 7–10.',
      progresion: 'Olas de 3 semanas en los compuestos (sube la carga, baja 1 rep por semana; 2 en rangos de 8–12). Aislamientos en doble progresión.',
      descarga: 'Chequeo al cerrar cada ola: con 2 o más "sí", la 4.ª semana es descarga. Obligatoria tras 9 semanas seguidas.',
      plantilla: 'hipertrofia-intermedio',
    },
    avanzado: {
      dias: '5–6 días; cada grupo 2–3 veces por semana.',
      volumen: '16–20 series semanales (la acumulación sube de ~12 a ~22).',
      reps: 'Acumulación: 2/3 en 8–12 y 1/3 en 12–15. Intensificación: 2/3 en 6–10 y 1/3 en 4–5.',
      esfuerzo: 'Acumulación RPE 5–8; intensificación hasta RPE 9–9,5.',
      progresion: 'Bloques: acumulación (6 semanas) → descarga si hace falta → intensificación (4) → afinar → marcas con un AMRAP por básico.',
      descarga: 'Chequeo al terminar la acumulación; la semana antes de las marcas se baja el volumen a la mitad.',
      plantilla: 'hipertrofia-avanzado',
    },
  },
  fuerza: {
    principiante: {
      dias: '3–4 días; cada básico (sentadilla, banca, peso muerto) 2–3 veces por semana.',
      volumen: '10–12 series semanales por patrón de movimiento.',
      reps: 'Días distintos en la semana: volumen (4–8 reps), técnica (1–3, livianas) y fuerza (1–5).',
      esfuerzo: 'Volumen RPE 5–8; técnica RPE 4–7; fuerza RPE 7–10. Accesorios 8–15 reps.',
      progresion: 'Lineal: +5 kg sentadilla y peso muerto, +2,5 kg banca; en los accesorios, el salto más chico posible.',
      descarga: 'Sin descargas programadas: dos semanas sin completar → −10 % y volver al peso donde se trabó.',
      plantilla: 'fuerza-principiante',
    },
    intermedio: {
      dias: '4 días: volumen, técnica pesada, fuerza de sentadilla y banca, y peso muerto con una variante de banca.',
      volumen: '13–15 series semanales por patrón; ~70 % del trabajo en los básicos y sus variantes.',
      reps: 'Básicos de fuerza 1–5; volumen 4–8; técnica 1–3. Accesorios 4–8 (compuestos) y 8–15 (máquinas y aislamientos).',
      esfuerzo: 'Fuerza RPE 7–10; volumen 5–8; técnica 4–7.',
      progresion: 'Olas de 3 semanas en todos los básicos (sube la carga, baja 1 rep por semana). Aislamientos en doble progresión.',
      descarga: 'Chequeo al cerrar cada ola: con 2 o más "sí", la 4.ª semana es descarga. Obligatoria tras 9 semanas seguidas.',
      plantilla: 'fuerza-intermedio',
    },
    avanzado: {
      dias: '5–6 días; cada básico 2–3 veces por semana.',
      volumen: '16–20 series semanales por patrón.',
      reps: 'Acumulación: 2/3 en 4–6 y 1/3 en 8–12. Intensificación: 2/3 en 2–5 y 1/3 en 6–10.',
      esfuerzo: 'Acumulación RPE 5–8; intensificación hasta RPE 9–9,5.',
      progresion: 'Bloques: acumulación → descarga si hace falta → intensificación → afinar con 1–3 reps → prueba de 1RM.',
      descarga: 'Chequeo al terminar la acumulación; antes del test, el volumen baja entre 1/3 y 2/3 y la carga no más de un 10 %.',
      plantilla: 'fuerza-avanzado',
    },
  },
};

/** Plantillas que cumplen las recomendaciones de Helms, con su objetivo. */
export const HELMS_TEMPLATES: Record<string, Goal> = Object.fromEntries(
  (Object.keys(HELMS) as Goal[]).flatMap((g) => Object.values(HELMS[g]).map((r) => [r.plantilla, g])),
);

/** Cómo calcula la app la proyección, para el profe (detalle) y el alumno (simple). */
export function planLogic(level: Level, goal: Goal): { profe: string[]; alumno: string[] } {
  if (level === 'principiante') {
    return {
      profe: [
        'Todos los ejercicios (compuestos y aislamientos): progresión lineal, cada sesión por su cuenta. Si completa todas las series y reps, la semana siguiente sube +5 kg (sentadilla, peso muerto, bisagras, prensa) o +2,5 kg (el resto, también con mancuernas). Series y reps no cambian.',
        'Si no completa, repite el peso. Dos semanas seguidas sin completar: baja un 10 % y a la semana siguiente vuelve al peso donde se trabó.',
        'Si se vuelve a trabar, sigue con saltos a la mitad (o sube cada 2 semanas si no hay discos chicos). Al tercer estancamiento conviene pasarlo a intermedio.',
        goal === 'fuerza'
          ? 'Objetivo fuerza: Helms usa los mismos saltos que en hipertrofia. Lo que cambia es la rutina: días de volumen, técnica y fuerza con reps más bajas en los básicos.'
          : 'Objetivo hipertrofia: la mayoría de las series en 6–12 reps; la progresión es la misma que en fuerza.',
        'Si usa más peso que el pautado y cumple (o hace alguna rep menos, pero con un esfuerzo equivalente: mismo 1RM estimado o más), la semana siguiente sigue desde el peso más alto con el que cumplió al menos 2 series: no vuelve atrás. Una sola serie más pesada no mueve el plan, pero se avisa.',
        'La proyección supone que completa cada semana.',
      ],
      alumno: [
        'Si completás todas las series y reps, la semana que viene sube un poco el peso (2, 2,5 o 5 kg). Si usaste más peso del pedido y te salió, seguimos desde ese peso.',
        'Si no llegás, repetís el mismo peso. Si te trabás dos semanas, bajamos un 10 % y después volvés a intentar ese peso.',
      ],
    };
  }
  if (level === 'intermedio') {
    return {
      profe: [
        'Compuestos: olas de 3 semanas. Cada semana sube la carga (+2,5 kg; +5 kg en sentadilla, peso muerto, bisagras y prensa) y baja 1 rep (2 si el rango es de 8 reps o más). La ola siguiente arranca con el salto entero sobre la semana 1 de la anterior (+5 o +2,5 kg).',
        'Al cerrar cada ola el alumno responde el chequeo de 5 preguntas: con 2 o más "sí" la 4.ª semana es descarga (la carga más liviana de la ola, las reps más bajas y 2/3 de las series). Sin respuesta, se proyecta descarga. A las 9 semanas sin descargar, descarga sí o sí.',
        'La ola se juzga por su semana más pesada: si la cumplís, la siguiente sube aunque alguna semana anterior haya salido floja. Si no, arranca entre un 5 y un 10 % abajo y sube con saltos más chicos.',
        'Si usa más peso que el pautado y cumple (o hace alguna rep menos con un esfuerzo equivalente: mismo 1RM estimado o más), toda la ola se corre al peso más alto con el que cumplió al menos 2 series: la semana siguiente sube desde ahí y no vuelve atrás. Ej.: pedía 3×10 con 110 y hizo 110×10, 130×10 y 130×10 → la semana 2 es 3×8 con 135. Una sola serie más pesada no mueve la ola, pero se avisa al profe.',
        'Aislamientos: doble progresión (suma reps con el mismo peso hasta el techo del rango en todas las series, o todas menos una si son 3 o más; ahí sube lo mínimo). Si hace todas las series con más peso, sigue desde ese peso.',
        goal === 'fuerza'
          ? 'Objetivo fuerza: las olas van en todos los básicos, con rangos de 3–5 o 4–6 y un día de técnica liviano. La lógica de la ola es la misma.'
          : 'Objetivo hipertrofia: compuestos en 6–12 reps (con un día más pesado) y aislamientos en 8–20.',
        'La proyección supone que completa cada semana; en doble progresión, que suma 1 rep por serie por semana.',
      ],
      alumno: [
        'Trabajás en olas de 3 semanas: cada semana un poco más de peso y una o dos reps menos. Si usaste más peso del pedido y te salió, la ola sigue desde ese peso.',
        'Al terminar la ola respondés 5 preguntas; si hace falta, la semana siguiente es liviana para recuperar. La ola que sigue arranca más arriba.',
        'En los ejercicios chicos primero sumás reps y después sube el peso.',
      ],
    };
  }
  const fz = goal === 'fuerza';
  return {
    profe: [
      'Acumulación (semanas 1–6): volumen alto y pesos moderados. Los básicos (sentadilla, banca, peso muerto) pueden ir 3 veces: día de hipertrofia (sube ~3 % por semana y baja 1 rep cada 2 semanas), día de técnica (singles livianos, +2,5 kg) y día de fuerza (+2,5 kg por semana, las reps bajan de a poco).',
      'Los demás compuestos suben el peso a un ritmo según el ejercicio y suman 1 rep las semanas que no sube. Los aislamientos van en doble progresión.',
      'Series (igual para fuerza e hipertrofia): Helms sube el volumen de 12 a 22 series por grupo en la acumulación y lo baja a 18, 18, 15 y 12 en la intensificación. Como la app no agrega días, lo hace en cada ejercicio: las series de la rutina son las de la semana 1, +1 en la semana 3 y +1 en la 5 (un ejercicio de 3 series: 3, 3, 4, 4, 5, 5); en la intensificación, 4, 4, 3, 3.',
      'Al terminar la acumulación, chequeo: con 2 o más "sí" (o sin responder) la semana 7 es descarga: 2/3 de las series de la semana 6 y un 5 % menos.',
      `Intensificación (4 semanas, 3 si hubo descarga): más peso y menos reps cada semana (${fz ? 'fuerza de 5 a 2 reps' : 'hipertrofia de ~10 a 6 reps'}), con menos series.`,
      fz
        ? 'Semana 11, afinar: la mitad de las series, 1–3 reps con las cargas de las últimas semanas (el volumen baja, la intensidad no).'
        : 'Semana 11, afinar: la mitad de las series con pesos un 5–10 % por debajo y las mismas reps.',
      fz
        ? 'Semana 12, prueba de 1RM en sentadilla, banca y peso muerto: singles subiendo hasta el máximo; la referencia es el 1RM estimado con la última semana pesada. Los otros días de cada básico, 2 singles livianos (~80 %). El resto, liviano.'
        : 'Semana 12, marcas: un AMRAP al ~87,5 % del 1RM estimado en sentadilla, peso muerto, banca y press militar; con esas reps se calcula el 1RM nuevo. El resto, liviano.',
      'En la sesión, después de la primera serie el alumno marca cómo le salió: sobrado (+2,5 % en las que quedan), justo (igual) o al límite (−5 %).',
    ],
    alumno: [
      'Primero un bloque de volumen: pesos moderados que suben de a poco y, cada dos semanas, una serie más por ejercicio.',
      'Después un bloque de intensidad: cada semana más peso y menos reps, y las series vuelven a bajar.',
      fz
        ? 'Al final, una semana más liviana para llegar fresco y la prueba de tu máximo (1RM).'
        : 'Al final, una semana más liviana y una de marcas: una serie con todas las reps que puedas para medir cuánto progresaste.',
      'Después de la primera serie marcá cómo te salió: la app te dice si subir, mantener o bajar el peso en las que quedan.',
    ],
  };
}
