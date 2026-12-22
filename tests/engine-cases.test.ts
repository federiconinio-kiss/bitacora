// Sesiones reales y raras contra el motor: qué ve el alumno al terminar el ejercicio y qué le toca la semana que viene.
// Correr con `npm test`. Cada caso nuevo que aparezca en el gimnasio se agrega acá.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, fmtT, type Scenario, type Sets } from './harness.ts';

const SQ = { name: 'Sentadilla libre', muscle_group: 'Cuádriceps', equipment: 'Barra', kind: 'compuesto' as const };
const PH = { name: 'Press de hombros en máquina', muscle_group: 'Hombros', equipment: 'Máquina', kind: 'compuesto' as const };
const EL = { name: 'Elevaciones laterales en polea', muscle_group: 'Hombros', equipment: 'Polea', kind: 'aislamiento' as const };
const JU = { name: 'Jalón unilateral en polea', muscle_group: 'Espalda', equipment: 'Polea', kind: 'compuesto' as const };
const JN = { name: 'Jalón al pecho agarre neutro', muscle_group: 'Espalda', equipment: 'Polea', kind: 'compuesto' as const };
const PBM = { name: 'Press de banca con mancuernas', muscle_group: 'Pecho', equipment: 'Mancuernas', kind: 'compuesto' as const };
const CF = { name: 'Curl femoral acostado', muscle_group: 'Isquiotibiales', equipment: 'Máquina', kind: 'aislamiento' as const };

// Principiante, sentadilla 3×5 con 60 kg (lineal, +5).
const lin = (...weeks: Sets[]): Scenario => ({ level: 'principiante', cfg: { sets: 3, rep_min: 5, rep_max: 5, target_weight: 60, exercise: SQ }, weeks });
// Intermedio, press de hombros 3×6–10 con 35 kg (ola 10 → 8 → 6, +2,5).
const ola = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 3, rep_min: 6, rep_max: 10, target_weight: 35, exercise: PH }, weeks });
// Intermedio, elevaciones 4×12–20 con 12,5 kg (doble, +2,5).
const dob = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 4, rep_min: 12, rep_max: 20, target_weight: 12.5, exercise: EL }, weeks });
// Intermedio, curl femoral 3×12–15 con 25 kg (doble, +2,5).
const dob3 = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 3, rep_min: 12, rep_max: 15, target_weight: 25, exercise: CF }, weeks });

// Fede, 21/12: jalón unilateral 3×10–15 con 40 kg (ola 15 → 13 → 10, +5).
const jun = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 3, rep_min: 10, rep_max: 15, target_weight: 40, increment: 5, exercise: JU }, weeks });
// Fede, 21/12: jalón al pecho neutro 3×8–12 con 100 kg (ola 12 → 10 → 8, +5).
const jne = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 3, rep_min: 8, rep_max: 12, target_weight: 100, increment: 5, exercise: JN }, weeks });
// Fede, 21/12: press de banca con mancuernas 3×8–12 con 32,5 kg (ola, salto automático).
const pbm = (...weeks: Sets[]): Scenario => ({ level: 'intermedio', cfg: { sets: 3, rep_min: 8, rep_max: 12, target_weight: 32.5, exercise: PBM }, weeks });

