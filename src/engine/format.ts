/**
 * Форматирование чисел в русской локали и вспомогательные функции.
 */

export interface FmtOptions {
  /** Максимальное число знаков после запятой (по умолчанию 2). */
  digits?: number;
  /** Минимальное число знаков после запятой. */
  minDigits?: number;
}

/** Число → строка "26 243,5" (ru-RU). null/undefined/NaN → "—". */
export function fmt(value: number | null | undefined, opts: FmtOptions = {}): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return '—';
  const digits = opts.digits ?? 2;
  return value.toLocaleString('ru-RU', {
    maximumFractionDigits: digits,
    minimumFractionDigits: opts.minDigits ?? 0,
  });
}

/** Число + единица: "26,2 кА". */
export function fmtU(value: number | null | undefined, unit: string, opts: FmtOptions = {}): string {
  const v = fmt(value, opts);
  if (v === '—') return v;
  return unit ? `${v} ${unit}` : v;
}

/** Процент: 0.1234 → "12,3 %". */
export function fmtPct(fraction: number | null | undefined, digits = 1): string {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) return '—';
  return `${(fraction * 100).toLocaleString('ru-RU', { maximumFractionDigits: digits })} %`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}

/** Русские формы множественного числа: plural(3, ['ампер','ампера','ампер']) → "ампера". */
export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(Math.trunc(n));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

/** Число прописью для синтеза речи: 1443.5 → "1443,5" (TTS сам прочтёт цифры), с запятой как разделителем. */
export function speechNum(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return '';
  const r = Number(v.toFixed(digits));
  const s = Math.abs(r) >= 1000 ? Math.round(r).toString() : r.toString();
  return s.replace('.', ',').replace(/^-/, 'минус ');
}

/** Выбор подходящей степени: 0.045 Ом → {value: 45, prefix: 'м'}. */
export function siScale(value: number, unitBase: string): { value: number; prefix: string; unit: string } {
  const prefixes: [number, string][] = [
    [1e9, 'Г'],
    [1e6, 'М'],
    [1e3, 'к'],
    [1, ''],
    [1e-3, 'м'],
    [1e-6, 'мк'],
    [1e-9, 'н'],
    [1e-12, 'п'],
  ];
  const abs = Math.abs(value);
  for (const [k, p] of prefixes) {
    if (abs >= k * 0.999) return { value: value / k, prefix: p, unit: `${p}${unitBase}` };
  }
  const last = prefixes[prefixes.length - 1];
  return { value: value / last[0], prefix: last[1], unit: `${last[1]}${unitBase}` };
}

/** Безопасный разбор числа из input: "1 234,5" → 1234.5. */
export function parseNum(s: string | number | null | undefined): number | null {
  if (s === null || s === undefined) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const cleaned = s.replace(/\s+/g, '').replace(',', '.');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
