/**
 * Версаль → Мощность и ток: расчёт цепей переменного (1/3 фазы) и постоянного тока,
 * подбор автомата и ориентир по сечению.
 */
import { useMemo, useState } from 'react';
import { solveAc, solveDc, nextStandardRating, type Phase } from '../../engine/electrical';
import { selectCable } from '../../engine/cable';
import { fmt, fmtU } from '../../engine/format';
import { Callout, Empty, Formula, KV, Notes, NumField, Section, Seg, Verdict, n } from '../ui';

type Mode = 'ac' | 'dc';

export function PowerTool({ params }: { params?: Record<string, number | string | boolean> }) {
  const [mode, setMode] = useState<Mode>(params?.tool === 'ohm' ? 'dc' : 'ac');
  const [phase, setPhase] = useState<Phase>(params?.phase === 1 ? 1 : 3);
  const [U, setU] = useState<number | null>(typeof params?.U === 'number' ? params.U : phase === 1 ? 230 : 400);
  const [I, setI] = useState<number | null>(typeof params?.I === 'number' ? params.I : null);
  const [P, setP] = useState<number | null>(typeof params?.P === 'number' ? (params.P as number) / 1000 : null);
  const [S, setS] = useState<number | null>(null);
  const [cos, setCos] = useState<number | null>(typeof params?.cos === 'number' ? params.cos : 0.9);
  // DC
  const [dU, setDU] = useState<number | null>(() => (typeof params?.U === 'number' && params.tool === 'dc' ? params.U : 12));
  const [dI, setDI] = useState<number | null>(() => (typeof params?.I === 'number' && params.tool === 'dc' ? params.I : null));
  const [dR, setDR] = useState<number | null>(() => (typeof params?.R === 'number' && params.tool === 'dc' ? params.R : null));
  const [dP, setDP] = useState<number | null>(() => (typeof params?.P === 'number' && params.tool === 'dc' ? params.P : null));

  const ac = useMemo(() => {
    if (mode !== 'ac') return null;
    const given = [U, I, P, S].filter((v) => v !== null && Number.isFinite(v)).length;
    if (given < 2) return null;
    return solveAc({ phase, U, I, cosPhi: cos ?? undefined, P: P !== null ? P * 1000 : null, S: S !== null ? S * 1000 : null });
  }, [mode, phase, U, I, P, S, cos]);

  const dc = useMemo(() => (mode === 'dc' ? solveDc({ U: dU, I: dI, R: dR, P: dP }) : null), [mode, dU, dI, dR, dP]);

  const current = ac ? ac.I : dc ? dc.I : null;
  const breaker = current !== null && Number.isFinite(current) && current > 0 ? nextStandardRating(current) : null;
  const cable = current !== null && breaker && current > 0 && current < 2000 ? selectCable({ Ir: current, material: 'cu', install: 'air', cores: mode === 'ac' && phase === 3 ? 3 : 2, standard: 'pue', Iz: breaker, device: 'breakerFixed', overload: 'normal' }) : null;

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Мощность, ток, закон Ома</h2>
        <span className="ref">расчёт цепей ~ и = тока</span>
      </div>
      <div className="tool-grid">
        <div className="panel">
          <div className="panel-title">Исходные данные</div>
          <Section>
            <Seg<Mode>
              value={mode}
              onChange={setMode}
              options={[
                { value: 'ac', label: 'Переменный ток' },
                { value: 'dc', label: 'Постоянный ток' },
              ]}
            />
          </Section>
          {mode === 'ac' ? (
            <>
              <Section title="Сеть">
                <div className="fields">
                  <Seg<Phase>
                    label="Число фаз"
                    value={phase}
                    onChange={(p) => {
                      setPhase(p);
                      setU(p === 1 ? 230 : 400);
                    }}
                    options={[
                      { value: 1, label: '1 фаза' },
                      { value: 3, label: '3 фазы' },
                    ]}
                  />
                  <NumField label={<>Напряжение U <b>*</b></>} value={U} onChange={setU} unit="В" />
                  <NumField label="cos φ" value={cos} onChange={setCos} step={0.01} min={0.1} max={1} />
                </div>
                <div className="fields" style={{ marginTop: 10 }}>
                  <NumField label="Ток I" value={I} onChange={setI} unit="А" />
                  <NumField label="Активная P" value={P} onChange={setP} unit="кВт" />
                  <NumField label="Полная S" value={S} onChange={setS} unit="кВА" />
                </div>
                <Callout>Достаточно двух величин из I, P, S (и напряжения U). cos φ по умолчанию 0,9.</Callout>
              </Section>
            </>
          ) : (
            <Section title="Цепь постоянного тока">
              <div className="fields">
                <NumField label="Напряжение U" value={dU} onChange={setDU} unit="В" />
                <NumField label="Ток I" value={dI} onChange={setDI} unit="А" />
                <NumField label="Сопротивление R" value={dR} onChange={setDR} unit="Ом" />
                <NumField label="Мощность P" value={dP} onChange={setDP} unit="Вт" />
              </div>
              <Callout>Достаточно двух величин: U = I·R, P = U·I.</Callout>
            </Section>
          )}
        </div>

        <div className="panel">
          <div className="panel-title">Результат</div>
          {mode === 'ac' && ac ? (
            <>
              <Section>
                <div className="results">
                  <KV k={`Ток ${phase === 3 ? 'линейный' : ''} I`} v={fmt(ac.I)} unit="А" hl />
                  <KV k="Активная P" v={fmt(ac.P / 1000)} unit="кВт" />
                  <KV k="Полная S" v={fmt(ac.S / 1000)} unit="кВА" />
                  <KV k="Реактивная Q" v={fmt(ac.Q / 1000)} unit="кВАр" />
                  <KV k="cos φ" v={fmt(ac.cosPhi)} />
                  <KV k="sin φ" v={fmt(Math.sqrt(Math.max(0, 1 - ac.cosPhi ** 2)))} />
                  <KV k="Напряжение U" v={fmt(ac.U)} unit="В" />
                </div>
                <Formula>
                  {phase === 3 ? 'S = √3·U·I;  P = S·cos φ;  Q = S·sin φ' : 'S = U·I;  P = S·cos φ;  Q = S·sin φ'}
                </Formula>
              </Section>
              {breaker && (
                <Section title="Коммутационный аппарат и кабель (ориентир)">
                  <div className="results">
                    <KV k="Автомат" v={`${breaker} А`} small="Iном ≥ Iр (ПУЭ 3.1.9)" />
                    {cable?.section && <KV k="Кабель Cu, воздух" v={`${cable.section} мм²`} small={cable.checks.find((c) => c.section === cable.section)?.ref} />}
                  </div>
                  <Notes items={cable?.notes ?? []} />
                  <Callout>Окончательный выбор сечения — во вкладке «Кабель» (условия прокладки, температура, группа).</Callout>
                </Section>
              )}
            </>
          ) : mode === 'dc' && dc ? (
            <Section>
              <div className="results">
                <KV k="Напряжение U" v={fmtU(dc.U, 'В')} />
                <KV k="Ток I" v={fmtU(dc.I, 'А')} hl />
                <KV k="Сопротивление R" v={Number.isFinite(dc.R) ? fmtU(dc.R, 'Ом') : '∞'} />
                <KV k="Мощность P" v={fmtU(dc.P, 'Вт')} />
              </div>
              <Formula>
                <b>U = I·R</b>, &nbsp; P = U·I = I²R = U²/R
              </Formula>
              {breaker && (
                <div className="results" style={{ marginTop: 10 }}>
                  <KV k="Автомат (по току)" v={`${breaker} А`} />
                  {cable?.section && <KV k="Кабель Cu, воздух" v={`${cable.section} мм²`} />}
                </div>
              )}
            </Section>
          ) : (
            <Empty>Введите минимум две величины — Версаль рассчитает остальные.</Empty>
          )}
          {mode === 'ac' && ac && (
            <div style={{ marginTop: 12 }}>
              <Verdict ok={ac.cosPhi >= 0.9} warn={ac.cosPhi >= 0.8 && ac.cosPhi < 0.9}>
                {ac.cosPhi >= 0.93 ? 'cos φ в норме' : ac.cosPhi >= 0.85 ? 'cos φ ниже рекомендованного 0,93 — возможна компенсация' : 'cos φ низкий → требуется КУ (вкладка «Компенсация»)'}
              </Verdict>
            </div>
          )}
        </div>
      </div>
      <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
        Проверка: {n(current, 1)} А → {breaker ? `автомат ${breaker} А` : '—'}
      </div>
    </div>
  );
}
