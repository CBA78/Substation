/**
 * Компенсация реактивной мощности.
 * Qс = P·(tgφ1 − tgφ2), где tgφ = √(1/cos²φ − 1).
 */

export interface PfcInput {
  P_kW: number;
  cosPhi1: number;
  cosPhi2?: number; // целевой (по умолчанию 0,95)
  U_V?: number; // для расчёта токов (по умолчанию 400)
  phase?: 1 | 3;
  /** Установленная мощность конденсаторной установки, кВАр (если задана — пересчёт фактического cosφ). */
  Qc_installed_kvar?: number | null;
}

export interface PfcResult {
  tanPhi1: number;
  tanPhi2: number;
  Qc_kvar: number; // необходимая мощность КУ
  Qc_installed: number; // принятая (стандартная или заданная)
  cosPhiActual: number; // фактический cosφ с принятой установкой
  S1_kVA: number;
  S2_kVA: number;
  Q1_kvar: number;
  Q2_kvar: number;
  I1: number;
  I2: number;
  freed_kVA: number; // освобождённая мощность трансформатора
  steps: number[]; // ступени регулирования
  notes: string[];
}

/** Стандартные ступени регулируемых КУ 0,4 кВ, кВАр. */
export const PFC_STEPS = [5, 10, 12.5, 15, 20, 25, 30, 40, 50, 60, 75, 80, 100, 125, 150, 200, 250, 300];

export function tanFromCos(cos: number): number {
  const c = Math.min(1, Math.max(0.05, cos));
  return Math.sqrt(1 / (c * c) - 1);
}

export function cosFromTan(tan: number): number {
  return 1 / Math.sqrt(1 + tan * tan);
}

export function calcPowerFactorCorrection(input: PfcInput): PfcResult {
  const cosPhi1 = Math.min(0.999, Math.max(0.05, input.cosPhi1));
  const cosPhi2 = Math.min(0.999, Math.max(cosPhi1, input.cosPhi2 ?? 0.95));
  const tan1 = tanFromCos(cosPhi1);
  const tan2 = tanFromCos(cosPhi2);
  const Qc = input.P_kW * (tan1 - tan2);
  let installed = input.Qc_installed_kvar && input.Qc_installed_kvar > 0 ? input.Qc_installed_kvar : Qc;
  if (!input.Qc_installed_kvar) {
    const std = PFC_STEPS.find((s) => s >= Qc);
    installed = std ?? Math.ceil(Qc / 50) * 50;
  }
  const Q1 = input.P_kW * tan1;
  const Q2 = Math.max(0, Q1 - installed);
  const cosActual = cosFromTan(Q2 / input.P_kW);
  const S1 = input.P_kW / cosPhi1;
  const S2 = input.P_kW / cosActual;
  const U = input.U_V ?? 400;
  const k = (input.phase ?? 3) === 3 ? Math.sqrt(3) : 1;
  const steps = pickSteps(installed);
  const notes: string[] = [];
  if (installed < Qc) notes.push('Установленная мощность КУ меньше расчётной — целевой cosφ не достигается.');
  if (installed > Qc * 1.15) notes.push('Конденсаторная установка заметно больше расчётной: возможна перекомпенсация на малых нагрузках — применяйте регулируемые КУ со ступенями.');
  notes.push('Конденсаторы 0,4 кВ выбирают с запасом на высшие гармоники при наличии ЧРП/ИБП (реакторы 7 % / detuned).');
  return {
    tanPhi1: tan1,
    tanPhi2: tan2,
    Qc_kvar: Qc,
    Qc_installed: installed,
    cosPhiActual: cosActual,
    S1_kVA: S1,
    S2_kVA: S2,
    Q1_kvar: Q1,
    Q2_kvar: Q2,
    I1: (S1 * 1000) / (k * U),
    I2: (S2 * 1000) / (k * U),
    freed_kVA: S1 - S2,
    steps,
    notes,
  };
}

/** Разбиение на ступени регулируемой КУ: 1–2 большие + мелкие для точности. */
function pickSteps(total: number): number[] {
  const std = [300, 200, 150, 100, 75, 60, 50, 40, 30, 25, 20, 15, 12.5, 10, 5];
  const out: number[] = [];
  let rest = total;
  for (const s of std) {
    while (rest >= s - 0.01 && out.length < 10) {
      out.push(s);
      rest -= s;
    }
  }
  if (rest > 0.01 && out.length) out[out.length - 1] += rest;
  return out;
}
