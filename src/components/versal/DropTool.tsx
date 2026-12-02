/**
 * Версаль → Потери напряжения: ΔU, ΔU %, потери мощности, годовые потери; подбор сечения по ΔU.
 */
import { useMemo, useState } from 'react';
import { calcVoltageDrop, sectionByVoltageDrop } from '../../engine/voltageDrop';
import { MATERIAL_NAMES, type Material } from '../../engine/electrical';
import { fmt } from '../../engine/format';
import { Callout, KV, Notes, NumField, Section, Seg, Verdict } from '../ui';

export function DropTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [phase, setPhase] = useState<1 | 3>(params?.phase === 1 ? 1 : 3);
  const [U, setU] = useState<number | null>(typeof params?.U === 'number' ? params.U : phase === 1 ? 230 : 400);
  const [mode, setMode] = useState<'current' | 'power'>('current');
  const [I, setI] = useState<number | null>(typeof params?.I === 'number' ? params.I : null);
  const [P, setP] = useState<number | null>(null);
  const [cos, setCos] = useState<number | null>(typeof params?.cos === 'number' ? params.cos : 0.9);
  const [L, setL] = useState<number | null>(typeof params?.L === 'number' ? params.L : null);
  const [S, setS] = useState<number | null>(typeof params?.S === 'number' ? params.S : null);
  const [material, setMaterial] = useState<Material>(params?.material === 'al' ? 'al' : 'cu');
  const [lineType, setLineType] = useState<'cable' | 'overhead'>(params?.lineType === 'overhead' ? 'overhead' : 'cable');
  const [dUmax, setDUmax] = useState<number | null>(5);

  const res = useMemo(() => {
    if (U === null || L === null || S === null) return null;
    const cur = mode === 'current' ? I : null;
    const p = mode === 'power' ? P : null;
    if (cur === null && p === null) return null;
    return calcVoltageDrop({ phase, U, I: cur, P: p !== null ? p * 1000 : null, cosPhi: cos ?? undefined, L_m: L, S_mm2: S, material, lineType });
  }, [phase, U, I, P, cos, L, S, material, lineType, mode]);

  const Smin = useMemo(() => {
    if (U === null || L === null) return null;
    const cur = mode === 'current' ? I : null;
    const p = mode === 'power' ? P : null;
    if (cur === null && p === null) return null;
    const s = sectionByVoltageDrop({ phase, U, I: cur, P: p !== null ? p * 1000 : null, cosPhi: cos ?? undefined, L_m: L, material, lineType }, dUmax ?? 5);
    return Number.isFinite(s) && s > 0 ? s : null;
  }, [phase, U, I, P, cos, L, material, lineType, mode, dUmax]);

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Потери напряжения в линии</h2>
        <span className="ref">ГОСТ 32144-2013: ±10 % у приёмника · ПУЭ: ≤5 % в нормальном режиме</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Линия и нагрузка</div>
          <Section>
            <div className="fields">
              <Seg<1 | 3> label="Фазы" value={phase} onChange={(p) => { setPhase(p); setU(p === 1 ? 230 : 400); }} options={[{ value: 1, label: '1' }, { value: 3, label: '3' }]} />
              <NumField label={<>U ном., В <b>*</b></>} value={U} onChange={setU} unit="В" />
              <NumField label={<>Длина L <b>*</b></>} value={L} onChange={setL} unit="м" />
              <NumField label={<>Сечение S <b>*</b></>} value={S} onChange={setS} unit="мм²" />
              <Seg<Material> label="Жила" value={material} onChange={setMaterial} options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]} />
              <Seg<'cable' | 'overhead'> label="Линия" value={lineType} onChange={setLineType} options={[{ value: 'cable', label: 'Кабель' }, { value: 'overhead', label: 'ВЛ / СИП' }]} />
            </div>
          </Section>
          <Section title="Нагрузка">
            <Seg<'current' | 'power'> value={mode} onChange={setMode} options={[{ value: 'current', label: 'По току' }, { value: 'power', label: 'По мощности' }]} />
            <div className="fields" style={{ marginTop: 10 }}>
              {mode === 'current' ? <NumField label={<>Ток I <b>*</b></>} value={I} onChange={setI} unit="А" /> : <NumField label={<>P <b>*</b></>} value={P} onChange={setP} unit="кВт" />}
              <NumField label="cos φ" value={cos} onChange={setCos} step={0.01} min={0.1} max={1} />
              <NumField label="ΔU макс, %" value={dUmax} onChange={setDUmax} step={1} hint="для подбора сечения" />
            </div>
          </Section>
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {!res ? (
            <div className="section"><div className="empty">Заполните U, L, S и нагрузку (ток или мощность).</div></div>
          ) : (
            <Section>
              <div className="results">
                <KV k="Потеря ΔU" v={fmt(res.dU_V)} unit="В" />
                <KV k="Потеря ΔU" v={fmt(res.dU_pct)} unit="%" hl tone={res.ok5 ? 'good' : res.ok10 ? undefined : 'bad'} />
                <KV k="Ток I" v={fmt(res.I)} unit="А" />
                <KV k="cos φ" v={fmt(res.cosPhi)} />
                <KV k="r₀ / x₀" v={`${fmt(res.r0 * 1000, { digits: 2 })} / ${fmt(res.x0 * 1000, { digits: 1 })}`} unit="мОм/м" />
                <KV k="R / X линии" v={`${fmt(res.R * 1000, { digits: 1 })} / ${fmt(res.X * 1000, { digits: 1 })}`} unit="мОм" />
                <KV k="Потери ΔP" v={fmt(res.dP_W)} unit="Вт" small={`${fmt(res.dP_pct)} % мощности`} />
                <KV k="Потери ΔQ" v={fmt(res.dQ_var)} unit="вар" />
                {res.annualLoss_kWh !== null && <KV k="Потери за год" v={fmt(res.annualLoss_kWh, { digits: 0 })} unit="кВт·ч" />}
              </div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Verdict ok={res.ok5}>≤ 5 % (ПУЭ, норм. режим)</Verdict>
                <Verdict ok={res.ok10} warn={!res.ok10}>±10 % (ГОСТ 32144)</Verdict>
              </div>
              <Notes
                items={[
                  `${MATERIAL_NAMES[material]}, ${lineType === 'cable' ? 'кабель' : 'ВЛ'}: ρ = ${material === 'cu' ? '0,018' : '0,028'} Ом·мм²/м.`,
                  phase === 3 ? 'ΔU = √3·I·L·(r₀·cos φ + x₀·sin φ)' : 'ΔU = 2·I·L·(r₀·cos φ + x₀·sin φ)',
                ]}
              />
              {Smin !== null && (
                <div style={{ marginTop: 12 }}>
                  <KV k={`Сечение по ΔU ≤ ${dUmax ?? 5} %`} v={fmt(Smin)} unit="мм²" small={`→ ближайшее стандартное ${nextStd(Smin)} мм²`} />
                </div>
              )}
              <Callout>Для 1-фазной линии учтены оба проводника (L и N). Для 3-фазной — один фазный проводник; нулевой не нагружен.</Callout>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

const STD = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
function nextStd(s: number): number {
  return STD.find((x) => x >= s) ?? STD[STD.length - 1];
}
