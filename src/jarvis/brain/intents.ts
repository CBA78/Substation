/**
 * Интенты Джарвиса: распознавание команд, сбор параметров, уточняющие вопросы, расчёт и ответ.
 * Все расчёты выполняются локально движком src/engine — без внешних API.
 */
import {
  ampacityTable,
  economicDensity,
  ECONOMIC_DENSITY_GROUPS,
  transformerData,
  type CoreCount,
  type Install,
  type Material,
} from '../../engine/cableTables';
import { selectCable } from '../../engine/cable';
import {
  calcGrounding,
  GROUNDING_NORMS,
} from '../../engine/grounding';
import { fmt, fmtU, plural, speechNum } from '../../engine/format';
import { calcPowerFactorCorrection } from '../../engine/powerFactor';
import { calcShortCircuit, thermalSection, INSULATION_LABELS, type Insulation } from '../../engine/shortCircuit';
import { selectTransformer, CATEGORY_LABELS } from '../../engine/transformer';
import { calcVoltageDrop, sectionByVoltageDrop } from '../../engine/voltageDrop';
import { solveAc, solveDc, nextStandardRating, BREAKER_CURVES, type Phase } from '../../engine/electrical';
import {
  calcLed,
  decodeColorCode,
  encodeColorCode,
  formatOhms,
  formatSi,
  nearestE,
  rcCutoff,
  lcResonance,
  timer555,
  voltageDivider,
  designDivider,
  quarterWave,
  RESISTOR_COLORS,
  TOLERANCE_COLORS,
 design555 } from '../../engine/electronics';
import {
  awgLabel,
  awgToMm2,
  convert,
  DIMENSION_NAMES,
  findUnitByPhrase,
  nearestAwg,
  unitsOf,
  type Dimension,
  type Unit,
} from '../../engine/units';
import { findKnowledge } from '../knowledge';
import { extractQuantities, matchUnitAt, tokenize, type Quantity } from './extract';
import { normalizeText } from './normalize';

export type VersalTab =
  | 'sc'
  | 'cable'
  | 'drop'
  | 'power'
  | 'transformer'
  | 'pfc'
  | 'grounding'
  | 'electronics'
  | 'units'
  | 'reference';

export interface BrainAction {
  type: 'open-versal';
  tab: VersalTab;
  params?: Record<string, number | string | boolean>;
}

export type Expect =
  | { kind: 'number'; dims?: Dimension[]; toUnit?: string; scale?: number }
  | { kind: 'choice'; options: { value: string; words: RegExp }[] };

export interface Question {
  slot: string;
  ask: string;
  speech: string;
  expect: Expect;
  suggestions?: string[];
}

export interface PendingDialog {
  intent: string;
  slots: Slots;
  question: Question;
  attempts: number;
}

export interface BrainReply {
  intent: string;
  text: string;
  speech: string;
  suggestions?: string[];
  actions?: BrainAction[];
  pending: PendingDialog | null;
}

export interface BrainContext {
  pending?: PendingDialog | null;
  now?: Date;
  /** Источник распознавания (для «статуса»). */
  sttProvider?: string;
  ttsVoice?: string;
  isDesktop?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Slots = Record<string, any>;

export interface IntentDef {
  id: string;
  collect(text: string, tokens: string[], qs: Quantity[], slots: Slots): void;
  next(slots: Slots): Question | null;
  answer(slots: Slots, ctx: BrainContext): BrainReply;
}

// ───────────────────────────── helpers ─────────────────────────────

type Forms = [string, string, string, string?];
const SPEECH_UNITS: Record<string, Forms> = {
  mW: ['милливатт', 'милливатта', 'милливаттов'],
  GW: ['гигаватт', 'гигаватта', 'гигаваттов'],
  Mvar: ['мегавар', 'мегавара', 'мегавар'],
  mvar: ['милливар', 'милловара', 'милливаров'],
  mOhm: ['миллиом', 'миллиома', 'миллиомов'],
  uOhm: ['микроом', 'микроома', 'микроомов'],
  GOhm: ['гигаом', 'гигаома', 'гигаомов'],
  mV: ['милливольт', 'милливольта', 'милливольт'],
  mHz: ['миллигерц', 'миллигерца', 'миллигерц'],
  kHz: ['килогерц', 'килогерца', 'килогерц'],
  MHz: ['мегагерц', 'мегагерца', 'мегагерц'],
  GHz: ['гигагерц', 'гигагерца', 'гигагерц'],
  mF: ['миллифарад', 'миллифарада', 'миллифарад'],
  mH: ['миллигенри', 'миллигенри', 'миллигенри'],
  nH: ['наногенри', 'наногенри', 'наногенри'],
  degF: ['градус фаренгейта', 'градуса фаренгейта', 'градусов фаренгейта'],
  K: ['кельвин', 'кельвина', 'кельвинов'],
  Wh: ['ватт-час', 'ватт-часа', 'ватт-часов'],
  MWh: ['мегаватт-час', 'мегаватт-часа', 'мегаватт-часов'],
  mAh: ['миллиампер-час', 'миллиампер-часа', 'миллиампер-часов'],
  A: ['ампер', 'ампера', 'ампер'],
  kA: ['килоампер', 'килоампера', 'килоампер'],
  mA: ['миллиампер', 'миллиампера', 'миллиампер'],
  V: ['вольт', 'вольта', 'вольт'],
  kV: ['киловольт', 'киловольта', 'киловольт'],
  W: ['ватт', 'ватта', 'ватт'],
  kW: ['киловатт', 'киловатта', 'киловатт'],
  MW: ['мегаватт', 'мегаватта', 'мегаватт'],
  VA: ['вольт-ампер', 'вольт-ампера', 'вольт-ампер'],
  kVA: ['киловольт-ампер', 'киловольт-ампера', 'киловольт-ампер'],
  MVA: ['мегавольт-ампер', 'мегавольт-ампера', 'мегавольт-ампер'],
  var: ['вар', 'вара', 'вар'],
  kvar: ['киловар', 'киловара', 'киловар'],
  mm2: ['квадратный миллиметр', 'квадратных миллиметра', 'квадратных миллиметров', 'квадратного миллиметра'],
  m: ['метр', 'метра', 'метров'],
  km: ['километр', 'километра', 'километров'],
  cm: ['сантиметр', 'сантиметра', 'сантиметров'],
  mm: ['миллиметр', 'миллиметра', 'миллиметров'],
  Ohm: ['ом', 'ома', 'ом'],
  kOhm: ['килоом', 'килоома', 'килоом'],
  MOhm: ['мегаом', 'мегаома', 'мегаом'],
  Hz: ['герц', 'герца', 'герц'],
  percent: ['процент', 'процента', 'процентов'],
  degC: ['градус', 'градуса', 'градусов'],
  J: ['джоуль', 'джоуля', 'джоулей'],
  kJ: ['килоджоуль', 'килоджоуля', 'килоджоулей'],
  kWh: ['киловатт-час', 'киловатт-часа', 'киловатт-часов'],
  hp: ['лошадиная сила', 'лошадиные силы', 'лошадиных сил', 'лошадиной силы'],
  s: ['секунда', 'секунды', 'секунд'],
  h: ['час', 'часа', 'часов'],
  F: ['фарад', 'фарада', 'фарад'],
  uF: ['микрофарад', 'микрофарада', 'микрофарад'],
  nF: ['нанофарад', 'нанофарада', 'нанофарад'],
  pF: ['пикофарад', 'пикофарада', 'пикофарад'],
  H: ['генри', 'генри', 'генри'],
  uH: ['микрогенри', 'микрогенри', 'микрогенри'],
  rpm: ['оборот в минуту', 'оборота в минуту', 'оборотов в минуту'],
  N: ['ньютон', 'ньютона', 'ньютонов'],
  Nm: ['ньютон-метр', 'ньютон-метра', 'ньютон-метров'],
  deg: ['градус', 'градуса', 'градусов'],
  in: ['дюйм', 'дюйма', 'дюймов'],
};

const SCALE_STEPS: [number, string][] = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'u'], [1e-9, 'n'], [1e-12, 'p']];
/** Автомасштабирование базовых единиц для речи: 0,0025 А → 2,5 мА; 11429 А → 11,4 кА. */
function autoScale(v: number, unitId: string): { v: number; unitId: string } {
  if (!(unitId in AUTO_SCALE_BASES) || !Number.isFinite(v) || v === 0) return { v, unitId };
  const base = AUTO_SCALE_BASES[unitId];
  const abs = Math.abs(v);
  for (const [k, p] of SCALE_STEPS) {
    if (abs >= k * 0.9999) {
      const id = p + base;
      return id in SPEECH_UNITS ? { v: v / k, unitId: id } : { v, unitId };
    }
  }
  return { v, unitId };
}
const AUTO_SCALE_BASES: Record<string, string> = { A: 'A', V: 'V', W: 'W', Ohm: 'Ohm', F: 'F', H: 'H', Hz: 'Hz', var: 'var' };

export function say(v: number, unitId: string, digits = 1): string {
  ({ v, unitId } = autoScale(v, unitId));
  const forms = SPEECH_UNITS[unitId];
  const r = Number(v.toFixed(digits));
  let word = unitId;
  if (forms) {
    if (forms[3] && Math.abs(r - Math.round(r)) > 1e-9) word = forms[3];
    else word = plural(Math.round(r), [forms[0], forms[1], forms[2]]);
  }
  return `${speechNum(r, digits)} ${word}`;
}

export function sayOhms(v: number): string {
  if (v >= 1e6) return say(v / 1e6, 'MOhm', 2);
  if (v >= 1e3) return say(v / 1e3, 'kOhm', 2);
  if (v >= 1) return say(v, 'Ohm', 1);
  return say(v * 1000, 'мОм' in SPEECH_UNITS ? 'Ohm' : 'Ohm', 2).replace(' Ом', ' миллиом');
}

function pick(qs: Quantity[], dim: Dimension, toUnit: string): number | undefined {
  const q = qs.find((x) => x.dim === dim);
  if (!q) return undefined;
  try {
    return convert(q.value, q.unit!.id, toUnit);
  } catch {
    return undefined;
  }
}

function pct(qs: Quantity[]): number | undefined {
  const q = qs.find((x) => x.unit?.id === 'percent');
  return q ? q.value / 100 : undefined;
}

