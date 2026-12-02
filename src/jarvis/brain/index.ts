/**
 * Диспетчер Джарвиса: нормализация → продолжение диалога → выбор интента → ответ.
 */
import { findKnowledge } from '../knowledge';
import { extractQuantities, matchUnitAt, tokenize, type Quantity } from './extract';
import { normalizeText } from './normalize';
import {
  INTENTS,
  ampacityLookup,
  awgLookup,
  breakerLookup,
  econDensityLookup,
  proceed,
  type BrainContext,
  type BrainReply,
  type IntentDef,
  type PendingDialog,
  type Question,
  type Slots,
  type VersalTab,
} from './intents';
import { convert, UNIT_BY_ID, type Dimension, type Unit } from '../../engine/units';
import { nearestAwg, awgLabel, awgToMm2 } from '../../engine/units';
import { fmt, fmtU, plural } from '../../engine/format';
import { say } from './intents';
import { RESISTOR_COLORS, TOLERANCE_COLORS } from '../../engine/electronics';

const GREETING = /^(привет|здравствуй(те)?|добрый (день|вечер|утро)|доброе утро|хай|hello|джарвис)(?![a-zA-Zа-яёА-ЯЁ0-9])/;

function r(intent: string, text: string, speech: string, extra: Partial<BrainReply> = {}): BrainReply {
  return { intent, text, speech, pending: null, ...extra };
}

function openVersal(tab: VersalTab, params?: Record<string, number | string | boolean>) {
  return { type: 'open-versal' as const, tab, params };
}

/** Единицы, упомянутые без числа («в лошадиные силы»). */
function unitMentions(tokens: string[]): { unit: Unit; index: number }[] {
  const out: { unit: Unit; index: number }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (/^-?\d/.test(tokens[i])) continue;
    const m = matchUnitAt(tokens, i);
    if (m) {
      out.push({ unit: m.unit, index: i });
      i += m.len - 1;
    }
  }
  return out;
}

function tryConvert(text: string, tokens: string[], qs: Quantity[]): BrainReply | null {
  const withUnit = qs.filter((q) => q.unit && q.dim !== 'percent');
  if (!withUnit.length) return null;
  const mentions = unitMentions(tokens).filter((m) => !withUnit.some((q) => q.unit && q.unit.id === m.unit.id));
  const wantsConvert = /перевед|перевест|конверт|сколько будет|вырази|это сколько|в пересчете|в переводе|эквивалент/.test(text);
  const value = withUnit[0];
  const from = value.unit!;
  if (!mentions.length) {
    if (!wantsConvert) return null;
    // «переведи 10 кВт» — покажем популярные единицы этой размерности
    const targets = popularTargets(from);
    const lines = targets.map((t) => `${fmtU(convert(value.value, from.id, t.id), t.symbol, { digits: 4 })} (${t.name})`);
    return r('convert', `${fmtU(value.value, from.symbol)} =\n${lines.map((l) => '• ' + l).join('\n')}`, `${say(value.value, from.id, 2)} это ${lines[0]}.`, {
      actions: [openVersal('units', { value: value.value, from: from.id })],
    });
  }
  // цель — последнее упоминание (после «в», «во», «and», «to»), источник — единица при числе
  const to = mentions[mentions.length - 1].unit;
  if (to.dim !== from.dim) {
    if (from.dim === 'apparentPower' && to.dim === 'power') {
      const cos = matchCos(text, qs);
      const P = cos ? convert(value.value, from.id, 'kVA') * cos : null;
      return r('convert', cos
        ? `${fmtU(value.value, from.symbol)} при cos φ = ${fmt(cos)} → P = S·cos φ = ${fmtU(P, 'кВт')}`
        : 'Полная мощность (кВА) в активную (кВт) переводится через коэффициент мощности: P = S·cos φ. Назовите cos φ — посчитаю.', cos ? `${say(P!, 'kW', 1)}.` : 'Назовите косинус фи.', { actions: [openVersal('power', { S: convert(value.value, from.id, 'VA'), cos: cos ?? 0.9 })] });
    }
    return null;
  }
  const res = convert(value.value, from.id, to.id);
  const others = popularTargets(from).filter((t) => t.id !== to.id).slice(0, 3);
  const lines = [`${fmtU(value.value, from.symbol)} = ${fmtU(res, to.symbol, { digits: 6 })}`, others.length ? '• также: ' + others.map((t) => `${fmt(convert(value.value, from.id, t.id), { digits: 3 })} ${t.symbol}`).join(' · ') : ''].filter(Boolean).join('\n');
  return r('convert', lines, `${say(value.value, from.id, 2)} это ${say(res, to.id, 3)}.`, { actions: [openVersal('units', { value: value.value, from: from.id, to: to.id })] });
}

