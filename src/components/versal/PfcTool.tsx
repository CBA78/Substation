/**
 * Версаль → Компенсация реактивной мощности: Qку, cos φ после компенсации, ступени, токи.
 */
import { useMemo, useState } from 'react';
import { calcPowerFactorCorrection, PFC_STEPS } from '../../engine/powerFactor';
import { fmt } from '../../engine/format';
import { Callout, Formula, KV, Notes, NumField, Section, Seg, Verdict } from '../ui';

export function PfcTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [P, setP] = useState<number | null>(typeof params?.P === 'number' ? params.P : null);
  const [cos1, setCos1] = useState<number | null>(typeof params?.cos1 === 'number' ? params.cos1 : typeof params?.cos === 'number' ? params.cos : 0.75);
  const [cos2, setCos2] = useState<number | null>(typeof params?.cos2 === 'number' ? params.cos2 : 0.95);
  const [U, setU] = useState<number | null>(400);
  const [phase, setPhase] = useState<1 | 3>(3);
  const [Qinst, setQinst] = useState<number | null>(null);

  const res = useMemo(() => {
    try {
      if (P === null || P <= 0) return null;
      return calcPowerFactorCorrection({ P_kW: P, cosPhi1: cos1 ?? 0.75, cosPhi2: cos2 ?? 0.95, U_V: U ?? 400, phase, Qc_installed_kvar: Qinst });
    } catch {
      return null;
    }
  }, [P, cos1, cos2, U, phase, Qinst]);

  const capU = U !== null && U > 1000 ? U / Math.sqrt(3) : U;
  const nCaps = res ? Math.ceil(res.Qc_installed / 12.5) : null;

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Компенсация реактивной мощности</h2>
        <span className="ref">ПУЭ 1.2.16 (сети &gt;1 кВ) · СП 256 п. 10.7 (до 1 кВ: cos φ ≥ 0,93–0,95)</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Нагрузка</div>
          <Section>
            <div className="fields">
              <NumField label={<>Активная P <b>*</b></>} value={P} onChange={setP} unit="кВт" />
              <NumField label={<>cos φ текущий <b>*</b></>} value={cos1} onChange={setCos1} step={0.01} min={0.2} max={1} />
              <NumField label="cos φ целевой" value={cos2} onChange={setCos2} step={0.01} min={0.5} max={0.99} />
              <NumField label="Напряжение U" value={U} onChange={setU} unit="В" />
              <Seg<1 | 3> label="Фазы" value={phase} onChange={setPhase} options={[{ value: 1, label: '1' }, { value: 3, label: '3' }]} />
              <NumField label="Установленная Qку, кВАр" value={Qinst} onChange={setQinst} hint="пусто — подобрать" />
            </div>
            <Formula>
              Qку = P·(tg φ₁ − tg φ₂); &nbsp; tg φ = √(1/cos²φ − 1)
            </Formula>
          </Section>
          <Section title="Стандартные ступени КУ 0,4 кВ, кВАр">
            <div className="ref-list">
              <div className="ref-item">{PFC_STEPS.join(' · ')} <span className="src">регулируемые установки; ступень 5–12,5 кВАр (по 12,5 — 400 В, 25 кВАр — 3×400 В конденсаторы)</span></div>
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!res ? (
            <div className="section"><div className="empty">Задайте P и текущий cos φ.</div></div>
          ) : (
            <Section>
              <div className="results">
                <KV k="Qку требуемая" v={fmt(res.Qc_kvar, { digits: 1 })} unit="кВАр" hl />
                <KV k="Qку принятая" v={fmt(res.Qc_installed, { digits: 1 })} unit="кВАр" />
                <KV k="cos φ после" v={fmt(res.cosPhiActual, { digits: 3 })} tone={res.cosPhiActual >= 0.93 ? 'good' : 'bad'} />
                <KV k="tg φ₁ / tg φ₂" v={`${fmt(res.tanPhi1, { digits: 2 })} / ${fmt(res.tanPhi2, { digits: 2 })}`} />
                <KV k="S до / после" v={`${fmt(res.S1_kVA, { digits: 0 })} / ${fmt(res.S2_kVA, { digits: 0 })}`} unit="кВА" />
                <KV k="Q до / после" v={`${fmt(res.Q1_kvar, { digits: 0 })} / ${fmt(res.Q2_kvar, { digits: 0 })}`} unit="кВАр" />
                <KV k="I до / после" v={`${fmt(res.I1, { digits: 0 })} / ${fmt(res.I2, { digits: 0 })}`} unit="А" />
                <KV k="Освобождается" v={fmt(res.freed_kVA, { digits: 0 })} unit="кВА" small="мощности трансформатора" />
                {res.steps.length > 0 && <KV k="Ступени" v={res.steps.join(' + ')} unit="кВАр" />}
                {nCaps !== null && capU !== null && <KV k="Конденсаторов 12,5 кВАр" v={String(nCaps)} small={`${capU} В`} />}
              </div>
              <Notes items={res.notes} />
              <div style={{ marginTop: 10 }}>
                <Verdict ok={res.cosPhiActual >= 0.93} warn={res.cosPhiActual >= 0.9 && res.cosPhiActual < 0.93}>
                  {res.cosPhiActual >= 0.95 ? 'cos φ ≥ 0,95 — оптимально' : res.cosPhiActual >= 0.93 ? 'cos φ ≥ 0,93 — норма' : res.cosPhiActual < cos1! ? 'Перекомпенсация — уменьшите Qку' : 'Цель не достигнута — увеличьте Qку'}
                </Verdict>
              </div>
              <Callout>
                При наличии ЧРП/выпрямителей конденсаторы ставят с реакторами (7 % — резонансная частота ≈ 189 Гц, ниже 5-й гармоники 250 Гц) — защита КУ от гармоник. Не допускайте резонанса сети с КУ.
              </Callout>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
