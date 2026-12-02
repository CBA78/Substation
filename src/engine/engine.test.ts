import { describe, expect, it } from 'vitest';
import { fmt, fmtU, plural, speechNum, parseNum } from './format';
import { convert, findUnitByPhrase, awgToMm2, nearestAwg } from './units';
import { solveDc, solveAc, currentFromPower, nextStandardRating } from './electrical';
import { calcShortCircuit, thermalSection, thermalWithstand, transformerImpedance } from './shortCircuit';
import { ampacityTable, economicDensity, protectionFactor, transformerData } from './cableTables';
import { selectCable } from './cable';
import { calcVoltageDrop, sectionByVoltageDrop } from './voltageDrop';
import { selectTransformer, transformerAnnualLosses } from './transformer';
import { calcPowerFactorCorrection } from './powerFactor';
import { calcGrounding, rodResistance } from './grounding';
import { calcLed, rcCutoff, lcResonance, timer555, design555, nearestE, decodeColorCode, encodeColorCode, voltageDivider, formatOhms, formatSi, transistorBaseResistor, quarterWave } from './electronics';

const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b) / Math.max(1e-12, Math.abs(b))).toBeLessThan(tol);

describe('format', () => {
  it('formats numbers ru-RU', () => {
    expect(fmt(1234.5, { digits: 1 })).toMatch(/^1\s?234,5$/);
    expect(fmtU(5, 'кВт')).toBe('5 кВт');
    expect(plural(1, ['ампер', 'ампера', 'ампер'])).toBe('ампер');
    expect(plural(2, ['ампер', 'ампера', 'ампер'])).toBe('ампера');
    expect(plural(11, ['ампер', 'ампера', 'ампер'])).toBe('ампер');
    expect(speechNum(-0.5, 1)).toBe('минус 0,5');
    expect(parseNum('1,5')).toBe(1.5);
    expect(parseNum('abc')).toBeNull();
  });
});

describe('units', () => {
  it('converts power', () => {
    close(convert(5, 'kW', 'hp'), 6.7981, 1e-3);
    close(convert(1, 'hp', 'W'), 735.49875, 1e-6);
    close(convert(5, 'kW', 'hp') * convert(1, 'hp', 'kW'), 5, 1e-9);
  });
  it('converts temperatures with offsets', () => {
    close(convert(100, 'degC', 'degF'), 212, 1e-9);
    expect(convert(32, 'degF', 'degC')).toBeCloseTo(0, 6);
    close(convert(0, 'degC', 'K'), 273.15, 1e-9);
    close(convert(-40, 'degC', 'degF'), -40, 1e-9);
  });
  it('finds units by phrase incl. oblique cases', () => {
    expect(findUnitByPhrase('киловатт')?.id).toBe('kW');
    expect(findUnitByPhrase('киловаттах')?.id).toBe('kW');
    expect(findUnitByPhrase('вольтах')?.id).toBe('V');
    expect(findUnitByPhrase('амперах')?.id).toBe('A');
    expect(findUnitByPhrase('фаренгейты')?.id).toBe('degF');
    expect(findUnitByPhrase('кВт')?.id).toBe('kW');
  });
  it('AWG', () => {
    close(awgToMm2(10), 5.26, 0.02);
    expect(nearestAwg(2.5)?.awg).toBe(13);
    expect(nearestAwg(0.82)?.awg).toBe(18);
  });
  it('rejects dimension mismatch', () => {
    expect(() => convert(1, 'kW', 'm')).toThrow();
  });
});

