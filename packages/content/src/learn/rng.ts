/** Seeded pseudo-random numbers (mulberry32): the same seed always builds the same exercise. */
export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  sample<T>(items: readonly T[], n: number): T[];
  /** Whole-dollar amount between min and max (in dollars), in multiples of `step`, returned in cents. */
  money(min: number, max: number, step?: number): number;
}

export function rng(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const shuffle = <T>(items: readonly T[]) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
  };
  return {
    next,
    int,
    pick: <T>(items: readonly T[]) => items[int(0, items.length - 1)] as T,
    shuffle,
    sample: <T>(items: readonly T[], n: number) => shuffle(items).slice(0, Math.min(n, items.length)),
    money: (min, max, step = 50) => int(Math.ceil(min / step), Math.floor(max / step)) * step * 100,
  };
}

/** A fresh seed for "try another version". */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);
