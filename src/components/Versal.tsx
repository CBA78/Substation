/**
 * Версаль — инженерный калькулятор и справочник: навигация по разделам.
 */
import type { ReactNode } from 'react';
import type { VersalTab } from '../jarvis/brain/intents';
import { PowerTool } from './versal/PowerTool';
import { CableTool } from './versal/CableTool';
import { DropTool } from './versal/DropTool';
import { ScTool } from './versal/ScTool';
import { TransformerTool } from './versal/TransformerTool';
import { PfcTool } from './versal/PfcTool';
import { GroundingTool } from './versal/GroundingTool';
import { ElectronicsTool } from './versal/ElectronicsTool';
import { UnitsTool } from './versal/UnitsTool';
import { ReferenceTool } from './versal/ReferenceTool';

export type VersalParams = Record<string, number | string | boolean>;

interface TabDef {
  id: VersalTab;
  label: string;
  small: string;
  icon: ReactNode;
}

const I = (d: string) => (
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const TABS: TabDef[] = [
  { id: 'sc', label: 'Ток КЗ', small: 'I(3), iуд, Sк', icon: I('M13 2 3 14h8l-1 8 10-12h-8z') },
  { id: 'cable', label: 'Кабель и сечение', small: 'нагрев, Kз, Jэк', icon: I('M4 7c3-3 5 3 8 0s5 3 8 0M4 17c3-3 5 3 8 0s5 3 8 0') },
  { id: 'drop', label: 'Потери напряжения', small: 'ΔU, ΔP, кВт·ч', icon: I('M3 17l6-6 4 4 8-8M15 7h6v6') },
  { id: 'power', label: 'Мощность и ток', small: '~ и = ток, закон Ома', icon: I('M12 2v6m0 8v6M2 12h6m8 0h6M5 5l4 4m6 6 4 4M19 5l-4 4M9 15l-4 4') },
  { id: 'transformer', label: 'Трансформатор', small: 'выбор, β, потери', icon: I('M6 4h12v4H6zM8 8v3m8-3v3M4 11h16v9H4zM9 15v2m6-2v2') },
  { id: 'pfc', label: 'Компенсация', small: 'Qку, cos φ', icon: I('M6 4v16M18 4v16M6 9h12M6 15h12') },
  { id: 'grounding', label: 'Заземление', small: 'ЗУ, ПУЭ 1.7', icon: I('M12 3v10M8 7l4 4 4-4M5 17h14M8 21h8') },
  { id: 'electronics', label: 'Электроника', small: 'LED, RC, 555, E24', icon: I('M7 7h10v10H7zM9 3v4m6-4v4M9 17v4m6-4v4M3 9h4m10 0h4M3 15h4m10 0h4') },
  { id: 'units', label: 'Конвертер единиц', small: 'кВт ↔ л.с., AWG', icon: I('M4 7h13l-3-3m3 3-3 3M20 17H7l3-3m-3 3 3 3') },
  { id: 'reference', label: 'Справочник', small: 'ПУЭ, ГОСТ, база знаний', icon: I('M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a0 0 0 0 0 0 0v14a2 2 0 0 1 2-2h4z') },
];

export function Versal({ tab, params, nonce, onTab }: { tab: VersalTab; params?: VersalParams; nonce: number; onTab: (t: VersalTab) => void }) {
  const renderTool = () => {
    switch (tab) {
      case 'power':
        return <PowerTool params={params} />;
      case 'cable':
        return <CableTool params={params} />;
      case 'drop':
        return <DropTool params={params} />;
      case 'sc':
        return <ScTool params={params} />;
      case 'transformer':
        return <TransformerTool params={params} />;
      case 'pfc':
        return <PfcTool params={params} />;
      case 'grounding':
        return <GroundingTool params={params} />;
      case 'electronics':
        return <ElectronicsTool params={params} />;
      case 'units':
        return <UnitsTool params={params} />;
      case 'reference':
        return <ReferenceTool />;
      default:
        return null;
    }
  };

  return (
    <section className="versal">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => onTab(t.id)}>
            {t.icon}
            <span>
              {t.label}
              <span className="small">{t.small}</span>
            </span>
          </button>
        ))}
      </nav>
      <div key={`${tab}-${nonce}`} className="tool-host">
        {renderTool()}
      </div>
    </section>
  );
}