/** cos φ: «косинус 0,9», «cos 95 %», «косинус девяносто» */
function cosPhi(text: string, tokens: string[], qs: Quantity[]): number | undefined {
  // «косинус ноль девять» → после нормализации «косинус 0 9»
  const m0 = text.match(/(?:косинус|cos|кос фи|коэффициент мощности)\s*(?:фи\s*)?(?:равен\s*=?\s*)?0\s+(\d{1,2})(?!\d)/);
  if (m0) return Number(`0.${m0[1]}`);
  const m = text.match(/(?:косинус|cos|кос фи|коэффициент мощности)\s*(?:фи\s*)?(?:равен\s*=?\s*)?(\d+(?:\.\d+)?)(\s*(?:процент|%|десят))?(?:\s*процентов?)?/);
  if (m) {
    let v = Number(m[1]);
    if (m[2] || v > 1) v = v / 100;
    if (v > 0 && v <= 1) return v;
  }
  const q = qs.find((x) => x.unit?.id === 'percent' && /косинус|cos/.test(text));
  if (q) return q.value / 100;
  void tokens;
  return undefined;
}

function material(text: string, slots: Slots): Material {
  if (slots.material === 'al' || slots.material === 'cu') return slots.material;
  if (/алюмин/.test(text)) return 'al';
  if (/медн|меди|медь|медным/.test(text)) return 'cu';
  return 'cu';
}

function install(text: string): Install {
  return /в земле|в грунте|транше|под земл|в почв|в грунт/.test(text) ? 'ground' : 'air';
}

function phaseOf(text: string, U: number | undefined): Phase {
  if (/однофазн/.test(text)) return 1;
  if (/трехфазн|3\s*фаз/.test(text)) return 3;
  return U !== undefined && U < 300 ? 1 : 3;
}

function bullet(label: string, value: string): string {
  return `• ${label}: ${value}`;
}

function reply(intent: string, text: string, speech: string, extra: Partial<BrainReply> = {}): BrainReply {
  return { intent, text, speech, pending: null, ...extra };
}

function ask(def: IntentDef, slots: Slots, q: Question): BrainReply {
  return { intent: def.id, text: q.ask, speech: q.speech, suggestions: q.suggestions, pending: { intent: def.id, slots, question: q, attempts: 0 }, actions: undefined };
}

type VersalParams = Record<string, number | string | boolean | undefined>;
const openVersal = (tab: VersalTab, params?: VersalParams): BrainAction => ({
  type: 'open-versal',
  tab,
  params: params ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)) as Record<string, number | string | boolean> : undefined,
});

// ───────────────────────────── intents ─────────────────────────────

const HELP_TEXT = `Я — Джарвис, инженерный ассистент. Понимаю голос и текст, считаю локально, ничего не отправляю в сеть.
Говорите так:
• «Рассчитай ток КЗ за трансформатором 1000 кВА 5,5 %» · «ток КЗ в конце кабеля 50 метров 35 мм² медь от системы 200 МВА»
• «Какое сечение кабеля для 32 ампер» · «кабель для 15 кВт 380 вольт алюминий в земле»
• «Падение напряжения на кабеле 100 метров 10 мм² медь при 20 амперах 380 вольт»
• «Выбери трансформатор для 800 кВт косинус 0,85 вторая категория»
• «Сколько конденсаторов для 500 кВт при косинусе 0,75 до 0,95»
• «Рассчитай заземление 100 Ом·м, 4 Ома» · «какой ток при 10 кВт 380 вольт косинус 0,9»
• «Ток 220 вольт 22 ома» · «резистор для светодиода 12 вольт 3 вольта 20 миллиампер» · «делитель 12 вольт 10 килоом 10 килоом»
• «Переведи 10 кВт в лошадиные силы» · «частота среза 10 килоом 100 нанофарад» · «ближайший E24 465 ом»
• «Допустимый ток 25 мм² меди в земле» · «экономическая плотность для алюминия 4000 часов» · «AWG 14»
• «Что такое TN-C-S» · «нормы заземления» · «характеристики автоматов» · «статус систем» · «открой Версаль»`;

const helpIntent: IntentDef = {
  id: 'help',
  collect() {},
  next() {
    return null;
  },
  answer(_s, ctx) {
    return reply('help', HELP_TEXT, ctx.isDesktop ? 'Я Джарвис, инженерный ассистент. Работаю локально. Спросите про токи короткого замыкания, сечения кабелей, трансформаторы или заземление.' : 'Я Джарвис, инженерный ассистент. Спросите про токи короткого замыкания, сечения кабелей, трансформаторы или заземление.', {
      suggestions: ['Что ты умеешь?', 'Статус систем', 'Рассчитай ток КЗ за трансформатором 630 кВА', 'Какое сечение для 32 ампер?'],
    });
  },
};

const identityIntent: IntentDef = {
  id: 'identity',
  collect() {},
  next() {
    return null;
  },
  answer() {
    return reply(
      'identity',
      'Я — Джарвис, голосовой инженерный ассистент комплекса «Substation». Второй модуль — Версаль: калькуляторы и справочник по ПУЭ/ГОСТ. Скажите «помощь», чтобы увидеть, что я умею.',
      'Я Джарвис, инженерный ассистент. Рядом работает Версаль, калькулятор и справочник. Скажите помощь, чтобы узнать мои команды.',
      { suggestions: ['Помощь', 'Открой Версаль', 'Статус систем'] },
    );
  },
};

const statusIntent: IntentDef = {
  id: 'status',
  collect() {},
  next() {
    return null;
  },
  answer(_s, ctx) {
    const now = ctx.now ?? new Date();
    const lines = [
      bullet('Ядро расчётов', 'в норме — движок загружен (ПУЭ 1.3, 1.7, 3.1; ГОСТ 31996, 12022)'),
      bullet('Распознавание речи', ctx.sttProvider ?? 'текстовый ввод'),
      bullet('Синтез речи', ctx.ttsVoice ?? 'системный голос'),
      bullet('Платформа', ctx.isDesktop ? 'десктоп (Electron)' : 'браузер'),
      bullet('Время', now.toLocaleString('ru-RU')),
      bullet('База знаний', 'нормы, таблицы допустимых токов, трансформаторы, электроника — доступны офлайн'),
    ];
    return reply('status', `Диагностика завершена.\n${lines.join('\n')}`, 'Все системы в норме. Расчётное ядро загружено, справочники доступны офлайн. Готов к работе.');
  },
};

const timeIntent: IntentDef = {
  id: 'time',
  collect() {},
  next() {
    return null;
  },
  answer(_s, ctx) {
    const now = ctx.now ?? new Date();
    const t = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const d = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const spoken = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }).replace(':', ' ');
    return reply('time', `${d}, ${t}`, `${spoken} — местное время.`);
  },
};

const versalIntent: IntentDef = {
  id: 'open_versal',
  collect() {},
  next() {
    return null;
  },
  answer(_s, ctx) {
    void ctx;
    return reply('open_versal', 'Открываю Версаль.', 'Открываю Версаль.', { actions: [openVersal('power')] });
  },
};

// ─── Конвертер единиц ───
const convertIntent: IntentDef = {
  id: 'convert',
  collect() {},
  next() {
    return null;
  },
  answer(slots) {
    const { from, to, value } = slots as unknown as { from: Unit; to: Unit; value: number };
    const res = convert(value, from.id, to.id);
    const lines = [`${fmtU(value, from.symbol)} = ${fmtU(res, to.symbol, { digits: 6 })}`, bullet('Размерность', DIMENSION_NAMES[from.dim])];
    // ещё несколько популярных единиц этой размерности
    const others = unitsOf(from.dim)
      .filter((u) => u.id !== from.id && u.id !== to.id)
      .slice(0, 0);
    void others;
    let speech = `${say(value, from.id, 2)} это ${say(res, to.id, 2)}.`;
    if (from.dim === 'apparentPower' && to.dim === 'power') {
      speech = 'Киловольт-амперы в киловатты переводятся через косинус фи. Скажите, например: 1000 кВА при косинусе 0,9 в киловатты.';
    }
    return reply('convert', lines.join('\n'), speech, { actions: [openVersal('units', { value, from: from.id, to: to.id })] });
  },
};

// ─── Мощность переменного тока ───
const acIntent: IntentDef = {
  id: 'ac_power',
  collect(text, _tokens, qs, slots) {
    const U = pick(qs, 'voltage', 'V');
    const I = pick(qs, 'current', 'A');
    const P = pick(qs, 'power', 'W');
    const S = pick(qs, 'apparentPower', 'VA');
    if (U !== undefined) slots.U = U;
    if (I !== undefined) slots.I = I;
    if (P !== undefined) slots.P = P;
    if (S !== undefined) slots.S = S;
    const c = cosPhi(text, _tokens, qs);
    if (c !== undefined) slots.cos = c;
    if (slots.phase === undefined || /однофазн|трехфазн|3 фаз/.test(text)) slots.phase = phaseOf(text, U);
  },
  next(slots) {
    const have = ['U', 'I', 'P', 'S'].filter((k) => slots[k] !== undefined).length;
    if (have >= 2) return null;
    if (slots.U === undefined) return { slot: 'U', ask: 'Какое напряжение, В?', speech: 'Какое напряжение в вольтах?', expect: { kind: 'number', dims: ['voltage'], toUnit: 'V' }, suggestions: ['220 вольт', '380 вольт', '10 киловольт'] };
    return { slot: 'I', ask: 'Какой ток, А (или мощность, кВт)?', speech: 'Какой ток в амперах или мощность в киловаттах?', expect: { kind: 'number', dims: ['current', 'power', 'apparentPower'] }, suggestions: ['16 ампер', '5 киловатт', '1000 кВА'] };
  },
  answer(slots) {
    const r = solveAc({ phase: slots.phase as Phase, U: slots.U as number, I: slots.I as number | undefined, P: slots.P as number | undefined, S: slots.S as number | undefined, cosPhi: (slots.cos as number | undefined) ?? 1 });
    if (!r) return reply('ac_power', 'Недостаточно данных.', 'Недостаточно данных.');
    const lines = [
      bullet('Схема', r.phase === 3 ? 'трёхфазная (линейные значения)' : 'однофазная'),
      bullet('Напряжение', fmtU(r.U, 'В')),
      bullet('Ток', fmtU(r.I, 'А')),
      bullet('Активная P', fmtU(r.P / 1000, 'кВт', { digits: 3 })),
      bullet('Полная S', fmtU(r.S / 1000, 'кВА', { digits: 3 })),
      bullet('Реактивная Q', fmtU(r.Q / 1000, 'кВАр', { digits: 3 })),
      bullet('cos φ', fmt(r.cosPhi, { digits: 3 }) + (slots.cos === undefined ? ' (принят = 1, нагрузка активная)' : '')),
      `Формула: S = ${r.phase === 3 ? '√3·' : ''}U·I;  P = S·cos φ;  Q = S·sin φ`,
    ];
    const speech = r.phase === 3
      ? `При ${say(r.U, 'V', 0)} и ${say(r.P / 1000, 'kW', 2)} ток составит ${say(r.I, 'A', 1)}, полная мощность ${say(r.S / 1000, 'kVA', 2)}.`
      : `При ${say(r.U, 'V', 0)} и ${say(r.P / 1000, 'kW', 2)} ток составит ${say(r.I, 'A', 1)}.`;
    return reply('ac_power', lines.join('\n'), speech, { actions: [openVersal('power', { phase: r.phase, U: r.U, P: r.P, cos: r.cosPhi })] });
  },
};

