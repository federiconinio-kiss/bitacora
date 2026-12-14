/** Superseries: ejercicios seguidos de un día con el mismo valor de `superset` (2 o 3). */
export const SUPERSET_MAX = 3;

type X = { id: string; superset?: number | null };

export interface SupersetInfo<T extends X> { letter: string; index: number; members: T[]; first: boolean; last: boolean }

/** Devuelve, para cada ejercicio que está en una superserie, su grupo (letra A, B…, posición y compañeros). */
export function supersets<T extends X>(list: T[]): Map<string, SupersetInfo<T>> {
  const out = new Map<string, SupersetInfo<T>>();
  let n = 0;
  for (let i = 0; i < list.length; ) {
    const v = list[i].superset;
    let j = i + 1;
    while (v != null && j < list.length && list[j].superset === v) j++;
    if (v != null && j - i >= 2) {
      const members = list.slice(i, j);
      const letter = String.fromCharCode(65 + n++);
      members.forEach((m, k) => out.set(m.id, { letter, index: k, members, first: k === 0, last: k === members.length - 1 }));
    }
    i = j;
  }
  return out;
}

/**
 * Deja los grupos prolijos después de mover, borrar, unir o separar:
 * un grupo de 1 queda suelto y un mismo número en dos tramos separados pasa a ser dos grupos.
 * Devuelve la lista nueva (con los valores corregidos).
 */
export function normalizeSupersets<T extends X>(list: T[]): T[] {
  const res = list.map((e) => ({ ...e }));
  const used = new Set<number>();
  let next = Math.max(0, ...list.map((e) => e.superset ?? 0)) + 1;
  for (let i = 0; i < res.length; ) {
    const v = res[i].superset;
    let j = i + 1;
    while (v != null && j < res.length && res[j].superset === v) j++;
    if (v != null) {
      if (j - i < 2) res[i].superset = null;
      else {
        const val = used.has(v) ? next++ : v;
        used.add(val);
        for (let k = i; k < j; k++) res[k].superset = val;
      }
    }
    i = j;
  }
  return res;
}

/** Básicos pesados de piernas: en superserie el cansancio general suele bajar la calidad de las series. */
export const HEAVY_RE = /sentadilla|peso muerto|zancada|b[úu]lgara/i;

/** Número que se muestra: los sueltos van 1., 2., 3. y los de una superserie A1, A2… */
export function exLabels<T extends X>(list: T[]): Map<string, string> {
  const g = supersets(list);
  const out = new Map<string, string>();
  let n = 0;
  for (const e of list) {
    const x = g.get(e.id);
    out.set(e.id, x ? `${x.letter}${x.index + 1}` : `${++n}.`);
  }
  return out;
}
