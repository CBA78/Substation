/**
 * Версаль → Электроника: LED-резистор, делитель напряжения, RC/LC/RL, таймер 555, ряды E24/E96,
 * цветовая маркировка резисторов, базовый резистор транзистора, антенны.
 */
import { useMemo, useState } from 'react';
import {
  calcLed,
  decodeColorCode,
  design555,
  encodeColorCode,
  formatOhms,
  formatSi,
  lcResonance,
  nearestE,
  quarterWave,
  rcCutoff,
  RESISTOR_COLORS,
  rlTimeConstant,
  TOLERANCE_COLORS,
  timer555,
  transistorBaseResistor,
  voltageDivider,
  designDivider,
  wavelength,
} from '../../engine/electronics';
import { fmt } from '../../engine/format';
import { Callout, KV, NumField, Section, Seg, SelectField } from '../ui';

type Sub = 'led' | 'divider' | 'rc' | '555' | 'e' | 'color' | 'bjt' | 'antenna';
type P = Record<string, number | string | boolean> | undefined;
const num = (p: P, k: string): number | null => (typeof p?.[k] === 'number' ? (p[k] as number) : null);
const str = (p: P, k: string): string | undefined => (typeof p?.[k] === 'string' ? (p[k] as string) : undefined);

/** Подраздел по параметру tool от Джарвиса. */
function subFromParams(p: P): Sub {
  switch (str(p, 'tool')) {
    case 'led':
      return 'led';
    case 'divider':
      return 'divider';
    case '555':
      return '555';
    case 'rc':
    case 'lc':
      return 'rc';
    case 'colors':
      return 'color';
    case 'eseries':
      return 'e';
    default:
      return 'led';
  }
}
const SUBS: { id: Sub; label: string }[] = [
  { id: 'led', label: 'Светодиод' },
  { id: 'divider', label: 'Делитель' },
  { id: 'rc', label: 'RC / LC / RL' },
  { id: '555', label: 'Таймер 555' },
  { id: 'e', label: 'Ряды E24/E96' },
  { id: 'color', label: 'Маркировка' },
  { id: 'bjt', label: 'Транзистор' },
  { id: 'antenna', label: 'Антенна' },
];

