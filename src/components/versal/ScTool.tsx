/**
 * Версаль → Ток КЗ: I(3), I(2), iуд, Sк для ступени напряжения; термическая проверка проводника.
 */
import { useMemo, useState } from 'react';
import { calcShortCircuit, DEFAULT_X0, INSULATION_LABELS, THERMAL_K, thermalSection, thermalWithstand, type Insulation, type SourceType } from '../../engine/shortCircuit';
import { transformerData, VOLTAGE_LEVELS } from '../../engine/cableTables';
import { MATERIAL_NAMES, type Material } from '../../engine/electrical';
import { fmt } from '../../engine/format';
import { Callout, KV, Notes, NumField, Section, Seg, SelectField, Verdict } from '../ui';

export function ScTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [U, setU] = useState<number>(typeof params?.U === 'number' ? params.U : 400);
  const [source, setSource] = useState<SourceType>((params?.sourceType as SourceType) ?? 'transformer');
  const [S_kVA, setSkVA] = useState<number | null>(typeof params?.S_kVA === 'number' ? params.S_kVA : 630);
  const [uk, setUk] = useState<number | null>(typeof params?.uk_pct === 'number' ? params.uk_pct : null);
  const [Pk, setPk] = useState<number | null>(null);
  const [Sk, setSk] = useState<number | null>(typeof params?.Sk_MVA === 'number' ? params.Sk_MVA : null);
  const [IkSys, setIkSys] = useState<number | null>(typeof params?.Ik_A === 'number' ? params.Ik_A : null);
  const [Zs, setZs] = useState<number | null>(null);
  const [useLine, setUseLine] = useState<boolean>(typeof params?.L === 'number');
  const [L, setL] = useState<number | null>(typeof params?.L === 'number' ? params.L : null);
  const [S, setS] = useState<number | null>(typeof params?.S_mm2 === 'number' ? params.S_mm2 : null);
  const [mat, setMat] = useState<Material>(params?.material === 'al' ? 'al' : 'cu');
  const [x0key, setX0key] = useState<string>('cable04');
  const [nPar, setNPar] = useState<number | null>(1);
  const [Rtr, setRtr] = useState<number | null>(null);
  // термическая стойкость
  const [tk, setTk] = useState<number | null>(0.5);
  const [insulation, setInsulation] = useState<Insulation>('pvc');
  const [Scheck, setScheck] = useState<number | null>(null);

  const tdata = S_kVA !== null ? transformerData(S_kVA) : undefined;
  const ukEff = uk ?? tdata?.uk_pct ?? 4.5;
  const PkEff: number | undefined = Pk ?? (tdata ? tdata.Pkz_kW * 1000 : undefined);

  const res = useMemo(() => {
    try {
      return calcShortCircuit({
        U_V: U,
        sourceType: source,
        transformer: source === 'transformer' && S_kVA !== null ? { S_kVA, uk_pct: ukEff, Pk_W: PkEff || undefined } : undefined,
        system: source === 'system' ? { Sk_MVA: Sk ?? undefined, Ik_A: IkSys ?? undefined } : undefined,
        Zs_ohm: source === 'impedance' && Zs !== null ? Zs : undefined,
        line: useLine && L !== null && S !== null ? { L_m: L, S_mm2: S, material: mat, x0: DEFAULT_X0[x0key]?.x0 ?? 0.06, n: nPar ?? 1, R_transition: Rtr ?? undefined } : null,
      });
    } catch {
      return null;
    }
  }, [U, source, S_kVA, ukEff, PkEff, Sk, IkSys, Zs, useLine, L, S, mat, x0key, nPar, Rtr]);

  const therm = useMemo(() => {
    if (!res || tk === null || !(tk > 0)) return null;
    const Sreq = thermalSection(res.Ik3, mat, tk, insulation);
    const Iw = Scheck !== null ? thermalWithstand(Scheck, mat, tk, insulation) : null;
    return { Sreq, Iw };
  }, [res, tk, mat, insulation, Scheck]);

  const x0Options = Object.entries(DEFAULT_X0).map(([k, v]) => ({ value: k, label: `${v.label} — ${v.x0} Ом/км` }));

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Ток короткого замыкания</h2>
        <span className="ref">ГОСТ 28249-93 (≤1 кВ) · РД 153-34.0-20.527-98 (&gt;1 кВ) · термическая стойкость: ГОСТ Р 50571.5.52</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Схема замещения</div>
          <Section>
            <div className="fields">
              <SelectField label="Ступень напряжения (среднее)" value={String(U)} onChange={(v) => setU(Number(v))} options={VOLTAGE_LEVELS.map((l) => ({ value: String(l.U), label: l.label }))} />
              <SelectField label="Источник" value={source} onChange={setSource} options={[{ value: 'transformer', label: 'Трансформатор' }, { value: 'system', label: 'Система (Sк или Iк)' }, { value: 'impedance', label: 'Заданное Z источника' }, { value: 'none', label: 'Не учитывать' }]} />
              {source === 'transformer' && (
                <>
                  <NumField label={<>S ном, кВА <b>*</b></>} value={S_kVA} onChange={setSkVA} step={10} />
                  <NumField label="uк, %" value={uk} onChange={setUk} step={0.1} hint={tdata ? `паспорт: ${tdata.uk_pct} %, Pк = ${tdata.Pkz_kW} кВт` : 'типовые 4,5 % (≤250 кВА), 5,5 % (630–1250), 6 % (1600+)'} />
                  <NumField label="Pк (потери КЗ), Вт" value={Pk} onChange={setPk} step={100} />
                </>
              )}
              {source === 'system' && (
                <>
                  <NumField label="Sк системы, МВА" value={Sk} onChange={setSk} step={10} />
                  <NumField label="или Iк системы, А" value={IkSys} onChange={setIkSys} step={100} />
                </>
              )}
              {source === 'impedance' && <NumField label="Z источника, Ом" value={Zs} onChange={setZs} step={0.001} />}
            </div>
          </Section>
          <Section title="Линия до точки КЗ">
            <Seg<'yes' | 'no'> label="Учитывать линию" value={useLine ? 'yes' : 'no'} onChange={(v) => setUseLine(v === 'yes')} options={[{ value: 'no', label: 'Нет' }, { value: 'yes', label: 'Да' }]} />
            {useLine && (
              <div className="fields" style={{ marginTop: 10 }}>
                <NumField label={<>Длина L <b>*</b></>} value={L} onChange={setL} unit="м" />
                <NumField label={<>Сечение S <b>*</b></>} value={S} onChange={setS} unit="мм²" />
                <Seg<Material> label="Жила" value={mat} onChange={setMat} options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]} />
                <SelectField label="Тип линии (x₀)" value={x0key} onChange={setX0key} options={x0Options} />
                <NumField label="Параллельных" value={nPar} onChange={setNPar} step={1} min={1} />
                <NumField label="R переходное, Ом" value={Rtr} onChange={setRtr} step={0.001} hint="контакты, дуга" />
              </div>
            )}
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!res ? (
            <div className="section"><div className="empty">Задайте источник (например, трансформатор 630 кВА) — ток КЗ появится здесь.</div></div>
          ) : (
            <>
              <Section>
                <div className="results">
                  <KV k="I(3)к — трёхфазный" v={fmt(res.Ik3, { digits: 0 })} unit="А" hl small={res.Ik3 >= 1000 ? `= ${fmt(res.Ik3 / 1000)} кА` : undefined} />
                  <KV k="I(2)к — двухфазный" v={fmt(res.Ik2, { digits: 0 })} unit="А" />
                  <KV k="iуд — ударный" v={fmt(res.iud, { digits: 0 })} unit="А" small={`Kуд = ${fmt(res.Kud)}`} />
                  <KV k="Sк в точке" v={fmt(res.Sk_MVA, { digits: res.Sk_MVA > 100 ? 0 : 2 })} unit="МВА" />
                  <KV k="ZΣ цепи" v={fmt(res.Z_total * 1000, { digits: 2 })} unit="мОм" small={`R ${fmt(res.R_total * 1000)} / X ${fmt(res.X_total * 1000)} мОм`} />
                  <KV k="Z источника" v={fmt(res.Zs * 1000, { digits: 2 })} unit="мОм" />
                  {res.Rl > 0 && <KV k="Линия R / X" v={`${fmt(res.Rl * 1000)} / ${fmt(res.Xl * 1000)}`} unit="мОм" />}
                  <KV k="X/R" v={fmt(res.xr, { digits: 1 })} />
                </div>
                <Notes items={res.notes} />
              </Section>
              <Section title="Термическая проверка проводника">
                <div className="fields">
                  <NumField label="Время отключения tк, с" value={tk} onChange={setTk} step={0.1} hint="0,01 — отсечка; 0,5 — МТЗ" />
                  <SelectField label="Изоляция" value={insulation} onChange={setInsulation} options={[{ value: 'pvc', label: INSULATION_LABELS.pvc }, { value: 'xlpe', label: INSULATION_LABELS.xlpe }]} hint={`k = ${THERMAL_K[mat][insulation]} А·с^½/мм² (${MATERIAL_NAMES[mat]})`} />
                  <NumField label="Проверяемое S, мм²" value={Scheck} onChange={setScheck} hint="пусто — по линии выше" />
                </div>
                {therm && (
                  <div className="results" style={{ marginTop: 10 }}>
                    <KV k="Мин. сечение S ≥ Iк·√t/k" v={fmt(therm.Sreq, { digits: 2 })} unit="мм²" />
                    {(() => {
                      const s = Scheck ?? (useLine ? S : null);
                      if (s === null) return null;
                      const Iw = therm.Iw ?? thermalWithstand(s, mat, tk ?? 0, insulation);
                      const ok = Iw >= res.Ik3;
                      return (
                        <>
                          <KV k={`Ток термической стойкости ${s} мм² за ${tk} с`} v={fmt(Iw, { digits: 0 })} unit="А" tone={ok ? 'good' : 'bad'} />
                          <div style={{ display: 'flex', alignItems: 'center' }}>
                            <Verdict ok={ok}>{ok ? 'Выдерживает' : 'Не выдерживает'}</Verdict>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
                <Callout>
                  Для <b>ПВХ</b> (жила 70 → 160 °C): Cu k = 115, Al k = 76. Для <b>СПЭ</b> (90 → 250 °C): Cu 143, Al 94 (кабельная линия, начальная t° 70/90 °C). Отдельно проложенный защитный проводник — другие k (см. справочник).
                </Callout>
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
