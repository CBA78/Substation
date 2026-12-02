/**
 * Справочные таблицы допустимых токов и поправочных коэффициентов.
 *
 * Источники:
 *  - ПУЭ изд. 7, гл. 1.3 (табл. 1.3.3, 1.3.6, 1.3.7, 1.3.12, 1.3.13–1.3.16, 1.3.23, 1.3.26, 1.3.36);
 *  - ГОСТ 31996-2012 (кабели силовые с пластмассовой изоляцией 0,66/1/3 кВ), табл. 19;
 *  - ГОСТ 12022-76 / 12022-85 (трансформаторы масляные 10(6)/0,4 кВ) — типовые значения.
 *
 * Все токи ПУЭ приведены для температуры жилы +65 °C, воздуха +25 °C и земли +15 °C;
 * ГОСТ 31996 — жила +70 °C, воздух +30 °C, земля +20 °C, удельное тепловое сопротивление грунта 2,5 К·м/Вт.
 */

export type Material = 'cu' | 'al';
export type Install = 'air' | 'ground';
/** Число нагруженных жил: 1 — одиночный кабель на 1 фазу (однорядно), 2 — однофазная линия, 3 — трёхфазная. */
export type CoreCount = 1 | 2 | 3 | 4 | 5;

export const STANDARD_SECTIONS = [
  0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800,
];

export const SECTION_OPTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];

interface PueRow {
  s: number;
  c1: number; // одножильные, в воздухе
  c2: number; // двухжильные, в воздухе
  c2g: number; // двухжильные, в земле
  c3: number; // трёхжильные, в воздухе
  c3g: number; // трёхжильные, в земле
}

/** ПУЭ табл. 1.3.6 — медные провода/кабели с резиновой и ПВХ изоляцией. */
const PUE_CU: PueRow[] = [
  { s: 1.5, c1: 23, c2: 19, c2g: 33, c3: 19, c3g: 27 },
  { s: 2.5, c1: 30, c2: 27, c2g: 44, c3: 25, c3g: 38 },
  { s: 4, c1: 41, c2: 38, c2g: 55, c3: 35, c3g: 49 },
  { s: 6, c1: 50, c2: 50, c2g: 70, c3: 42, c3g: 60 },
  { s: 10, c1: 80, c2: 70, c2g: 105, c3: 55, c3g: 90 },
  { s: 16, c1: 100, c2: 90, c2g: 135, c3: 75, c3g: 115 },
  { s: 25, c1: 140, c2: 115, c2g: 175, c3: 95, c3g: 150 },
  { s: 35, c1: 170, c2: 140, c2g: 210, c3: 120, c3g: 180 },
  { s: 50, c1: 215, c2: 175, c2g: 265, c3: 145, c3g: 225 },
  { s: 70, c1: 270, c2: 215, c2g: 320, c3: 180, c3g: 275 },
  { s: 95, c1: 325, c2: 260, c2g: 385, c3: 220, c3g: 330 },
  { s: 120, c1: 385, c2: 300, c2g: 445, c3: 260, c3g: 385 },
  { s: 150, c1: 440, c2: 350, c2g: 505, c3: 305, c3g: 435 },
  { s: 185, c1: 510, c2: 405, c2g: 570, c3: 350, c3g: 500 },
  { s: 240, c1: 605, c2: -1, c2g: -1, c3: -1, c3g: -1 },
];

/** ПУЭ табл. 1.3.7 — алюминиевые кабели с резиновой/пластмассовой изоляцией. */
const PUE_AL: PueRow[] = [
  { s: 2.5, c1: 23, c2: 21, c2g: 34, c3: 19, c3g: 29 },
  { s: 4, c1: 31, c2: 29, c2g: 42, c3: 27, c3g: 38 },
  { s: 6, c1: 38, c2: 38, c2g: 55, c3: 32, c3g: 46 },
  { s: 10, c1: 60, c2: 55, c2g: 80, c3: 42, c3g: 70 },
  { s: 16, c1: 75, c2: 70, c2g: 105, c3: 60, c3g: 90 },
  { s: 25, c1: 105, c2: 90, c2g: 135, c3: 75, c3g: 115 },
  { s: 35, c1: 130, c2: 105, c2g: 160, c3: 90, c3g: 140 },
  { s: 50, c1: 165, c2: 135, c2g: 205, c3: 110, c3g: 175 },
  { s: 70, c1: 210, c2: 165, c2g: 245, c3: 140, c3g: 210 },
  { s: 95, c1: 250, c2: 200, c2g: 295, c3: 170, c3g: 255 },
  { s: 120, c1: 295, c2: 230, c2g: 340, c3: 200, c3g: 295 },
  { s: 150, c1: 340, c2: 270, c2g: 390, c3: 235, c3g: 335 },
  { s: 185, c1: 390, c2: 310, c2g: 440, c3: 270, c3g: 385 },
  { s: 240, c1: 465, c2: -1, c2g: -1, c3: -1, c3g: -1 },
];

