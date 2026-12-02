/**
 * Электроника: закон Ома/мощность, делители, светодиоды, RC/LC/RL цепи, 555, ряды E, цветовая маркировка.
 */

export interface LedInput {
  U_supply: number; // В
  U_forward: number; // В
  I_forward_mA: number; // мА
  nLed?: number; // последовательных светодиодов
}

export interface LedResult {
  R_ohm: number;
  R_e24: number | null;
  I_actual_mA: number;
  P_resistor_W: number;
  P_recommended_W: number;
  P_led_W: number;
  efficiency: number;
}

export const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
export const E96 = [
  1.0, 1.02, 1.05, 1.07, 1.1, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.3, 1.33, 1.37, 1.4, 1.43, 1.47, 1.5, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74,
  1.78, 1.82, 1.87, 1.91, 1.96, 2.0, 2.05, 2.1, 2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.8, 2.87, 2.94, 3.01,
  3.09, 3.16, 3.24, 3.32, 3.4, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11,
  5.23, 5.36, 5.49, 5.62, 5.76, 5.9, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32, 7.5, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66,
  8.87, 9.09, 9.31, 9.53, 9.76,
];

/** Ближайшее значение ряда E24/E96 (mode 'up' — не меньше заданного). */
export function nearestE(value: number, series: 'E24' | 'E96' = 'E24', mode: 'nearest' | 'up' | 'down' = 'nearest'): number {
  const arr = series === 'E24' ? E24 : E96;
  if (!(value > 0)) return NaN;
  const exp = Math.floor(Math.log10(value));
  let best: number | null = null;
  for (let e = exp - 1; e <= exp + 1; e++) {
    for (const m of arr) {
      const c = m * Math.pow(10, e);
      if (mode === 'up' && c < value - 1e-12) continue;
      if (mode === 'down' && c > value + 1e-12) continue;
      if (best === null || Math.abs(Math.log(c / value)) < Math.abs(Math.log(best / value))) best = c;
    }
  }
  if (best === null) {
    const last = arr[arr.length - 1];
    best = mode === 'up' ? last * Math.pow(10, exp + 1) : arr[0] * Math.pow(10, exp - 1);
  }
  // нормализуем артефакты плавающей точки (например 2.2000000000000006)
  const normExp = Math.floor(Math.log10(best));
  const normMant = Math.round(best / Math.pow(10, normExp) * 100) / 100;
  return Number(`${normMant}e${normExp}`);
}

export function calcLed(input: LedInput): LedResult {
  const n = Math.max(1, input.nLed ?? 1);
  const Uf = input.U_forward * n;
  if (input.U_supply <= Uf) throw new Error('Напряжение питания меньше суммарного падения на светодиодах');
  const I = input.I_forward_mA / 1000;
  const R = (input.U_supply - Uf) / I;
  const R24 = nearestE(R, 'E24', 'up');
  const I_actual = R24 ? (input.U_supply - Uf) / R24 : I;
  const P_R = (input.U_supply - Uf) * (input.U_supply - Uf) / (R24 || R);
  return {
    R_ohm: R,
    R_e24: R24,
    I_actual_mA: I_actual * 1000,
    P_resistor_W: P_R,
    P_recommended_W: P_R * 2,
    P_led_W: Uf * I_actual,
    efficiency: (Uf * I_actual) / (input.U_supply * I_actual),
  };
}

export interface DividerInput {
  U_in: number;
  R1: number; // верхний
  R2: number; // нижний
  R_load?: number | null; // нагрузка (параллельно R2)
}
export function voltageDivider(i: DividerInput): { U_out: number; U_out_loaded: number; I_divider_A: number; Z_out: number; error_pct: number } {
  const U_out = (i.U_in * i.R2) / (i.R1 + i.R2);
  let U_loaded = U_out;
  if (i.R_load && i.R_load > 0) {
    const R2p = (i.R2 * i.R_load) / (i.R2 + i.R_load);
    U_loaded = (i.U_in * R2p) / (i.R1 + R2p);
  }
  const I_div = i.U_in / (i.R1 + i.R2);
  const Z_out = (i.R1 * i.R2) / (i.R1 + i.R2);
  return { U_out, U_out_loaded: U_loaded, I_divider_A: I_div, Z_out: Z_out, error_pct: U_out ? ((U_loaded - U_out) / U_out) * 100 : 0 };
}

