/**
 * Версаль → Трансформатор: выбор мощности 10(6)/0,4 кВ по нагрузке, проверка послеаварийного
 * режима, потери и КПД, годовые потери энергии.
 */
import { useMemo, useState } from 'react';
import { CATEGORY_LABELS, selectTransformer, transformerAnnualLosses, type ReliabilityCategory } from '../../engine/transformer';
import { TRANSFORMERS_10_04 } from '../../engine/cableTables';
import { calcShortCircuit } from '../../engine/shortCircuit';
import { fmt } from '../../engine/format';
import { KV, Notes, NumField, Section, Seg, SelectField, Verdict } from '../ui';

export function TransformerTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [P, setP] = useState<number | null>(typeof params?.P === 'number' ? params.P / 1000 : typeof params?.Sp === 'number' ? null : null);
  const [cos, setCos] = useState<number | null>(typeof params?.cos === 'number' ? params.cos : 0.9);
  const [Sp, setSp] = useState<number | null>(typeof params?.Sp === 'number' ? params.Sp : null);
  const [n, setN] = useState<1 | 2>(params?.n === 2 ? 2 : params?.n === 1 ? 1 : 2);
  const [betaOpt, setBetaOpt] = useState<number | null>(0.7);
  const [betaEm, setBetaEm] = useState<number | null>(1.4);
  const [category, setCategory] = useState<ReliabilityCategory>((params?.category as ReliabilityCategory) ?? 2);
  const [tau, setTau] = useState<number | null>(3000);

  const res = useMemo(() => {
    try {
      if (P === null && Sp === null) return null;
      return selectTransformer({ P_kW: P, cosPhi: cos ?? undefined, Sp_kVA: Sp, n, betaOpt: betaOpt ?? undefined, betaEmergency: betaEm ?? undefined, category });
    } catch {
      return null;
    }
  }, [P, cos, Sp, n, betaOpt, betaEm, category]);

  const annual = res ? transformerAnnualLosses(res.recommended, res.beta, 8760, tau ?? 3000) : null;
  const sc = res ? (() => { try { return calcShortCircuit({ U_V: 400, sourceType: 'transformer', transformer: { S_kVA: res.recommended, uk_pct: res.data?.uk_pct ?? 5.5, Pk_W: res.data ? res.data.Pkz_kW * 1000 : undefined } }); } catch { return null; } })() : null;

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Выбор трансформатора</h2>
        <span className="ref">НТП ПС-94 / СП 256 (β = 0,6–0,75; послеаварийно ≤ 1,4 — ГОСТ 14209)</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Нагрузка</div>
          <Section>
            <div className="fields">
              <NumField label="Расчётная Pр, кВт" value={P} onChange={setP} hint="или Sр ниже" />
              <NumField label="cos φ" value={cos} onChange={setCos} step={0.01} min={0.3} max={1} />
              <NumField label="Расчётная Sр, кВА" value={Sp} onChange={setSp} hint="имеет приоритет" />
              <Seg<1 | 2> label="Число трансформаторов" value={n} onChange={setN} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }]} />
              <NumField label="β опт." value={betaOpt} onChange={setBetaOpt} step={0.05} min={0.5} max={0.9} />
              <NumField label="β авар. (n=2)" value={betaEm} onChange={setBetaEm} step={0.05} min={1} max={1.6} />
              <SelectField label="Категория надёжности" value={String(category)} onChange={(v) => setCategory(Number(v) as ReliabilityCategory)} options={[1, 2, 3].map((c) => ({ value: String(c), label: `${c} — ${CATEGORY_LABELS[c as ReliabilityCategory]}`}))} />
              <NumField label="τ, ч/год" value={tau} onChange={setTau} step={500} hint="время макс. потерь" />
            </div>
          </Section>
          <Section title="Стандартный ряд 10/0,4 кВ (ТМ, ТМГ)">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>S, кВА</th>
                    <th>Pхх, кВт</th>
                    <th>Pкз, кВт</th>
                    <th>uк, %</th>
                    <th>Iхх, %</th>
                  </tr>
                </thead>
                <tbody>
                  {TRANSFORMERS_10_04.map((t) => (
                    <tr key={t.S_kVA} className={res?.recommended === t.S_kVA ? 'sel' : ''}>
                      <td>{t.S_kVA}</td>
                      <td>{t.Pxx_kW}</td>
                      <td>{t.Pkz_kW}</td>
                      <td>{t.uk_pct}</td>
                      <td>{t.Ixx_pct}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!res || !annual ? (
            <div className="section"><div className="empty">Задайте расчётную нагрузку (Pр и cos φ или Sр).</div></div>
          ) : (
            <>
              <Section>
                <div className="results">
                  <KV k="Расчётная Sр" v={fmt(res.Sp, { digits: 0 })} unit="кВА" />
                  <KV k="Требуется на каждый" v={fmt(res.S_required, { digits: 0 })} unit="кВА" small={`Sр/(n·β)`} />
                  <KV k="Рекомендуется" v={`${res.recommended} кВА`} hl small={n === 2 ? `2 × ${res.recommended}` : `1 × ${res.recommended}`} />
                  <KV k="Загрузка β (норм.)" v={fmt(res.beta * 100, { digits: 0 })} unit="%" tone={res.beta > 1 ? 'bad' : 'good'} />
                  {n === 2 && <KV k="Загрузка (авария)" v={fmt(res.betaEmergency * 100, { digits: 0 })} unit="%" tone={res.okEmergency ? 'good' : 'bad'} />}
                  <KV k="I ВН (10 кВ)" v={fmt(res.I_hv, { digits: 1 })} unit="А" />
                  <KV k="I НН (0,4 кВ)" v={fmt(res.I_lv, { digits: 0 })} unit="А" />
                  <KV k="Потери ΔP при β" v={fmt(res.losses.dP_kW, { digits: 2 })} unit="кВт" />
                  <KV k="Потери ΔQ" v={fmt(res.losses.dQ_kvar, { digits: 1 })} unit="кВАр" />
                  <KV k="КПД" v={fmt(res.losses.eta * 100, { digits: 2 })} unit="%" />
                  <KV k="Потери за год" v={fmt(annual.W_kWh, { digits: 0 })} unit="кВт·ч" />
                </div>
                {res.data && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                    Паспортные: Pхх {res.data.Pxx_kW} кВт · Pкз {res.data.Pkz_kW} кВт · uк {res.data.uk_pct} % · Iхх {res.data.Ixx_pct} %
                  </div>
                )}
                <Notes items={res.notes} />
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Verdict ok={res.beta <= 1}>β ≤ 1 — нормальный режим</Verdict>
                  {n === 2 && <Verdict ok={res.okEmergency}>βав ≤ {fmt((betaEm ?? 1.4) * 100, { digits: 0 })} %</Verdict>}
                  {n === 1 && category === 1 && <Verdict ok={false}>I категория — нужен 2-й источник</Verdict>}
                </div>
              </Section>
              {sc && (
                <Section title="Ток КЗ на шинах НН (система неограниченной мощности)">
                  <div className="results">
                    <KV k="I(3)к" v={fmt(sc.Ik3, { digits: 0 })} unit="А" small={`= ${fmt(sc.Ik3 / 1000, { digits: 2 })} кА`} />
                    <KV k="iуд" v={fmt(sc.iud, { digits: 0 })} unit="А" />
                    <KV k="Zт" v={fmt(sc.Zs * 1000, { digits: 1 })} unit="мОм" />
                  </div>
                </Section>
              )}
              <Section title="Кандидаты">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>S, кВА</th>
                        <th>β норм.</th>
                        {n === 2 && <th>β авар.</th>}
                        <th>Год</th>
                      </tr>
                    </thead>
                    <tbody>
                      {res.candidates.map((c) => (
                        <tr key={c.S} className={c.S === res.recommended ? 'sel' : !c.ok ? 'bad' : ''}>
                          <td>{c.S}</td>
                          <td>{fmt(c.beta * 100, { digits: 0 })} %</td>
                          {n === 2 && <td>{fmt(c.betaEm * 100, { digits: 0 })} %</td>}
                          <td>{fmt(transformerAnnualLosses(c.S, c.beta, 8760, tau ?? 3000).W_kWh, { digits: 0 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
