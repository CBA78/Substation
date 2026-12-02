/**
 * Версаль → Кабель: выбор сечения по нагреву (ПУЭ 1.3.6/1.3.7/1.3.13–16, ГОСТ 31996),
 * согласование с защитой (Kз), экономическая плотность тока (ПУЭ 1.3.36).
 */
import { useMemo, useState } from 'react';
import {
  ampacityTable,
  ECONOMIC_DENSITY_GROUPS,
  economicDensity,
  OVERLOAD_PROTECTION_LABELS,
  PROTECTION_DEVICES,
  PUE_TEMP_TABLE,
  PUE_GROUND_GROUP,
  PUE_BOX_GROUP,
  VOLTAGE_LEVELS,
  tempFactor,
  type CableStandard,
  type CoreCount,
  type Install,
  type Material,
  type OverloadProtection,
  type ProtectionDevice,
} from '../../engine/cableTables';
import { selectCable } from '../../engine/cable';
import { fmt } from '../../engine/format';
import { Callout, KV, Notes, NumField, Section, Seg, SelectField, Verdict } from '../ui';

type Source = 'current' | 'power';

export function CableTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [source, setSource] = useState<Source>(typeof params?.P === 'number' ? 'power' : 'current');
  const [Ir, setIr] = useState<number | null>(typeof params?.Ir === 'number' ? params.Ir : null);
  const [P, setP] = useState<number | null>(typeof params?.P === 'number' ? params.P / 1000 : null);
  const [U, setU] = useState<number>(typeof params?.U === 'number' ? params.U : 400);
  const [phase, setPhase] = useState<1 | 3>(U < 300 ? 1 : 3);
  const [cos, setCos] = useState<number | null>(0.9);
  const [material, setMaterial] = useState<Material>(params?.material === 'al' ? 'al' : 'cu');
  const [install, setInstall] = useState<Install>(params?.install === 'ground' ? 'ground' : 'air');
  const [cores, setCores] = useState<CoreCount>((params?.cores as CoreCount) ?? (U < 300 ? 2 : 3));
  const [standard, setStandard] = useState<CableStandard>(params?.standard === 'gost' ? 'gost' : 'pue');
  const [tAmb, setTAmb] = useState<number | null>(null);
  const [group, setGroup] = useState<number | null>(null);
  const [Iz, setIz] = useState<number | null>(typeof params?.Iz === 'number' ? params.Iz : null);
  const [device, setDevice] = useState<ProtectionDevice>('breakerFixed');
  const [overload, setOverload] = useState<OverloadProtection>('normal');
  const [minSection, setMinSection] = useState<number | null>(null);
  const [fixedSection, setFixedSection] = useState<number | null>(null);
  // экономическая плотность
  const [econGroup, setEconGroup] = useState<'bare' | 'paperPvc' | 'plastic'>('plastic');
  const [Tmax, setTmax] = useState<number | null>(3000);

  const kTemp = tAmb !== null ? tempFactor(tAmb, install, standard) : 1;
  const kGroup = group !== null ? (install === 'ground' ? PUE_GROUND_GROUP[group] ?? 1 : (PUE_BOX_GROUP[group]?.k ?? 1)) : 1;

  const Icalc = useMemo(() => {
    if (source === 'current') return Ir;
    if (P === null || P <= 0) return null;
    const S = P / (cos ?? 1);
    const I = phase === 3 ? S * 1000 / (Math.sqrt(3) * U) : (S * 1000) / U;
    return I;
  }, [source, Ir, P, cos, phase, U]);

  const result = useMemo(() => {
    if (Icalc === null || !(Icalc > 0)) return null;
    return selectCable({
      Ir: Icalc,
      material,
      install,
      cores,
      standard,
      U_V: U,
      kTemp,
      kGroup,
      Iz,
      device,
      overload,
      minSection: minSection ?? undefined,
      fixedSection,
    });
  }, [Icalc, material, install, cores, standard, U, kTemp, kGroup, Iz, device, overload, minSection, fixedSection]);

  const J = economicDensity(econGroup, material, Tmax ?? 3000);
  const S_econ = Icalc !== null && Icalc > 0 ? Icalc / J : null;

  const groupOptions =
    install === 'ground'
      ? Object.entries(PUE_GROUND_GROUP).map(([k, v]) => ({ value: k, label: `${k} кабел.${Number(k) === 1 ? 'ь' : Number(k) < 5 ? 'я' : 'ей'} в траншее (K=${v})` }))
      : PUE_BOX_GROUP.map((g, i) => ({ value: String(i), label: `${g.label} (K=${g.k})` }));

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Выбор сечения кабеля</h2>
        <span className="ref">ПУЭ гл. 1.3, 3.1.9–3.1.11 · ГОСТ 31996-2012</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Нагрузка и условия</div>
          <Section>
            <Seg<Source>
              value={source}
              onChange={setSource}
              options={[
                { value: 'current', label: 'По току' },
                { value: 'power', label: 'По мощности' },
              ]}
            />
            <div className="fields" style={{ marginTop: 10 }}>
              {source === 'current' ? (
                <NumField label={<>Расчётный ток Iр <b>*</b></>} value={Ir} onChange={setIr} unit="А" />
              ) : (
                <>
                  <NumField label={<>Мощность P <b>*</b></>} value={P} onChange={setP} unit="кВт" />
                  <NumField label="cos φ" value={cos} onChange={setCos} step={0.01} min={0.1} max={1} />
                </>
              )}
              <SelectField label="Ступень напряжения" value={String(U)} onChange={(v) => { const u = Number(v); setU(u); if (u < 300) { setPhase(1); setCores(2); } else if (u < 6000) { setPhase(3); setCores(3); } }} options={VOLTAGE_LEVELS.map((l) => ({ value: String(l.U), label: l.label }))} />
              {source === 'power' && U < 6000 && (
                <Seg<1 | 3> label="Фазы" value={phase} onChange={setPhase} options={[{ value: 1, label: '1' }, { value: 3, label: '3' }]} />
              )}
            </div>
          </Section>
          <Section title="Кабель и прокладка">
            <div className="fields">
              <Seg<Material> label="Материал жилы" value={material} onChange={setMaterial} options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]} />
              <Seg<Install> label="Прокладка" value={install} onChange={setInstall} options={[{ value: 'air', label: 'В воздухе' }, { value: 'ground', label: 'В земле' }]} />
              <Seg<CableStandard> label="Норматив" value={standard} onChange={setStandard} options={[{ value: 'pue', label: 'ПУЭ 1.3.6/7' }, { value: 'gost', label: 'ГОСТ 31996' }]} />
              <Seg<CoreCount> label="Нагруженных жил" value={cores} onChange={setCores} options={[1, 2, 3, 4, 5].map((c) => ({ value: c as CoreCount, label: String(c) }))} />
              <NumField label="Температура среды, °C" value={tAmb} onChange={setTAmb} hint={`Kтемп = ${fmt(kTemp, { digits: 2 })} (ПУЭ 1.3.3)`} />
              {groupOptions.length > 0 && (
                <SelectField label="Группа / условия" value={String(group ?? (install === 'ground' ? 1 : 0))} onChange={(v) => setGroup(Number(v))} options={groupOptions} hint={`Kгр = ${fmt(kGroup, { digits: 2 })}`} />
              )}
            </div>
          </Section>
          <Section title="Аппарат защиты (ПУЭ 3.1.9, 3.1.11)">
            <div className="fields">
              <NumField label="Ток расцепителя Iз" value={Iz} onChange={setIz} unit="А" hint="0/пусто — без проверки по Kз" />
              <SelectField label="Аппарат" value={device} onChange={setDevice} options={PROTECTION_DEVICES.map((d) => ({ value: d.id, label: d.label }))} />
              <SelectField label="Перегрузка" value={overload} onChange={setOverload} options={(Object.keys(OVERLOAD_PROTECTION_LABELS) as OverloadProtection[]).map((k) => ({ value: k, label: OVERLOAD_PROTECTION_LABELS[k] }))} />
              <NumField label="Мин. сечение, мм²" value={minSection} onChange={setMinSection} hint="напр. 1,5 — ПУЭ 7.1.34" />
              <NumField label="Проверить сечение, мм²" value={fixedSection} onChange={setFixedSection} hint="фиксированное — без подбора" />
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!result ? (
            <div className="section">
              <div className="empty">Задайте расчётный ток (или мощность) — Версаль подберёт сечение по нагреву и согласует с защитой.</div>
            </div>
          ) : (
            <>
              <Section>
                <div className="results">
                  <KV k="Расчётный ток Iр" v={fmt(Icalc!)} unit="А" />
                  <KV k="Поправочный K" v={fmt(result.k, { digits: 3 })} small="t° × группа × грунт" />
                  <KV k="Требуемый Iдоп" v={fmt(result.requiredIdop)} unit="А" small="Iр/K (или Kз·Iз/K)" />
                  <KV k="Сечение" v={result.section !== null ? `${result.section} мм²` : '—'} hl tone={result.section === null ? 'bad' : undefined} small={result.section !== null ? `${material === 'cu' ? 'медь' : 'алюминий'}, ${install === 'air' ? 'воздух' : 'земля'}` : 'нет в таблице'} />
                  {result.breaker && <KV k="Автомат" v={`${result.breaker.In} А`} small={result.breaker.label} />}
                  {result.Kz !== null && <KV k="Kз" v={fmt(result.Kz)} small="коэффициент защиты" />}
                  {result.nextSection !== null && <KV k="С запасом (+1 шаг)" v={`${result.nextSection} мм²`} />}
                </div>
                {result.section !== null && (
                  <div style={{ marginTop: 10 }}>
                    <Verdict ok>Iдоп·K ≥ Iр — условие нагрева выполнено</Verdict>
                  </div>
                )}
                <Notes items={result.notes} />
              </Section>

              <Section title="Таблица проверки (все сечения)">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>S, мм²</th>
                        <th>Iдоп табл., А</th>
                        <th>Iдоп·K, А</th>
                        <th>Нагрев</th>
                        <th>Защита</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.checks.map((c) => (
                        <tr key={c.section} className={c.section === result.section ? 'sel' : !c.okHeating || !c.okProtection ? 'bad' : ''}>
                          <td>{c.section}</td>
                          <td>{c.IdopTable === null ? '—' : fmt(c.IdopTable, { digits: 0 })}</td>
                          <td>{c.IdopTable === null ? '—' : fmt(c.IdopCalc, { digits: 0 })}</td>
                          <td>{c.IdopTable === null ? 'нет данных' : c.okHeating ? '✓' : '✗'}</td>
                          <td>{Iz === null ? '—' : c.okProtection ? '✓' : '✗'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {result.checks[0] && <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>{result.checks[0].ref}</div>}
              </Section>

              <Section title="Экономическая плотность тока (ПУЭ табл. 1.3.36)">
                <div className="fields">
                  <SelectField label="Группа линий" value={econGroup} onChange={setEconGroup} options={(Object.keys(ECONOMIC_DENSITY_GROUPS) as ('bare' | 'paperPvc' | 'plastic')[]).map((k) => ({ value: k, label: ECONOMIC_DENSITY_GROUPS[k] }))} />
                  <NumField label="Tмакс, ч/год" value={Tmax} onChange={setTmax} step={500} />
                </div>
                {S_econ !== null && (
                  <div className="results" style={{ marginTop: 10 }}>
                    <KV k="Jэк" v={fmt(J)} unit="А/мм²" />
                    <KV k="Sэк = Iр/Jэк" v={fmt(S_econ)} unit="мм²" />
                    <KV k="Нормируется для S ≥" v={material === 'cu' ? '1,5' : '2,5'} unit="мм²" small="ПУЭ 1.3.36 (+40 % для ≤16 мм²)" />
                  </div>
                )}
                <Callout>Для линий 6–35 кВ и больших Tмакс сечение часто определяется экономической плотностью, а не нагревом; для 0,4 кВ — нагревом и потерями напряжения.</Callout>
              </Section>
            </>
          )}
          <Section title="Температурные поправки (ПУЭ табл. 1.3.3, жила +65 °C)">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>t, °C</th>
                    {PUE_TEMP_TABLE.slice(0, 12).map((r) => (
                      <th key={r.t}>{r.t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>воздух</td>
                    {PUE_TEMP_TABLE.slice(0, 12).map((r) => (
                      <td key={r.t}>{r.air.toFixed(2)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>земля</td>
                    {PUE_TEMP_TABLE.slice(0, 12).map((r) => (
                      <td key={r.t}>{r.ground.toFixed(2)}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>
          {typeof params?.S === 'number' && (
            <div className="muted" style={{ padding: '0 14px 12px', fontSize: 12 }}>
              Табличный ток для {params.S} мм²: {(() => { const t = ampacityTable(Number(params.S), { standard, material, install, cores, U_V: U }); return t ? `${t.I} А (${t.ref})` : 'нет данных'; })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
