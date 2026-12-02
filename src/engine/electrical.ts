/**
 * Базовые электротехнические расчёты: цепи постоянного тока и мощности переменного тока.
 */

export type Phase = 1 | 3;

export interface DcInput {
  U?: number | null; // В
  I?: number | null; // А
  R?: number | null; // Ом
  P?: number | null; // Вт
}

export interface DcResult {
  U: number;
  I: number;
  R: number;
  P: number;
}

/** Решает цепь постоянного тока по двум известным величинам (закон Ома + мощность). */
export function solveDc(input: DcInput): DcResult | null {
  const { U, I, R, P } = input;
  const has = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
  try {
    if (has(U) && has(I)) return { U, I, R: I === 0 ? Infinity : U / I, P: U * I };
    if (has(U) && has(R)) return { U, R, I: R === 0 ? Infinity : U / R, P: U * U / R };
    if (has(I) && has(R)) return { I, R, U: I * R, P: I * I * R };
    if (has(P) && has(U)) return { P, U, I: U === 0 ? Infinity : P / U, R: (U * U) / P };
    if (has(P) && has(I)) return { P, I, U: I === 0 ? Infinity : P / I, R: P / (I * I) };
    if (has(P) && has(R)) return { P, R, I: Math.sqrt(P / R), U: Math.sqrt(P * R) };
    return null;
  } catch {
    return null;
  }
}

export interface AcInput {
  phase: Phase;
  U?: number | null; // линейное напряжение, В (для 1-фазы — напряжение сети)
  I?: number | null; // А
  cosPhi?: number | null;
  P?: number | null; // активная, Вт
  S?: number | null; // полная, ВА
}

export interface AcResult {
  phase: Phase;
  U: number;
  I: number;
  cosPhi: number;
  P: number;
  S: number;
  Q: number;
}

/**
 * Расчёт мощности переменного тока. Достаточно двух из (U, I, P/S) и cosφ (по умолчанию 1).
 * Для 3 фаз: S = √3·U·I, P = S·cosφ, Q = S·sinφ. Для 1 фазы: S = U·I.
 */
export function solveAc(input: AcInput): AcResult | null {
  const phase: Phase = input.phase === 1 ? 1 : 3;
  const cosPhi = clamp01(input.cosPhi ?? 1);
  const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
  const k = phase === 3 ? Math.sqrt(3) : 1;
  const has = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

  let U = input.U;
  let I = input.I;
  let S = input.S;
  let P = input.P;

  try {
    if (has(P) && !has(S)) S = P / cosPhi;
    if (has(S) && !has(P)) P = S * cosPhi;

    if (has(U) && has(I)) {
      S = k * U * I;
      P = S * cosPhi;
    } else if (has(U) && has(S)) {
      I = S / (k * U);
      P = S * cosPhi;
    } else if (has(I) && has(S)) {
      U = S / (k * I);
      P = S * cosPhi;
    } else {
      return null;
    }
    return { phase, U, I, cosPhi, P, S, Q: S * sinPhi };
  } catch {
    return null;
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0.01, v));
}

/** Расчётный ток по активной мощности: I = P / (√3·U·cosφ) для 3 фаз, P/(U·cosφ) для 1 фазы. */
export function currentFromPower(P: number, U: number, phase: Phase, cosPhi = 1): number {
  return phase === 3 ? P / (Math.sqrt(3) * U * cosPhi) : P / (U * cosPhi);
}

/** Удельное сопротивление при рабочей температуре (Ом·мм²/м): медь ≈ 0,018, алюминий ≈ 0,028. */
export const RESISTIVITY: Record<'cu' | 'al', number> = { cu: 0.018, al: 0.028 };

export type Material = 'cu' | 'al';

export const MATERIAL_NAMES: Record<Material, string> = { cu: 'медь', al: 'алюминий' };

/** Активное сопротивление линии, Ом. */
export function lineResistance(L_m: number, S_mm2: number, material: Material, nParallel = 1): number {
  return (RESISTIVITY[material] * L_m) / (S_mm2 * nParallel);
}

/** Реактивное сопротивление линии, Ом (x0 — Ом/км). */
export function lineReactance(L_m: number, x0_ohm_per_km: number, nParallel = 1): number {
  return (x0_ohm_per_km * L_m) / 1000 / nParallel;
}

export const SQRT3 = Math.sqrt(3);
export const SQRT2 = Math.sqrt(2);
export const OMEGA = 2 * Math.PI * 50;

/** Стандартные номинальные токи аппаратов защиты (автоматы, предохранители), А. */
export const STANDARD_BREAKER_RATINGS = [
  0.5, 1, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320,
  400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300,
];

export function nextStandardRating(I: number): number | null {
  const r = STANDARD_BREAKER_RATINGS.find((x) => x >= I);
  return r ?? null;
}

/** Характеристика автомата по ПУЭ/ГОСТ IEC 60898: B (3–5·In), C (5–10·In), D (10–20·In). */
export const BREAKER_CURVES: { id: 'B' | 'C' | 'D'; name: string; range: string; note: string }[] = [
  { id: 'B', name: 'B', range: '3–5·Iн', note: 'освещение, линии большой длины, низкие токи КЗ' },
  { id: 'C', name: 'C', range: '5–10·Iн', note: 'смешанные нагрузки, группы розеток' },
  { id: 'D', name: 'D', range: '10–20·Iн', note: 'электродвигатели, большие пусковые токи' },
];