function popularTargets(from: Unit): Unit[] {
  const map: Partial<Record<Dimension, string[]>> = {
    power: ['kW', 'W', 'hp', 'MW'],
    voltage: ['V', 'kV', 'mV'],
    current: ['A', 'mA', 'kA'],
    resistance: ['Ohm', 'kOhm', 'MOhm'],
    length: ['m', 'mm', 'km', 'in', 'ft'],
    area: ['mm2', 'm2', 'cm2', 'in2'],
    mass: ['kg', 'g', 't', 'lb'],
    time: ['s', 'ms', 'min', 'h'],
    temperature: ['degC', 'K', 'degF'],
    pressure: ['Pa', 'bar', 'atm', 'psi', 'mmHg'],
    energy: ['J', 'kJ', 'kWh', 'cal', 'kcal', 'BTU'],
    frequency: ['Hz', 'kHz', 'MHz'],
    capacitance: ['F', 'uF', 'nF', 'pF'],
    inductance: ['H', 'uH', 'nH'],
    data: ['B', 'KB', 'MB', 'GB', 'bit', 'Kbit', 'Mbit'],
    speed: ['mps', 'kmh', 'mph'],
    apparentPower: ['kVA', 'VA', 'MVA'],
    reactivePower: ['kvar', 'var', 'Mvar'],
    angle: ['deg', 'rad', 'turn'],
    force: ['N', 'kN', 'kgf'],
    torque: ['Nm', 'kgfm', 'lbft'],
    volume: ['L', 'mL', 'm3', 'gal'],
    charge: ['C', 'Ah', 'mAh'],
    powerRatio: ['dB', 'ratio'],
  };
  const ids = map[from.dim] ?? [];
  return ids.map((id) => UNIT_BY_ID[id]).filter((u): u is Unit => !!u && u.id !== from.id);
}

function matchCos(text: string, qs: Quantity[]): number | null {
  const m = text.match(/(?:косинус|cos)[^\d]{0,15}(\d+(?:\.\d+)?)\s*(%|процент)?/);
  if (m) {
    let v = Number(m[1]);
    if (m[2] || v > 1) v /= 100;
    return v <= 1 ? v : null;
  }
  void qs;
  return null;
}

const COLOR_WORDS = new Set([...RESISTOR_COLORS.flatMap((c) => [c.name, c.en]), ...TOLERANCE_COLORS.map((t) => t.name), 'серебристый', 'gold', 'silver']);

function colorWordsCount(text: string): number {
  return text.split(' ').filter((w) => COLOR_WORDS.has(w)).length;
}

function tryAwg(text: string, qs: Quantity[]): BrainReply | null {
  if (!/awg/.test(text)) return null;
  const m = text.match(/awg\s*(\d{1,2})/);
  if (m) {
    const n = Number(m[1]);
    const mm2 = awgToMm2(n);
    return r('awg', `AWG ${awgLabel(n)}: ${fmt(mm2, { digits: 2 })} мм², диаметр ${fmt(Math.sqrt((4 * mm2) / Math.PI), { digits: 2 })} мм`, `Ай Вт Джи ${n}: ${say(mm2, 'mm2', 2)}.`, { actions: [openVersal('units', { value: mm2, from: 'mm2' })] });
  }
  const area = qs.find((q) => q.dim === 'area');
  if (area) {
    const mm2 = convert(area.value, area.unit!.id, 'mm2');
    const near = nearestAwg(mm2)!;
    return r('awg', `${fmt(mm2, { digits: 2 })} мм² ≈ AWG ${awgLabel(near.awg)} (${fmt(near.mm2, { digits: 2 })} мм², d = ${fmt(near.diameterMm, { digits: 2 })} мм)`, `Это примерно ай вт джи ${awgLabel(near.awg)}.`, { actions: [openVersal('units', { value: mm2, from: 'mm2', to: 'in' })] });
  }
  return awgLookup(text);
}