type Expect = { next: string; says?: RegExp; notSays?: RegExp; status?: 'hit' | 'fail' };
const CASES: [string, Scenario, Expect][] = [
  // ---------- Lineal ----------
  ['L1 cumple', lin([[60, 5], [60, 5], [60, 5]]), { next: '65 × 3×5 (up)', says: /Superado/ }],
  ['L2 falta 1 rep', lin([[60, 5], [60, 5], [60, 4]]), { next: '60 × 3×5 (keep)', says: /repetís 60 kg/ }],
  ['L3 dos series con más peso', lin([[60, 5], [65, 5], [65, 5]]), { next: '70 × 3×5 (up)', says: /La semana que viene: 70 kg/ }],
  ['L4 una sola serie con más peso no mueve la base', lin([[60, 5], [60, 5], [70, 5]]), { next: '65 × 3×5 (up)' }],
  ['L5 todas las reps pero con menos peso', lin([[55, 5], [55, 5], [55, 5]]), { next: '60 × 3×5 (keep)', says: /Hoy usaste 55 kg/, notSays: /No llegaste a 5|Para que cuente|no cuenta/ }],
  ['L6 una serie con menos peso', lin([[60, 5], [60, 5], [55, 5]]), { next: '60 × 3×5 (keep)', says: /1 serie con menos peso/ }],
  ['L7 menos peso y menos reps', lin([[55, 5], [55, 4], [55, 3]]), { next: '60 × 3×5 (keep)', says: /hoy usaste 55/ }],
  ['L8 sólo 2 de 3 series', lin([[60, 5], [60, 5], [60, 0]]), { next: '60 × 3×5 (keep)', status: 'fail' }],
  ['L9 muchas más reps que las pedidas', lin([[60, 8], [60, 8], [60, 8]]), { next: '65 × 3×5 (up)' }],
  ['L10 se traba dos semanas → descarga −10 %', lin([[60, 5], [60, 5], [60, 5]], [[65, 5], [65, 4], [65, 3]], [[65, 5], [65, 4], [65, 4]]), { next: '57.5 × 3×5 (deload)', says: /descarga −10 %/ }],
  ['L11 más peso con 1 rep menos no corre la base', lin([[60, 5], [67.5, 4], [67.5, 4]]), { next: '65 × 3×5 (up)' }],
  ['L12 lejos de las reps → baja', lin([[60, 2], [60, 2], [60, 1]]), { next: '50 × 3×5 (adjust)', says: /bajá a 50 kg/ }],
  ['L13 después de bajar, vuelve a subir', lin([[60, 2], [60, 2], [60, 1]], [[50, 5], [50, 5], [50, 5]]), { next: '55 × 3×5 (up)' }],
  ['L14 a 2 reps de lo pedido no baja', lin([[60, 3], [60, 3], [60, 3]]), { next: '60 × 3×5 (keep)', notSays: /bajá/ }],
  // ---------- Ola ----------
  ['O1 cumple', ola([[35, 10], [35, 10], [35, 10]]), { next: '37.5 × 3×8 (up)', says: /Cumplido/ }],
  ['O2 todas las reps con menos peso (máquina ocupada)', ola([[30, 10], [30, 10], [30, 10]]), { next: '35 × 3×10 (keep)', says: /Buen trabajo.*Hoy usaste 30 kg/s, notSays: /No llegaste|Para que cuente|no cuenta/ }],
  ['O3 cumple 2 de 3', ola([[35, 10], [35, 10], [35, 8]]), { next: '35 × 3×10 (keep)', says: /repetís 35 kg × 3×10/, notSays: /menos reps/ }],
  ['O4 dos series con más peso: la ola se corre', ola([[35, 10], [40, 10], [40, 10]]), { next: '42.5 × 3×8 (up)', says: /42,5 kg/ }],
  ['O5 cierra la ola → descarga', ola([[35, 10], [35, 10], [35, 10]], [[37.5, 8], [37.5, 8], [37.5, 8]], [[40, 6], [40, 6], [40, 6]]), { next: '35 × 2×6 (deload)', says: /Cerraste la ola/ }],
  ['O6 falla la última semana de la ola', ola([[35, 10], [35, 10], [35, 10]], [[37.5, 8], [37.5, 8], [37.5, 8]], [[40, 6], [40, 5], [40, 4]]), { next: '35 × 2×6 (deload)', says: /No cerraste la ola/, notSays: /repetís 40/ }],
  ['O7 más reps con el mismo peso', ola([[35, 14], [35, 13], [35, 12]]), { next: '37.5 × 3×8 (up)' }],
  ['O8 semana 1 floja, semana 2 cumple', ola([[30, 10], [30, 10], [30, 10]], [[35, 10], [35, 10], [35, 10]]), { next: '37.5 × 3×6 (up)' }],
  ['O9 lejos de las reps → baja y la ola sigue desde ahí', ola([[35, 6], [35, 5], [35, 4]]), { next: '30 × 3×8 (adjust)', says: /bajá a 30 kg/ }],
  ['O10 después de bajar, la ola sigue subiendo', ola([[35, 6], [35, 5], [35, 4]], [[30, 8], [30, 8], [30, 8]]), { next: '32.5 × 3×6 (up)' }],
  ['O11 a 2 reps de lo pedido no baja', ola([[35, 8], [35, 8], [35, 7]]), { next: '35 × 3×10 (keep)', notSays: /bajá/ }],
  ['O12 Fede jalón unilateral: 40×15 y con 45 sólo 8 → no baja de 40', jun([[40, 15], [40, 15], [40, 15]], [[45, 8], [45, 8], [45, 8]]), { next: '40 × 3×15 (adjust)', says: /volvé a 40 kg × 15/, notSays: /35/ }],
  ['O13 después de volver a 40, la ola siguiente arranca sin salto', jun([[40, 15], [40, 15], [40, 15]], [[45, 8], [45, 8], [45, 8]], [[40, 15], [40, 15], [40, 15]]), { next: '40 × 2×10 (deload)' }],
  ['O14 Fede jalón neutro: 105 × 10, 8, 8 → repite 105 × 3×10', jne([[100, 12], [100, 12], [100, 12]], [[105, 10], [105, 8], [105, 8]]), { next: '105 × 3×10 (keep)', says: /repetís 105 kg × 3×10/, notSays: /menos reps|bajá/ }],
  ['O15 Fede banca mancuernas: 37,5 × 3×10 con 35 pautado → 40 (no 39,5)', pbm([[32.5, 12], [32.5, 12], [32.5, 12]], [[37.5, 10], [37.5, 10], [37.5, 10]]), { next: '40 × 3×8 (up)', says: /La semana que viene: 40 kg/, notSays: /39,5/ }],
  // ---------- Doble ----------
  ['D1 una serie con más peso + 3 al techo', dob([[15, 12], [12.5, 20], [12.5, 20], [12.5, 20]]), { next: '15 × 4×12–20 (up)', says: /Alcanza para subir/, notSays: /\+\d+ reps/ }],
  ['D2 3 de 4 al techo', dob([[12.5, 20], [12.5, 20], [12.5, 20], [12.5, 15]]), { next: '15 × 4×12–20 (up)', says: /3 de 4/ }],
  ['D3 sumó reps', dob([[12.5, 14], [12.5, 13], [12.5, 12], [12.5, 12]], [[12.5, 16], [12.5, 14], [12.5, 13], [12.5, 12]]), { next: '12.5 × 4×12–20 (reps)', says: /\+4 reps con 12,5 kg/ }],
  ['D4 no sumó', dob([[12.5, 14], [12.5, 13], [12.5, 12], [12.5, 12]], [[12.5, 14], [12.5, 13], [12.5, 12], [12.5, 12]]), { next: '12.5 × 4×12–20 (keep)' }],
  ['D5 perdió reps', dob([[12.5, 16], [12.5, 14], [12.5, 13], [12.5, 12]], [[12.5, 14], [12.5, 13], [12.5, 12], [12.5, 12]]), { next: '12.5 × 4×12–20 (keep)', notSays: /\+/ }],
  ['D6 3 al techo pero una serie con menos peso', dob([[12.5, 20], [12.5, 20], [12.5, 20], [10, 20]]), { next: '12.5 × 4×12–20 (keep)', says: /Bajaste el peso en 1 serie/ }],
  ['D7 no llega al piso del rango (Milagros)', dob3([[25, 7], [25, 7], [20, 10]]), { next: '20 × 3×12–15 (adjust)', says: /bajá a 20 kg/ }],
  ['D8 cerca del piso', dob3([[25, 11], [25, 11], [25, 10]]), { next: '22.5 × 3×12–15 (adjust)' }],
  ['D9 una serie llega al piso', dob3([[25, 12], [25, 10], [25, 9]]), { next: '25 × 3×12–15 (keep)' }],
  ['D10 todas con más peso, sin techo: sigue con ese peso', dob([[15, 14], [15, 13], [15, 12], [15, 12]]), { next: '15 × 4×12–20 (up)', says: /seguís con ese peso/ }],
  ['D11 todas con más peso y techo', dob([[15, 20], [15, 20], [15, 20], [15, 20]]), { next: '17.5 × 4×12–20 (up)' }],
  ['D12 pasó el techo', dob([[12.5, 25], [12.5, 24], [12.5, 22], [12.5, 21]]), { next: '15 × 4×12–20 (up)' }],
  ['D13 sólo 2 de 4 series', dob([[12.5, 20], [12.5, 20], [12.5, 0], [12.5, 0]]), { next: '12.5 × 4×12–20 (keep)', status: 'fail' }],
  ['D14 todas con menos peso', dob3([[20, 15], [20, 15], [20, 15]]), { next: '25 × 3×12–15 (keep)', says: /hoy usaste 20/ }],
  ['D15 Fede: 15 × 12 la semana pasada, hoy baja a 12,5', dob([[15, 12], [15, 12], [15, 12], [15, 12]], [[15, 12], [12.5, 20], [12.5, 20], [12.5, 20]]), { next: '15 × 4×12–20 (keep)', notSays: /\+\d+ reps/ }],
];

