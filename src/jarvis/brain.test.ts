import { describe, expect, it } from 'vitest';
import { normalizeText, tokenize } from './brain/normalize';
import { extractQuantities } from './brain/extract';
import { respond } from './brain';
import { findKnowledge } from './knowledge';

describe('normalize', () => {
  it('lowercases, converts numerals and decimals', () => {
    expect(normalizeText('Тридцать два Ампера')).toBe('32 ампера');
    expect(normalizeText('пять киловатт')).toBe('5 киловатт');
    expect(normalizeText('две целых пять десятых')).toBe('2.5');
    expect(normalizeText('косинус ноль девять')).toBe('косинус 0.9');
    expect(normalizeText('шестьсот тридцать')).toBe('630');
    expect(normalizeText('cos 0,9')).toBe('cos 0.9');
    expect(normalizeText('четыре точка семь')).toBe('4.7');
    expect(tokenize('ток 32 ампера')).toEqual(['ток', '32', 'ампера']);
  });
});

describe('extract', () => {
  it('number + unit with case-insensitive phrases', () => {
    const q = extractQuantities(normalizeText('кабель 15 кВт 380 вольт 60 метров в земле'));
    expect(q.map((x) => [x.value, x.unit?.id])).toEqual([[15, 'kW'], [380, 'V'], [60, 'm']]);
  });
  it('percent and temperature', () => {
    const q = extractQuantities(normalizeText('косинус 0,8 и 15 процентов, 100 градусов цельсия'));
    expect(q.some((x) => x.unit?.id === 'percent' && x.value === 15)).toBe(true);
    expect(q.some((x) => x.unit?.id === 'degC' && x.value === 100)).toBe(true);
  });
  it('mm² and kVA', () => {
    const q = extractQuantities(normalizeText('ток КЗ за трансформатором 630 кВА, кабель 35 мм2'));
    expect(q.map((x) => [x.value, x.unit?.id])).toEqual([[630, 'kVA'], [35, 'mm2']]);
  });
});

describe('knowledge', () => {
  it('finds TN-C-S', () => {
    expect(findKnowledge('что такое TN-C-S')?.id).toMatch(/tn|заземл|систем/i);
  });
  it('every entry has non-empty text and speech', async () => {
    const { KNOWLEDGE } = await import('./knowledge');
    for (const k of KNOWLEDGE) {
      expect(k.title.length).toBeGreaterThan(2);
      expect(k.text.length).toBeGreaterThan(10);
      expect(k.speech.length).toBeGreaterThan(5);
      expect(k.text).not.toContain('?');
      expect(k.speech).not.toContain('?');
    }
  });
});