function versalTabFor(text: string): VersalTab {
  if (/кз|замыкан/.test(text)) return 'sc';
  if (/сечен|кабел|провод/.test(text)) return 'cable';
  if (/паден|потер|просадк/.test(text)) return 'drop';
  if (/трансформатор/.test(text)) return 'transformer';
  if (/конденсатор|компенсац|косинус|реактивн/.test(text)) return 'pfc';
  if (/заземл/.test(text)) return 'grounding';
  if (/электроник|резистор|светодиод|фильтр|делител|555|ом(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text)) return 'electronics';
  if (/конвертер|единиц|перевод/.test(text)) return 'units';
  if (/справоч|таблиц|норм/.test(text)) return 'reference';
  return 'power';
}

function fallback(_text: string, qs: Quantity[]): BrainReply {
  const hasNumbers = qs.length > 0;
  const hint = hasNumbers
    ? 'Похоже на расчёт, но не хватает контекста. Уточните, что нужно найти: ток, сечение, ток КЗ, падение напряжения, мощность…'
    : 'Не понял команду. Скажите «помощь» — покажу, что умею.';
  return r('fallback', `${hint}\nНапример: «рассчитай ток КЗ за трансформатором 630 кВА», «какое сечение для 32 ампер», «что такое TN-C-S».`, hasNumbers ? 'Уточните, пожалуйста, что нужно рассчитать.' : 'Не понял команду. Скажите помощь.', {
    suggestions: ['Помощь', 'Рассчитай ток КЗ за трансформатором 630 кВА', 'Какое сечение кабеля для 32 ампер?', 'Открой Версаль'],
  });
}

function consumeAnswer(pending: PendingDialog, def: IntentDef, text: string, tokens: string[], qs: Quantity[], ctx: BrainContext): BrainReply | null {
  const { question: q, slots } = pending;
  if (/^(да|yes|ок|окей|хорошо|согласен|верно|точно)$/.test(text) && q.expect.kind === 'choice') {
    slots[q.slot] = 'yes';
    return proceed(def, slots, ctx);
  }
  if (/(?<![a-zA-Zа-яёА-ЯЁ0-9])(по умолчанию|пропусти|пропустить|не знаю|неважно|default|любой)(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text)) {
    // пропустить вопрос: если следующий вопрос тот же — значит данные обязательны
    const next = def.next(slots);
    if (next && next.slot === q.slot) return r('cancel', 'Без этого параметра расчёт невозможен. Скажите «помощь» для списка команд.', 'Без этого параметра не получится.');
    return proceed(def, slots, ctx);
  }
  def.collect(text, tokens, qs, slots);

  if (q.expect.kind === 'number') {
    const { dims, toUnit } = q.expect;
    if (slots[q.slot] === undefined) {
      let v: number | undefined;
      if (dims) {
        const qq = qs.find((x) => x.dim && dims.includes(x.dim));
        if (qq) v = toUnit ? convert(qq.value, qq.unit!.id, toUnit) : qq.value;
      } else {
        const bare = qs.find((x) => !x.unit) ?? qs[0];
        if (bare) v = bare.value;
      }
      if (v === undefined) {
        return reask(pending, def, slots, ctx);
      }
      slots[q.slot] = v;
    }
    // оставшиеся «голые» числа раскладываем по следующим вопросам без размерности (например, cos φ1 и cos φ2)
    let bare = qs.filter((x) => !x.unit).slice(1);
    while (bare.length) {
      const nq = def.next(slots);
      if (!nq || nq.expect.kind !== 'number' || nq.expect.dims) break;
      slots[nq.slot] = bare[0].value;
      bare = bare.slice(1);
    }
    return proceed(def, slots, ctx);
  }
  // выбор
  for (const opt of q.expect.options) {
    if (opt.words.test(text)) {
      slots[q.slot] = opt.value;
      return proceed(def, slots, ctx);
    }
  }
  return reask(pending, def, slots, ctx);
}

function reask(pending: PendingDialog, def: IntentDef, slots: Slots, ctx: BrainContext): BrainReply {
  void ctx;
  if (pending.attempts >= 1) {
    return r('cancel', 'Не удалось распознать ответ — отменяю расчёт. Скажите «помощь», чтобы увидеть примеры команд.', 'Не расслышал. Отменяю расчёт. Скажите помощь.', {
      suggestions: ['Помощь', 'Рассчитай ток КЗ за трансформатором 630 кВА', 'Какое сечение для 32 ампер?'],
    });
  }
  const q: Question = pending.question;
  return {
    intent: def.id,
    text: `Не расслышал. ${q.ask}`,
    speech: `Не расслышал. ${q.speech}`,
    suggestions: q.suggestions,
    pending: { intent: def.id, slots, question: q, attempts: pending.attempts + 1 },
  };
}

