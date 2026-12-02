/**
 * Выбор сечения кабеля/провода по нагреву (ПУЭ гл. 1.3) и согласование с аппаратом защиты (ПУЭ 3.1.9/3.1.11).
 */

import { nextStandardRating } from './electrical';
import {
  ampacityTable,
  availableSections,
  protectionFactor,
  type AmpacityQuery,
  type CableStandard,
  type CoreCount,
  type Install,
  type Material,
  type OverloadProtection,
  type ProtectionDevice,
} from './cableTables';

export interface CableSelectionInput extends AmpacityQuery {
  /** Расчётный (длительный) ток линии, А. */
  Ir: number;
  /** Коэффициент на температуру среды. */
  kTemp?: number;
  /** Коэффициент на условия прокладки (группа кабелей). */
  kGroup?: number;
  /** Коэффициент на удельное сопротивление грунта (для прокладки в земле). */
  kSoil?: number;
  /** Ток аппарата защиты Iз, А (если задан — проверка по Kз). */
  Iz?: number | null;
  device?: ProtectionDevice;
  overload?: OverloadProtection;
  /** Минимально допустимое сечение (например, по механической прочности / ПУЭ 7.1.34 — медь ≥ 1,5 мм²). */
  minSection?: number;
  /** Фиксированное сечение для проверки (если задано — выбор не выполняется, только проверка). */
  fixedSection?: number | null;
  /** Максимально допустимая плотность тока (ориентир, не ПУЭ), А/мм² — опционально. */
}

export interface CableCheck {
  section: number;
  IdopTable: number | null;
  IdopCalc: number;
  okHeating: boolean;
  okProtection: boolean;
  ref: string;
}

export interface CableSelectionResult {
  /** Рекомендуемое сечение, мм². */
  section: number | null;
  k: number;
  checks: CableCheck[];
  breaker: { In: number; label: string } | null;
  Kz: number | null;
  requiredIdop: number;
  notes: string[];
  /** Ближайшее большее сечение с запасом (следующий шаг). */
  nextSection: number | null;
}

export function selectCable(input: CableSelectionInput): CableSelectionResult {
  const kTemp = input.kTemp ?? 1;
  const kGroup = input.kGroup ?? 1;
  const kSoil = input.install === 'ground' ? (input.kSoil ?? 1) : 1;
  const k = kTemp * kGroup * kSoil;
  const notes: string[] = [];
  const Kz = input.Iz && input.device ? protectionFactor(input.device, input.overload ?? 'normal') : null;
  const requiredIdopHeating = input.Ir / k;
  const requiredIdopProtection = input.Iz && Kz ? (Kz * input.Iz) / k : 0;
  const requiredIdop = Math.max(requiredIdopHeating, requiredIdopProtection);
  const minSection = input.minSection ?? 0;

  const sections = input.fixedSection ? [input.fixedSection] : availableSections(input).filter((s) => s >= minSection);

  const checks: CableCheck[] = sections.map((section) => {
    const t = ampacityTable(section, input);
    const IdopTable = t ? t.I : null;
    const IdopCalc = IdopTable === null ? 0 : IdopTable * k;
    return {
      section,
      IdopTable,
      IdopCalc,
      okHeating: IdopCalc >= input.Ir,
      okProtection: input.Iz ? IdopCalc >= requiredIdopProtection : true,
      ref: t?.ref ?? 'нет данных в таблице',
    };
  });

  const chosen = input.fixedSection
    ? checks.find((c) => c.section === input.fixedSection) ?? null
    : checks.find((c) => c.okHeating && c.okProtection) ?? null;

  let section = chosen?.section ?? null;
  const idx = checks.findIndex((c) => c.section === section);
  const nextSection = idx >= 0 && idx + 1 < checks.length ? checks[idx + 1].section : null;

  const In = nextStandardRating(input.Iz ? Math.max(input.Iz, input.Ir) : input.Ir * 1.0);
  const breaker = In ? { In, label: `Автомат Iном ≥ ${In} А (характеристика C — универсальная; B — освещение; D — двигатели)` } : null;

  if (k !== 1) notes.push(`Суммарный поправочный коэффициент K = ${k.toFixed(3)} (температура × группа × грунт).`);
  if (Kz && input.Iz) notes.push(`Проверка по аппарату защиты (ПУЭ 3.1.9/3.1.11): Iдоп·K ≥ Kз·Iз = ${Kz}·${input.Iz} = ${(Kz * input.Iz).toFixed(1)} А.`);
  if (section === null) notes.push('Подходящего сечения в таблице нет: уменьшите ток, улучшите условия прокладки или примите параллельные кабели.');
  if (input.U_V !== undefined && input.U_V >= 6000) notes.push('Для кабелей 6–10 кВ с СПЭ-изоляцией допустимые токи принимайте по каталогу производителя (ГОСТ 31996 на них не распространяется).');
  if (!input.fixedSection && nextSection) notes.push(`Запас на один шаг: ${nextSection} мм² (Iдоп·K = ${checks[idx + 1].IdopCalc.toFixed(0)} А).`);

  return { section, k, checks, breaker, Kz, requiredIdop, notes, nextSection };
}

export type { CableStandard, CoreCount, Install, Material, OverloadProtection, ProtectionDevice };
