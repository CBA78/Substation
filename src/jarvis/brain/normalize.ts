/**
 * Нормализация речевого ввода: lowercase, ё→е, числительные словами → цифры, «запятая/точка» → разделитель.
 */

const ONES: Record<string, number> = {
  ноль: 0, нуль: 0, один: 1, одна: 1, одно: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7,
  восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14,
  пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19,
};
const TENS: Record<string, number> = {
  двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90,
};
const HUNDREDS: Record<string, number> = {
  сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900,
};
const SCALES: Record<string, number> = { тысяча: 1e3, тысячи: 1e3, тысяч: 1e3, тысячу: 1e3, миллион: 1e6, миллиона: 1e6, миллионов: 1e6, миллиону: 1e6, миллиард: 1e9, миллиарда: 1e9, миллиардов: 1e9 };
const SPECIAL: Record<string, string> = { полтора: '1,5', полторы: '1,5', четверть: '0,25', половина: '0,5', сотка: '100' };
const isNumWord = (t: string) => t in ONES || t in TENS || t in HUNDREDS || t in SCALES;

/** Превращает последовательность слов-числительных в строку числа. */
function wordsToNumber(words: string[]): string | null {
  // Десятичные: «три целых пять десятых»
  const intIdx = words.findIndex((w) => /^цел(ых|ая|ой|ый)$/.test(w));
  if (intIdx >= 0) {
    const intPart = wordsToNumber(words.slice(0, intIdx)) ?? '0';
    const fracWords = words.slice(intIdx + 1).filter((w) => !/^(десят|сот|тысячн)/.test(w) && w !== 'и');
    let digits = '';
    for (const w of fracWords) {
      if (w in ONES) digits += String(ONES[w]);
      else if (w in TENS && fracWords.length === 1) digits += String(TENS[w]);
    }
    const last = words[words.length - 1];
    let k = 1;
    if (/^тысячн/.test(last)) k = 3;
    else if (/^сот/.test(last)) k = 2;
    else if (/^десят/.test(last)) k = 1;
    else k = Math.max(1, digits.length);
    let fracDigits = digits;
    if (k > 1 || fracWords.length > 1) {
      const n = Number(wordsToNumber(fracWords) ?? digits);
      if (Number.isFinite(n)) fracDigits = String(Math.round(n)).padStart(k, '0').slice(-k);
    } else if (digits.length > 1) {
      fracDigits = digits.slice(-k);
    }
    return `${intPart},${fracDigits}`;
  }
  let total = 0;
  let current = 0;
  for (const w of words) {
    if (w in ONES) current += ONES[w];
    else if (w in TENS) current += TENS[w];
    else if (w in HUNDREDS) current += HUNDREDS[w];
    else if (w in SCALES) {
      if (current === 0) current = 1;
      current *= SCALES[w];
      total += current;
      current = 0;
    }
  }
  const n = total + current;
  return n > 0 || words.length ? String(n) : null;
}

/** Базовая нормализация текста. */
export function normalizeText(raw: string): string {
  let s = raw.toLowerCase().replace(/ё/g, 'е').replace(/µ/g, 'мк').replace(/²/g, '2').replace(/³/g, '3').replace(/·/g, '-');
  s = s.replace(/[«»"„“”()]/g, ' ').replace(/[?!;:]/g, ' ').replace(/\s+/g, ' ').trim();
  // «X точка Y» / «X запятая Y» → «X.Y» (для голосового ввода)
  s = s.replace(/(\d+)\s*(точка|запятая)\s*(\d+)/g, '$1.$3');
  s = s.replace(/(\d+),(\d+)/g, '$1.$2');
  // «ноль девять» → 0.9 (десятичная дробь словами)
  s = s.replace(/(^|\s)ноль\s+([а-я]+)(?=\s|$)/g, (m, sp: string, w: string) => (w in ONES && ONES[w] < 10 ? `${sp}0.${ONES[w]}` : m));
  // «пятьдесят процентов» → «50 %», «минус пять» → «-5»
  const tokens = s.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i].replace(/[.,]+$/, '');
    if (t in SPECIAL) {
      out.push(SPECIAL[t]);
      i++;
      continue;
    }
    if (isNumWord(t)) {
      let j = i;
      while (j < tokens.length) {
        const tj = tokens[j].replace(/[.,]+$/, '');
        if (isNumWord(tj) || /^цел(ых|ая|ой|ый)$/.test(tj) || /^(десят|сот|тысячн)/.test(tj) || tj === 'и' || tj === 'ноль') j++;
        else break;
      }
      const words = tokens.slice(i, j).map((x) => x.replace(/[.,]+$/, '')).filter((x) => x !== 'и');
      const n = wordsToNumber(words);
      if (n !== null) out.push(n);
      i = j;
      continue;
    }
    out.push(tokens[i]);
    i++;
  }
  return out
    .join(' ')
    .replace(/(\d+)\s*(точка|запятая)\s*(\d+)/g, '$1.$3')
    .replace(/(\d),(\d)/g, '$1.$2');
}

/** Токенизация: отделяет цифры от слипшихся единиц («220в» → «220», «в»). */
export function tokenize(normalized: string): string[] {
  const res: string[] = [];
  for (const t of normalized.split(' ')) {
    const m = t.match(/^(-?\d+(?:\.\d+)?)([a-zа-я°%²µ]+.*)?$/u);
    if (m && m[2]) {
      res.push(m[1]);
      res.push(m[2]);
    } else if (t) res.push(t);
  }
  return res;
}