describe('electrical', () => {
  it('DC', () => {
    const r = solveDc({ U: 12, I: 2 })!;
    expect(r.R).toBeCloseTo(6);
    expect(r.P).toBeCloseTo(24);
    expect(solveDc({ U: 12 })).toBeNull();
  });
  it('AC three-phase', () => {
    const r = solveAc({ phase: 3, U: 400, I: 100, cosPhi: 0.8 })!;
    close(r.S, Math.sqrt(3) * 400 * 100);
    close(r.P, r.S * 0.8);
    close(r.Q, r.S * 0.6);
    close(currentFromPower(15000, 380, 3, 0.9), 25.32, 1e-3);
  });
  it('breaker ratings', () => {
    expect(nextStandardRating(32)).toBe(32);
    expect(nextStandardRating(33)).toBe(40);
    expect(nextStandardRating(25)).toBe(25);
    expect(nextStandardRating(26)).toBe(32);
  });
});

describe('short circuit', () => {
  it('transformer 630 kVA on 0,4 kV', () => {
    const z = transformerImpedance(630, 5.5, 400);
    close(z.Z, (0.055 * 400 * 400) / 630000);
    const r = calcShortCircuit({ U_V: 400, sourceType: 'transformer', transformer: { S_kVA: 630, uk_pct: 5.5, Pk_W: 7600 } });
    expect(r.Ik3).toBeGreaterThan(14000);
    expect(r.Ik3).toBeLessThan(18000);
    close(r.Ik2, (Math.sqrt(3) / 2) * r.Ik3);
    expect(r.iud).toBeGreaterThan(r.Ik3 * 1.4);
  });
  it('system + line 10 kV', () => {
    const r = calcShortCircuit({ U_V: 10500, sourceType: 'system', system: { Sk_MVA: 200 }, line: { L_m: 1000, S_mm2: 35, material: 'cu', x0: 0.08 } });
    expect(r.Ik3).toBeGreaterThan(3000);
    expect(r.Ik3).toBeLessThan(11000);
  });
  it('thermal withstand', () => {
    close(thermalSection(4500, 'cu', 0.5, 'pvc'), (4500 * Math.sqrt(0.5)) / 115, 1e-9);
    expect(thermalWithstand(16, 'cu', 0.5, 'pvc')).toBeGreaterThan(1800);
    expect(thermalWithstand(16, 'cu', 0.5, 'xlpe')).toBeGreaterThan(thermalWithstand(16, 'cu', 0.5, 'pvc'));
  });
});

describe('cable tables', () => {
  it('PUE 1.3.6 values', () => {
    expect(ampacityTable(2.5, { standard: 'pue', material: 'cu', install: 'air', cores: 3 })?.I).toBe(25);
    expect(ampacityTable(2.5, { standard: 'pue', material: 'cu', install: 'ground', cores: 3 })?.I).toBe(38);
    expect(ampacityTable(2.5, { standard: 'pue', material: 'al', install: 'air', cores: 3 })?.I).toBe(19);
    expect(ampacityTable(0.5, { standard: 'pue', material: 'cu', install: 'air', cores: 3 })).toBeNull();
  });
  it('economic density', () => {
    expect(economicDensity('plastic', 'cu', 3000)).toBe(3.5);
    expect(economicDensity('plastic', 'cu', 5001)).toBe(2.7);
  });
  it('Kz', () => {
    expect(protectionFactor('breakerFixed', 'normal')).toBe(1.0);
    expect(protectionFactor('fuse', 'hazard')).toBe(1.25);
  });
  it('selectCable', () => {
    const r = selectCable({ Ir: 32, material: 'cu', install: 'air', cores: 3, standard: 'pue' });
    expect(r.section).toBe(4);
    expect(r.breaker?.In).toBe(32);
    const r2 = selectCable({ Ir: 32, material: 'cu', install: 'air', cores: 3, standard: 'pue', Iz: 40, device: 'breakerFixed', overload: 'normal' });
    expect(r2.section).toBe(6);
    expect(r2.Kz).toBe(1);
  });
  it('transformer data', () => {
    expect(transformerData(630)?.uk_pct).toBe(5.5);
    expect(transformerData(631)).toBeUndefined();
  });
});