// ─── Закон Ома (DC) ───
const dcIntent: IntentDef = {
  id: 'ohm_law',
  collect(_text, _tokens, qs, slots) {
    const U = pick(qs, 'voltage', 'V');
    const I = pick(qs, 'current', 'mA') !== undefined ? pick(qs, 'current', 'A') : pick(qs, 'current', 'A');
    const R = pick(qs, 'resistance', 'Ohm');
    const P = pick(qs, 'power', 'W');
    if (U !== undefined) slots.U = U;
    if (I !== undefined) slots.I = I;
    if (R !== undefined) slots.R = R;
    if (P !== undefined) slots.P = P;
  },
  next(slots) {
    const have = ['U', 'I', 'R', 'P'].filter((k) => slots[k] !== undefined);
    if (have.length >= 2) return null;
    if (have.length === 0) return { slot: 'U', ask: 'Назовите две величины: напряжение (В), ток (А), сопротивление (Ом) или мощность (Вт).', speech: 'Назовите две величины: например напряжение и сопротивление.', expect: { kind: 'number' }, suggestions: ['220 вольт 22 ома', '5 вольт 10 миллиампер', '12 вольт 100 ом'] };
    const missing = ['U', 'I', 'R'].filter((k) => slots[k] === undefined);
    const names: Record<string, string> = { U: 'напряжение, В', I: 'ток, А', R: 'сопротивление, Ом', P: 'мощность, Вт' };
    const q = missing[0];
    return { slot: q, ask: `Назовите ещё одну величину — ${names[q]}.`, speech: `Назовите ещё одну величину, например ${names[q]}.`, expect: { kind: 'number' }, suggestions: ['220 вольт', '22 ома', '10 ампер'] };
  },
  answer(slots) {
    const r = solveDc({ U: slots.U as number | undefined, I: slots.I as number | undefined, R: slots.R as number | undefined, P: slots.P as number | undefined });
    if (!r) return reply('ohm_law', 'Недостаточно данных.', 'Недостаточно данных.');
    const lines = [
      bullet('Напряжение', formatSi(r.U, 'В')),
      bullet('Ток', formatSi(r.I, 'А')),
      bullet('Сопротивление', formatSi(r.R, 'Ом')),
      bullet('Мощность', formatSi(r.P, 'Вт')),
      'Закон Ома: I = U/R;  P = U·I = I²·R',
    ];
    return reply('ohm_law', lines.join('\n'), `Ток ${say(r.I, 'A', 2)}, напряжение ${say(r.U, 'V', 2)}, сопротивление ${sayOhms(r.R)}, мощность ${say(r.P, 'W', 2)}.`, { actions: [openVersal('power', { tool: 'dc', U: r.U, I: r.I, R: r.R, P: r.P })] });
  },
};

// ─── Ток КЗ ───
const scIntent: IntentDef = {
  id: 'short_circuit',
  collect(text, _tokens, qs, slots) {
    const U = pick(qs, 'voltage', 'V');
    if (U !== undefined) slots.U = U;
    const Sva = qs.find((q) => q.dim === 'apparentPower');
    if (Sva) {
      const isMva = Sva.unit!.id === 'MVA';
      const ctxT = /трансформатор/.test(text);
      const ctxSys = /систем|мощност.{0,12}кз|мощность короткого/.test(text);
      if (isMva || (ctxSys && !ctxT)) {
        slots.Sk_MVA = convert(Sva.value, Sva.unit!.id, 'MVA');
      } else {
        slots.S_kVA = convert(Sva.value, Sva.unit!.id, 'kVA');
      }
    }
    const Ik = pick(qs, 'current', 'A');
    if (Ik !== undefined) slots.Ik_A = Ik;
    const uk = pct(qs);
    if (uk !== undefined && uk < 0.3) slots.uk_pct = uk * 100;
    const L = pick(qs, 'length', 'm');
    if (L !== undefined && L > 0) slots.L = L;
    const S = pick(qs, 'area', 'mm2');
    if (S !== undefined) slots.S_mm2 = S;
    slots.material = material(text, slots);
  },
  next(slots) {
    const hasSource = slots.S_kVA !== undefined || slots.Sk_MVA !== undefined || slots.Ik_A !== undefined;
    if (!hasSource) {
      return {
        slot: 'source',
        ask: 'Чем питается точка КЗ? Назовите мощность трансформатора (кВА) или мощность/ток КЗ системы (МВА / А).',
        speech: 'Чем питается точка короткого замыкания? Назовите мощность питающего трансформатора в киловольт-амперах или мощность короткого замыкания системы в мегавольт-амперах.',
        expect: { kind: 'number', dims: ['apparentPower', 'current'] },
        suggestions: ['Трансформатор 1000 кВА', 'Система 200 МВА', 'Ток КЗ системы 10 килоампер'],
      };
    }
    if (slots.U === undefined) {
      return { slot: 'U', ask: 'На какой ступени напряжения точка КЗ (В)? По умолчанию 400 В.', speech: 'На какой ступени напряжения считаем? По умолчанию ноль четыре киловольта.', expect: { kind: 'number', dims: ['voltage'], toUnit: 'V' }, suggestions: ['400 вольт', '10 киловольт', 'по умолчанию'] };
    }
    if (slots.S_kVA !== undefined && slots.uk_pct === undefined) {
      const d = transformerData(slots.S_kVA as number);
      if (d) slots.uk_pct = d.uk_pct;
    }
    return null;
  },
  answer(slots, ctx) {
    void ctx;
    const U = (slots.U as number) ?? 400;
    const mat = slots.material as Material;
    const isHv = U >= 6000;
    const sourceType = slots.S_kVA !== undefined ? 'transformer' : slots.Sk_MVA !== undefined || slots.Ik_A !== undefined ? 'system' : 'none';
    const r = calcShortCircuit({
      U_V: U,
      sourceType,
      transformer: sourceType === 'transformer' ? { S_kVA: slots.S_kVA as number, uk_pct: slots.uk_pct as number, Pk_W: transformerData(slots.S_kVA as number)?.Pkz_kW ? (transformerData(slots.S_kVA as number)!.Pkz_kW * 1000) : undefined } : undefined,
      system: sourceType === 'system' ? { Sk_MVA: slots.Sk_MVA as number | undefined, Ik_A: slots.Ik_A as number | undefined } : undefined,
      line: slots.L !== undefined && slots.S_mm2 !== undefined ? { L_m: slots.L as number, S_mm2: slots.S_mm2 as number, material: mat, x0: isHv ? 0.08 : 0.06 } : null,
    });
    const Ulabel = U >= 1000 ? `${fmt(U / 1000, { digits: 1 })} кВ` : `${fmt(U, { digits: 0 })} В`;
    const lines = [
      bullet('Ступень', Ulabel),
      bullet('Источник', sourceType === 'transformer' ? `трансформатор ${fmt(slots.S_kVA, { digits: 0 })} кВА, uк = ${fmt(slots.uk_pct, { digits: 1 })} %` : sourceType === 'system' ? `система ${slots.Sk_MVA !== undefined ? fmt(slots.Sk_MVA, { digits: 0 }) + ' МВА' : fmtU(slots.Ik_A, 'А')}` : 'не задан'),
      slots.L !== undefined ? bullet('Линия', `${fmt(slots.L, { digits: 0 })} м, ${fmt(slots.S_mm2, { digits: 0 })} мм², ${mat === 'cu' ? 'медь' : 'алюминий'}`) : '',
      bullet('ZΣ', formatSi(r.Z_total, 'Ом') + ` (R/X = ${fmt(1 / r.xr, { digits: 2 })})`),
      bullet('Ток 3-фазного КЗ I(3)к', fmtU(r.Ik3, 'А') + (r.Ik3 >= 1000 ? ` = ${fmt(r.Ik3 / 1000, { digits: 2 })} кА` : '')),
      bullet('Ток 2-фазного КЗ I(2)к', fmtU(r.Ik2, 'А')),
      bullet('Ударный ток iуд', fmtU(r.iud, 'А') + ` (Kуд = ${fmt(r.Kud, { digits: 2 })})`),
      bullet('Мощность КЗ', fmtU(r.Sk_MVA, 'МВА')),
      `Формула: I(3)к = U/(√3·ZΣ);  iуд = √2·Kуд·I(3)к,  Kуд = 1 + e^(−πR/X)`,
      ...r.notes.map((n) => `ℹ ${n}`),
    ].filter(Boolean);
    const speech = `Трёхфазный ток короткого замыкания ${say(r.Ik3, 'A', 1)}, ударный ${say(r.iud, 'A', 1)}.`;
    return reply('short_circuit', lines.join('\n'), speech, {
      actions: [openVersal('sc', { U, sourceType, S_kVA: slots.S_kVA, uk_pct: slots.uk_pct, Sk_MVA: slots.Sk_MVA, Ik_A: slots.Ik_A, L: slots.L, S_mm2: slots.S_mm2, material: mat })],
      suggestions: ['Термическая стойкость 25 мм² медь', 'Какое сечение для этого тока?', 'Открой Версаль'],
    });
  },
};