/** ГОСТ 31996-2012 табл. 19 — кабели с ПВХ/пластмассовой изоляцией (ВВГ и т.п.), медные жилы. */
interface GostRow {
  s: number;
  c1a: number; // одножильные, переменный ток, в воздухе
  c1g: number; // одножильные, в земле
  ma: number; // многожильные, в воздухе
  mg: number; // многожильные, в земле
}
const GOST_CU: GostRow[] = [
  { s: 1.5, c1a: 28, c1g: 33, ma: 25, mg: 31 },
  { s: 2.5, c1a: 36, c1g: 42, ma: 34, mg: 40 },
  { s: 4, c1a: 47, c1g: 54, ma: 45, mg: 52 },
  { s: 6, c1a: 59, c1g: 67, ma: 56, mg: 64 },
  { s: 10, c1a: 82, c1g: 89, ma: 78, mg: 86 },
  { s: 16, c1a: 108, c1g: 115, ma: 104, mg: 112 },
  { s: 25, c1a: 146, c1g: 147, ma: 141, mg: 144 },
  { s: 35, c1a: 180, c1g: 176, ma: 172, mg: 173 },
  { s: 50, c1a: 220, c1g: 208, ma: 209, mg: 205 },
  { s: 70, c1a: 279, c1g: 255, ma: 265, mg: 253 },
  { s: 95, c1a: 345, c1g: 306, ma: 327, mg: 304 },
  { s: 120, c1a: 403, c1g: 348, ma: 381, mg: 347 },
  { s: 150, c1a: 464, c1g: 392, ma: 437, mg: 391 },
  { s: 185, c1a: 538, c1g: 443, ma: 504, mg: 442 },
  { s: 240, c1a: 641, c1g: 515, ma: 598, mg: 515 },
  { s: 300, c1a: 739, c1g: 575, ma: 688, mg: 583 },
];

/** ПУЭ табл. 1.3.13–1.3.16 — кабели 10 кВ с бумажной пропитанной изоляцией, трёхжильные. */
interface HvRow {
  s: number;
  cuGround: number;
  cuAir: number;
  alGround: number;
  alAir: number;
}
const PUE_10KV: HvRow[] = [
  { s: 16, cuGround: 120, cuAir: 80, alGround: 90, alAir: 46 },
  { s: 25, cuGround: 150, cuAir: 105, alGround: 115, alAir: 65 },
  { s: 35, cuGround: 180, cuAir: 130, alGround: 140, alAir: 80 },
  { s: 50, cuGround: 220, cuAir: 160, alGround: 170, alAir: 105 },
  { s: 70, cuGround: 275, cuAir: 200, alGround: 210, alAir: 130 },
  { s: 95, cuGround: 340, cuAir: 235, alGround: 260, alAir: 155 },
  { s: 120, cuGround: 395, cuAir: 270, alGround: 305, alAir: 185 },
  { s: 150, cuGround: 450, cuAir: 305, alGround: 345, alAir: 210 },
  { s: 185, cuGround: 510, cuAir: 340, alGround: 390, alAir: 235 },
  { s: 240, cuGround: 585, cuAir: 390, alGround: 450, alAir: 270 },
];

export type CableStandard = 'pue' | 'gost';

export interface AmpacityQuery {
  standard: CableStandard;
  material: Material;
  install: Install;
  cores: CoreCount;
  /** Напряжение сети, В. Для ≥ 6000 В берётся таблица 10 кВ. */
  U_V?: number;
}

/**
 * Табличный допустимый длительный ток, А. null — нет данных.
 * cores: 1 — один нагруженный одножильный кабель (воздух) либо 3 одножильных треугольником (земля по табл. ГОСТ — одножильные);
 * 2 — двухжильный кабель (1ф); 3 — трёхжильный (3ф); 4/5 — как 3 с коэффициентом 0,93 (ГОСТ) / как 3 (ПУЭ).
 */
