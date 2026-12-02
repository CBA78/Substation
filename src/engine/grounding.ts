/**
 * Расчёт заземляющего устройства (Приложение 3 / гл. 1.7 ПУЭ).
 *
 * Одиночный вертикальный электрод (стержень) длиной l, диаметром d, верхний конец на глубине h:
 *   Rв = ρ/(2π·l) · [ln(2l/d) + ½·ln((4t+l)/(4t−l))],  t = h + l/2 (глубина до середины).
 * Горизонтальная полоса шириной b (или круглый проводник d), глубина t:
 *   Rг = ρ/(2π·L) · ln(2L²/(b·t)).
 * Группа вертикальных: Rгр = Rв/(n·ηв); ηв — коэффициент использования (таблица).
 */

export interface GroundingInput {
  /** Расчётное удельное сопротивление грунта, Ом·м. */
  rho: number;
  /** Требуемое сопротивление ЗУ, Ом (2/4/8 — нейтраль до 1 кВ; 0,5 — 110 кВ+; 10/30 — повторное). */
  targetR: number;
  /** Вертикальные электроды. */
  rodLength_m: number;
  rodDiameter_m: number;
  /** Глубина верхнего конца, м. */
  rodDepth_m: number;
  /** Расстояние между электродами, м (для выбора η). */
  spacing_m: number;
  /** Горизонтальная полоса: длина, м; ширина, м (для круглого проводника — диаметр). Глубина заложения, м. */
  stripLength_m: number;
  stripWidth_m: number;
  stripDepth_m: number;
  /** Максимальное число электродов для перебора. */
  maxRods?: number;
}

export interface GroundingResult {
  R_rod: number;
  R_strip: number;
  n: number;
  eta: number;
  R_rods: number;
  R_total: number;
  ok: boolean;
  L_strip_used: number;
  table: { n: number; eta: number; R: number; R_withStrip: number }[];
}

/** Коэффициенты использования вертикальных электродов (стержни 2–3 м), по отношению a/l. */
const ETA_V: Record<string, Record<number, number>> = {
  '1': { 2: 0.85, 3: 0.78, 4: 0.73, 5: 0.7, 6: 0.67, 8: 0.64, 10: 0.6, 12: 0.58, 15: 0.56, 20: 0.52, 30: 0.48, 40: 0.45, 50: 0.42, 60: 0.4 },
  '2': { 2: 0.91, 3: 0.87, 4: 0.83, 5: 0.8, 6: 0.78, 8: 0.75, 10: 0.73, 12: 0.71, 15: 0.69, 20: 0.66, 30: 0.62, 40: 0.59, 50: 0.56, 60: 0.54 },
  '3': { 2: 0.94, 3: 0.9, 4: 0.88, 5: 0.86, 6: 0.84, 8: 0.81, 10: 0.79, 12: 0.77, 15: 0.75, 20: 0.73, 30: 0.7, 40: 0.67, 50: 0.64, 60: 0.62 },
};

export function usageFactorVertical(n: number, a_over_l: number): number {
  const key = a_over_l >= 2.5 ? '3' : a_over_l >= 1.5 ? '2' : '1';
  const tbl = ETA_V[key];
  const keys = Object.keys(tbl)
    .map(Number)
    .sort((a, b) => a - b);
  if (n <= keys[0]) return tbl[keys[0]];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (n >= a && n <= b) return tbl[a] + ((tbl[b] - tbl[a]) * (n - a)) / (b - a);
  }
  return tbl[keys[keys.length - 1]];
}

export function rodResistance(rho: number, l: number, d: number, h: number): number {
  const t = h + l / 2;
  const ratio = (4 * t + l) / (4 * t - l);
  return (rho / (2 * Math.PI * l)) * (Math.log((2 * l) / d) + 0.5 * Math.log(ratio));
}

export function stripResistance(rho: number, L: number, b: number, t: number): number {
  return (rho / (2 * Math.PI * L)) * Math.log((2 * L * L) / (b * t));
}

export function calcGrounding(input: GroundingInput): GroundingResult {
  const R_rod = rodResistance(input.rho, input.rodLength_m, input.rodDiameter_m, input.rodDepth_m);
  const maxRods = input.maxRods ?? 60;
  const a_over_l = input.spacing_m / input.rodLength_m;
  const table: GroundingResult['table'] = [];
  let n = 0;
  let eta = 1;
  let R_rods = R_rod;
  let R_total = R_rod;
  let L_strip_used = 0;
  let R_strip = Infinity;
  for (let k = 1; k <= maxRods; k++) {
    eta = k === 1 ? 1 : usageFactorVertical(k, a_over_l);
    R_rods = R_rod / (k * eta);
    // Полоса соединяет электроды: длина ≈ (n−1)·a + заданная длина
    L_strip_used = Math.max(input.stripLength_m, (k - 1) * input.spacing_m);
    R_strip = L_strip_used > 0 ? stripResistance(input.rho, L_strip_used, input.stripWidth_m, input.stripDepth_m) : Infinity;
    R_total = Number.isFinite(R_strip) ? (R_rods * R_strip) / (R_rods + R_strip) : R_rods;
    if (k <= 5 || k % 5 === 0) table.push({ n: k, eta, R: R_rods, R_withStrip: R_total });
    n = k;
    if (R_total <= input.targetR) break;
  }
  // Уточняем длину полосы для найденного n
  L_strip_used = Math.max(input.stripLength_m, (n - 1) * input.spacing_m);
  R_strip = L_strip_used > 0 ? stripResistance(input.rho, L_strip_used, input.stripWidth_m, input.stripDepth_m) : Infinity;
  return { R_rod, R_strip, n, eta, R_rods, R_total, ok: R_total <= input.targetR, L_strip_used, table };
}

/** Нормы сопротивления ЗУ (ПУЭ гл. 1.7). При ρ > 100 Ом·м нормы 1.7.101/1.7.103 допускается увеличивать в 0,01·ρ раз, но ≤ 10×. */
export const GROUNDING_NORMS: { label: string; R: number; ref: string }[] = [
  { label: 'Нейтраль трансформатора/генератора, 660 В', R: 2, ref: 'ПУЭ 1.7.101' },
  { label: 'Нейтраль трансформатора/генератора, 380 В', R: 4, ref: 'ПУЭ 1.7.101' },
  { label: 'Нейтраль трансформатора/генератора, 220 В', R: 8, ref: 'ПУЭ 1.7.101' },
  { label: 'Повторные заземления PEN ВЛ — суммарно (380 В)', R: 10, ref: 'ПУЭ 1.7.103' },
  { label: 'Повторное заземление PEN — каждый электрод (380 В)', R: 30, ref: 'ПУЭ 1.7.103' },
  { label: 'ЭУ 110 кВ и выше, эффективно заземлённая нейтраль', R: 0.5, ref: 'ПУЭ 1.7.88' },
  { label: 'ЭУ 6–35 кВ, изолированная нейтраль: R ≤ 250/I, но ≤ 10 Ом', R: 10, ref: 'ПУЭ 1.7.96' },
  { label: 'Молниезащита, I уровень защиты', R: 10, ref: 'СО 153-34.21.122-2003' },
];
