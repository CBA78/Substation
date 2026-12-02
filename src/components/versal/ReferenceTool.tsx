/**
 * Версаль → Справочник: таблицы ПУЭ/ГОСТ из движка и поиск по базе знаний Джарвиса.
 */
import { useMemo, useState } from 'react';
import {
  ECONOMIC_DENSITY,
  ECONOMIC_DENSITY_GROUPS,
  OVERLOAD_PROTECTION_LABELS,
  PROTECTION_DEVICES,
  PUE_BOX_GROUP,
  PUE_GROUND_GROUP,
  PUE_SOIL_TABLE,
  PUE_TEMP_TABLE,
  protectionFactor,
  type Material,
  type OverloadProtection,
} from '../../engine/cableTables';
import { BREAKER_CURVES, MATERIAL_NAMES, STANDARD_BREAKER_RATINGS } from '../../engine/electrical';
import { GROUNDING_NORMS } from '../../engine/grounding';
import { INSULATION_LABELS, THERMAL_K } from '../../engine/shortCircuit';
import { KNOWLEDGE, findKnowledge } from '../../jarvis/knowledge';
import { Section } from '../ui';

type Tab = 'pue' | 'protection' | 'grounding' | 'thermal' | 'kb';

const TABS: { id: Tab; label: string }[] = [
  { id: 'pue', label: 'Таблицы ПУЭ' },
  { id: 'protection', label: 'Аппараты защиты' },
  { id: 'grounding', label: 'Заземление' },
  { id: 'thermal', label: 'Термическая стойкость' },
  { id: 'kb', label: 'База знаний' },
];