export function ampacityTable(S_mm2: number, q: AmpacityQuery): { I: number; ref: string } | null {
  const U = q.U_V ?? 400;
  if (U >= 6000) {
    const row = PUE_10KV.find((r) => r.s === S_mm2);
    if (!row) return null;
    const I = q.material === 'cu' ? (q.install === 'ground' ? row.cuGround : row.cuAir) : q.install === 'ground' ? row.alGround : row.alAir;
    return { I, ref: 'ПУЭ, табл. 1.3.13–1.3.16 (кабели 10 кВ, бумажно-пропитанная изоляция)' };
  }
  if (q.standard === 'gost') {
    const row = GOST_CU.find((r) => r.s === S_mm2);
    if (!row) return null;
    if (q.material === 'al') {
      // ГОСТ не нормирует алюминиевые жилы — пересчёт по соотношению проводимостей ≈ 0,78 (ориентировочно)
      const base = q.cores === 1 ? (q.install === 'ground' ? row.c1g : row.c1a) : q.install === 'ground' ? row.mg : row.ma;
      return { I: base * 0.78, ref: 'ГОСТ 31996-2012, табл. 19 — пересчёт для алюминия (×0,78, ориентировочно)' };
    }
    const I = q.cores === 1 ? (q.install === 'ground' ? row.c1g : row.c1a) : q.install === 'ground' ? row.mg : row.ma;
    const k = q.cores >= 4 ? 0.93 : 1;
    return { I: I * k, ref: 'ГОСТ 31996-2012, табл. 19 (медные жилы, воздух +30 °C / земля +20 °C)' };
  }
  const table = q.material === 'cu' ? PUE_CU : PUE_AL;
  const row = table.find((r) => r.s === S_mm2);
  if (!row) return null;
  let I: number;
  if (q.cores === 1) I = row.c1;
  else if (q.cores === 2) I = q.install === 'ground' ? row.c2g : row.c2;
  else I = q.install === 'ground' ? row.c3g : row.c3;
  if (I < 0) return null;
  return { I, ref: `ПУЭ, табл. ${q.material === 'cu' ? '1.3.6' : '1.3.7'} (жила +65 °C, воздух +25 °C, земля +15 °C)` };
}

/** Сечения, для которых есть данные в выбранной таблице. */
export function availableSections(q: AmpacityQuery): number[] {
  const U = q.U_V ?? 400;
  if (U >= 6000) return PUE_10KV.map((r) => r.s);
  if (q.standard === 'gost') return GOST_CU.map((r) => r.s);
  return (q.material === 'cu' ? PUE_CU : PUE_AL).map((r) => r.s);
}

/**
 * Температурный поправочный коэффициент (ПУЭ табл. 1.3.3 для жилы +65 °C; для ГОСТ — жила +70 °C).
 * Вычисляется по формуле √((tж − t)/(tж − t0)), совпадающей с табличными значениями в пределах 2–3 %.
 */
export function tempFactor(tActual: number, install: Install, standard: CableStandard = 'pue'): number {
  const tCond = standard === 'gost' ? 70 : 65;
  const t0 = standard === 'gost' ? (install === 'ground' ? 20 : 30) : install === 'ground' ? 15 : 25;
  const num = tCond - tActual;
  const den = tCond - t0;
  if (num <= 0) return 0.1;
  return Math.sqrt(num / den);
}

/** ПУЭ табл. 1.3.3 (жила 65 °C): точные табличные значения для воздуха (база 25 °C) и земли (база 15 °C). */
export const PUE_TEMP_TABLE: { t: number; air: number; ground: number }[] = [
  { t: -5, air: 1.32, ground: 1.18 },
  { t: 0, air: 1.27, ground: 1.14 },
  { t: 5, air: 1.22, ground: 1.10 },
  { t: 10, air: 1.17, ground: 1.05 },
  { t: 15, air: 1.12, ground: 1.0 },
  { t: 20, air: 1.06, ground: 0.95 },
  { t: 25, air: 1.0, ground: 0.89 },
  { t: 30, air: 0.94, ground: 0.84 },
  { t: 35, air: 0.87, ground: 0.77 },
  { t: 40, air: 0.79, ground: 0.71 },
  { t: 45, air: 0.71, ground: 0.63 },
  { t: 50, air: 0.61, ground: 0.55 },
];