export function respond(raw: string, ctx: BrainContext = {}): BrainReply {
  const text = normalizeText(raw).trim();
  const tokens = tokenize(text);
  const qs = extractQuantities(text, tokens);

  if (/^(отмена|отмени|стоп|хватит|замолчи|тихо|прекрати|abort|cancel)(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text)) {
    return r('cancel', 'Принял, отменяю.', 'Принял.');
  }
  if (/^(спасибо|благодарю|thanks)(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text)) return r('thanks', 'Всегда пожалуйста.', 'Всегда пожалуйста.');
  if (/^(эй )?джарвис$/.test(text)) return r('wake', 'Слушаю.', 'Слушаю.');

  // продолжение диалога
  if (ctx.pending && INTENTS[ctx.pending.intent]) {
    const def = INTENTS[ctx.pending.intent];
    const res = consumeAnswer(ctx.pending, def, text, tokens, qs, ctx);
    if (res) return res;
  }

  // служебные
  if (/помощь|что ты умеешь|что ты можешь|список команд|как пользоваться|справка команд/.test(text)) return proceed(INTENTS.help, {}, ctx);
  if (/кто ты|ты кто|как тебя зовут|что ты такое|кто такой джарвис/.test(text)) return proceed(INTENTS.identity, {}, ctx);
  if (/статус|диагностик|состояние систем|доклад|отчет о системах|отчёт о системах|всё ли в порядке|все ли в порядке|самопроверк/.test(text)) return proceed(INTENTS.status, {}, ctx);
  if (/который час|сколько времени|какое время|текущее время|какое (сегодня )?число|какая дата|какой (сегодня )?день/.test(text)) return proceed(INTENTS.time, {}, ctx);
  if (/^(открой|покажи|включи|запусти|перейди в|перейди к)\s+(версаль|калькулятор|справочник|конвертер|модуль)/.test(text) || /^версаль$/.test(text)) {
    const tab = versalTabFor(text);
    return r('open_versal', `Открываю Версаль — ${tabLabel(tab)}.`, 'Открываю Версаль.', { actions: [openVersal(tab)] });
  }
  if (GREETING.test(text) && tokens.length <= 4) {
    return r('greeting', 'Привет. Системы в норме, справочники загружены. Чем помочь?', 'Привет. Системы в норме. Чем помочь?', {
      suggestions: ['Рассчитай ток КЗ за трансформатором 630 кВА', 'Какое сечение для 32 ампер?', 'Что ты умеешь?'],
    });
  }

  // справочные lookups без диалога
  const awg = tryAwg(text, qs);
  if (awg) return awg;
  const amp = ampacityLookup(text, qs);
  if (amp) return amp;
  const econ = econDensityLookup(text, qs);
  if (econ) return econ;
  const br = breakerLookup(text, qs);
  if (br) return br;

  // расчётные интенты (по приоритету)
  const has = (dims: Dimension[]) => qs.some((q) => q.dim && dims.includes(q.dim));
  const isQuestion = /какое|какой|какая|сколько|рассчитай|посчитай|выбери|подбери|найди|определи|посчитать|рассчитать/.test(text);

  if (/термическ/.test(text)) return proceed(INTENTS.thermal, collect(INTENTS.thermal, text, tokens, qs), ctx);
  if (/кз(?![a-zA-Zа-яёА-ЯЁ0-9])|коротк.{0,14}замыкан|ток замыкан/.test(text)) return proceed(INTENTS.short_circuit, collect(INTENTS.short_circuit, text, tokens, qs), ctx);
  if (/заземл|контур.{0,10}заземл|заземляющ/.test(text) && !/что такое|норм/.test(text)) return proceed(INTENTS.grounding, collect(INTENTS.grounding, text, tokens, qs), ctx);
  if (/трансформатор/.test(text) && !/кз|замыкан|что такое|как работает|маркировк|расшифров|компенсац|конденсатор/.test(text) && (isQuestion || has(['power', 'apparentPower']))) {
    return proceed(INTENTS.transformer, collect(INTENTS.transformer, text, tokens, qs), ctx);
  }
  if (/(компенсац|конденсатор|конденсаторн|реактивн.{0,12}мощност)/.test(text) || (/косинус|cos/.test(text) && has(['power']))) {
    if (!/что такое|как понимать/.test(text)) return proceed(INTENTS.power_factor, collect(INTENTS.power_factor, text, tokens, qs), ctx);
  }
  if (/падени.{0,18}напряжени|просадк|потер[аи].{0,14}напряжени|потери в (линии|кабеле)|потери мощности в (линии|кабеле)/.test(text)) {
    return proceed(INTENTS.voltage_drop, collect(INTENTS.voltage_drop, text, tokens, qs), ctx);
  }
  if (/сечени|кабел|провод(ник|а|у)?(?<![a-zA-Zа-яёА-ЯЁ0-9])|жил/.test(text) && (isQuestion || /допустим/.test(text) === false) && !/что такое|расшифров|маркировк|типы|изоляци/.test(text)) {
    if (has(['current', 'power']) || /какое|какой|выбери|подбери|нужн/.test(text)) return proceed(INTENTS.cable, collect(INTENTS.cable, text, tokens, qs), ctx);
  }
  if (/делител/.test(text)) return proceed(INTENTS.divider, collect(INTENTS.divider, text, tokens, qs), ctx);
  if (/светодиод|(?<![a-zA-Zа-яёА-ЯЁ0-9])led(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text) && !/что такое/.test(text)) return proceed(INTENTS.led, collect(INTENTS.led, text, tokens, qs), ctx);
  if (/(?<![a-zA-Zа-яёА-ЯЁ0-9])555(?![a-zA-Zа-яёА-ЯЁ0-9])|делитель частоты|астабильн/.test(text) || /частота среза|частот[ау] (срез|резонанс)|фильтр|постоянна.{0,10}времен|(?<![a-zA-Zа-яёА-ЯЁ0-9])rc(?![a-zA-Zа-яёА-ЯЁ0-9])|(?<![a-zA-Zа-яёА-ЯЁ0-9])lc(?![a-zA-Zа-яёА-ЯЁ0-9])|резонанс|колебательн/.test(text)) {
    return proceed(INTENTS.rc, collect(INTENTS.rc, text, tokens, qs), ctx);
  }
  if (/e\s?24|e\s?96|ряд.{0,12}номинал|ближайш.{0,20}(резистор|номинал|значен|стандарт)/.test(text)) return proceed(INTENTS.e_series, collect(INTENTS.e_series, text, tokens, qs), ctx);
  if (colorWordsCount(text) >= 3 || (/маркировк|полос/.test(text) && /резистор/.test(text) && !/что такое/.test(text))) return proceed(INTENTS.color_code, collect(INTENTS.color_code, text, tokens, qs), ctx);

  // конвертация
  const conv = tryConvert(text, tokens, qs);
  if (conv) return conv;

  // закон Ома (DC)
  if (/(?<![a-zA-Zа-яёА-ЯЁ0-9])ом|ом(?![a-zA-Zа-яёА-ЯЁ0-9])|сопротивлен|резистор/.test(text) && has(['resistance']) && !/e\s?24|e\s?96|полос|маркировк|светодиод/.test(text)) {
    return proceed(INTENTS.ohm_law, collect(INTENTS.ohm_law, text, tokens, qs), ctx);
  }
  // мощность/ток
  if ((/ток|мощност|ампер|киловатт|ватт|вольт|ква|кв(?![a-zA-Zа-яёА-ЯЁ0-9])/.test(text)) && has(['voltage', 'current', 'power', 'apparentPower']) && (isQuestion || has(['voltage']))) {
    const slots = collect(INTENTS.ac_power, text, tokens, qs);
    const count = ['U', 'I', 'P', 'S'].filter((k) => slots[k] !== undefined).length;
    if (count >= 2 || isQuestion) return proceed(INTENTS.ac_power, slots, ctx);
  }

  // база знаний
  const k = findKnowledge(text);
  if (k) {
    return r(k.id, `${k.title}\n${k.text}`, k.speech, {
      suggestions: ['Помощь', 'Статус систем', 'Допустимый ток 25 мм² меди', 'Нормы заземления'],
    });
  }
  return fallback(text, qs);
}

function collect(def: IntentDef, text: string, tokens: string[], qs: Quantity[]): Slots {
  const slots: Slots = {};
  def.collect(text, tokens, qs, slots);
  return slots;
}

function tabLabel(tab: VersalTab): string {
  const map: Record<VersalTab, string> = {
    sc: 'ток КЗ',
    cable: 'выбор кабеля',
    drop: 'потери напряжения',
    power: 'мощность и ток',
    transformer: 'трансформатор',
    pfc: 'компенсация',
    grounding: 'заземление',
    electronics: 'электроника',
    units: 'конвертер единиц',
    reference: 'справочник',
  };
  return map[tab];
}

export { plural, fmtU };
export type { BrainReply, BrainContext, BrainAction, VersalTab, PendingDialog } from './intents';