// ─── Выбор кабеля ───
const cableIntent: IntentDef = {
  id: 'cable',
  collect(text, _tokens, qs, slots) {
    const I = pick(qs, 'current', 'A');
    if (I !== undefined) slots.Ir = I;
    const P = pick(qs, 'power', 'W');
    if (P !== undefined) slots.P = P;
    const U = pick(qs, 'voltage', 'V');
    if (U !== undefined) slots.U = U;
    const c = cosPhi(text, _tokens, qs);
    if (c !== undefined) slots.cos = c;
    const currents = qs.filter((q) => q.dim === 'current');
    if (currents.length >= 2 && /автомат|защит|расц|номинал/.test(text)) slots.Iz = convert(currents[1].value, currents[1].unit!.id, 'A');
    slots.material = material(text, slots);
    if (/в земле|в грунте|транше|под земл|в почв|в грунт/.test(text)) slots.install = 'ground';
    else if (slots.install === undefined) slots.install = 'air';
    if (slots.U === undefined) slots.U = /220|230/.test(text) ? 230 : 400;
    if (/одножильн/.test(text)) slots.cores = 1;
    else if (/двухжильн|однофазн/.test(text)) slots.cores = 2;
    else if (/четырехжильн|пятижильн/.test(text)) slots.cores = 4;
    else if (slots.cores === undefined) slots.cores = (slots.U as number) < 300 ? 2 : 3;
    if (/ввг|nym|гост|пластмассов/.test(text)) slots.standard = 'gost';
    else if (slots.standard === undefined) slots.standard = 'pue';
  },
  next(slots) {
    if (slots.Ir === undefined && slots.P === undefined) {
      return { slot: 'Ir', ask: 'Какой расчётный ток, А (или мощность, кВт)?', speech: 'Какой расчётный ток в амперах или мощность в киловаттах?', expect: { kind: 'number', dims: ['current', 'power'] }, suggestions: ['32 ампера', '15 киловатт 380 вольт', '100 ампер'] };
    }
    return null;
  },
  answer(slots) {
    const U = slots.U as number;
    const cos = (slots.cos as number | undefined) ?? 0.9;
    let Ir = slots.Ir as number | undefined;
    const notes: string[] = [];
    if (Ir === undefined && slots.P !== undefined) {
      const ph: Phase = U < 300 ? 1 : 3;
      Ir = ph === 3 ? (slots.P as number) / (Math.sqrt(3) * U * cos) : (slots.P as number) / (U * cos);
      notes.push(`Расчётный ток из мощности: I = P/(√3·U·cosφ) = ${fmt((slots.P as number) / 1000, { digits: 2 })} кВт / (√3·${fmt(U)}·${fmt(cos)}) = ${fmt(Ir, { digits: 1 })} А (cosφ принят ${fmt(cos)}${slots.cos === undefined ? ', если другой — скажите' : ''}).`);
    }
    const q = Ir as number;
    const r = selectCable({
      Ir: q,
      material: slots.material as Material,
      install: slots.install as Install,
      cores: slots.cores as CoreCount,
      standard: slots.standard as 'pue' | 'gost',
      U_V: U,
      kTemp: 1,
      kGroup: 1,
      Iz: slots.Iz as number | undefined,
      device: slots.Iz !== undefined ? 'breakerFixed' : undefined,
      overload: slots.Iz !== undefined ? 'normal' : undefined,
    });
    if (r.section === null) {
      return reply('cable', `Для тока ${fmtU(q, 'А')} в выбранных таблицах нет подходящего сечения. Уменьшите ток, улучшите условия охлаждения или примените параллельные кабели.`, 'В таблицах нет подходящего сечения для такого тока.');
    }
    const c = r.checks.find((x) => x.section === r.section)!;
    const mat = slots.material === 'al' ? 'алюминия' : 'меди';
    const where = slots.install === 'ground' ? 'в земле' : 'в воздухе';
    const lines = [
      bullet('Расчётный ток Iр', fmtU(q, 'А')),
      bullet('Условия', `${slots.material === 'cu' ? 'медь' : 'алюминий'}, ${where}, ${slots.cores === 1 ? 'одножильный' : slots.cores === 2 ? 'двухжильный (1ф)' : slots.cores === 4 ? '4–5-жильный' : 'трёхжильный (3ф)'}, ${slots.standard === 'gost' ? 'ГОСТ 31996 (ВВГ)' : 'ПУЭ'}`),
      bullet('Рекомендуемое сечение', `${fmt(r.section, { digits: 1 })} мм²`),
      bullet('Iдоп табличный', fmtU(c.IdopTable, 'А') + ` (${c.ref})`),
      bullet('Iдоп с поправками', fmtU(c.IdopCalc, 'А') + (r.k !== 1 ? ` (K = ${fmt(r.k, { digits: 3 })})` : '')),
      bullet('Запас', fmt((c.IdopCalc / q - 1) * 100, { digits: 0 }) + ' %'),
      r.breaker ? bullet('Аппарат защиты', r.breaker.label) : '',
      r.nextSection ? bullet('Следующий шаг', `${fmt(r.nextSection, { digits: 0 })} мм² — ${fmtU(r.checks.find((x) => x.section === r.nextSection)!.IdopCalc, 'А')}`) : '',
      `Условие (ПУЭ 1.3): Iдоп·K ≥ Iр → ${fmt(c.IdopCalc, { digits: 0 })} ≥ ${fmt(q, { digits: 1 })} ✓`,
      ...r.notes.map((n) => `ℹ ${n}`),
      ...notes.map((n) => `ℹ ${n}`),
    ].filter(Boolean);
    const speech = `Для тока ${say(q, 'A', 0)} достаточно ${say(r.section, 'mm2', 1)} ${mat} при прокладке ${where}. Допустимый ток ${say(c.IdopCalc, 'A', 0)}.`;
    return reply('cable', lines.join('\n'), speech, {
      actions: [openVersal('cable', { Ir: q, material: slots.material, install: slots.install, cores: slots.cores, standard: slots.standard, U })],
      suggestions: [`Падение напряжения на ${r.section} мм² при 50 метрах`, 'Проверь термическую стойкость', 'Алюминиевый вариант'],
    });
  },
};

// ─── Падение напряжения ───
const dropIntent: IntentDef = {
  id: 'voltage_drop',
  collect(text, _tokens, qs, slots) {
    const U = pick(qs, 'voltage', 'V');
    if (U !== undefined) slots.U = U;
    const I = pick(qs, 'current', 'A');
    if (I !== undefined) slots.I = I;
    const P = pick(qs, 'power', 'W');
    if (P !== undefined) slots.P = P;
    const L = pick(qs, 'length', 'm');
    if (L !== undefined) slots.L = L;
    const S = pick(qs, 'area', 'mm2');
    if (S !== undefined) slots.S_mm2 = S;
    const c = cosPhi(text, _tokens, qs);
    if (c !== undefined) slots.cos = c;
    slots.material = material(text, slots);
    slots.phase = slots.phase === undefined ? phaseOf(text, U) : slots.phase;
    if (/вл|воздушн|сип/.test(text)) slots.lineType = 'overhead';
    else if (slots.lineType === undefined) slots.lineType = 'cable';
    if (slots.U === undefined) slots.U = slots.phase === 1 ? 230 : 400;
  },
  next(slots) {
    if (slots.I === undefined && slots.P === undefined) return { slot: 'I', ask: 'Какой ток, А (или мощность, кВт)?', speech: 'Какой ток в амперах или мощность в киловаттах?', expect: { kind: 'number', dims: ['current', 'power'] }, suggestions: ['20 ампер', '15 киловатт'] };
    if (slots.L === undefined) return { slot: 'L', ask: 'Какая длина линии, м?', speech: 'Какая длина линии в метрах?', expect: { kind: 'number', dims: ['length'], toUnit: 'm' }, suggestions: ['50 метров', '100 метров'] };
    if (slots.S_mm2 === undefined) return { slot: 'S_mm2', ask: 'Какое сечение, мм²?', speech: 'Какое сечение в квадратных миллиметрах?', expect: { kind: 'number', dims: ['area'], toUnit: 'mm2' }, suggestions: ['10 мм²', '35 мм²'] };
    return null;
  },
  answer(slots) {
    const U = slots.U as number;
    const r = calcVoltageDrop({
      phase: slots.phase as Phase,
      U,
      I: slots.I as number | undefined,
      P: slots.P as number | undefined,
      cosPhi: (slots.cos as number | undefined) ?? 0.9,
      L_m: slots.L as number,
      S_mm2: slots.S_mm2 as number,
      material: slots.material as Material,
      lineType: slots.lineType as 'cable' | 'overhead',
      tau_h: 3000,
    });
    const verdict = r.ok5 ? '✓ в пределах 5 %' : r.ok10 ? '⚠ более 5 % (проектный ориентир для 0,4 кВ), но в пределах ±10 % ГОСТ 32144' : '✗ более 10 % — недопустимо';
    const lines = [
      bullet('Ток', fmtU(r.I, 'А') + (slots.cos === undefined ? ' (cosφ принят 0,9)' : '')),
      bullet('Линия', `${fmt(slots.L, { digits: 0 })} м, ${fmt(slots.S_mm2, { digits: 1 })} мм², ${slots.material === 'cu' ? 'медь' : 'алюминий'}, r₀ = ${fmt(r.r0, { digits: 3 })} Ом/км, x₀ = ${fmt(r.x0, { digits: 2 })} Ом/км`),
      bullet('Потеря напряжения ΔU', `${fmt(r.dU_V, { digits: 2 })} В = ${fmt(r.dU_pct, { digits: 2 })} % — ${verdict}`),
      bullet('Потери мощности ΔP', `${fmt(r.dP_W, { digits: 0 })} Вт (${fmt(r.dP_pct, { digits: 2 })} %)`),
      bullet('Потери за год (τ = 3000 ч)', `${fmt(r.annualLoss_kWh, { digits: 0 })} кВт·ч`),
      bullet('Сечение по ΔU ≤ 5 %', `${fmt(sectionByVoltageDrop({ phase: slots.phase as Phase, U, I: r.I, cosPhi: r.cosPhi, L_m: slots.L as number, material: slots.material as Material, lineType: slots.lineType as 'cable' | 'overhead' }), { digits: 1 })} мм²`),
      `Формула: ΔU = ${slots.phase === 3 ? '√3' : '2'}·I·L·(r₀·cosφ + x₀·sinφ)`,
    ];
    const speech = `Потеря напряжения ${say(r.dU_pct, 'percent', 2)}, это ${verdict.startsWith('✓') ? 'в пределах нормы' : 'много'}. Потери мощности ${say(r.dP_W, 'W', 0)}.`;
    return reply('voltage_drop', lines.join('\n'), speech, { actions: [openVersal('drop', { phase: slots.phase, U, I: r.I, L: slots.L, S: slots.S_mm2, material: slots.material, cos: r.cosPhi })] });
  },
};

