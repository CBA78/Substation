/**
 * Извлечение физических величин (число + единица) из нормализованного текста.
 */
import { convert, findUnitByPhrase, normalizePhrase, type Dimension, type Unit } from '../../engine/units';
import { tokenize } from './normalize';
export { tokenize };

export interface Quantity {
  value: number;
  unit: Unit | null;
  /** Размерность, если единица распознана. */
  dim: Dimension | null;
  /** Позиция в токенах. */
  index: number;
  /** Исходный текст. */
  raw: string;
}

const MAX_PHRASE_WORDS = 4;

/** Ищет единичную фразу в tokens[start..] (жадно: от длинных фраз к коротким). */
export function matchUnitAt(tokens: string[], start: number): { unit: Unit; len: number } | null {
  for (let len = Math.min(MAX_PHRASE_WORDS, tokens.length - start); len >= 1; len--) {
    const phrase = tokens.slice(start, start + len).join(' ');
    const u = findUnitByPhrase(phrase);
    if (u) return { unit: u, len };
  }
  return null;
}

/** Преобразует «градус/градуса/градусов» к температуре, если контекст температурный. */
function isTemperatureContext(tokens: string[], idx: number): boolean {
  const ctx = tokens.slice(Math.max(0, idx - 5), idx).join(' ');
  return /температур|нагрев|воздух|земл|грунт|жил|окружа|охлажд|осты|градус/.test(ctx) && !/(косинус|угол|фаз|сдвиг)/.test(ctx);
}

export function extractQuantities(text: string, tokens: string[] = tokenize(text)): Quantity[] {
  const out: Quantity[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    let m = t.match(/^(-?\d+(?:\.\d+)?)(%|°)?$/);
    if (!m) continue;
    const value = Number(m[1]);
    if (!Number.isFinite(value)) continue;
    let unit: Unit | null = null;
    let consumed = 0;
    if (m[2] === '%') {
      unit = findUnitByPhrase('процент') ?? null;
      consumed = 1;
    } else if (m[2] === '°') {
      unit = isTemperatureContext(tokens, i) ? findUnitByPhrase('цельсия') ?? null : findUnitByPhrase('градус') ?? null;
      consumed = 1;
    } else {
      const next = tokens[i + 1];
      if (next === '%' || next === 'процентов' || next === 'процента' || next === 'процент' || next === 'проценты') {
        unit = findUnitByPhrase('процент') ?? null;
        consumed = 1;
      } else if (next && /^(градус|градуса|градусов)$/.test(next)) {
        unit = isTemperatureContext(tokens, i) ? findUnitByPhrase('цельсия') ?? null : findUnitByPhrase('градус') ?? null;
        consumed = 1;
        // «градусов цельсия» / «градуса фаренгейта» → температура
        const scale = tokens[i + 2] ?? '';
        if (/^цельси/.test(scale)) {
          unit = findUnitByPhrase('цельсия') ?? unit;
          consumed = 2;
        } else if (/^фаренгейт/.test(scale)) {
          unit = findUnitByPhrase('фаренгейт') ?? unit;
          consumed = 2;
        }
      } else if (next) {
        const hit = matchUnitAt(tokens, i + 1);
        if (hit) {
          unit = hit.unit;
          consumed = hit.len;
        }
      }
    }
    out.push({ value, unit, dim: unit?.dim ?? null, index: i, raw: tokens.slice(i, i + 1 + consumed).join(' ') });
    i += consumed;
  }
  return out;
}

/** «5,5 %» → 0.055, «5,5 процентов» → 0.055; иначе значение как есть. */
export function valueAsFraction(q: Quantity): number {
  return q.unit?.id === 'percent' ? q.value / 100 : q.value;
}

/** Переводит величину в базовые единицы (СИ): кВт → Вт, кВА → ВА, мм² → м² (!), Ом·м остаётся. */
export function valueInBase(q: Quantity, targetUnitId: string): number | null {
  if (!q.unit) return null;
  const target = findUnitByPhrase(targetUnitId);
  if (!target || target.dim !== q.unit.dim) return null;
  try {
    return convert(q.value, q.unit.id, target.id);
  } catch {
    return NaN;
  }
}

/** Первая величина заданной размерности. */
export function firstOf(qs: Quantity[], dims: Dimension | Dimension[]): Quantity | undefined {
  const arr = Array.isArray(dims) ? dims : [dims];
  return qs.find((q) => q.dim && arr.includes(q.dim));
}

/** Все величины заданной размерности. */
export function allOf(qs: Quantity[], dim: Dimension): Quantity[] {
  return qs.filter((q) => q.dim === dim);
}

/** Число без единицы (например, «для 32»). */
export function bareNumbers(qs: Quantity[]): Quantity[] {
  return qs.filter((q) => !q.unit);
}

export { normalizePhrase };
