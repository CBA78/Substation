/**
 * Расчёт токов короткого замыкания.
 *
 * Источник на стороне U задаётся одним из способов:
 *  - трансформатор (Sном, uк%): Zт = uк/100 · Uн²/Sном, при питании от системы «бесконечной» мощности;
 *  - система (Sк, МВА, или Iк, А, на шинах источника): Zс = Uср²/Sк (приводится к ступени U);
 *  - полное сопротивление Z, Ом (на ступени U);
 * Линия: длина, сечение, материал, x0 (Ом/км), число параллельных кабелей.
 *
 * I(3)к = Uср / (√3·ZΣ);  I(2)к = (√3/2)·I(3)к;  iуд = √2·Kуд·I(3)к, Kуд = 1 + e^(−π·RΣ/XΣ).
 */

import { lineReactance, lineResistance, MATERIAL_NAMES, type Material } from './electrical';

export type SourceType = 'transformer' | 'system' | 'impedance' | 'none';

export interface ScTransformer {
  S_kVA: number; // номинальная мощность, кВА
  uk_pct: number; // напряжение КЗ, %
  Pk_W?: number; // потери КЗ, Вт (для учёта активного сопротивления)
}

export interface ScSystem {
  /** Ток КЗ на шинах источника на этой же ступени напряжения, А. */
  Ik_A?: number;
  /** Мощность КЗ, МВА. */
  Sk_MVA?: number;
  /** Отношение X/R системы (по умолчанию — реактивная система). */
  xr?: number;
}

export interface ScLine {
  L_m: number; // длина, м
  S_mm2: number; // сечение, мм²
  material: Material;
  x0?: number; // Ом/км
  n?: number; // число параллельных линий
  /** Дополнительное переходное сопротивление (контакты, дуга), Ом. */
  R_transition?: number;
}

export interface ScInput {
  /** Среднее номинальное напряжение ступени, В (400 / 6300 / 10500 / 38500 …). */
  U_V: number;
  sourceType: SourceType;
  transformer?: ScTransformer;
  system?: ScSystem;
  /** Полное сопротивление источника на ступени U, Ом. */
  Zs_ohm?: number;
  line?: ScLine | null;
}

export interface ScResult {
  U_V: number;
  Zs: number; // сопротивление источника, Ом
  Rs: number; // активная составляющая источника
  Xs: number; // реактивная составляющая источника
  Rl: number; // линии
  Xl: number;
  R_total: number;
  X_total: number;
  Z_total: number;
  Ik3: number; // трёхфазный ток КЗ, А
  Ik2: number; // двухфазный
  Kud: number; // ударный коэффициент
  iud: number; // ударный ток, А
  Sk_MVA: number; // мощность КЗ в точке
  xr: number; // X/R
  notes: string[];
}

export const DEFAULT_X0: Record<string, { label: string; x0: number }> = {
  cable04: { label: 'Кабель до 1 кВ', x0: 0.06 },
  cable6_10: { label: 'Кабель 6–10 кВ', x0: 0.08 },
  cable35: { label: 'Кабель 35 кВ', x0: 0.12 },
  line04: { label: 'ВЛ 0,4 кВ', x0: 0.35 },
  line6_10: { label: 'ВЛ 6–10 кВ', x0: 0.4 },
  line35: { label: 'ВЛ 35 кВ', x0: 0.43 },
  bus: { label: 'Шины / токопроводы', x0: 0.15 },
};

/** Сопротивление трансформатора на стороне НН (Ом): Zт = uк/100 · Uн²/Sном. */
export function transformerImpedance(S_kVA: number, uk_pct: number, U_V: number, Pk_W?: number): { Z: number; R: number; X: number } {
  const Z = (uk_pct / 100) * (U_V * U_V) / (S_kVA * 1000);
  let R = 0;
  if (Pk_W && Pk_W > 0) {
    const S = S_kVA * 1000;
    const U = U_V;
    R = (Pk_W * U * U) / (S * S);
    // если активное сопротивление получилось больше полного — берём Z
    R = Math.min(R, Z * 0.95);
  }
  const X = Math.sqrt(Math.max(0, Z * Z - R * R));
  return { Z, R, X };
}

