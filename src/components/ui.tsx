/**
 * Общие HUD-компоненты Версалия: поля ввода, ключ/значение, таблицы, вердикты.
 */
import { type ReactNode, useId } from 'react';
import { fmt } from '../engine/format';

export function Panel({ title, sub, children, className = '', right }: { title?: string; sub?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && (
        <div className="panel-title">
          {title}
          {sub && <span className="sub">{sub}</span>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="section">
      {title && <h3 className="section-title">{title}</h3>}
      {children}
    </div>
  );
}

export interface NumFieldProps {
  label: ReactNode;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  hint?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
}

/** Числовое поле: пустое значение = null (не 0). Допускает запятую как разделитель. */
export function NumField({ label, value, onChange, unit, step, min, max, hint, error, placeholder, disabled }: NumFieldProps) {
  const id = useId();
  const text = value === null || value === undefined ? '' : String(value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`inp ${error ? 'err' : ''}`}>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          step={step ?? 'any'}
          min={min}
          max={max}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => {
            const raw = e.target.value.trim().replace(',', '.');
            if (raw === '' || raw === '-' || raw === '.') return onChange(null);
            const v = Number(raw);
            onChange(Number.isFinite(v) ? v : null);
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {error ? <span className="err-text">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, hint, type = 'text' }: { label: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; type?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="inp">
        <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      </div>
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, hint }: { label: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="inp">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: ReactNode }) {
  return (
    <div className="field">
      {label && <label>{label}</label>}
      <div className="seg">
        {options.map((o) => (
          <button key={String(o.value)} type="button" className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function KV({ k, v, unit, tone, hl, small }: { k: ReactNode; v: ReactNode; unit?: string; tone?: 'good' | 'bad'; hl?: boolean; small?: string }) {
  const cls = [hl ? 'hl' : '', tone === 'good' ? 'good' : '', tone === 'bad' ? 'bad' : ''].filter(Boolean).join(' ');
  return (
    <div className={`kv ${cls}`}>
      <span className="k">{k}</span>
      <span className="v">
        {v}
        {unit && <small>{unit}</small>}
      </span>
      {small && <span className="k">{small}</span>}
    </div>
  );
}

export function Verdict({ ok, warn, children }: { ok?: boolean; warn?: boolean; children: ReactNode }) {
  const cls = warn ? 'warn' : ok ? 'ok' : 'fail';
  return <span className={`verdict ${cls}`}>{children}</span>;
}

export function Notes({ items }: { items: (string | { text: string; tone?: 'warn' | 'bad' })[] }) {
  if (!items.length) return null;
  return (
    <ul className="notes">
      {items.map((n, i) => {
        const text = typeof n === 'string' ? n : n.text;
        const tone = typeof n === 'string' ? '' : n.tone ?? '';
        return (
          <li key={i} className={tone}>
            {text}
          </li>
        );
      })}
    </ul>
  );
}

export function n(v: number | null | undefined, digits = 2): string {
  return v === null || v === undefined || !Number.isFinite(v) ? '—' : fmt(v, { digits });
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Callout({ children }: { children: ReactNode }) {
  return <div className="callout">{children}</div>;
}

export function Formula({ children }: { children: ReactNode }) {
  return <div className="formula">{children}</div>;
}