describe('respond — команды', () => {
  it('convert', () => {
    const r = respond('переведи 5 киловатт в лошадиные силы');
    expect(r.intent).toBe('convert');
    expect(r.text).toContain('6,798');
    expect(r.actions?.[0]).toMatchObject({ type: 'open-versal', tab: 'units' });
  });
  it('cable by current', () => {
    const r = respond('какое сечение кабеля для 32 ампер');
    expect(r.intent).toBe('cable');
    expect(r.text).toContain('4 мм²');
    expect(r.text).toContain('35 А');
  });
  it('cable by power (al, ground)', () => {
    const r = respond('кабель 15 кВт 380 вольт в земле алюминий');
    expect(r.intent).toBe('cable');
    expect(r.text).toContain('25,3 А');
    expect(r.text).toContain('2,5 мм²');
  });
  it('short circuit asks for voltage then answers', () => {
    const q = respond('рассчитай ток КЗ за трансформатором 630 кВА');
    expect(q.intent).toBe('short_circuit');
    expect(q.pending?.question.slot).toBe('U');
    const a = respond('400 вольт', { pending: q.pending ?? undefined });
    expect(a.pending).toBeNull();
    expect(a.text).toMatch(/I\(3\)к:[^\n]*кА/);
    expect(a.text).toMatch(/16,[\d]+ кА/);
  });
  it('short circuit full phrase', () => {
    const r = respond('ток КЗ 10 кВ от системы 200 МВА в конце кабеля 50 метров 35 мм² медь');
    expect(r.intent).toBe('short_circuit');
    expect(r.pending).toBeNull();
    expect(r.text).toContain('11,43 кА');
    expect(r.speech).toContain('11,4 килоампер');
  });
  it('voltage drop', () => {
    const r = respond('падение напряжения 100 ампер 50 метров 16 мм² медь 380 вольт');
    expect(r.intent).toBe('voltage_drop');
    expect(r.text).toContain('2,37 %');
  });
  it('power factor', () => {
    const r = respond('компенсация 100 киловатт косинус 0.7 до 0.95');
    expect(r.intent).toBe('power_factor');
    expect(r.text).toContain('69,2 кВАр');
  });
  it('grounding', () => {
    const r = respond('заземление 100 ом-м 4 ома');
    expect(r.intent).toBe('grounding');
    expect(r.text).toContain('Ом');
    expect(r.pending).toBeNull();
  });
  it('transformer', () => {
    const r = respond('трансформатор для 400 кВт косинус 0.9 два трансформатора');
    expect(r.intent).toBe('transformer');
    expect(r.text).toContain('400 кВА');
  });
  it('ac power', () => {
    const r = respond('сколько ампер в 5 киловаттах при 220 вольт');
    expect(r.intent).toBe('ac_power');
    expect(r.text).toContain('22,7');
  });
  it('ohm law', () => {
    const r = respond('резистор 4.7 килоома при 12 вольт сколько ток');
    expect(r.intent).toBe('ohm_law');
    expect(r.text).toContain('2,55 мА');
    expect(r.speech).toContain('2,55 миллиампера');
  });
  it('led', () => {
    const r = respond('светодиод 12 вольт 2 вольта 20 миллиампер');
    expect(r.intent).toBe('led');
    expect(r.text).toContain('510');
  });
  it('555', () => {
    const r = respond('расчет 555 10 килоом 47 килоом 10 нанофарад');
    expect(r.intent).toBe('rc');
    expect(r.text).toContain('1,39 кГц');
  });
  it('awg', () => {
    expect(respond('AWG 10').text).toContain('5,26');
    expect(respond('10 мм2 в AWG').text).toContain('AWG 7');
  });
  it('temperature convert', () => {
    const r = respond('100 градусов цельсия в фаренгейты');
    expect(r.intent).toBe('convert');
    expect(r.text).toContain('212 °F');
  });
  it('service intents', () => {
    expect(respond('привет').intent).toBe('greeting');
    expect(respond('что ты умеешь').intent).toBe('help');
    expect(respond('кто ты').intent).toBe('identity');
    expect(respond('статус систем').intent).toBe('status');
    expect(respond('который час').intent).toBe('time');
    expect(respond('открой Версаль').actions?.[0]).toMatchObject({ type: 'open-versal' });
    expect(respond('отмена').intent).toBe('cancel');
    expect(respond('эй джарвис').intent).toBe('wake');
  });
  it('knowledge question', () => {
    const r = respond('что такое TN-C-S');
    expect(r.intent).not.toBe('fallback');
    expect(r.text.length).toBeGreaterThan(40);
  });
  it('unknown → fallback with suggestions', () => {
    const r = respond('расскажи анекдот');
    expect(r.intent).toBe('fallback');
    expect(r.suggestions?.length).toBeGreaterThan(0);
  });
  it('dialog: cancel resets pending', () => {
    const q = respond('ток КЗ');
    expect(q.pending).toBeTruthy();
    const c = respond('отмена', { pending: q.pending ?? undefined });
    expect(c.intent).toBe('cancel');
    expect(c.pending).toBeNull();
  });
  it('dialog: re-ask once, then cancel', () => {
    const q = respond('ток КЗ');
    const a1 = respond('не понял', { pending: q.pending ?? undefined });
    expect(a1.pending?.attempts).toBe(1);
    const a2 = respond('всё равно не понял', { pending: a1.pending ?? undefined });
    expect(a2.intent).toBe('cancel');
  });
});