/** ПУЭ табл. 1.3.23 — поправка на удельное тепловое сопротивление земли. */
export const PUE_SOIL_TABLE: { label: string; rho: number; k: number }[] = [
  { label: 'Песок влажностью > 9 %, песчано-глинистая почва > 1 %', rho: 80, k: 1.05 },
  { label: 'Нормальная почва и песок 7–9 %, песчано-глинистая 12–14 %', rho: 120, k: 1.0 },
  { label: 'Песок 4–7 %, песчано-глинистая 8–12 %', rho: 200, k: 0.87 },
  { label: 'Песок до 4 %, каменистая почва', rho: 300, k: 0.75 },
];

/** ПУЭ табл. 1.3.26 — поправка на число кабелей рядом в земле (расстояние в свету 100 мм). */
export const PUE_GROUND_GROUP: Record<number, number> = { 1: 1.0, 2: 0.9, 3: 0.85, 4: 0.8, 5: 0.78, 6: 0.75 };

/** ПУЭ табл. 1.3.12 — снижающий коэффициент для проводов/кабелей в коробах и пучках (многослойно). */
export const PUE_BOX_GROUP: { label: string; k: number }[] = [
  { label: 'Одиночная прокладка / однорядно в лотке', k: 1.0 },
  { label: 'Пучок 2 одножильных / 5–6 многожильных', k: 0.85 },
  { label: 'Пучок 3–9 одножильных / 7–9 многожильных', k: 0.75 },
  { label: 'Пучок 10–11', k: 0.7 },
  { label: 'Пучок 12–14', k: 0.65 },
  { label: 'Пучок 15–18', k: 0.6 },
];

/** ПУЭ табл. 1.3.36 — экономическая плотность тока, А/мм². */
export interface EconomicDensity {
  group: 'bare' | 'paperPvc' | 'plastic';
  material: Material;
  /** [1000–3000 ч, 3000–5000 ч, >5000 ч] */
  values: [number, number, number];
}
export const ECONOMIC_DENSITY: EconomicDensity[] = [
  { group: 'bare', material: 'cu', values: [2.5, 2.1, 1.8] },
  { group: 'bare', material: 'al', values: [1.3, 1.1, 1.0] },
  { group: 'paperPvc', material: 'cu', values: [3.0, 2.5, 2.0] },
  { group: 'paperPvc', material: 'al', values: [1.6, 1.4, 1.2] },
  { group: 'plastic', material: 'cu', values: [3.5, 3.1, 2.7] },
  { group: 'plastic', material: 'al', values: [1.9, 1.7, 1.6] },
];

export const ECONOMIC_DENSITY_GROUPS: Record<EconomicDensity['group'], string> = {
  bare: 'Неизолированные провода и шины',
  paperPvc: 'Кабели с бумажной и провода с резиновой/ПВХ изоляцией',
  plastic: 'Кабели с резиновой и пластмассовой изоляцией',
};

export function economicDensity(group: EconomicDensity['group'], material: Material, Tmax_h: number): number {
  const row = ECONOMIC_DENSITY.find((r) => r.group === group && r.material === material)!;
  if (Tmax_h <= 3000) return row.values[0];
  if (Tmax_h <= 5000) return row.values[1];
  return row.values[2];
}

/**
 * Коэффициенты защиты Kз (ПУЭ п. 3.1.9 и 3.1.11): Iдоп ≥ Kз·Iз.
 * Сети, требующие защиты от перегрузки — взрыво-/пожароопасные помещения и обычные.
 */
export type ProtectionDevice = 'fuse' | 'breakerFixed' | 'breakerAdjustable' | 'breakerMagnetic';
export type OverloadProtection = 'none' | 'hazard' | 'normal';

export const PROTECTION_DEVICES: { id: ProtectionDevice; label: string; IzLabel: string }[] = [
  { id: 'fuse', label: 'Предохранитель', IzLabel: 'Iз = Iном.вставки' },
  { id: 'breakerFixed', label: 'Автомат с нерегулируемым тепловым расцепителем', IzLabel: 'Iз = Iном.расц' },
  { id: 'breakerAdjustable', label: 'Автомат с регулируемым тепловым расцепителем', IzLabel: 'Iз = Iуст.тепл' },
  { id: 'breakerMagnetic', label: 'Автомат только с электромагнитным расцепителем (отсечка)', IzLabel: 'Iз = Iср.расц' },
];

