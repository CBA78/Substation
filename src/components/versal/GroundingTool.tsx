/**
 * Версаль → Заземляющее устройство: вертикальные электроды + полоса, подбор числа электродов, нормы.
 */
import { useMemo, useState } from 'react';
import { calcGrounding, GROUNDING_NORMS, rodResistance } from '../../engine/grounding';
import { fmt } from '../../engine/format';
import { Callout, KV, NumField, Section, SelectField, Verdict } from '../ui';

const SOILS = [
  { label: 'Песок (влажный)', rho: 300 },
  { label: 'Песок (сухой)', rho: 700 },
  { label: 'Супесь', rho: 150 },
  { label: 'Суглинок', rho: 80 },
  { label: 'Глина', rho: 50 },
  { label: 'Садовая земля / чернозём', rho: 40 },
  { label: 'Торф', rho: 25 },
  { label: 'Скальный грунт', rho: 2000 },
];

export function GroundingTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [rho, setRho] = useState<number | null>(typeof params?.rho === 'number' ? params.rho : 100);
  const [target, setTarget] = useState<number | null>(typeof params?.targetR === 'number' ? params.targetR : 4);
  const [rodL, setRodL] = useState<number | null>(typeof params?.rodLength === 'number' ? params.rodLength : 2.5);
  const [rodD, setRodD] = useState<number | null>(0.016);
  const [depth, setDepth] = useState<number | null>(0.7);
  const [spacing, setSpacing] = useState<number | null>(5);
  const [stripL, setStripL] = useState<number | null>(0);
  const [stripW, setStripW] = useState<number | null>(0.04);
  const [stripDepth, setStripDepth] = useState<number | null>(0.7);
  const [maxRods, setMaxRods] = useState<number | null>(40);

  const res = useMemo(() => {
    try {
      if (rho === null || target === null || rodL === null || rodD === null || depth === null || spacing === null) return null;
      return calcGrounding({ rho, targetR: target, rodLength_m: rodL, rodDiameter_m: rodD, rodDepth_m: depth, spacing_m: spacing, stripLength_m: stripL ?? 0, stripWidth_m: stripW ?? 0.04, stripDepth_m: stripDepth ?? 0.7, maxRods: maxRods ?? 40 });
    } catch {
      return null;
    }
  }, [rho, target, rodL, rodD, depth, spacing, stripL, stripW, stripDepth, maxRods]);

  const R1 = rho !== null && rodL !== null && rodD !== null && depth !== null ? rodResistance(rho, rodL, rodD, depth) : null;
  const scale = rho !== null && rho > 100 ? Math.min(10, rho / 100) : 1;

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Заземляющее устройство</h2>
        <span className="ref">ПУЭ 1.7.101 / 1.7.103 / 1.7.96 · формулы вертикального электрода и полосы</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Грунт и норма</div>
          <Section>
            <div className="fields">
              <NumField label={<>ρ грунта <b>*</b></>} value={rho} onChange={setRho} unit="Ом·м" hint="расчётное (с учётом сезонности)" />
              <SelectField label="Типовой грунт" value="" onChange={(v) => { const s = SOILS.find((x) => x.label === v); if (s) setRho(s.rho); }} options={[{ value: '', label: '— выбрать —' }, ...SOILS.map((s) => ({ value: s.label, label: `${s.label} (${s.rho})` }))]} />
              <NumField label={<>R норма <b>*</b></>} value={target} onChange={setTarget} unit="Ом" step={0.5} />
              <SelectField label="Норма по ПУЭ" value="" onChange={(v) => { const s = GROUNDING_NORMS.find((x) => x.label === v); if (s) setTarget(s.R * scale); }} options={[{ value: '', label: '— выбрать —' }, ...GROUNDING_NORMS.map((s) => ({ value: s.label, label: `${s.label} — ${s.R} Ом` }))]} />
            </div>
            {scale > 1 && <Callout>ρ &gt; 100 Ом·м: по ПУЭ 1.7.101/1.7.103 норму можно увеличить в 0,01·ρ = {fmt(scale, { digits: 2 })}× (не более 10×) → {fmt(target! / scale, { digits: 1 })} Ом без учёта, {fmt(target, { digits: 1 })} Ом с учётом.</Callout>}
          </Section>
          <Section title="Вертикальные электроды">
            <div className="fields">
              <NumField label="Длина L" value={rodL} onChange={setRodL} unit="м" />
              <NumField label="Диаметр d" value={rodD} onChange={setRodD} unit="м" hint="16 мм — круглая сталь; уголок — эквивалент" />
              <NumField label="Заглубление верха" value={depth} onChange={setDepth} unit="м" />
              <NumField label="Шаг между электродами a" value={spacing} onChange={setSpacing} unit="м" hint="обычно a ≥ L" />
              <NumField label="Макс. электродов" value={maxRods} onChange={setMaxRods} step={5} min={1} />
            </div>
            {R1 !== null && <div className="formula">R₁ = ρ/(2πL)·[ln(2L/d) + ½·ln((4L+2t)/(4L−t))] = <b>{fmt(R1, { digits: 1 })} Ом</b></div>}
          </Section>
          <Section title="Горизонтальная полоса">
            <div className="fields">
              <NumField label="Длина (доп.)" value={stripL} onChange={setStripL} unit="м" hint="0 — только между электродами" />
              <NumField label="Ширина / диаметр" value={stripW} onChange={setStripW} unit="м" />
              <NumField label="Глубина заложения" value={stripDepth} onChange={setStripDepth} unit="м" />
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!res ? (
            <div className="section"><div className="empty">Задайте ρ, норму и параметры электрода.</div></div>
          ) : (
            <Section>
              <div className="results">
                <KV k="Один электрод R₁" v={fmt(res.R_rod, { digits: 1 })} unit="Ом" />
                <KV k="Нужно электродов" v={String(res.n)} hl small={res.n >= (maxRods ?? 40) ? `лимит ${maxRods} — увеличьте лимит или снизьте норму` : `η использования = ${fmt(res.eta, { digits: 2 })}`} />
                <KV k="Параллельно R" v={fmt(res.R_rods, { digits: 2 })} unit="Ом" />
                <KV k="Полоса (L, R)" v={`${fmt(res.L_strip_used, { digits: 1 })} м, ${Number.isFinite(res.R_strip) ? fmt(res.R_strip, { digits: 1 }) : '∞'}`} unit="Ом" />
                <KV k="R ЗУ общее" v={fmt(res.R_total, { digits: 2 })} unit="Ом" tone={res.ok ? 'good' : 'bad'} />
                <KV k="Норма" v={fmt(target ?? 0, { digits: 1 })} unit="Ом" />
              </div>
              <div style={{ marginTop: 10 }}>
                <Verdict ok={res.ok}>{res.ok ? `Норма выполнена (${res.n} электрод.)` : 'Норма не достигнута — увеличьте число/длину электродов или снизьте ρ'}</Verdict>
              </div>
              <Section title="Таблица подбора">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>n</th>
                        <th>η</th>
                        <th>R верт., Ом</th>
                        <th>R с полосой, Ом</th>
                      </tr>
                    </thead>
                    <tbody>
                      {res.table.map((r) => (
                        <tr key={r.n} className={r.n === res.n ? 'sel' : ''}>
                          <td>{r.n}</td>
                          <td>{fmt(r.eta, { digits: 2 })}</td>
                          <td>{fmt(r.R, { digits: 2 })}</td>
                          <td>{fmt(r.R_withStrip, { digits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            </Section>
          )}
          <Section title="Нормы (ПУЭ гл. 1.7)">
            <div className="ref-list">
              {GROUNDING_NORMS.map((g) => (
                <div key={g.label} className="ref-item">
                  <b>{g.R} Ом</b> — {g.label}
                  <span className="src">{g.ref}</span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
