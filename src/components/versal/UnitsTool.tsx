/**
 * Версаль → Конвертер единиц: все размерности движка, таблица пересчёта в единицы размерности, AWG ↔ мм².
 */
import { useMemo, useState } from 'react';
import { AWG_TABLE, DIMENSION_NAMES, UNITS, UNIT_BY_ID, awgLabel, convert, nearestAwg, unitsOf, type Dimension } from '../../engine/units';
import { fmt } from '../../engine/format';
import { KV, NumField, Section, SelectField } from '../ui';

const POPULAR: Dimension[] = ['power', 'voltage', 'current', 'resistance', 'length', 'area', 'mass', 'temperature', 'pressure', 'energy', 'frequency', 'capacitance', 'inductance', 'data', 'apparentPower', 'reactivePower', 'time', 'speed', 'angle', 'torque', 'force', 'volume', 'charge', 'magneticFluxDensity', 'luminousFlux', 'illuminance', 'powerRatio', 'percent', 'magneticFlux', 'luminousIntensity', 'conductance', 'rotationalSpeed'];

export function UnitsTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const fromUnit = typeof params?.from === 'string' ? UNIT_BY_ID[params.from] : undefined;
  const [dim, setDim] = useState<Dimension>(fromUnit?.dim ?? 'power');
  const list = useMemo(() => unitsOf(dim), [dim]);
  const [from, setFrom] = useState<string>(fromUnit?.id ?? list.find((u) => u.id === 'kW')?.id ?? list[0].id);
  const [to, setTo] = useState<string>(typeof params?.to === 'string' && UNIT_BY_ID[params.to] ? params.to : list.find((u) => u.id === 'hp')?.id ?? list[Math.min(1, list.length - 1)].id);
  const [value, setValue] = useState<number | null>(typeof params?.value === 'number' ? params.value : 5);

  const result = useMemo(() => {
    if (value === null || !UNIT_BY_ID[from] || !UNIT_BY_ID[to]) return null;
    try {
      return convert(value, from, to);
    } catch {
      return null;
    }
  }, [value, from, to]);

  const changeDim = (d: Dimension) => {
    setDim(d);
    const l = unitsOf(d);
    setFrom(l[0].id);
    setTo(l[Math.min(1, l.length - 1)].id);
  };

  const awg = typeof params?.value === 'number' && typeof params?.from === 'string' && params.from === 'mm2' ? nearestAwg(params.value) : undefined;

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Конвертер единиц</h2>
        <span className="ref">{UNITS.length} единиц · {Object.keys(DIMENSION_NAMES).length} размерностей</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Перевод</div>
          <Section>
            <SelectField label="Размерность" value={dim} onChange={changeDim} options={POPULAR.map((d) => ({ value: d, label: DIMENSION_NAMES[d] }))} />
            <div className="fields" style={{ marginTop: 10 }}>
              <NumField label="Значение" value={value} onChange={setValue} />
              <SelectField label="Из" value={from} onChange={setFrom} options={list.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))} />
              <SelectField label="В" value={to} onChange={setTo} options={list.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))} />
            </div>
          </Section>
          <Section title="AWG ↔ мм² (ASTM B258)">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>AWG</th>
                    <th>мм²</th>
                    <th>d, мм</th>
                  </tr>
                </thead>
                <tbody>
                  {AWG_TABLE.filter((r) => r.awg <= 24).map((r) => (
                    <tr key={r.awg}>
                      <td>{awgLabel(r.awg)}</td>
                      <td>{fmt(r.mm2, { digits: 1 })}</td>
                      <td>{fmt(r.diameterMm, { digits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {result === null ? (
            <div className="section"><div className="empty">Введите значение.</div></div>
          ) : (
            <Section>
              <div className="results">
                <KV k={`${fmt(value ?? 0, { digits: 6 })} ${UNIT_BY_ID[from].symbol}`} v={fmt(result, { digits: 6 })} unit={UNIT_BY_ID[to].symbol} hl />
                <KV k="Обратно" v={fmt(result !== 0 ? 1 / result : 0, { digits: 6 })} unit={`${UNIT_BY_ID[from].symbol}/${UNIT_BY_ID[to].symbol}`} />
              </div>
              <div className="section-title" style={{ marginTop: 16 }}>Во всех единицах размерности «{DIMENSION_NAMES[dim]}»</div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Единица</th>
                      <th>Значение</th>
                      <th>× к базовой</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((u) => (
                      <tr key={u.id} className={u.id === to ? 'sel' : ''}>
                        <td>{u.name}</td>
                        <td>{fmt(convert(value ?? 0, from, u.id), { digits: 6 })} {u.symbol}</td>
                        <td>{fmt(u.k, { digits: 6 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {awg && (
                <div style={{ marginTop: 12 }}>
                  <KV k={`${params?.value} мм² ≈ AWG`} v={awgLabel(awg.awg)} small={`${fmt(awg.mm2, { digits: 2 })} мм², d = ${fmt(awg.diameterMm, { digits: 2 })} мм`} />
                </div>
              )}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