/** Резисторы делителя по коэффициенту деления и заданному току делителя (или суммарному сопротивлению). */
export function designDivider(U_in: number, U_out: number, I_div_mA?: number, R_total_kOhm?: number): { R1: number; R2: number } {
  if (I_div_mA && I_div_mA > 0) {
    const I = I_div_mA / 1000;
    return { R1: (U_in - U_out) / I, R2: U_out / I };
  }
  const Rt = (R_total_kOhm ?? 10) * 1000;
  return { R1: Rt * (1 - U_out / U_in), R2: Rt * (U_out / U_in) };
}

export function rcCutoff(R_ohm: number, C_F: number): { fc_Hz: number; tau_s: number } {
  const tau = R_ohm * C_F;
  return { fc_Hz: 1 / (2 * Math.PI * tau), tau_s: tau };
}

export function lcResonance(L_H: number, C_F: number): { f0_Hz: number; Z0_ohm: number } {
  return { f0_Hz: 1 / (2 * Math.PI * Math.sqrt(L_H * C_F)), Z0_ohm: Math.sqrt(L_H / C_F) };
}

export function rlTimeConstant(L_H: number, R_ohm: number): { tau_s: number; fc_Hz: number } {
  const tau = L_H / R_ohm;
  return { tau_s: tau, fc_Hz: 1 / (2 * Math.PI * tau) };
}

/** Таймер 555 (астабильный): f = 1,44/((R1+2R2)·C), D = (R1+R2)/(R1+2R2). */
export function timer555(R1: number, R2: number, C: number): { f_Hz: number; duty: number; t_high: number; t_low: number } {
  const tHigh = 0.693 * (R1 + R2) * C;
  const tLow = 0.693 * R2 * C;
  const T = tHigh + tLow;
  return { f_Hz: 1 / T, duty: tHigh / T, t_high: tHigh, t_low: tLow };
}

/** 555 по частоте и скважности → R1, R2 (при заданном C). */
export function design555(f_Hz: number, duty: number, C: number): { R1: number; R2: number } {
  const T = 1 / f_Hz;
  const tHigh = duty * T;
  const tLow = T - tHigh;
  const R2 = tLow / (0.693 * C);
  const R1 = tHigh / (0.693 * C) - R2;
  return { R1, R2 };
}

export const RESISTOR_COLORS = [
  { name: 'чёрный', en: 'black', digit: 0, band: '#111' },
  { name: 'коричневый', en: 'brown', digit: 1, band: '#6b3f1d' },
  { name: 'красный', en: 'red', digit: 2, band: '#d32f2f' },
  { name: 'оранжевый', en: 'orange', digit: 3, band: '#ef6c00' },
  { name: 'жёлтый', en: 'yellow', digit: 4, band: '#f9d13a' },
  { name: 'зелёный', en: 'green', digit: 5, band: '#2e7d32' },
  { name: 'синий', en: 'blue', digit: 6, band: '#1565c0' },
  { name: 'фиолетовый', en: 'violet', digit: 7, band: '#6a1b9a' },
  { name: 'серый', en: 'grey', digit: 8, band: '#8a8a8a' },
  { name: 'белый', en: 'white', digit: 9, band: '#eeeeee' },
];

export const TOLERANCE_COLORS = [
  { name: 'коричневый', en: 'brown', tol: 1, band: '#6b3f1d' },
  { name: 'красный', en: 'red', tol: 2, band: '#d32f2f' },
  { name: 'зелёный', en: 'green', tol: 0.5, band: '#2e7d32' },
  { name: 'синий', en: 'blue', tol: 0.25, band: '#1565c0' },
  { name: 'фиолетовый', en: 'violet', tol: 0.1, band: '#6a1b9a' },
  { name: 'серый', en: 'grey', tol: 0.05, band: '#8a8a8a' },
  { name: 'золотой', en: 'gold', tol: 5, band: '#c9a227' },
  { name: 'серебряный', en: 'silver', tol: 10, band: '#b8c0c8' },
];