describe('voltage drop', () => {
  it('3-phase line', () => {
    const r = calcVoltageDrop({ phase: 3, U: 400, I: 100, cosPhi: 0.9, L_m: 50, S_mm2: 16, material: 'cu' });
    close(r.R, (0.018 * 50) / 16);
    expect(r.dU_pct).toBeGreaterThan(2.0);
    expect(r.dU_pct).toBeLessThan(2.5);
    expect(r.ok5).toBe(true);
    expect(r.dP_W).toBeGreaterThan(1500);
  });
  it('section by voltage drop', () => {
    const s = sectionByVoltageDrop({ phase: 3, U: 400, I: 100, L_m: 50, material: 'cu', cosPhi: 0.9 }, 5);
    expect(s).toBeGreaterThan(6);
    expect(s).toBeLessThan(10);
    const r = calcVoltageDrop({ phase: 3, U: 400, I: 100, cosPhi: 0.9, L_m: 50, S_mm2: s, material: 'cu' });
    close(r.dU_pct, 5, 1e-6);
  });
});

describe('transformer', () => {
  it('selects 2 × 400 kVA for 400 kW', () => {
    const r = selectTransformer({ P_kW: 400, cosPhi: 0.9, n: 2 });
    expect(r.Sp).toBeCloseTo(444.44, 1);
    expect(r.recommended).toBe(400);
    expect(r.okEmergency).toBe(true);
    expect(r.beta).toBeCloseTo(0.556, 2); // β = Sp/(n·S) = 444/800
  });
  it('annual losses', () => {
    const a = transformerAnnualLosses(400, 0.7);
    expect(a.W_kWh).toBeGreaterThan(1000);
  });
});

describe('power factor', () => {
  it('Qc for 100 kW 0,7 → 0,95', () => {
    const r = calcPowerFactorCorrection({ P_kW: 100, cosPhi1: 0.7, cosPhi2: 0.95 });
    const tg1 = Math.sqrt(1 / 0.49 - 1);
    const tg2 = Math.sqrt(1 / 0.9025 - 1);
    close(r.Qc_kvar, 100 * (tg1 - tg2), 1e-9);
    expect(r.Qc_installed).toBeGreaterThanOrEqual(r.Qc_kvar);
    expect(r.cosPhiActual).toBeGreaterThanOrEqual(0.95);
    expect(r.freed_kVA).toBeGreaterThan(0);
  });
  it('installed Qc overrides', () => {
    const r = calcPowerFactorCorrection({ P_kW: 100, cosPhi1: 0.7, cosPhi2: 0.95, Qc_installed_kvar: 50 });
    expect(r.Qc_installed).toBe(50);
    expect(r.cosPhiActual).toBeLessThan(0.95);
  });
});

describe('grounding', () => {
  it('single rod', () => {
    const R = rodResistance(100, 2.5, 0.016, 0.7);
    const L = 2.5;
    const t = 0.7 + L / 2; // глубина до середины электрода
    const expected = (100 / (2 * Math.PI * L)) * (Math.log((2 * L) / 0.016) + 0.5 * Math.log((4 * t + L) / (4 * t - L)));
    close(R, expected);
    expect(R).toBeGreaterThan(30);
    expect(R).toBeLessThan(45);
  });
  it('contour to 4 Ohm', () => {
    const r = calcGrounding({ rho: 100, targetR: 4, rodLength_m: 2.5, rodDiameter_m: 0.016, rodDepth_m: 0.7, spacing_m: 2.5, stripLength_m: 0, stripWidth_m: 0.04, stripDepth_m: 0.7 });
    expect(r.ok).toBe(true);
    expect(r.n).toBeGreaterThanOrEqual(8);
    expect(r.n).toBeLessThanOrEqual(12);
    expect(r.R_total).toBeLessThanOrEqual(4);
    expect(r.eta).toBeLessThan(1);
  });
  it('high resistivity needs more rods', () => {
    const r = calcGrounding({ rho: 300, targetR: 4, rodLength_m: 2.5, rodDiameter_m: 0.016, rodDepth_m: 0.7, spacing_m: 5, stripLength_m: 0, stripWidth_m: 0.04, stripDepth_m: 0.7, maxRods: 60 });
    expect(r.n).toBeGreaterThan(12);
  });
});