// ─── Трансформатор ───
const trIntent: IntentDef = {
  id: 'transformer',
  collect(text, _tokens, qs, slots) {
    const P = pick(qs, 'power', 'W');
    if (P !== undefined) slots.P_kW = P / 1000;
    const S = pick(qs, 'apparentPower', 'VA');
    if (S !== undefined) slots.Sp_kVA = S / 1000;
    const c = cosPhi(text, _tokens, qs);
    if (c !== undefined) slots.cos = c;
    if (/один трансформатор|1 трансформатор|однотрансформаторн/.test(text)) slots.n = 1;
    if (/два трансформатор|двух трансформатор|2 трансформатор|двухтрансформаторн/.test(text)) slots.n = 2;
    if (/перв.{0,6}категор/.test(text)) slots.category = 1;
    else if (/втор.{0,6}категор/.test(text)) slots.category = 2;
    else if (/трет.{0,6}категор/.test(text)) slots.category = 3;
  },
  next(slots) {
    if (slots.P_kW === undefined && slots.Sp_kVA === undefined) {
      return { slot: 'P_kW', ask: 'Какая расчётная нагрузка: активная (кВт) или полная (кВА)?', speech: 'Какая расчётная нагрузка в киловаттах или киловольт-амперах?', expect: { kind: 'number', dims: ['power', 'apparentPower'] }, suggestions: ['800 киловатт', '1200 кВА'] };
    }
    return null;
  },
  answer(slots) {
    const cat = (slots.category as 1 | 2 | 3 | undefined) ?? ((slots.n as number) === 2 ? 2 : 3);
    const n = (slots.n as 1 | 2) ?? (cat === 3 ? 1 : 2);
    const r = selectTransformer({ P_kW: slots.P_kW as number | undefined, Sp_kVA: slots.Sp_kVA as number | undefined, cosPhi: (slots.cos as number | undefined) ?? 0.9, n, category: cat, betaOpt: 0.7 });
    const d = r.data;
    const lines = [
      bullet('Расчётная нагрузка', `${fmt(r.Sp, { digits: 0 })} кВА${slots.Sp_kVA === undefined ? ` (P/cosφ, cosφ = ${fmt((slots.cos as number | undefined) ?? 0.9)})` : ''}`),
      bullet('Категория надёжности', CATEGORY_LABELS[cat]),
      bullet('Число трансформаторов', String(n)),
      bullet('Требуемая мощность каждого', `≥ ${fmt(r.S_required, { digits: 0 })} кВА (βopt = 0,7)`),
      bullet('Рекомендуется', `${fmt(r.recommended, { digits: 0 })} кВА — загрузка ${fmt(r.beta * 100, { digits: 0 })} %${n === 2 ? `, послеаварийная ${fmt(r.betaEmergency * 100, { digits: 0 })} % ${r.okEmergency ? '✓ (≤ 140 %)' : '✗ (> 140 %)'}` : ''}`),
      d ? bullet('Типовые параметры', `uк = ${fmt(d.uk_pct, { digits: 1 })} %, ΔPхх = ${fmt(d.Pxx_kW, { digits: 2 })} кВт, ΔPкз = ${fmt(d.Pkz_kW, { digits: 2 })} кВт, Iхх = ${fmt(d.Ixx_pct, { digits: 1 })} %`) : '',
      bullet('Токи номинальные', `ВН ${fmtU(r.I_hv, 'А')} (10 кВ) · НН ${fmtU(r.I_lv, 'А')} (0,4 кВ)`),
      bullet('Потери при β', `${fmt(r.losses.dP_kW, { digits: 2 })} кВт, ΔQ = ${fmt(r.losses.dQ_kvar, { digits: 1 })} кВАр, КПД ${fmt(r.losses.eta * 100, { digits: 2 })} %`),
      bullet('Ток КЗ на шинах НН', `${fmtU(r.recommended / ((d?.uk_pct ?? 5.5) / 100) / (Math.sqrt(3) * 0.4), 'А')} (система неограниченной мощности)`),
      ...r.notes.map((x) => `ℹ ${x}`),
    ].filter(Boolean);
    const speech = `Для нагрузки ${say(r.Sp, 'kVA', 0)} рекомендую ${n === 2 ? 'два трансформатора по' : 'трансформатор'} ${say(r.recommended, 'kVA', 0)}.`;
    return reply('transformer', lines.join('\n'), speech, { actions: [openVersal('transformer', { P: slots.P_kW, Sp: slots.Sp_kVA, cos: slots.cos, n, category: cat })] });
  },
};

// ─── Компенсация ───
const pfcIntent: IntentDef = {
  id: 'power_factor',
  collect(text, _tokens, qs, slots) {
    const P = pick(qs, 'power', 'W');
    if (P !== undefined) slots.P_kW = P / 1000;
    const cos = text.match(/(?:косинус|cos)[^%]{0,30}?(\d+(?:\.\d+)?)\s*(%|процент)?/g);
    if (cos) {
      const vals = cos.map((s) => {
        const m = s.match(/(\d+(?:\.\d+)?)\s*(%|процент)?/);
        let v = Number(m![1]);
        if (m![2] || v > 1) v /= 100;
        return v;
      });
      if (vals[0] !== undefined) slots.cos1 = vals[0];
      if (vals[1] !== undefined) slots.cos2 = vals[1];
    } else {
      const c = cosPhi(text, _tokens, qs);
      if (c !== undefined) slots.cos1 = c;
    }
    const U = pick(qs, 'voltage', 'V');
    if (U !== undefined) slots.U = U;
  },
  next(slots) {
    if (slots.P_kW === undefined) return { slot: 'P_kW', ask: 'Какая активная нагрузка, кВт?', speech: 'Какая активная нагрузка в киловаттах?', expect: { kind: 'number', dims: ['power'], toUnit: 'kW', scale: 1000 }, suggestions: ['500 киловатт'] };
    if (slots.cos1 === undefined) return { slot: 'cos1', ask: 'Какой фактический cos φ (и целевой, если нужен)?', speech: 'Какой фактический косинус фи? По умолчанию цель ноль девяносто пять.', expect: { kind: 'number' }, suggestions: ['0,75 до 0,95', 'косинус 0,8'] };
    return null;
  },
  answer(slots) {
    const r = calcPowerFactorCorrection({ P_kW: slots.P_kW as number, cosPhi1: slots.cos1 as number, cosPhi2: slots.cos2 as number | undefined, U_V: (slots.U as number | undefined) ?? 400 });
    const lines = [
      bullet('Активная нагрузка', fmtU(slots.P_kW, 'кВт', { digits: 0 })),
      bullet('tg φ1 → tg φ2', `${fmt(r.tanPhi1, { digits: 3 })} → ${fmt(r.tanPhi2, { digits: 3 })}`),
      bullet('Расчётная мощность КУ Qс', `${fmt(r.Qc_kvar, { digits: 1 })} кВАр`),
      bullet('Принято', `${fmt(r.Qc_installed, { digits: 0 })} кВАр → фактический cos φ = ${fmt(r.cosPhiActual, { digits: 3 })}`),
      bullet('Полная мощность', `${fmt(r.S1_kVA, { digits: 0 })} → ${fmt(r.S2_kVA, { digits: 0 })} кВА (освобождено ${fmt(r.freed_kVA, { digits: 0 })} кВА)`),
      bullet('Ток', `${fmtU(r.I1, 'А')} → ${fmtU(r.I2, 'А')}`),
      bullet('Ступени регулируемой КУ', r.steps.map((s) => `${fmt(s, { digits: 1 })}`).join(' + ') + ' кВАр'),
      `Формула: Qс = P·(tg φ1 − tg φ2),  tg φ = √(1/cos²φ − 1)`,
      ...r.notes.map((n) => `ℹ ${n}`),
    ];
    return reply('power_factor', lines.join('\n'), `Нужна конденсаторная установка ${say(r.Qc_installed, 'kvar', 0)}. Косинус фи поднимется до ${speechNum(r.cosPhiActual, 2)}.`, { actions: [openVersal('pfc', { P: slots.P_kW, cos1: slots.cos1, cos2: slots.cos2 })] });
  },
};

// ─── Заземление ───
const gndIntent: IntentDef = {
  id: 'grounding',
  collect(text, tokens, qs, slots) {
    for (let i = 0; i < tokens.length; i++) {
      const m = tokens[i].match(/^(\d+(?:\.\d+)?)$/);
      if (!m) continue;
      const next = tokens[i + 1] ?? '';
      const next2 = tokens[i + 2] ?? '';
      if (/^ом-м$/.test(next) || (next === 'ом' && next2 === 'м')) slots.rho = Number(m[1]);
    }
    const rhoCtx = text.match(/удельн[а-я]*\s+(?:электрическ[а-я]*\s+)?(?:сопротивлен[а-я]*\s+)?(?:грунта\s+|земли\s+)?(?:равно\s+|равняется\s+)?(\d+(?:\.\d+)?)/);
    if (rhoCtx && slots.rho === undefined) slots.rho = Number(rhoCtx[1]);
    const ohms = qs.find((q) => q.dim === 'resistance' && !/удельн/.test(text.slice(Math.max(0, text.indexOf(q.raw) - 20), text.indexOf(q.raw))));
    if (ohms && slots.targetR === undefined) slots.targetR = ohms.value;
    const L = qs.find((q) => q.dim === 'length' && /стержн|электрод|штыр|уголк|труб|длин/.test(text));
    if (L) slots.rodLength = convert(L.value, L.unit!.id, 'm');
  },
  next(slots) {
    if (slots.rho === undefined) return { slot: 'rho', ask: 'Какое расчётное удельное сопротивление грунта, Ом·м? (суглинок ≈ 100, песок ≈ 300–500, глина ≈ 40–60)', speech: 'Какое удельное сопротивление грунта в ом-метрах?', expect: { kind: 'number' }, suggestions: ['100', '300', '50'] };
    return null;
  },
  answer(slots) {
    const rho = slots.rho as number;
    const target = (slots.targetR as number | undefined) ?? 4;
    const rodL = (slots.rodLength as number | undefined) ?? 2.5;
    const r = calcGrounding({ rho, targetR: target, rodLength_m: rodL, rodDiameter_m: 0.016, rodDepth_m: 0.7, spacing_m: rodL, stripLength_m: 0, stripWidth_m: 0.04, stripDepth_m: 0.7 });
    const lines = [
      bullet('Грунт ρ', fmtU(rho, 'Ом·м')),
      bullet('Норма R', `${fmt(target, { digits: 1 })} Ом (${GROUNDING_NORMS.find((g) => g.R === target)?.ref ?? 'задано'})`),
      bullet('Один стержень', `${fmt(rodL, { digits: 1 })} м, d = 16 мм, заглубление 0,7 м → R = ${fmt(r.R_rod, { digits: 1 })} Ом`),
      bullet('Требуется электродов', `${r.n} шт. (η = ${fmt(r.eta, { digits: 2 })}), шаг ${fmt(rodL, { digits: 1 })} м`),
      bullet('Сопротивление контура', `${fmt(r.R_total, { digits: 2 })} Ом ${r.ok ? '✓' : '✗ — увеличьте число/длину электродов'}`),
      bullet('Полоса связи', `${fmt(r.L_strip_used, { digits: 1 })} м, R = ${fmt(r.R_strip, { digits: 1 })} Ом`),
      'Формула: Rв = ρ/(2πl)·[ln(2l/d) + ½·ln((4t+l)/(4t−l))];  Rгр = Rв/(n·ηв)',
      'Нормы: ПУЭ 1.7.101 — 2/4/8 Ом (660/380/220 В); 1.7.103 — повторные 15/30/60 Ом (каждый); 1.7.88 — 0,5 Ом (110 кВ+); 1.7.96 — 250/I ≤ 10 Ом (6–35 кВ).',
    ];
    return reply('grounding', lines.join('\n'), `Понадобится ${r.n} ${plural(r.n, ['электрод', 'электрода', 'электродов'])} по ${say(rodL, 'm', 1)}, сопротивление контура ${say(r.R_total, 'Ohm', 2)}.`, { actions: [openVersal('grounding', { rho, targetR: target, rodLength: rodL })] });
  },
};