export function ReferenceTool() {
  const [tab, setTab] = useState<Tab>('pue');
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return KNOWLEDGE.slice(0, 12);
    const direct = findKnowledge(s);
    const list = KNOWLEDGE.filter((k) => k.title.toLowerCase().includes(s) || k.text.toLowerCase().includes(s) || (safeTest(k.keys, s) && k !== direct));
    return direct ? [direct, ...list] : list;
  }, [q]);

  return (
    <div className="tool">
      <div className="tool-head">
        <h2>Справочник</h2>
        <span className="ref">ПУЭ 7-е изд. · ГОСТ 31996-2012 · ГОСТ Р 50571 · ГОСТ 14209 · СП 256</span>
      </div>
      <div style={{ marginBottom: 14 }}>
        <div className="seg">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'pue' && (
        <div className="tool-grid">
          <div className="panel">
            <div className="panel-title">Поправочные коэффициенты</div>
            <Section title="ПУЭ табл. 1.3.3 — температура среды (жила +65 °C, ПВХ/резина)">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>t, °C</th>
                      {PUE_TEMP_TABLE.map((r) => (
                        <th key={r.t}>{r.t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Воздух</td>
                      {PUE_TEMP_TABLE.map((r) => (
                        <td key={r.t}>{r.air.toFixed(2)}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Земля</td>
                      {PUE_TEMP_TABLE.map((r) => (
                        <td key={r.t}>{r.ground.toFixed(2)}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="ПУЭ табл. 1.3.23 — удельное сопротивление грунта (нормируемые значения)">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Грунт</th>
                      <th>ρ, Ом·м</th>
                      <th>K</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PUE_SOIL_TABLE.map((r) => (
                      <tr key={r.label}>
                        <td>{r.label}</td>
                        <td>{r.rho}</td>
                        <td>{r.k.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="ПУЭ табл. 1.3.26 — число кабелей в траншее">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Кабелей в траншее</th>
                      <th>1</th>
                      <th>2</th>
                      <th>3</th>
                      <th>4</th>
                      <th>5</th>
                      <th>6</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>K</td>
                      {Object.values(PUE_GROUND_GROUP).map((k, i) => (
                        <td key={i}>{k.toFixed(2)}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="Кабели в коробах / лотках (многослойно)">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Условие</th>
                      <th>K</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PUE_BOX_GROUP.map((g) => (
                      <tr key={g.label}>
                        <td>{g.label}</td>
                        <td>{g.k.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          </div>
          <div className="panel">
            <div className="panel-title">Экономическая плотность тока</div>
            <Section title="ПУЭ табл. 1.3.36, А/мм²">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Линия</th>
                      <th>Жила</th>
                      <th>1000–3000 ч</th>
                      <th>3000–5000 ч</th>
                      <th>&gt;5000 ч</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ECONOMIC_DENSITY.map((r) => (
                      <tr key={r.group + r.material}>
                        <td>{ECONOMIC_DENSITY_GROUPS[r.group]}</td>
                        <td>{MATERIAL_NAMES[r.material]}</td>
                        {r.values.map((v, i) => (
                          <td key={i}>{v.toFixed(1)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="callout">
                Для изолированных проводников сечением ≤ 16 мм² Jэк увеличивается на 40 % (ПУЭ 1.3.36, прим.). Sэк = Iр/Jэк; проверка по нагреву обязательна. Для линий ≤ 1 кВ с Tмакс &lt; 4000–5000 ч экономическую плотность допускается не учитывать.
              </div>
            </Section>
            <Section title="Минимальные сечения по ПУЭ (механическая прочность)">
              <div className="ref-list">
                <div className="ref-item">Внутренняя проводка по несгораемым основаниям: <b>Cu 1 мм²</b>, Al 2,5 мм²</div>
                <div className="ref-item">На изоляторах: <b>Cu 1,5 мм²</b>, Al 4 мм²</div>
                <div className="ref-item">В трубах, коробах, замоноличенно: <b>Cu 1 мм²</b>, Al 2 мм²</div>
                <div className="ref-item">Вторичные цепи: <b>Cu ≥ 2,5 мм²</b>, Al ≥ 4 мм² (допускается 1,5 мм² многопроволочная Cu)</div>
                <div className="ref-item">Ответвления к двигателям во взрывоопасных зонах: <b>Iдоп ≥ 1,25·Iн.дв</b></div>
                <div className="ref-item">Жилы 6–10 кВ: Cu ≥ 10 мм² (бумага) / 16 мм² (СПЭ 10 кВ), Al ≥ 16 мм²</div>
                <div className="ref-item">Защитный PE: Cu ≥ 2,5 (защищённый) / 4 мм² (незащищённый), Al ≥ 16 мм²</div>
              </div>
            </Section>
          </div>
        </div>
      )}

      {tab === 'protection' && (
        <div className="tool-grid">
          <div className="panel">
            <div className="panel-title">Коэффициенты Kз (ПУЭ 3.1.9, 3.1.11)</div>
            <Section>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Аппарат</th>
                      <th>Без защиты от перегрузки</th>
                      <th>Перегрузка (обычн.)</th>
                      <th>Перегрузка (взрыво-/пожароопасн.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROTECTION_DEVICES.map((d) => (
                      <tr key={d.id}>
                        <td>{d.label}</td>
                        {(['none', 'normal', 'hazard'] as OverloadProtection[]).map((o) => (
                          <td key={o}>{protectionFactor(d.id, o)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="callout">Условие: Iдоп ≥ Kз·Iз. Iз — ток плавкой вставки / номинальный ток расцепителя / ток срабатывания отсечки. Для сетей ≤ 1 кВ с отсутствием перегрузки Kз &lt; 1 допустим только если аппарат не защищает от перегрузки.</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                {(Object.keys(OVERLOAD_PROTECTION_LABELS) as OverloadProtection[]).map((k) => `${k}: ${OVERLOAD_PROTECTION_LABELS[k]}`).join(' · ')}
              </div>
            </Section>
          </div>
          <div className="panel">
            <div className="panel-title">Автоматические выключатели</div>
            <Section title="Характеристики расцепления (IEC 60898)">
              <div className="ref-list">
                {BREAKER_CURVES.map((c) => (
                  <div key={c.id} className="ref-item">
                    <b>{c.name}</b> — отсечка {c.range}. {c.note}
                  </div>
                ))}
              </div>
            </Section>
            <Section title="Стандартный ряд номинальных токов, А">
              <div className="ref-item">{STANDARD_BREAKER_RATINGS.join(' · ')}</div>
            </Section>
            <Section title="Проверки (ПУЭ 3.1.9–3.1.11)">
              <div className="ref-list">
                <div className="ref-item">Iном ≥ Iр — длительно допустимый ток линии</div>
                <div className="ref-item">Iдоп ≥ Kз·Iном — согласование сечения с защитой</div>
                <div className="ref-item">Iк мин ≥ 1,1·Kотс·Iном — чувствительность (Kотс: B 5, C 10, D 20 — верхняя граница отсечки)</div>
                <div className="ref-item">Отключающая способность Icu ≥ Iк макс в точке установки</div>
                <div className="ref-item">Число полюсов: 1ф — 2P (TN-S/TN-C-S разрывают L и N либо только L в зависимости от системы), 3ф — 3P+N или 4P (ПУЭ 3.1.18)</div>
              </div>
            </Section>
          </div>
        </div>
      )}

      {tab === 'grounding' && (
        <div className="tool-grid">
          <div className="panel">
            <div className="panel-title">Нормы сопротивления ЗУ</div>
            <Section>
              <div className="ref-list">
                {GROUNDING_NORMS.map((g) => (
                  <div key={g.label} className="ref-item">
                    <b>{g.R} Ом</b> — {g.label}
                    <span className="src">{g.ref}</span>
                  </div>
                ))}
              </div>
              <div className="callout">При ρ &gt; 100 Ом·м нормы ПУЭ 1.7.101/1.7.103 разрешено увеличивать в 0,01·ρ раз, но не более чем в 10 раз. Для сетей &gt; 1 кВ с изолированной нейтралью: R ≤ 250/I (но ≤ 10 Ом); IT-системы: R ≤ 50/I по допустимому напряжению прикосновения 50 В.</div>
            </Section>
          </div>
          <div className="panel">
            <div className="panel-title">Системы заземления</div>
            <Section>
              <div className="ref-list">
                <div className="ref-item"><b>TN-C</b> — PEN объединён по всей сети (старые сети 0,4 кВ; запрещено для новых жилых/общественных зданий)</div>
                <div className="ref-item"><b>TN-S</b> — N и PE разделены от источника</div>
                <div className="ref-item"><b>TN-C-S</b> — разделение PEN на вводе (повторное заземление PEN на ВРУ обязательно — ПУЭ 1.7.172)</div>
                <div className="ref-item"><b>TT</b> — заземление потребителя отдельное от нейтрали; обязательна УЗО ≤ 300 мА</div>
                <div className="ref-item"><b>IT</b> — изолированная нейтраль, медицинское оборудование, шахты</div>
              </div>
            </Section>
            <Section title="УЗО / дифавтоматы">
              <div className="ref-list">
                <div className="ref-item">Штепсельные розетки во влажных помещениях, ванные: <b>30 мА</b> (ПУЭ 7.1.71–7.1.72, ГОСТ Р 50571.11)</div>
                <div className="ref-item">Противопожарное: <b>100–300 мА</b> на вводе (СП 256 п. 10.5)</div>
                <div className="ref-item">Переносные электроприёмники вне помещений: 30 мА</div>
              </div>
            </Section>
          </div>
        </div>
      )}

      {tab === 'thermal' && (
        <div className="tool-grid">
          <div className="panel">
            <div className="panel-title">Термическая стойкость S ≥ Iк·√t / k</div>
            <Section title="Коэффициент k для кабельной линии (ГОСТ Р 50571.5.52 / ПУЭ 1.7, табл. 543.1)">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Материал</th>
                      <th>{INSULATION_LABELS.pvc}</th>
                      <th>{INSULATION_LABELS.xlpe}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['cu', 'al'] as Material[]).map((m) => (
                      <tr key={m}>
                        <td>{MATERIAL_NAMES[m]}</td>
                        <td>{THERMAL_K[m].pvc}</td>
                        <td>{THERMAL_K[m].xlpe}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="Другие случаи (старт 30 °C, отдельно проложенный проводник)">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Материал</th>
                      <th>ПВХ 70→160</th>
                      <th>СПЭ 90→250</th>
                      <th>Бутилкаучук 85→220</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>Cu</td><td>143</td><td>176</td><td>166</td></tr>
                    <tr><td>Al</td><td>95</td><td>116</td><td>110</td></tr>
                    <tr><td>Сталь</td><td>52</td><td>64</td><td>60</td></tr>
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="Оголённые проводники (ВЛ)">
              <div className="ref-list">
                <div className="ref-item">Al: 300 °C → k = 125; 200 °C → 105; 150 °C → 91</div>
                <div className="ref-item">Cu: 300 °C → k = 170 (ориентировочно, см. ГОСТ Р 50571.5.52 табл. 54.2)</div>
              </div>
            </Section>
          </div>
          <div className="panel">
            <div className="panel-title">Примеры</div>
            <Section>
              <div className="ref-list">
                <div className="ref-item">Iк = 4,5 кА, t = 0,5 с, Cu ПВХ: S ≥ 4500·√0,5/115 = <b>27,7 мм² → 35 мм²</b></div>
                <div className="ref-item">Iк = 12 кА, t = 0,01 с (отсечка), Cu ПВХ: S ≥ 12000·0,1/115 = <b>10,4 мм² → 16 мм²</b></div>
                <div className="ref-item">Iк = 20 кА, t = 0,4 с, Cu СПЭ: S ≥ 20000·0,632/143 = <b>88,5 мм² → 95 мм²</b></div>
              </div>
              <div className="callout">Время отключения: 0,01 с — токовая отсечка/предохранитель; 0,1–0,4 с — зона МТЗ с выдержкой; 0,5–1 с — резервная защита. Точные значения — по карте селективности.</div>
            </Section>
          </div>
        </div>
      )}

      {tab === 'kb' && (
        <div className="tool-grid">
          <div className="panel">
            <div className="panel-title">Поиск по базе знаний</div>
            <Section>
              <div className="inp">
                <input placeholder="например: TN-C-S, экономическая плотность, ДГР, IP54…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                {KNOWLEDGE.length} статей. Та же база используется Джарвисом для ответов на вопросы голосом.
              </div>
            </Section>
          </div>
          <div className="panel">
            <div className="panel-title">Статьи</div>
            <Section>
              <div className="ref-list">
                {hits.length === 0 && <div className="empty">Ничего не найдено.</div>}
                {hits.map((k) => (
                  <div key={k.id} className="ref-item">
                    <b>{k.title}</b>
                    <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{k.text}</div>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}

function safeTest(re: RegExp, s: string): boolean {
  try {
    return re.test(s);
  } catch {
    return false;
  }
}

