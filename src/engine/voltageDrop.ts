/**
 * Потери и отклонение напряжения в линии, потери мощности и энергии.
 *
 * 3 фазы: ΔU = √3·I·L·(r0·cosφ + x0·sinφ),  ΔP = 3·I²·R
 * 1 фаза: ΔU = 2·I·L·(r0·cosφ + x0·sinφ),  ΔP = 2·I²·R
 * r0 = ρ/S — Ом/км (ρ: Cu 0,018; Al 0,028 Ом·мм²/м), x0 — Ом/км.
 */

import { MATERIAL_NAMES, type Material } from './electrical';

export type LineType = 'cable' | 'overhead';

export interface VoltageDropInput {
  phase: 1 | 3;
  U: number; // номинальное (линейное) напряжение, В
  I?: number | null; // ток, А
  P?: number | null; // активная мощность, Вт (альтернатива току)
  cosPhi?: number; // 0..1
  L_m: number; // длина, м
  S_mm2: number; // сечение, мм²
  material: Material;
  /** Удельное реактивное сопротивление, Ом/км. По умолчанию 0,06 (кабель) / 0,35 (ВЛ 0,4 кВ). */
  x0?: number;
  lineType?: LineType;
  /** Число параллельных линий. */
  n?: number;
  /** Число часов использования максимума потерь τ, ч/год (для годовых потерь). */
  tau_h?: number;
}

export interface VoltageDropResult {
  I: number;
  cosPhi: number;
  sinPhi: number;
  r0: number; // Ом/км
  x0: number; // Ом/км
  R: number; // Ом (фазного проводника)
  X: number; // Ом
  dU_V: number; // потеря напряжения, В
  dU_pct: number; // % от номинального
  dP_W: number; // потери активной мощности, Вт
  dQ_var: number; // потери реактивной, вар
  dP_pct: number; // потери в % от передаваемой мощности
  annualLoss_kWh: number | null;
  ok5: boolean; // ≤ 5 %
  ok10: boolean; // ≤ 10 % (ГОСТ 32144-2013 — ±10 % в точке передачи)
}

export function calcVoltageDrop(input: VoltageDropInput): VoltageDropResult {
  const cosPhi = Math.min(1, Math.max(0.05, input.cosPhi ?? 1));
  const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
  const n = Math.max(1, input.n ?? 1);
  let I = input.I ?? 0;
  if ((!I || I <= 0) && input.P && input.P > 0) {
    I = input.phase === 3 ? input.P / (Math.sqrt(3) * input.U * cosPhi) : input.P / (input.U * cosPhi);
  }
  if (!Number.isFinite(I) || I <= 0) throw new Error('Не задан ток или мощность нагрузки');
  const rho = input.material === 'cu' ? 0.018 : 0.028;
  const r0 = (rho * 1000) / input.S_mm2 / n; // Ом/км
  const x0 = input.x0 ?? (input.lineType === 'overhead' ? 0.35 : 0.06);
  const L_km = input.L_m / 1000;
  const R = r0 * L_km;
  const X = (x0 * L_km) / n;
  const m = input.phase === 3 ? Math.sqrt(3) : 2;
  const dU_V = m * I * (R * cosPhi + X * sinPhi);
  const dU_pct = (dU_V / input.U) * 100;
  const conductors = input.phase === 3 ? 3 : 2;
  const dP_W = conductors * I * I * R;
  const dQ_var = conductors * I * I * X;
  const P_W = input.phase === 3 ? Math.sqrt(3) * input.U * I * cosPhi : input.U * I * cosPhi;
  const dP_pct = P_W > 0 ? (dP_W / P_W) * 100 : 0;
  const annualLoss_kWh = input.tau_h ? (dP_W / 1000) * input.tau_h : null;
  return {
    I,
    cosPhi,
    sinPhi,
    r0,
    x0,
    R,
    X,
    dU_V,
    dU_pct,
    dP_W,
    dQ_var,
    dP_pct,
    annualLoss_kWh,
    ok5: dU_pct <= 5,
    ok10: dU_pct <= 10,
  };
}

/** Минимальное сечение по допустимой потере напряжения, мм² (без учёта x0 либо с заданным). */
export function sectionByVoltageDrop(input: Omit<VoltageDropInput, 'S_mm2'>, dU_max_pct = 5): number {
  const cosPhi = Math.min(1, Math.max(0.05, input.cosPhi ?? 1));
  const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
  let I = input.I ?? 0;
  if ((!I || I <= 0) && input.P && input.P > 0) {
    I = input.phase === 3 ? input.P / (Math.sqrt(3) * input.U * cosPhi) : input.P / (input.U * cosPhi);
  }
  const rho = input.material === 'cu' ? 0.018 : 0.028;
  const x0 = input.x0 ?? (input.lineType === 'overhead' ? 0.35 : 0.06);
  const m = input.phase === 3 ? Math.sqrt(3) : 2;
  const dU_max = (dU_max_pct / 100) * input.U;
  const L_km = input.L_m / 1000;
  // ΔU = m·I·L·(r₀·cosφ + x₀·sinφ), r₀ = ρ·1000/S [Ом/км] → S = ρ·1000 / r₀
  const r0 = (dU_max / (m * I * L_km) - x0 * sinPhi) / cosPhi;
  if (r0 <= 0) throw new Error('Потери в реактивном сопротивлении превышают допустимые — увеличение сечения не поможет, нужна компенсация или повышение напряжения');
  return (rho * 1000) / r0;
}

export { MATERIAL_NAMES };