export function ElectronicsTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [sub, setSub] = useState<Sub>(() => subFromParams(params));
  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Электроника</h2>
        <span className="ref">схемотехнические расчёты</span>
      </div>
      <div style={{ marginBottom: 14 }}>
        <div className="seg" style={{ flexWrap: 'wrap' }}>
          {SUBS.map((s) => (
            <button key={s.id} className={sub === s.id ? 'on' : ''} onClick={() => setSub(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      {sub === 'led' && <Led params={params} />}
      {sub === 'divider' && <Divider params={params} />}
      {sub === 'rc' && <RcLc params={params} />}
      {sub === '555' && <Timer555 params={params} />}
      {sub === 'e' && <ESeries params={params} />}
      {sub === 'color' && <ColorCode params={params} />}
      {sub === 'bjt' && <Bjt />}
      {sub === 'antenna' && <Antenna />}
    </div>
  );
}

function Led({ params }: { params?: P }) {
  const [Us, setUs] = useState<number | null>(() => num(params, 'U') ?? 12);
  const [Uf, setUf] = useState<number | null>(() => num(params, 'Uf') ?? 2.1);
  const [If, setIf] = useState<number | null>(() => num(params, 'I') ?? 20);
  const [n, setN] = useState<number | null>(1);
  const r = useMemo(() => (Us !== null && Uf !== null && If !== null && n !== null ? calcLed({ U_supply: Us, U_forward: Uf, I_forward_mA: If, nLed: n }) : null), [Us, Uf, If, n]);
  const ok = r !== null && Us !== null && Uf !== null && n !== null && Uf * n < Us;
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Параметры</div>
        <Section>
          <div className="fields">
            <NumField label="U питания" value={Us} onChange={setUs} unit="В" />
            <NumField label="U прямое LED" value={Uf} onChange={setUf} unit="В" hint="красный 1,8–2,2; синий/белый 3,0–3,4" />
            <NumField label="I прямой" value={If} onChange={setIf} unit="мА" hint="10–20 мА типично" />
            <NumField label="Число LED (послед.)" value={n} onChange={setN} step={1} min={1} />
          </div>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Резистор</div>
        {!r || !ok ? (
          <div className="section"><div className="empty">{!ok ? 'Суммарное падение на LED превышает напряжение питания.' : 'Задайте параметры.'}</div></div>
        ) : (
          <Section>
            <div className="results">
              <KV k="R = (U − n·Uf)/I" v={formatOhms(r.R_ohm)} hl />
              <KV k="Ближайший E24" v={r.R_e24 ? formatOhms(r.R_e24) : '—'} />
              <KV k="Фактический I" v={fmt(r.I_actual_mA, { digits: 1 })} unit="мА" tone={r.I_actual_mA > If! * 1.1 ? 'bad' : 'good'} />
              <KV k="Мощность на R" v={formatSi(r.P_resistor_W, 'Вт')} />
              <KV k="Резистор не менее" v={formatSi(r.P_recommended_W, 'Вт')} small="×2 запас" />
              <KV k="КПД цепи" v={fmt(r.efficiency * 100, { digits: 0 })} unit="%" />
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

function Divider({ params }: { params?: P }) {
  const [Uin, setUin] = useState<number | null>(() => num(params, 'Uin') ?? 12);
  const [R1, setR1] = useState<number | null>(() => (num(params, 'R1') !== null ? (num(params, 'R1') as number) / 1000 : 10));
  const [R2, setR2] = useState<number | null>(() => (num(params, 'R2') !== null ? (num(params, 'R2') as number) / 1000 : 4.7));
  const [Rl, setRl] = useState<number | null>(null);
  const [Uout, setUout] = useState<number | null>(() => num(params, 'Uout') ?? 3.3);
  const [Idiv, setIdiv] = useState<number | null>(1);
  const r = useMemo(() => (Uin !== null && R1 !== null && R2 !== null ? voltageDivider({ U_in: Uin, R1: R1 * 1000, R2: R2 * 1000, R_load: Rl !== null ? Rl * 1000 : null }) : null), [Uin, R1, R2, Rl]);
  const d = useMemo(() => (Uin !== null && Uout !== null ? designDivider(Uin, Uout, Idiv ?? undefined) : null), [Uin, Uout, Idiv]);
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Расчёт</div>
        <Section>
          <div className="fields">
            <NumField label="U вх" value={Uin} onChange={setUin} unit="В" />
            <NumField label="R1 (верх)" value={R1} onChange={setR1} unit="кОм" />
            <NumField label="R2 (низ)" value={R2} onChange={setR2} unit="кОм" />
            <NumField label="R нагрузки" value={Rl} onChange={setRl} unit="кОм" hint="пусто — без нагрузки" />
          </div>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        {r ? (
          <Section>
            <div className="results">
              <KV k="U вых (холостой)" v={fmt(r.U_out, { digits: 3 })} unit="В" hl />
              <KV k="U вых под нагрузкой" v={fmt(r.U_out_loaded, { digits: 3 })} unit="В" tone={Math.abs(r.error_pct) > 5 ? 'bad' : 'good'} />
              <KV k="Погрешность" v={fmt(r.error_pct, { digits: 1 })} unit="%" />
              <KV k="Ток делителя" v={formatSi(r.I_divider_A, 'А')} />
              <KV k="Z вых (R1∥R2)" v={formatSi(r.Z_out, 'Ом')} />
            </div>
          </Section>
        ) : (
          <div className="section"><div className="empty">Задайте Uвх, R1, R2.</div></div>
        )}
        <Section title="Подбор R1/R2 под нужное U вых">
          <div className="fields">
            <NumField label="U вых" value={Uout} onChange={setUout} unit="В" />
            <NumField label="Ток делителя" value={Idiv} onChange={setIdiv} unit="мА" hint="в 10× больше тока нагрузки" />
          </div>
          {d && Uin !== null && (
            <div className="results" style={{ marginTop: 10 }}>
              <KV k="R1" v={formatOhms(d.R1)} />
              <KV k="R2" v={formatOhms(d.R2)} />
              <KV k="E24 ближайшие" v={`${formatOhms(nearestE(d.R1, 'E24'))} / ${formatOhms(nearestE(d.R2, 'E24'))}`} small="проверьте Uвх и Uвых после округления" />
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

function RcLc({ params }: { params?: P }) {
  const [R, setR] = useState<number | null>(() => (num(params, 'R') !== null ? (num(params, 'R') as number) / 1000 : 10));
  const [C, setC] = useState<number | null>(() => (num(params, 'C') !== null ? (num(params, 'C') as number) * 1e9 : 100));
  const [L, setL] = useState<number | null>(() => (num(params, 'L') !== null ? (num(params, 'L') as number) * 1e6 : 100));
  const rc = useMemo(() => (R !== null && C !== null ? rcCutoff(R, C * 1e-9) : null), [R, C]);
  const lc = useMemo(() => (L !== null && C !== null ? lcResonance(L * 1e-6, C * 1e-9) : null), [L, C]);
  const rl = useMemo(() => (L !== null && R !== null ? rlTimeConstant(L * 1e-6, R) : null), [L, R]);
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Элементы</div>
        <Section>
          <div className="fields">
            <NumField label="R" value={R} onChange={setR} unit="кОм" />
            <NumField label="C" value={C} onChange={setC} unit="нФ" />
            <NumField label="L" value={L} onChange={setL} unit="мкГн" />
          </div>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        <Section>
          {rc && (
            <>
              <div className="section-title">RC-фильтр нижних частот</div>
              <div className="results">
                <KV k="f среза = 1/(2πRC)" v={formatSi(rc.fc_Hz, 'Гц')} hl />
                <KV k="τ = RC" v={formatSi(rc.tau_s, 'с')} />
              </div>
            </>
          )}
          {lc && (
            <>
              <div className="section-title" style={{ marginTop: 14 }}>LC-контур</div>
              <div className="results">
                <KV k="f₀ = 1/(2π√LC)" v={formatSi(lc.f0_Hz, 'Гц')} hl />
                <KV k="Z₀ = √(L/C)" v={formatOhms(lc.Z0_ohm)} />
              </div>
            </>
          )}
          {rl && (
            <>
              <div className="section-title" style={{ marginTop: 14 }}>RL-цепь</div>
              <div className="results">
                <KV k="τ = L/R" v={formatSi(rl.tau_s, 'с')} hl />
                <KV k="f среза" v={formatSi(rl.fc_Hz, 'Гц')} />
              </div>
            </>
          )}
        </Section>
      </div>
    </div>
  );
}

function Timer555({ params }: { params?: P }) {
  const [mode, setMode] = useState<'calc' | 'design'>('calc');
  const [R1, setR1] = useState<number | null>(() => (num(params, 'R1') !== null ? (num(params, 'R1') as number) / 1000 : 10));
  const [R2, setR2] = useState<number | null>(() => (num(params, 'R2') !== null ? (num(params, 'R2') as number) / 1000 : 47));
  const [C, setC] = useState<number | null>(() => (num(params, 'C') !== null ? (num(params, 'C') as number) * 1e9 : 10));
  const [f, setF] = useState<number | null>(1000);
  const [duty, setDuty] = useState<number | null>(50);
  const r = useMemo(() => (R1 !== null && R2 !== null && C !== null ? timer555(R1 * 1000, R2 * 1000, C * 1e-9) : null), [R1, R2, C]);
  const d = useMemo(() => (f !== null && duty !== null && C !== null ? design555(f, duty / 100, C * 1e-9) : null), [f, duty, C]);
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Астабильный мультивибратор</div>
        <Section>
          <Seg<'calc' | 'design'> value={mode} onChange={setMode} options={[{ value: 'calc', label: 'По R1, R2, C' }, { value: 'design', label: 'По f и D' }]} />
          {mode === 'calc' ? (
            <div className="fields" style={{ marginTop: 10 }}>
              <NumField label="R1" value={R1} onChange={setR1} unit="кОм" />
              <NumField label="R2" value={R2} onChange={setR2} unit="кОм" />
              <NumField label="C" value={C} onChange={setC} unit="нФ" />
            </div>
          ) : (
            <div className="fields" style={{ marginTop: 10 }}>
              <NumField label="Частота f" value={f} onChange={setF} unit="Гц" />
              <NumField label="Скважность D" value={duty} onChange={setDuty} unit="%" step={1} min={1} max={99} />
              <NumField label="C" value={C} onChange={setC} unit="нФ" />
            </div>
          )}
          <Callout>
            t<sub>выс</sub> = 0,693·(R1+R2)·C; t<sub>низ</sub> = 0,693·R2·C; f = 1,44/((R1+2R2)·C). D = (R1+R2)/(R1+2R2) → D &gt; 50 % без диода.
          </Callout>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        {mode === 'calc' && r ? (
          <Section>
            <div className="results">
              <KV k="Частота" v={formatSi(r.f_Hz, 'Гц')} hl />
              <KV k="Период" v={formatSi(1 / r.f_Hz, 'с')} />
              <KV k="Скважность" v={fmt(r.duty * 100, { digits: 1 })} unit="%" />
              <KV k="t высокое" v={formatSi(r.t_high, 'с')} />
              <KV k="t низкое" v={formatSi(r.t_low, 'с')} />
            </div>
          </Section>
        ) : mode === 'design' && d ? (
          <Section>
            <div className="results">
              <KV k="R1" v={formatOhms(d.R1)} hl small={`E24: ${formatOhms(nearestE(d.R1, 'E24'))}`} />
              <KV k="R2" v={formatOhms(d.R2)} hl small={`E24: ${formatOhms(nearestE(d.R2, 'E24'))}`} />
            </div>
          </Section>
        ) : (
          <div className="section"><div className="empty">Задайте параметры.</div></div>
        )}
      </div>
    </div>
  );
}

function ESeries({ params }: { params?: P }) {
  const [v, setV] = useState<number | null>(() => num(params, 'v') ?? 4700);
  const [series, setSeries] = useState<'E24' | 'E96'>(() => (str(params, 'series') === 'E96' ? 'E96' : 'E24'));
  const [unit, setUnit] = useState<'Ohm' | 'F' | 'H'>('Ohm');
  const f = (x: number) => (unit === 'Ohm' ? formatOhms(x) : formatSi(x, unit));
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Ближайший номинал</div>
        <Section>
          <div className="fields">
            <NumField label={unit === 'Ohm' ? 'Сопротивление, Ом' : unit === 'F' ? 'Ёмкость, Ф' : 'Индуктивность, Гн'} value={v} onChange={setV} />
            <Seg<'E24' | 'E96'> label="Ряд" value={series} onChange={setSeries} options={[{ value: 'E24', label: 'E24 (±5 %)' }, { value: 'E96', label: 'E96 (±1 %)' }]} />
            <Seg<'Ohm' | 'F' | 'H'> label="Величина" value={unit} onChange={setUnit} options={[{ value: 'Ohm', label: 'Ом' }, { value: 'F', label: 'Ф' }, { value: 'H', label: 'Гн' }]} />
          </div>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        {v !== null && v > 0 ? (
          <Section>
            <div className="results">
              <KV k="Вниз" v={f(nearestE(v, series, 'down'))} />
              <KV k="Ближайшее" v={f(nearestE(v, series, 'nearest'))} hl />
              <KV k="Вверх" v={f(nearestE(v, series, 'up'))} />
              <KV k="Отклонение (ближ.)" v={fmt((nearestE(v, series, 'nearest') / v - 1) * 100, { digits: 2 })} unit="%" />
            </div>
          </Section>
        ) : (
          <div className="section"><div className="empty">Введите значение.</div></div>
        )}
      </div>
    </div>
  );
}

const COLOR_HEX: Record<string, string> = Object.fromEntries(RESISTOR_COLORS.map((c) => [c.en, c.band]));
const TOL_HEX: Record<string, string> = Object.fromEntries(TOLERANCE_COLORS.map((c) => [c.en, c.band]));
const ALL_HEX = { ...COLOR_HEX, ...TOL_HEX };

function ColorCode({ params }: { params?: P }) {
  const colorsParam = str(params, 'colors')?.split(',').map((c) => c.trim()).filter(Boolean) ?? [];
  const [mode, setMode] = useState<'decode' | 'encode'>(() => (colorsParam.length ? 'decode' : 'encode'));
  const [val, setVal] = useState<number | null>(() => num(params, 'R') ?? 4700);
  const [tol, setTol] = useState<number>(() => num(params, 'tol') ?? 5);
  const [bands, setBands] = useState<(number | string)[]>(() => (colorsParam.length ? colorsParam : ['yellow', 'violet', 'red', 'gold']));
  const enc = useMemo(() => (val !== null && val > 0 ? encodeColorCode(val, tol) : null), [val, tol]);
  const dec = useMemo(() => decodeColorCode(bands.map(String)), [bands]);
  const palette = [...RESISTOR_COLORS.map((c) => c.en), ...TOLERANCE_COLORS.map((c) => c.en ?? c.name)];

  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Маркировка резисторов</div>
        <Section>
          <Seg<'decode' | 'encode'> value={mode} onChange={setMode} options={[{ value: 'encode', label: 'Номинал → полосы' }, { value: 'decode', label: 'Полосы → номинал' }]} />
          {mode === 'encode' ? (
            <div className="fields" style={{ marginTop: 10 }}>
              <NumField label="Сопротивление, Ом" value={val} onChange={setVal} />
              <SelectField label="Допуск" value={String(tol)} onChange={(t) => setTol(Number(t))} options={TOLERANCE_COLORS.map((t) => ({ value: String(t.tol), label: `${t.name} ±${t.tol} %` }))} />
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              {bands.map((b, i) => (
                <div key={i} className="field" style={{ marginBottom: 6 }}>
                  <label>{i === bands.length - 1 ? 'Допуск' : `Полоса ${i + 1}`}</label>
                  <div className="inp">
                    <select value={String(b)} onChange={(e) => setBands(bands.map((x, j) => (j === i ? e.target.value : x)))}>
                      {palette.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
              <div className="btn-row">
                <button className="btn ghost sm" onClick={() => setBands([...bands, 'black'])}>+ полоса</button>
                <button className="btn ghost sm" onClick={() => setBands(bands.slice(0, -1))} disabled={bands.length <= 3}>− полоса</button>
              </div>
            </div>
          )}
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        <Section>
          {mode === 'encode' && enc ? (
            <>
              <Bands colors={enc} />
              <div className="results" style={{ marginTop: 10 }}>
                <KV k="Номинал" v={formatOhms(val!)} hl />
                <KV k="Полосы" v={enc.join(' · ')} />
                <KV k="Допуск" v={`±${tol} %`} />
              </div>
            </>
          ) : mode === 'decode' ? (
            <>
              <Bands colors={bands.map(String)} />
              {dec ? (
                <div className="results" style={{ marginTop: 10 }}>
                  <KV k="Сопротивление" v={dec.text} hl />
                  <KV k="Значение" v={formatSi(dec.value_ohm, 'Ом')} />
                  <KV k="Допуск" v={`±${dec.tolerance_pct} %`} />
                </div>
              ) : (
                <Callout>Не удалось распознать: первые 2–3 полосы — цифры, следующая — множитель (×10ⁿ), последняя — допуск (gold 5 %, silver 10 %).</Callout>
              )}
            </>
          ) : (
            <div className="empty">Введите номинал.</div>
          )}
        </Section>
      </div>
    </div>
  );
}

function Bands({ colors }: { colors: string[] }) {
  return (
    <div className="bands">
      <div className="band body" style={{ ['--c1' as string]: ALL_HEX[colors[0]] ?? '#000', ['--c2' as string]: ALL_HEX[colors[1]] ?? '#000', ['--c3' as string]: ALL_HEX[colors[2]] ?? '#000', ['--c4' as string]: ALL_HEX[colors[3]] ?? ALL_HEX[colors[2]] ?? '#000' }}>
        <span />
      </div>
      <span className="muted mono" style={{ fontSize: 12 }}>
        {colors.join(' · ')}
      </span>
    </div>
  );
}

function Bjt() {
  const [Ucc, setUcc] = useState<number | null>(12);
  const [Ube, setUbe] = useState<number | null>(0.7);
  const [Rc, setRc] = useState<number | null>(100);
  const [hFE, setHFE] = useState<number | null>(100);
  const r = useMemo(() => (Ucc !== null && Ube !== null && Rc !== null && hFE !== null ? transistorBaseResistor(Ucc, Ube, Rc, hFE) : null), [Ucc, Ube, Rc, hFE]);
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Ключевой режим NPN</div>
        <Section>
          <div className="fields">
            <NumField label="Ucc" value={Ucc} onChange={setUcc} unit="В" />
            <NumField label="Uбэ" value={Ube} onChange={setUbe} unit="В" hint="0,6–0,8 (0,7 типично)" />
            <NumField label="Rк / R нагрузки" value={Rc} onChange={setRc} unit="Ом" />
            <NumField label="hFE (β)" value={hFE} onChange={setHFE} step={10} />
          </div>
          <Callout>Iб = Iк/hFE · kнас (kнас = 3); Rб ≤ (Ucc − Uбэ)/Iб. Для MOSFET вместо Rб — резистор затвора 10–100 Ом и подтяжка 10 кОм.</Callout>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        {r ? (
          <Section>
            <div className="results">
              <KV k="Iк" v={formatSi(r.Ic, 'А')} />
              <KV k="Iб (с запасом ×3)" v={formatSi(r.Ib, 'А')} />
              <KV k="Rб макс" v={formatOhms(r.Rb_max)} />
              <KV k="Rб (E24)" v={formatOhms(r.Rb)} hl />
            </div>
          </Section>
        ) : (
          <div className="section"><div className="empty">Задайте параметры.</div></div>
        )}
      </div>
    </div>
  );
}

function Antenna() {
  const [f, setF] = useState<number | null>(433.92);
  const [unit, setUnit] = useState<'MHz' | 'kHz' | 'GHz'>('MHz');
  const hz = f !== null ? (unit === 'MHz' ? f * 1e6 : unit === 'kHz' ? f * 1e3 : f * 1e9) : null;
  return (
    <div className="tool-grid">
      <div className="panel">
        <div className="panel-title">Частота</div>
        <Section>
          <div className="fields">
            <NumField label="f" value={f} onChange={setF} />
            <Seg<'MHz' | 'kHz' | 'GHz'> value={unit} onChange={setUnit} options={[{ value: 'kHz', label: 'кГц' }, { value: 'MHz', label: 'МГц' }, { value: 'GHz', label: 'ГГц' }]} />
          </div>
        </Section>
      </div>
      <div className="panel">
        <div className="panel-title">Результат</div>
        {hz ? (
          <Section>
            <div className="results">
              <KV k="λ = c/f" v={formatSi(wavelength(hz), 'м')} hl />
              <KV k="λ/4 (вибратор, k=0,95)" v={formatSi(quarterWave(hz), 'м')} />
              <KV k="λ/2 (диполь)" v={formatSi(wavelength(hz) / 2, 'м')} />
              <KV k="5/8 λ" v={formatSi((wavelength(hz) * 5) / 8, 'м')} />
            </div>
          </Section>
        ) : (
          <div className="section"><div className="empty">Введите частоту.</div></div>
        )}
      </div>
    </div>
  );
}