// ─── Термическая стойкость ───
const thermalIntent: IntentDef = {
  id: 'thermal',
  collect(text, _tokens, qs, slots) {
    const I = qs.filter((q) => q.dim === 'current')[0];
    if (I) slots.Ik = convert(I.value, I.unit!.id, 'A');
    const S = qs.find((q) => q.dim === 'area');
    if (S) slots.S = convert(S.value, S.unit!.id, 'mm2');
    const t = qs.find((q) => q.dim === 'time');
    if (t) slots.t = convert(t.value, t.unit!.id, 's');
    slots.material = material(text, slots);
    slots.insulation = /спэ|сшит|полиэтилен|xlpe/.test(text) ? 'xlpe' : 'pvc';
  },
  next(slots) {
    if (slots.Ik === undefined) return { slot: 'Ik', ask: 'Какой ток КЗ, А?', speech: 'Какой ток короткого замыкания?', expect: { kind: 'number', dims: ['current'], toUnit: 'A' }, suggestions: ['10 килоампер'] };
    if (slots.S === undefined) return { slot: 'S', ask: 'Какое сечение, мм²?', speech: 'Какое сечение в квадратных миллиметрах?', expect: { kind: 'number', dims: ['area'], toUnit: 'mm2' }, suggestions: ['25 мм²'] };
    return null;
  },
  answer(slots) {
    const t = (slots.t as number | undefined) ?? 1;
    const need = thermalSection(slots.Ik as number, slots.material as Material, t, slots.insulation as Insulation);
    const ok = (slots.S as number) >= need;
    const text = [
      bullet('Ток КЗ / время', `${fmtU(slots.Ik, 'А')} / ${fmt(t, { digits: 2 })} с`),
      bullet('Проводник', `${slots.material === 'cu' ? 'медь' : 'алюминий'}, ${INSULATION_LABELS[slots.insulation as Insulation]}`),
      bullet('Минимальное сечение', `${fmt(need, { digits: 1 })} мм²`),
      bullet('Задано', `${fmt(slots.S, { digits: 1 })} мм² — ${ok ? '✓ термически стойко' : '✗ недостаточно'}`),
      'Формула: S ≥ Iк·√t / k (k: Cu ПВХ 115, Cu СПЭ 143, Al ПВХ 76, Al СПЭ 94 — ГОСТ Р 50571.5.52)',
    ].join('\n');
    return reply('thermal', text, ok ? `Сечение ${say(slots.S, 'mm2', 0)} достаточно, нужно не меньше ${say(need, 'mm2', 1)}.` : `Сечения мало: нужно не меньше ${say(need, 'mm2', 1)}.`);
  },
};

// ─── Светодиод ───
const ledIntent: IntentDef = {
  id: 'led',
  collect(text, _tokens, qs, slots) {
    const vs = qs.filter((q) => q.dim === 'voltage').map((q) => convert(q.value, q.unit!.id, 'V'));
    if (vs.length) {
      slots.U_supply = Math.max(...vs);
      const others = vs.filter((v) => v !== slots.U_supply);
      if (others.length) slots.U_forward = others[0];
    }
    const I = qs.find((q) => q.dim === 'current');
    if (I) slots.I_mA = convert(I.value, I.unit!.id, 'mA');
    const n = text.match(/(\d+)\s*(светодиод|led|диод)/);
    if (n) slots.nLed = Number(n[1]);
  },
  next(slots) {
    if (slots.U_supply === undefined) return { slot: 'U_supply', ask: 'Какое напряжение питания, В?', speech: 'Какое напряжение питания?', expect: { kind: 'number', dims: ['voltage'], toUnit: 'V' }, suggestions: ['12 вольт', '5 вольт', '24 вольта'] };
    return null;
  },
  answer(slots) {
    const Uf = (slots.U_forward as number | undefined) ?? 3.0;
    const I = (slots.I_mA as number | undefined) ?? 20;
    const r = calcLed({ U_supply: slots.U_supply as number, U_forward: Uf, I_forward_mA: I, nLed: slots.nLed as number | undefined });
    const text = [
      bullet('Питание / падение / ток', `${fmtU(slots.U_supply, 'В')} / ${fmt(Uf, { digits: 1 })} В${slots.U_forward === undefined ? ' (принято для белого/синего)' : ''} / ${fmt(I, { digits: 0 })} мА${slots.I_mA === undefined ? ' (принято)' : ''}`),
      bullet('Резистор', `${sayOhms(r.R_ohm)} → E24: ${formatOhms(r.R_e24!)}`),
      bullet('Ток фактически', fmtU(r.I_actual_mA, 'мА')),
      bullet('Мощность резистора', `${fmt(r.P_resistor_W, { digits: 3 })} Вт → взять ${r.P_recommended_W >= 1 ? '2 Вт' : r.P_recommended_W >= 0.5 ? '1 Вт' : r.P_recommended_W >= 0.25 ? '0,5 Вт' : '0,25 Вт'}`),
      bullet('КПД цепи', fmt(r.efficiency * 100, { digits: 0 }) + ' %'),
      'Формула: R = (Uпит − n·Uпр)/Iпр;  P = I²·R',
    ].join('\n');
    return reply('led', text, `Резистор ${sayOhms(r.R_ohm)}, ближайший Е двадцать четыре ${sayOhms(r.R_e24!)}.`, { actions: [openVersal('electronics', { tool: 'led', U: slots.U_supply, Uf, I })] });
  },
};

// ─── Делитель ───
const dividerIntent: IntentDef = {
  id: 'divider',
  collect(_text, _tokens, qs, slots) {
    const vs = qs.filter((q) => q.dim === 'voltage').map((q) => convert(q.value, q.unit!.id, 'V'));
    if (vs.length) {
      slots.U_in = Math.max(...vs);
      if (vs.length > 1) slots.U_out = Math.min(...vs);
    }
    const rs = qs.filter((q) => q.dim === 'resistance').map((q) => convert(q.value, q.unit!.id, 'Ohm'));
    if (rs.length === 2) {
      slots.R1 = rs[0];
      slots.R2 = rs[1];
    }
    const rl = qs.find((q) => q.dim === 'resistance' && /нагрузк/.test(q.raw));
    if (rl) slots.R_load = convert(rl.value, rl.unit!.id, 'Ohm');
  },
  next(slots) {
    if (slots.U_in === undefined) return { slot: 'U_in', ask: 'Какое входное напряжение, В?', speech: 'Какое входное напряжение?', expect: { kind: 'number', dims: ['voltage'], toUnit: 'V' }, suggestions: ['12 вольт'] };
    if (slots.R1 === undefined && slots.U_out === undefined) return { slot: 'U_out', ask: 'Какое выходное напряжение (или два сопротивления R1, R2)?', speech: 'Какое выходное напряжение или сопротивления делителя?', expect: { kind: 'number' }, suggestions: ['5 вольт', '10 килоом 10 килоом'] };
    return null;
  },
  answer(slots) {
    if (slots.R1 !== undefined && slots.R2 !== undefined) {
      const r = voltageDivider({ U_in: slots.U_in as number, R1: slots.R1 as number, R2: slots.R2 as number, R_load: slots.R_load as number | null });
      const text = [
        bullet('Вход', fmtU(slots.U_in, 'В')),
        bullet('R1 / R2', `${formatSi(slots.R1 as number, 'Ом')} / ${formatSi(slots.R2 as number, 'Ом')}`),
        bullet('Выход без нагрузки', fmtU(r.U_out, 'В', { digits: 3 })),
        r.U_out_loaded !== r.U_out ? bullet('Выход под нагрузкой', `${fmtU(r.U_out_loaded, 'В', { digits: 3 })} (ошибка ${fmt(r.error_pct, { digits: 1 })} %)`) : '',
        bullet('Ток делителя', formatSi(r.I_divider_A, 'А')),
        bullet('Выходное сопротивление', formatSi(r.Z_out, 'Ом')),
        'Формула: Uвых = Uвх·R2/(R1 + R2)',
      ].filter(Boolean).join('\n');
      return reply('divider', text, `На выходе ${say(r.U_out, 'V', 2)}.`, { actions: [openVersal('electronics', { tool: 'divider', Uin: slots.U_in, R1: slots.R1, R2: slots.R2 })] });
    }
    const d = designDivider(slots.U_in as number, slots.U_out as number, undefined, 10);
    const r = voltageDivider({ U_in: slots.U_in as number, R1: nearestE(d.R1, 'E24'), R2: nearestE(d.R2, 'E24') });
    const text = [
      bullet('Вход → выход', `${fmtU(slots.U_in, 'В')} → ${fmtU(slots.U_out, 'В')}`),
      bullet('Расчётные R1 / R2', `${formatSi(d.R1, 'Ом')} / ${formatSi(d.R2, 'Ом')} (R1 + R2 = 10 кОм)`),
      bullet('E24: R1 / R2', `${formatOhms(nearestE(d.R1, 'E24'))} / ${formatOhms(nearestE(d.R2, 'E24'))} → Uвых = ${fmtU(r.U_out, 'В', { digits: 3 })}`),
      'Формула: Uвых = Uвх·R2/(R1 + R2); нагрузка ≥ 10·(R1∥R2)',
    ].join('\n');
    return reply('divider', text, `Возьмите R один ${sayOhms(nearestE(d.R1, 'E24'))} и R два ${sayOhms(nearestE(d.R2, 'E24'))}.`, { actions: [openVersal('electronics', { tool: 'divider', Uin: slots.U_in, Uout: slots.U_out })] });
  },
};