describe('electronics', () => {
  it('LED resistor', () => {
    const r = calcLed({ U_supply: 12, U_forward: 2, I_forward_mA: 20 });
    expect(r.R_ohm).toBeCloseTo(500);
    expect(r.R_e24).toBe(510);
    expect(r.I_actual_mA).toBeCloseTo((10 / 510) * 1000, 1);
    expect(r.P_recommended_W).toBeGreaterThanOrEqual(r.P_resistor_W * 2);
  });
  it('RC/LC/RL', () => {
    close(rcCutoff(10000, 100e-9).fc_Hz, 159.155, 1e-3);
    close(rcCutoff(10000, 100e-9).tau_s, 1e-3);
    close(lcResonance(100e-6, 100e-9).f0_Hz, 1 / (2 * Math.PI * Math.sqrt(1e-4 * 1e-7)), 1e-9);
  });
  it('555', () => {
    const r = timer555(10000, 47000, 10e-9);
    close(r.f_Hz, 1 / (0.693 * (10000 + 2 * 47000) * 10e-9), 1e-9);
    expect(r.duty).toBeGreaterThan(0.5);
    const d = design555(1000, 0.6, 10e-9);
    const back = timer555(d.R1, d.R2, 10e-9);
    close(back.f_Hz, 1000, 1e-6);
    close(back.duty, 0.6, 1e-6);
  });
  it('E series', () => {
    expect(nearestE(4700, 'E24')).toBe(4700);
    expect(nearestE(5000, 'E24', 'up')).toBe(5100);
    expect(nearestE(5000, 'E24', 'down')).toBe(4700);
    expect(nearestE(1000, 'E96')).toBe(1000);
    expect(nearestE(0.047, 'E24')).toBeCloseTo(0.047);
  });
  it('color code', () => {
    expect(encodeColorCode(4700, 5)).toEqual(['yellow', 'violet', 'red', 'gold']);
    const d = decodeColorCode(['yellow', 'violet', 'red', 'gold'])!;
    expect(d.value_ohm).toBe(4700);
    expect(d.tolerance_pct).toBe(5);
    expect(decodeColorCode(['yellow', 'violet', 'black'])?.value_ohm).toBe(47);
    expect(decodeColorCode(['yellow', 'violet'])).toBeNull();
    expect(decodeColorCode(['gold', 'violet', 'red'])).toBeNull();
    expect(decodeColorCode(['brown', 'black', 'black', 'red', 'brown'])?.value_ohm).toBe(10000);
  });
  it('divider, BJT, antenna, formats', () => {
    close(voltageDivider({ U_in: 12, R1: 10000, R2: 4700 }).U_out, (12 * 4700) / 14700);
    expect(voltageDivider({ U_in: 12, R1: 10000, R2: 4700, R_load: 4700 }).U_out_loaded).toBeLessThan(voltageDivider({ U_in: 12, R1: 10000, R2: 4700 }).U_out);
    const b = transistorBaseResistor(12, 0.7, 100, 100);
    close(b.Ic, 0.12);
    close(b.Ib, 0.0036);
    expect(b.Rb).toBeLessThanOrEqual(b.Rb_max);
    close(quarterWave(433.92e6) * 4 / 0.95, 299792458 / 433.92e6, 1e-9);
    expect(formatOhms(4700)).toBe('4,7 кОм');
    expect(formatOhms(0.47)).toBe('470 мОм');
    expect(formatSi(159.15, 'Гц', 4)).toBe('159,2 Гц');
  });
});
