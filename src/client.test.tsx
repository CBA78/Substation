/**
 * @vitest-environment jsdom
 * Клиентский дымовой тест: монтируем приложение в jsdom, выполняются эффекты,
 * имитируем ввод команды, клики по вкладкам и кнопкам — ловим ошибки рантайма.
 */
import { describe, expect, it, beforeAll, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const errors: string[] = [];
let root: Root | null = null;
const container = document.createElement('div');

beforeAll(() => {
  document.body.appendChild(container);
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
    origError(...args);
  };
  window.addEventListener('error', (e) => errors.push(`window.onerror: ${e.message}`));
  window.addEventListener('unhandledrejection', (e) => errors.push(`unhandledrejection: ${String(e.reason)}`));
});

afterEach(() => {
  errors.length = 0;
});

async function mount() {
  await act(async () => {
    root = createRoot(container);
    root.render(<App />);
  });
  // даём эффектам и setTimeout-ам отработать
  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
}

async function type(text: string) {
  const input = container.querySelector('.composer input') as HTMLInputElement | null;
  expect(input, 'composer input').not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(input, text);
    input!.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    input!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 250));
  });
}

describe('client runtime (jsdom)', () => {
  it('mounts, shows greeting and all tabs without errors', async () => {
    await mount();
    const html = container.innerHTML;
    expect(html).toContain('ARC-реактор');
    expect(container.querySelectorAll('.tab').length).toBe(10);
    expect(container.querySelector('.log')?.textContent).toContain('Добро пожаловать');
    expect(container.querySelector('.tool h2')?.textContent).toContain('Ток короткого замыкания');
    expect(errors.filter((e) => !/not wrapped in act|Not implemented/.test(e))).toEqual([]);
  });

  it('text command → Jarvis reply (convert)', async () => {
    await type('переведи 5 киловатт в лошадиные силы');
    const msgs = container.querySelectorAll('.msg');
    expect(msgs.length).toBeGreaterThanOrEqual(3); // приветствие + пользователь + ответ
    const last = msgs[msgs.length - 1];
    expect(last.classList.contains('jarvis')).toBe(true);
    expect(last.textContent).toContain('6,798');
    const action = last.querySelector<HTMLButtonElement>('.act');
    expect(action).not.toBeNull();
    await act(async () => {
      action!.click();
    });
    expect(container.querySelector('.tool h2')?.textContent).toContain('Конвертер единиц');
    expect(container.querySelector('.kv.hl .v')?.textContent).toContain('л.с.');
  });

  it('engineering command opens prefilled calculator', async () => {
    await type('какое сечение кабеля для 32 ампер');
    const msgs = container.querySelectorAll('.msg');
    const last = msgs[msgs.length - 1];
    expect(last.textContent).toContain('4 мм²');
    const action = last.querySelector<HTMLButtonElement>('.act');
    await act(async () => {
      action!.click();
    });
    expect(container.querySelector('.tool h2')?.textContent).toContain('Выбор сечения кабеля');
    expect(container.querySelector('.kv.hl .v')?.textContent).toContain('4 мм²');
  });

  it('dialog: question → answer', async () => {
    await type('рассчитай ток КЗ за трансформатором 630 кВА');
    let msgs = container.querySelectorAll('.msg');
    expect(msgs[msgs.length - 1].textContent).toContain('ступени напряжения');
    await type('400 вольт');
    msgs = container.querySelectorAll('.msg');
    expect(msgs[msgs.length - 1].textContent).toMatch(/кА/);
  });

  it('every tab is clickable and renders', async () => {
    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('.tab'));
    for (const t of tabs) {
      await act(async () => {
        t.click();
      });
      expect(container.querySelector('.tool h2'), t.textContent ?? '').not.toBeNull();
      expect(container.querySelector('.tool')!.textContent!.length).toBeGreaterThan(100);
    }
    // вкладка «Справочник» → подвкладки
    const subTabs = Array.from(container.querySelectorAll<HTMLButtonElement>('.tool > div .seg button'));
    for (const b of subTabs) {
      await act(async () => {
        b.click();
      });
    }
    expect(container.querySelector('.tool')!.textContent).toContain('ПУЭ');
  });

  it('mic button without microphone → clear toast, no crash', async () => {
    const mic = container.querySelector<HTMLButtonElement>('.mic');
    expect(mic).not.toBeNull();
    expect(mic!.disabled).toBe(false);
    await act(async () => {
      mic!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(container.querySelector('.toast')?.textContent).toMatch(/микрофон/i);
    expect(container.querySelector('.mic')!.classList.contains('on')).toBe(false);
  });

  it('suggestion chips send commands', async () => {
    await type('привет');
    const chip = Array.from(container.querySelectorAll<HTMLButtonElement>('.suggest button')).find((b) => /умеешь/.test(b.textContent ?? ''));
    expect(chip).toBeTruthy();
    await act(async () => {
      chip!.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    const msgs = container.querySelectorAll('.msg');
    expect(msgs[msgs.length - 1].textContent).toContain('Джарвис');
  });

  it('no runtime errors were logged', () => {
    expect(errors.filter((e) => !/not wrapped in act|Not implemented/.test(e))).toEqual([]);
  });
});