// ─── RC / LC / 555 ───
const rcIntent: IntentDef = {
  id: 'rc',
  collect(text, _tokens, qs, slots) {
    slots.kind = /555/.test(text) ? '555' : /lc|резонан|колебательн/.test(text) ? 'lc' : 'rc';
    const R = pick(qs, 'resistance', 'Ohm');
    const C = pick(qs, 'capacitance', 'F');
    const L = pick(qs, 'inductance', 'H');
    const f = pick(qs, 'frequency', 'Hz');
    if (R !== undefined) slots.R = R;
    if (C !== undefined) slots.C = C;
    if (L !== undefined) slots.L = L;
    if (f !== undefined) slots.f = f;
    const rs = qs.filter((q) => q.dim === 'resistance').map((q) => convert(q.value, q.unit!.id, 'Ohm'));
    if (rs.length === 2 && slots.kind === '555') {
      slots.R1 = rs[0];
      slots.R2 = rs[1];
    }
    const duty = text.match(/скважност[^\d]{0,10}(\d+(?:\.\d+)?)\s*(%|процент)?/);
    if (duty) slots.duty = Number(duty[1]) / (duty[2] ? 100 : 1);
  },
  next(slots) {
    const k = slots.kind as string;
    if (k === '555') {
      if (slots.R1 === undefined) return { slot: 'R1', ask: 'Назовите R1 и R2 таймера 555 (Ом).', speech: 'Назовите сопротивления R один и R два.', expect: { kind: 'number', dims: ['resistance'], toUnit: 'Ohm' }, suggestions: ['10 килоом 100 килоом'] };
      if (slots.C === undefined) return { slot: 'C', ask: 'Какая ёмкость C, Ф?', speech: 'Какая ёмкость?', expect: { kind: 'number', dims: ['capacitance'], toUnit: 'F' }, suggestions: ['10 нанофарад'] };
      return null;
    }
    if (k === 'lc') {
      if (slots.L === undefined) return { slot: 'L', ask: 'Какая индуктивность, Гн?', speech: 'Какая индуктивность?', expect: { kind: 'number', dims: ['inductance'], toUnit: 'H' }, suggestions: ['100 микрогенри'] };
      if (slots.C === undefined) return { slot: 'C', ask: 'Какая ёмкость, Ф?', speech: 'Какая ёмкость?', expect: { kind: 'number', dims: ['capacitance'], toUnit: 'F' }, suggestions: ['100 пикофарад'] };
      return null;
    }
    if (slots.R === undefined && slots.f === undefined) return { slot: 'R', ask: 'Назовите R (Ом) и C (Ф), или частоту среза и один из элементов.', speech: 'Назовите сопротивление и ёмкость, или частоту среза.', expect: { kind: 'number' }, suggestions: ['10 килоом 100 нанофарад', 'частота среза 1 килогерц 10 нанофарад'] };
    if (slots.C === undefined && slots.f === undefined) return { slot: 'C', ask: 'Какая ёмкость, Ф?', speech: 'Какая ёмкость?', expect: { kind: 'number', dims: ['capacitance'], toUnit: 'F' }, suggestions: ['100 нанофарад'] };
    return null;
  },
  answer(slots) {
    const k = slots.kind as string;
    if (k === '555') {
      const r = timer555(slots.R1 as number, slots.R2 as number, slots.C as number);
      const d = slots.duty !== undefined ? design555(r.f_Hz, slots.duty as number, slots.C as number) : null;
      const text = [
        bullet('R1 / R2 / C', `${formatSi(slots.R1 as number, 'Ом')} / ${formatSi(slots.R2 as number, 'Ом')} / ${formatSi(slots.C as number, 'Ф')}`),
        bullet('Частота', formatSi(r.f_Hz, 'Гц')),
        bullet('Скважность (duty)', fmt(r.duty * 100, { digits: 1 }) + ` % (tВ = ${formatSi(r.t_high, 'с')}, tН = ${formatSi(r.t_low, 'с')})`),
        d ? bullet(`Для D = ${fmt((slots.duty as number) * 100, { digits: 0 })} % при той же f и C`, `R1 = ${sayOhms(d.R1)}, R2 = ${sayOhms(d.R2)}`) : '',
        'Формула: f = 1,44/((R1+2R2)·C);  D = (R1+R2)/(R1+2R2)',
      ].filter(Boolean).join('\n');
      return reply('rc', text, `Частота ${say(r.f_Hz, 'Hz', 2)}, скважность ${say(r.duty * 100, 'percent', 0)}.`, { actions: [openVersal('electronics', { tool: '555', R1: slots.R1, R2: slots.R2, C: slots.C })] });
    }
    if (k === 'lc') {
      const r = lcResonance(slots.L as number, slots.C as number);
      const text = [
        bullet('L / C', `${formatSi(slots.L as number, 'Гн')} / ${formatSi(slots.C as number, 'Ф')}`),
        bullet('Резонансная частота', formatSi(r.f0_Hz, 'Гц')),
        bullet('Характеристическое сопротивление √(L/C)', formatSi(r.Z0_ohm, 'Ом')),
        `Длина волны ${formatSi(299792458 / r.f0_Hz, 'м')}; четвертьволновый вибратор ${formatSi(quarterWave(r.f0_Hz), 'м')}`,
        'Формула Томсона: f₀ = 1/(2π√(LC))',
      ].join('\n');
      return reply('rc', text, `Резонанс на ${say(r.f0_Hz, r.f0_Hz >= 1000 ? 'kHz' : 'Hz', 2)}.`, { actions: [openVersal('electronics', { tool: 'lc', L: slots.L, C: slots.C })] });
    }
    if (slots.f !== undefined && slots.C !== undefined && slots.R === undefined) {
      const tau = 1 / (2 * Math.PI * (slots.f as number));
      const R = tau / (slots.C as number);
      const text = [
        bullet('Частота среза', formatSi(slots.f as number, 'Гц')),
        bullet('Ёмкость', formatSi(slots.C as number, 'Ф')),
        bullet('Сопротивление R = 1/(2π·f·C)', `${sayOhms(R)} → E24: ${formatOhms(nearestE(R, 'E24'))}`),
        bullet('τ = RC', formatSi(tau, 'с')),
      ].join('\n');
      return reply('rc', text, `Сопротивление ${sayOhms(R)}.`, { actions: [openVersal('electronics', { tool: 'rc', R, C: slots.C })] });
    }
    if (slots.f !== undefined && slots.R !== undefined && slots.C === undefined) {
      const C = 1 / (2 * Math.PI * (slots.f as number) * (slots.R as number));
      const text = [
        bullet('Частота среза', formatSi(slots.f as number, 'Гц')),
        bullet('Сопротивление', formatSi(slots.R as number, 'Ом')),
        bullet('Ёмкость C = 1/(2π·f·R)', formatSi(C, 'Ф')),
      ].join('\n');
      return reply('rc', text, `Ёмкость ${say(C * 1e9, 'nF', 2)}.`, { actions: [openVersal('electronics', { tool: 'rc', R: slots.R, C })] });
    }
    const r = rcCutoff(slots.R as number, slots.C as number);
    const text = [
      bullet('R / C', `${formatSi(slots.R as number, 'Ом')} / ${formatSi(slots.C as number, 'Ф')}`),
      bullet('Постоянная времени τ', formatSi(r.tau_s, 'с')),
      bullet('Частота среза', formatSi(r.fc_Hz, 'Гц')),
      bullet('Спад АЧХ', '20 дБ/декаду после fср'),
      'Формула: fср = 1/(2πRC)',
    ].join('\n');
    return reply('rc', text, `Частота среза ${say(r.fc_Hz, r.fc_Hz >= 1000 ? 'kHz' : 'Hz', 2)}.`, { actions: [openVersal('electronics', { tool: 'rc', R: slots.R, C: slots.C })] });
  },
};

// ─── Цветовая маркировка ───
const COLOR_WORDS = RESISTOR_COLORS.map((c) => c.name).concat(RESISTOR_COLORS.map((c) => c.en)).concat(['золотой', 'gold', 'серебряный', 'серебристый', 'silver']);
const colorIntent: IntentDef = {
  id: 'color_code',
  collect(text, _tokens, qs, slots) {
    const words = text.split(' ').filter((w) => COLOR_WORDS.includes(w.replace(/(ого|ого$)/, '')) || COLOR_WORDS.includes(w));
    const norm = words.map((w) => {
      if (/золот|gold/.test(w)) return 'gold';
      if (/серебр|silver/.test(w)) return 'silver';
      const c = RESISTOR_COLORS.find((x) => x.name === w || x.en === w);
      return c?.en ?? w;
    });
    if (norm.length >= 3) slots.colors = norm;
    const R = pick(qs, 'resistance', 'Ohm');
    if (R !== undefined) slots.R = R;
    const tol = qs.find((q) => q.unit?.id === 'percent');
    if (tol) slots.tol = tol.value;
  },
  next(slots) {
    if (slots.colors === undefined && slots.R === undefined) {
      return { slot: 'colors', ask: 'Перечислите цвета полос по порядку (слева направо) или назовите сопротивление.', speech: 'Перечислите цвета полос или назовите сопротивление.', expect: { kind: 'choice', options: [{ value: 'red', words: /красн|red/ }] }, suggestions: ['красный красный коричневый золотой', '4,7 килоома'] };
    }
    return null;
  },
  answer(slots) {
    if (slots.colors) {
      const d = decodeColorCode(slots.colors as string[]);
      if (!d) return reply('color_code', 'Не удалось распознать последовательность цветов.', 'Не удалось распознать цвета.');
      const names = (slots.colors as string[]).map((c) => RESISTOR_COLORS.find((x) => x.en === c)?.name ?? TOLERANCE_COLORS.find((x) => x.en === c)?.name ?? c);
      return reply('color_code', `${names.join(' · ')}\n→ ${d.text} ± ${fmt(d.tolerance_pct, { digits: 0 })} %`, `Это ${d.text.replace('МОм', 'мегаом').replace('кОм', 'килоом').replace('Ом', ' ом')}.`, { actions: [openVersal('electronics', { tool: 'colors', colors: (slots.colors as string[]).join(',') })] });
    }
    const tol = (slots.tol as number | undefined) ?? 5;
    const bands = encodeColorCode(slots.R as number, tol, false);
    const names = bands.map((b) => RESISTOR_COLORS.find((x) => x.en === b)?.name ?? TOLERANCE_COLORS.find((x) => x.en === b)?.name ?? b);
    return reply('color_code', `${formatOhms(slots.R as number)} ± ${fmt(tol, { digits: 0 })} % → ${names.join(' · ')}`, `${names.join(', ')}.`, { actions: [openVersal('electronics', { tool: 'colors', R: slots.R, tol })] });
  },
};