export interface ColorCode {
  bands: ('black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'grey' | 'white' | 'gold' | 'silver')[];
  value_ohm: number;
  tolerance_pct: number;
  text: string;
}

export function decodeColorCode(colors: string[]): ColorCode | null {
  const norm = colors.map((c) => c.trim().toLowerCase());
  if (norm.length < 3) return null;
  const digitOf = (c: string) => RESISTOR_COLORS.findIndex((x) => x.en === c || x.name === c);
  const tolOf = (c: string) => TOLERANCE_COLORS.find((t) => t.en === c || t.name === c)?.tol;
  // Последняя полоса — допуск (для 4/5-полосных); для 3-полосных допуск 20 %
  let tol = 20;
  let body = norm;
  const t = tolOf(norm[norm.length - 1]);
  if (norm.length >= 4) {
    if (t === undefined) return null;
    tol = t;
    body = norm.slice(0, -1);
  }
  const multColor = body[body.length - 1];
  let m: number;
  if (multColor === 'gold' || multColor === 'золотой') m = 0.1;
  else if (multColor === 'silver' || multColor === 'серебряный') m = 0.01;
  else {
    const d = digitOf(multColor);
    if (d < 0) return null;
    m = Math.pow(10, d);
  }
  const digitBands = body.slice(0, -1);
  if (digitBands.length < 2 || digitBands.length > 3) return null;
  let value = 0;
  for (const c of digitBands) {
    const d = digitOf(c);
    if (d < 0) return null;
    value = value * 10 + d;
  }
  value *= m;
  return { bands: norm as ColorCode['bands'], value_ohm: value, tolerance_pct: tol, text: formatOhms(value) };
}

export function encodeColorCode(value_ohm: number, tolPct = 5, bands4 = true): string[] {
  const s = value_ohm.toExponential(2); // d.de+exp
  const [mant, expStr] = s.split('e');
  const exp = Number(expStr);
  const d1 = Number(mant[0]);
  const d2 = Number(mant[2]);
  const names: string[] = [];
  names.push(RESISTOR_COLORS[d1].en);
  names.push(RESISTOR_COLORS[d2].en);
  if (!bands4) names.push(RESISTOR_COLORS[Number(mant[3] ?? 0)].en);
  const multIdx = bands4 ? exp - 1 : exp - 2;
  if (multIdx < 0) names.push(multIdx === -1 ? 'gold' : 'silver');
  else if (multIdx > 9) names.push(RESISTOR_COLORS[9].en);
  else names.push(RESISTOR_COLORS[multIdx].en);
  const tol = TOLERANCE_COLORS.reduce((a, b) => (Math.abs(b.tol - tolPct) < Math.abs(a.tol - tolPct) ? b : a));
  names.push(tol.en === 'grey' ? 'grey' : tol.en);
  return names;
}

const comma = (x: number | string) => String(x).replace('.', ',');

export function formatOhms(v: number): string {
  if (v >= 1e6) return `${comma(+(v / 1e6).toPrecision(3))} МОм`;
  if (v >= 1e3) return `${comma(+(v / 1e3).toPrecision(3))} кОм`;
  if (v >= 1) return `${comma(+v.toPrecision(3))} Ом`;
  if (v >= 1e-3) return `${comma(+(v * 1e3).toPrecision(3))} мОм`;
  return `${comma(+v.toPrecision(3))} Ом`;
}

export function formatSi(v: number, unit: string, digits = 3): string {
  const prefixes: [number, string][] = [
    [1e12, 'Т'],
    [1e9, 'Г'],
    [1e6, 'М'],
    [1e3, 'к'],
    [1, ''],
    [1e-3, 'м'],
    [1e-6, 'мк'],
    [1e-9, 'н'],
    [1e-12, 'п'],
  ];
  const abs = Math.abs(v);
  for (const [k, p] of prefixes) {
    if (abs >= k * 0.9999) return `${comma(Number((v / k).toPrecision(digits)))} ${p}${unit}`;
  }
  return `${comma(Number(v.toPrecision(digits)))} ${unit}`;
}

/** Падение напряжения на диоде/транзисторе — расчёт базового резистора биполярного транзистора в ключевом режиме. */
export function transistorBaseResistor(Ucc: number, Ube: number, Rc_or_Rl: number, hFE: number, margin = 3): { Rb_max: number; Rb: number; Ib: number; Ic: number } {
  const Ic = Ucc / Rc_or_Rl;
  const Ib = (Ic / hFE) * margin;
  const Rb_max = (Ucc - Ube) / Ib;
  return { Rb_max, Rb: nearestE(Rb_max * 0.8, 'E24', 'down'), Ib, Ic };
}

/** Закон Ома для участка с несколькими резисторами. */
export function seriesParallel(rs: number[], mode: 'series' | 'parallel'): number {
  if (mode === 'series') return rs.reduce((a, b) => a + b, 0);
  return 1 / rs.reduce((a, b) => a + 1 / b, 0);
}

/** Мощность, рассеиваемая на резисторе. */
export function resistorPower(mode: 'UI' | 'I2R' | 'U2R', a: number, b: number): number {
  return mode === 'UI' ? a * b : mode === 'I2R' ? a * a * b : (a * a) / b;
}

/** Частота ↔ длина волны: λ = c/f. */
export function wavelength(f_Hz: number): number {
  return 299792458 / f_Hz;
}

/** Антенна: четвертьволновый вибратор. */
export function quarterWave(f_Hz: number, k = 0.95): number {
  return (wavelength(f_Hz) / 4) * k;
}