export function calcShortCircuit(input: ScInput): ScResult {
  const notes: string[] = [];
  const { U_V } = input;
  let Rs = 0;
  let Xs = 0;

  if (input.sourceType === 'transformer' && input.transformer) {
    const t = input.transformer;
    const z = transformerImpedance(t.S_kVA, t.uk_pct, U_V, t.Pk_W);
    Xs = z.X;
    Rs = z.R;
    if (!t.Pk_W) {
      // типовое отношение Rт/Xт ≈ 0,1–0,2 для масляных трансформаторов; берём R ≈ 0,15·X, чтобы Kуд был реалистичным
      Rs = 0.15 * Xs;
      Xs = Math.sqrt(Math.max(0, z.Z * z.Z - Rs * Rs));
      notes.push('Активное сопротивление трансформатора принято ориентировочно (Rт ≈ 0,15·Xт). Задайте потери КЗ для точного учёта.');
    }
    notes.push(`Питание от системы неограниченной мощности: Zт = uк/100 · U²/Sном. Сопротивление системы не учитывается (запас по току КЗ).`);
  } else if (input.sourceType === 'system' && input.system) {
    const sys = input.system;
    let Sk = sys.Sk_MVA;
    if ((!Sk || Sk <= 0) && sys.Ik_A && sys.Ik_A > 0) Sk = (Math.sqrt(3) * U_V * sys.Ik_A) / 1e6;
    if (!Sk || Sk <= 0) throw new Error('Не задана мощность или ток КЗ системы');
    const Zs = (U_V * U_V) / (Sk * 1e6);
    const xr = sys.xr && sys.xr > 0 ? sys.xr : 50;
    Rs = Zs / Math.sqrt(1 + xr * xr);
    Xs = Rs * xr;
    if (!(sys.xr && sys.xr > 0)) notes.push('Отношение X/R системы принято 50 (активным сопротивлением системы пренебрегаем).');
  } else if (input.sourceType === 'impedance' && input.Zs_ohm !== undefined) {
    const Zs = input.Zs_ohm;
    Rs = Zs / Math.sqrt(2);
    Xs = Zs / Math.sqrt(2);
    notes.push('Сопротивление источника принято с соотношением X/R = 1.');
  } else {
    notes.push('Источник не задан: сопротивление системы принято равным нулю (бесконечная мощность).');
  }

  let Rl = 0;
  let Xl = 0;
  if (input.line && input.line.L_m > 0 && input.line.S_mm2 > 0) {
    const n = Math.max(1, input.line.n ?? 1);
    Rl = lineResistance(input.line.L_m, input.line.S_mm2, input.line.material, n);
    Xl = lineReactance(input.line.L_m, input.line.x0 ?? 0.06, n);
    if (input.line.R_transition) Rl += input.line.R_transition;
  }

  const R_total = Rs + Rl;
  const X_total = Xs + Xl;
  const Z_total = Math.hypot(R_total, X_total);
  if (Z_total <= 0) throw new Error('Полное сопротивление цепи равно нулю — задайте источник или линию');
  const Ik3 = U_V / (Math.sqrt(3) * Z_total);
  const Ik2 = (Math.sqrt(3) / 2) * Ik3;
  const xr = R_total > 0 ? X_total / R_total : 50;
  const Kud = 1 + Math.exp((-Math.PI * R_total) / X_total || 0);
  const iud = Math.sqrt(2) * Kud * Ik3;
  const Sk_MVA = (Math.sqrt(3) * U_V * Ik3) / 1e6;

  return { U_V, Zs: Math.hypot(Rs, Xs), Rs, Xs, Rl, Xl, R_total, X_total, Z_total, Ik3, Ik2, Kud, iud, Sk_MVA, xr, notes };
}

/** Тепловая проверка проводника: S ≥ Iк·√t / k (ГОСТ Р 50571.5.52 / ПУЭ 1.7, табл. 543.1). */
export type Insulation = 'pvc' | 'xlpe';

export const THERMAL_K: Record<Material, Record<Insulation, number>> = {
  cu: { pvc: 115, xlpe: 143 },
  al: { pvc: 76, xlpe: 94 },
};

export const INSULATION_LABELS: Record<Insulation, string> = { pvc: 'ПВХ (жила 70 → 160 °C)', xlpe: 'Сшитый полиэтилен (жила 90 → 250 °C)' };

export function thermalWithstand(S_mm2: number, material: Material, t_s: number, insulation: Insulation = 'pvc'): number {
  const k = THERMAL_K[material][insulation];
  return (k * S_mm2) / Math.sqrt(Math.max(t_s, 0.01));
}

/** Термически стойкое сечение, мм²: S ≥ Iк(А)·√t(с) / k. */
export function thermalSection(Ik_A: number, material: Material, t_s: number, insulation: Insulation = 'pvc'): number {
  return (Ik_A * Math.sqrt(Math.max(t_s, 0.01))) / THERMAL_K[material][insulation];
}

export { MATERIAL_NAMES };
