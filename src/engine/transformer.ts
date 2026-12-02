/**
 * Выбор мощности трансформаторов и потери в них.
 */

import { transformerData, TRANSFORMERS_10_04 } from './cableTables';

export type ReliabilityCategory = 1 | 2 | 3;

export interface TransformerSelectionInput {
  /** Расчётная активная нагрузка, кВт (если задана Sр — можно не задавать). */
  P_kW?: number | null;
  cosPhi?: number;
  /** Расчётная полная нагрузка, кВА (имеет приоритет). */
  Sp_kVA?: number | null;
  /** Число трансформаторов. */
  n: 1 | 2;
  /** Рекомендуемый коэффициент загрузки в нормальном режиме (0,6–0,75). */
  betaOpt?: number;
  /** Допустимая перегрузка в послеаварийном режиме (1,4 — масляные по ГОСТ 14209-85). */
  betaEmergency?: number;
  category?: ReliabilityCategory;
  U_hv_kV?: number;
  U_lv_kV?: number;
}

export interface TransformerSelectionResult {
  Sp: number; // кВА
  betaOpt: number;
  S_required: number; // минимальная мощность каждого, кВА
  recommended: number; // кВА (из стандартного ряда)
  data: ReturnType<typeof transformerData>;
  beta: number; // нормальный режим
  betaEmergency: number; // послеаварийный (для n=2)
  okEmergency: boolean;
  I_hv: number;
  I_lv: number;
  losses: { dP_kW: number; dQ_kvar: number; eta: number };
  candidates: { S: number; beta: number; betaEm: number; ok: boolean }[];
  notes: string[];
}

export const CATEGORY_LABELS: Record<ReliabilityCategory, string> = {
  1: 'I категория — перерыв недопустим (не менее двух независимых источников)',
  2: 'II категория — перерыв допустим на время ремонта (обычно два трансформатора или резерв по сети)',
  3: 'III категория — перерыв до 1 суток (один трансформатор)',
};

export function selectTransformer(input: TransformerSelectionInput): TransformerSelectionResult {
  const cosPhi = Math.min(1, Math.max(0.3, input.cosPhi ?? 0.9));
  const Sp = input.Sp_kVA && input.Sp_kVA > 0 ? input.Sp_kVA : ((input.P_kW ?? 0) / cosPhi);
  if (!Sp || Sp <= 0) throw new Error('Не задана нагрузка');
  const n = input.n;
  const betaOpt = input.betaOpt ?? 0.7;
  const betaEm = input.betaEmergency ?? 1.4;
  const notes: string[] = [];
  const S_required = Sp / (n * betaOpt);
  const candidates = TRANSFORMERS_10_04.map((t) => {
    const beta = Sp / (n * t.S_kVA);
    const betaEmergency = n === 2 ? Sp / t.S_kVA : beta;
    return { S: t.S_kVA, beta, betaEm: betaEmergency, ok: beta <= 1.0 && (n === 1 ? beta <= betaEm : betaEmergency <= betaEm) };
  });
  let rec = candidates.find((c) => c.S >= S_required && c.ok) ?? candidates.find((c) => c.ok) ?? candidates[candidates.length - 1];
  if (n === 1 && input.category === 1) notes.push('Для I категории требуется не менее двух источников питания — рассмотрите n = 2.');
  if (n === 2 && rec.betaEm > betaEm) {
    notes.push(`В послеаварийном режиме один трансформатор перегружен до ${(rec.betaEm * 100).toFixed(0)} % (> ${(betaEm * 100).toFixed(0)} %). Примите следующую мощность или предусмотрите отключение нагрузки III категории (СНО).`);
  }
  if (rec.beta < 0.5) notes.push(`Загрузка ${(rec.beta * 100).toFixed(0)} % — трансформатор недозагружен; проверьте экономичность (потери ХХ).`);
  const d = transformerData(rec.S);
  const beta = rec.beta;
  const dP_kW = d ? d.Pxx_kW + beta * beta * d.Pkz_kW : NaN;
  const dQ_kvar = d ? ((d.Ixx_pct + beta * beta * d.uk_pct) / 100) * rec.S : NaN;
  const P_out = beta * rec.S * cosPhi;
  const eta = d ? P_out / (P_out + dP_kW) : NaN;
  const U_hv = (input.U_hv_kV ?? 10) * 1000;
  const U_lv = (input.U_lv_kV ?? 0.4) * 1000;
  return {
    Sp,
    betaOpt,
    S_required,
    recommended: rec.S,
    data: d,
    beta,
    betaEmergency: rec.betaEm,
    okEmergency: n === 1 ? true : rec.betaEm <= betaEm,
    I_hv: rec.S / (Math.sqrt(3) * U_hv),
    I_lv: rec.S / (Math.sqrt(3) * U_lv),
    losses: { dP_kW, dQ_kvar, eta },
    candidates,
    notes: [
      ...notes,
      'Потери: ΔP = ΔPхх + β²·ΔPкз; ΔQ = (Iхх% + β²·uк%)·Sном/100. Типовые параметры — уточняйте по паспорту.',
    ],
  };
}

/** Потери энергии в трансформаторе за год, кВт·ч: W = ΔPхх·T + ΔPкз·β²·τ. */
export function transformerAnnualLosses(S_kVA: number, beta: number, T_h = 8760, tau_h = 3000): { W_kWh: number; dP: ReturnType<typeof transformerData> } {
  const d = transformerData(S_kVA);
  if (!d) throw new Error('Нет данных по трансформатору');
  return { W_kWh: d.Pxx_kW * T_h + d.Pkz_kW * beta * beta * tau_h, dP: d };
}

export { CATEGORY_LABELS as RELIABILITY_CATEGORY_LABELS };