// ─── Ряды E ───
const eIntent: IntentDef = {
  id: 'e_series',
  collect(text, _tokens, qs, slots) {
    const R = pick(qs, 'resistance', 'Ohm') ?? pick(qs, 'capacitance', 'F') ?? pick(qs, 'inductance', 'H');
    if (R !== undefined) slots.v = R;
    slots.series = /e\s?96/.test(text) ? 'E96' : 'E24';
    const q = qs.find((x) => ['resistance', 'capacitance', 'inductance'].includes(x.dim!));
    if (q) slots.unit = q.unit!.id;
  },
  next(slots) {
    if (slots.v === undefined) return { slot: 'v', ask: 'Какое сопротивление (Ом)?', speech: 'Какое сопротивление?', expect: { kind: 'number', dims: ['resistance', 'capacitance', 'inductance'] }, suggestions: ['465 ом', '2,2 килоома'] };
    return null;
  },
  answer(slots) {
    const v = slots.v as number;
    const s = slots.series as 'E24' | 'E96';
    const up = nearestE(v, s, 'up');
    const down = nearestE(v, s, 'down');
    const near = nearestE(v, s, 'nearest');
    const u = (slots.unit as string) ?? 'Ohm';
    const f = (x: number) => (u === 'Ohm' ? formatOhms(x) : formatSi(x, findUnitByPhrase(u)?.symbol ?? ''));
    return reply('e_series', `${fmtU(v, findUnitByPhrase(u)?.symbol ?? '')} → ${s}: ${f(down)} ↓ · ${f(near)} ≈ · ${f(up)} ↑`, `Ближайший ${s === 'E24' ? 'Е двадцать четыре' : 'Е девяносто шесть'}: ${f(near)}.`, { actions: [openVersal('electronics', { tool: 'eseries', v, series: s })] });
  },
};

// ───────────────────────────── справочные lookups ─────────────────────────────

function ampacityLookup(text: string, qs: Quantity[]): BrainReply | null {
  if (!/допустим.{0,12}ток|сколько (выдерж|пропуст|провед)|ток для \d|выдержит/.test(text)) return null;
  const S = pick(qs, 'area', 'mm2') ?? qs.find((q) => !q.unit && q.value >= 1 && q.value <= 300 && /мм|сечен/.test(text))?.value;
  if (S === undefined) return null;
  const mat = material(text, {});
  const inst = install(text);
  const lines: string[] = [`${mat === 'cu' ? 'Медь' : 'Алюминий'}, ${fmt(S, { digits: 1 })} мм², ${inst === 'ground' ? 'в земле' : 'в воздухе'}:`];
  const pue3 = ampacityTable(S, { standard: 'pue', material: mat, install: inst, cores: 3 });
  const pue1 = ampacityTable(S, { standard: 'pue', material: mat, install: inst, cores: 1 });
  const g1 = ampacityTable(S, { standard: 'gost', material: mat, install: inst, cores: 1 });
  const g3 = ampacityTable(S, { standard: 'gost', material: mat, install: inst, cores: 3 });
  const h10 = ampacityTable(S, { standard: 'pue', material: mat, install: inst, cores: 3, U_V: 10000 });
  if (pue3) lines.push(bullet('ПУЭ табл. 1.3.6/1.3.7 — многожильный (3 нагруженных жилы)', fmtU(pue3.I, 'А')));
  if (pue1) lines.push(bullet('ПУЭ — одножильный', fmtU(pue1.I, 'А')));
  if (g3) lines.push(bullet('ГОСТ 31996-2012 (ВВГ) — многожильный', fmtU(g3.I, 'А')));
  if (g1) lines.push(bullet('ГОСТ 31996-2012 — одножильный', fmtU(g1.I, 'А')));
  if (h10) lines.push(bullet('10 кВ, бумажно-пропитанная изоляция (ПУЭ 1.3.13–1.3.16)', fmtU(h10.I, 'А')));
  lines.push('Токи даны без поправок на температуру и группу — для точного выбора скажите «сечение для N ампер».');
  const speech = pue3 ? `По ПУЭ для ${mat === 'cu' ? 'меди' : 'алюминия'} ${say(S, 'mm2', 1)} допустимый ток ${say(pue3.I, 'A', 0)}.` : 'Есть данные по ГОСТ.';
  return reply('ampacity', lines.join('\n'), speech, { actions: [openVersal('reference', { section: S, material: mat })] });
}

function econDensityLookup(text: string, qs: Quantity[]): BrainReply | null {
  if (!/экономическ.{0,15}плотност/.test(text)) return null;
  const mat = material(text, {});
  let Tmax = pick(qs, 'time', 'h');
  if (Tmax === undefined) {
    const bare = qs.find((q) => !q.unit && q.value >= 500 && q.value <= 10000);
    if (bare) Tmax = bare.value;
  }
  if (Tmax === undefined) {
    return reply('econ_density', `Экономическая плотность тока (ПУЭ табл. 1.3.36), А/мм²:\n${Object.entries(ECONOMIC_DENSITY_GROUPS).map(([g, label]) => `${label}:\n  Cu ${economicDensity(g as 'bare', 'cu', 2000)} / ${economicDensity(g as 'bare', 'cu', 4000)} / ${economicDensity(g as 'bare', 'cu', 6000)} · Al ${economicDensity(g as 'bare', 'al', 2000)} / ${economicDensity(g as 'bare', 'al', 4000)} / ${economicDensity(g as 'bare', 'al', 6000)}`).join('\n')}\n(колонки: Tmax 1000–3000 / 3000–5000 / >5000 ч). Назовите материал и Tmax для расчёта сечения.`, 'Экономическая плотность тока для кабелей с пластмассовой изоляцией и медными жилами: три с половиной, три и одна и две целых семь десятых ампера на квадратный миллиметр. Для расчёта назовите материал и число часов.', { actions: [openVersal('reference', { topic: 'econ' })] });
  }
  const group = /гол|шин|неизолирован/.test(text) ? 'bare' : /пластмасс|резин|ввг|пвх/.test(text) ? 'paperPvc' : 'plastic';
  const J = economicDensity(group, mat, Tmax);
  const I = pick(qs, 'current', 'A');
  const extra = I !== undefined ? `\n${bullet('Сечение при Iр', `${fmtU(I, 'А')}: Sэк = I/J = ${fmt(I / J, { digits: 1 })} мм²`)}` : '';
  return reply('econ_density', `Экономическая плотность тока: ${mat === 'cu' ? 'медь' : 'алюминий'}, ${ECONOMIC_DENSITY_GROUPS[group]}, Tmax = ${fmt(Tmax, { digits: 0 })} ч → Jэк = ${fmt(J, { digits: 2 })} А/мм² (ПУЭ табл. 1.3.36).${extra}\nПримечания ПУЭ: для изолированных проводников ≤ 16 мм² и при ночном максимуме — +40 %; проверке по Jэк не подлежат сети до 1 кВ при Tmax < 4000–5000 ч, ответвления к отдельным приёмникам и осветительные сети.`, `Экономическая плотность ${say(J, 'A', 2)} на квадратный миллиметр.`, { actions: [openVersal('reference', { topic: 'econ', material: mat, Tmax })] });
}

function awgLookup(text: string): BrainReply | null {
  const m = text.match(/awg\s*(\d{1,2})/);
  if (m) {
    const n = Number(m[1]);
    const mm2 = awgToMm2(n);
    const row = nearestAwg(mm2)!;
    return reply('awg', `AWG ${awgLabel(n)}: ${fmt(mm2, { digits: 2 })} мм², диаметр ${fmt(row.diameterMm, { digits: 2 })} мм.`, `Ай Вт Джи ${n} это ${say(mm2, 'mm2', 2)}.`, { actions: [openVersal('units', { from: 'in', value: row.diameterMm })] });
  }
  if (/awg/.test(text)) {
    const q = matchUnitAt(tokenize(text), 0);
    void q;
    return reply('awg', 'Назовите номер AWG (например «AWG 14») или площадь в мм² («2,5 мм² в AWG»).', 'Назовите номер ай вт джи.');
  }
  return null;
}

function breakerLookup(text: string, qs: Quantity[]): BrainReply | null {
  if (!/автомат|номинал|защит/.test(text) || !/какой|какой номинал|подбери|выбери|нужен/.test(text)) return null;
  const I = pick(qs, 'current', 'A');
  if (I === undefined) return null;
  const In = nextStandardRating(I);
  if (In === null) return null;
  const curve = /двигател|пуск/.test(text) ? 'D' : /освещ|свет/.test(text) ? 'B' : 'C';
  const c = BREAKER_CURVES.find((x) => x.id === curve)!;
  const textOut = [
    bullet('Расчётный ток', fmtU(I, 'А')),
    bullet('Номинал автомата', `${In} А (Iном ≥ Iр)`),
    bullet('Характеристика', `${c.name}: отсечка ${c.range} — ${c.note}`),
    bullet('Кабель (медь, воздух)', `≥ ${selectCable({ Ir: I, material: 'cu', install: 'air', cores: 3, standard: 'pue', Iz: In, device: 'breakerFixed', overload: 'normal' }).section ?? '—'} мм² по нагреву и согласованию с защитой (Kз = 1,0)`),
    bullet('Проверка чувствительности', `Iк мин ≥ 1,1·${c.id === 'B' ? 5 : c.id === 'C' ? 10 : 20}·${In} = ${fmt(1.1 * (c.id === 'B' ? 5 : c.id === 'C' ? 10 : 20) * In, { digits: 0 })} А`),
  ].join('\n');
  return reply('breaker', textOut, `Автомат ${say(In, 'A', 0)}, характеристика ${curve}.`, { actions: [openVersal('cable', { Ir: I, Iz: In })] });
}

// ───────────────────────────── реестр ─────────────────────────────

export const INTENTS: Record<string, IntentDef> = {
  help: helpIntent,
  identity: identityIntent,
  status: statusIntent,
  time: timeIntent,
  open_versal: versalIntent,
  convert: convertIntent,
  ac_power: acIntent,
  ohm_law: dcIntent,
  short_circuit: scIntent,
  cable: cableIntent,
  voltage_drop: dropIntent,
  transformer: trIntent,
  power_factor: pfcIntent,
  grounding: gndIntent,
  thermal: thermalIntent,
  led: ledIntent,
  divider: dividerIntent,
  rc: rcIntent,
  color_code: colorIntent,
  e_series: eIntent,
};

export function proceed(def: IntentDef, slots: Slots, ctx: BrainContext): BrainReply {
  const q = def.next(slots);
  if (q) return ask(def, slots, q);
  const r = def.answer(slots, ctx);
  return { ...r, pending: null };
}

export { ampacityLookup, econDensityLookup, awgLookup, breakerLookup, findKnowledge, normalizeText, tokenize, extractQuantities, findUnitByPhrase, convert, type Unit, type Quantity };
