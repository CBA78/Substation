/**
 * Дымовой тест UI: серверный рендер всего приложения (без браузера) — ловит ошибки рантайма в компонентах.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import { Versal } from './components/Versal';
import type { VersalTab } from './jarvis/brain/intents';

const TABS: VersalTab[] = ['power', 'cable', 'drop', 'sc', 'transformer', 'pfc', 'grounding', 'electronics', 'units', 'reference'];

describe('UI smoke', () => {
  it('App renders Jarvis + Versal', () => {
    const html = renderToString(createElement(App));
    expect(html).toContain('ARC-реактор');
    expect(html).toContain('Джарвис');
    expect(html).toContain('Ток КЗ');
    expect(html).toContain('Команда Джарвису');
  });
  it('every Versal tab renders with and without params', () => {
    for (const tab of TABS) {
      const html = renderToString(createElement(Versal, { tab, nonce: 0, onTab: () => undefined }));
      expect(html.length, tab).toBeGreaterThan(500);
      const withParams = renderToString(
        createElement(Versal, { tab, nonce: 1, onTab: () => undefined, params: { U: 400, I: 32, P: 5000, S: 16, L: 50, cos: 0.9, Ir: 32, Iz: 40, phase: 3, material: 'cu', install: 'air', cores: 3, standard: 'pue', S_kVA: 630, uk_pct: 5.5, sourceType: 'transformer', rho: 100, targetR: 4, rodLength: 2.5, Sp: 400, n: 2, value: 5, from: 'kW', to: 'hp', tool: 'led', S_mm2: 35, Sk_MVA: 200 } }),
      );
      expect(withParams.length, tab + ' params').toBeGreaterThan(500);
    }
  });
});