const kgIn = (s: string, re: RegExp) => { const m = s.match(re); return m ? Number(m[1].replace(',', '.')) : null; };

for (const [name, sc, ex] of CASES) {
  test(name, () => {
    const r = run(sc);
    const last = r.steps[r.steps.length - 1];
    assert.equal(fmtT(r.next), ex.next, `semana que viene (${r.next.note})`);
    if (ex.status) assert.equal(last.status, ex.status);
    const v = last.verdict;
    const txt = v ? `${v.title} — ${v.text}` : '';
    if (ex.says) assert.match(txt, ex.says);
    if (ex.notSays) assert.doesNotMatch(txt, ex.notSays);
    // Reglas para todos los mensajes: sin basura, números con coma y el peso que promete es el que le toca.
    assert.doesNotMatch(txt + r.next.note, /NaN|undefined|null|\d\.\d/, 'texto mal formado');
    if (v && r.next.kind !== 'deload' && r.next.kind !== 'taper') {
      const promised = kgIn(v.title, /(?:La próxima|La semana que viene|[Ss]eguís con|repetís)[^\d]*(\d+(?:,\d+)?) kg/);
      if (promised != null) assert.equal(promised, r.next.weight, `el mensaje promete ${promised} kg y le toca ${r.next.weight}`);
    }
  });
}