export const OVERLOAD_PROTECTION_LABELS: Record<OverloadProtection, string> = {
  none: 'Сеть не требует защиты от перегрузки',
  hazard: 'Требуется защита от перегрузки (взрыво-/пожароопасное помещение)',
  normal: 'Требуется защита от перегрузки (обычное помещение)',
};

const KZ: Record<ProtectionDevice, Record<OverloadProtection, number>> = {
  fuse: { none: 0.33, hazard: 1.25, normal: 1.0 },
  breakerFixed: { none: 0.8, hazard: 1.25, normal: 1.0 },
  breakerAdjustable: { none: 0.66, hazard: 1.25, normal: 1.25 },
  breakerMagnetic: { none: 0.22, hazard: 1.25, normal: 1.0 },
};

export function protectionFactor(device: ProtectionDevice, overload: OverloadProtection): number {
  return KZ[device][overload];
}

/**
 * Типовые параметры масляных трансформаторов 10(6)/0,4 кВ (ГОСТ 12022-76/85, серии ТМ/ТМГ).
 * Значения ориентировочные — для расчётов; при проектировании уточняйте по паспорту.
 */
export interface TransformerData {
  S_kVA: number;
  Pxx_kW: number; // потери холостого хода
  Pkz_kW: number; // потери короткого замыкания
  uk_pct: number; // напряжение КЗ, %
  Ixx_pct: number; // ток холостого хода, %
}

export const TRANSFORMERS_10_04: TransformerData[] = [
  { S_kVA: 10, Pxx_kW: 0.065, Pkz_kW: 0.28, uk_pct: 4.0, Ixx_pct: 3.5 },
  { S_kVA: 16, Pxx_kW: 0.085, Pkz_kW: 0.46, uk_pct: 4.0, Ixx_pct: 3.3 },
  { S_kVA: 25, Pxx_kW: 0.11, Pkz_kW: 0.6, uk_pct: 4.5, Ixx_pct: 3.2 },
  { S_kVA: 40, Pxx_kW: 0.15, Pkz_kW: 0.88, uk_pct: 4.5, Ixx_pct: 3.0 },
  { S_kVA: 63, Pxx_kW: 0.22, Pkz_kW: 1.28, uk_pct: 4.5, Ixx_pct: 2.8 },
  { S_kVA: 100, Pxx_kW: 0.29, Pkz_kW: 1.97, uk_pct: 4.5, Ixx_pct: 2.6 },
  { S_kVA: 160, Pxx_kW: 0.4, Pkz_kW: 2.65, uk_pct: 4.5, Ixx_pct: 2.4 },
  { S_kVA: 250, Pxx_kW: 0.55, Pkz_kW: 3.7, uk_pct: 4.5, Ixx_pct: 2.3 },
  { S_kVA: 400, Pxx_kW: 0.8, Pkz_kW: 5.4, uk_pct: 4.5, Ixx_pct: 2.1 },
  { S_kVA: 630, Pxx_kW: 1.01, Pkz_kW: 7.6, uk_pct: 5.5, Ixx_pct: 2.0 },
  { S_kVA: 1000, Pxx_kW: 1.4, Pkz_kW: 10.6, uk_pct: 5.5, Ixx_pct: 1.8 },
  { S_kVA: 1250, Pxx_kW: 1.6, Pkz_kW: 14.7, uk_pct: 5.5, Ixx_pct: 1.5 },
  { S_kVA: 1600, Pxx_kW: 2.05, Pkz_kW: 16.0, uk_pct: 6.0, Ixx_pct: 1.3 },
  { S_kVA: 2500, Pxx_kW: 2.5, Pkz_kW: 26.5, uk_pct: 6.0, Ixx_pct: 1.2 },
];

export function transformerData(S_kVA: number): TransformerData | undefined {
  return TRANSFORMERS_10_04.find((t) => t.S_kVA === S_kVA);
}

/** Допустимые напряжения (ступени), В. */
export const VOLTAGE_LEVELS: { label: string; U: number }[] = [
  { label: '0,4 кВ (400 В)', U: 400 },
  { label: '0,23 кВ (230 В)', U: 230 },
  { label: '6 кВ (6300 В)', U: 6300 },
  { label: '10 кВ (10500 В)', U: 10500 },
  { label: '20 кВ (21000 В)', U: 21000 },
  { label: '35 кВ (38500 В)', U: 38500 },
  { label: '110 кВ (121000 В)', U: 121000 },
];
