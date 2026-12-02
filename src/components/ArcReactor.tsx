/**
 * ARC-реактор — анимированный SVG. Состояние (idle/listening/thinking/speaking)
 * меняет скорость вращения колец и пульсацию ядра через CSS.
 */
import type { ReactorState } from '../engine/voice';

const CX = 100;
const CY = 100;

function polar(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

/** Кольцевой сектор (катушка реактора). */
function sector(r1: number, r2: number, a1: number, a2: number): string {
  const [x1, y1] = polar(r2, a1);
  const [x2, y2] = polar(r2, a2);
  const [x3, y3] = polar(r1, a2);
  const [x4, y4] = polar(r1, a1);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r2} ${r2} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${r1} ${r1} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

const COILS = Array.from({ length: 10 }, (_, i) => sector(66, 90, i * 36 + 3, i * 36 + 33));
const TICKS = Array.from({ length: 60 }, (_, i) => {
  const long = i % 5 === 0;
  const [x1, y1] = polar(58, i * 6);
  const [x2, y2] = polar(long ? 52 : 55, i * 6);
  return { x1, y1, x2, y2, long };
});

export function ArcReactor({ state, size = 190 }: { state: ReactorState; size?: number }) {
  return (
    <svg className="arc" width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`ARC-реактор — ${state}`} data-state={state}>
      <defs>
        <radialGradient id="arc-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="35%" stopColor="#d8f6ff" />
          <stop offset="70%" stopColor="#5de4ff" />
          <stop offset="100%" stopColor="#1b6fd6" stopOpacity="0.2" />
        </radialGradient>
        <linearGradient id="arc-coil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bff3ff" />
          <stop offset="50%" stopColor="#5de4ff" />
          <stop offset="100%" stopColor="#1f6fd8" />
        </linearGradient>
        <linearGradient id="arc-case" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b4f6e" />
          <stop offset="40%" stopColor="#152036" />
          <stop offset="100%" stopColor="#2a3a55" />
        </linearGradient>
        <filter id="arc-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="arc-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {/* корпус */}
      <circle cx={CX} cy={CY} r={97} fill="#0a1120" stroke="url(#arc-case)" strokeWidth={6} />
      <circle cx={CX} cy={CY} r={93} fill="none" stroke="rgba(93,228,255,0.25)" strokeWidth={1} />
      <circle cx={CX} cy={CY} r={63} fill="#07101d" stroke="rgba(93,228,255,0.3)" strokeWidth={1} />

      {/* внешнее кольцо: катушки */}
      <g className="ring-outer">
        {COILS.map((d, i) => (
          <path key={i} d={d} fill="url(#arc-coil)" fillOpacity={0.9} stroke="rgba(255,255,255,0.35)" strokeWidth={0.6} />
        ))}
        {Array.from({ length: 10 }, (_, i) => {
          const [x1, y1] = polar(92, i * 36 + 36);
          const [x2, y2] = polar(64, i * 36 + 36);
          return <line key={`s${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(93,228,255,0.8)" strokeWidth={1.2} />;
        })}
      </g>

      {/* среднее кольцо: деления */}
      <g className="ring-mid">
        {TICKS.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.long ? '#5de4ff' : 'rgba(93,228,255,0.45)'} strokeWidth={t.long ? 1.6 : 0.8} />
        ))}
        {Array.from({ length: 3 }, (_, i) => {
          const a1 = i * 120 + 10;
          const a2 = i * 120 + 100;
          const [x1, y1] = polar(49, a1);
          const [x2, y2] = polar(49, a2);
          return <path key={`a${i}`} d={`M ${x1} ${y1} A 49 49 0 0 1 ${x2} ${y2}`} fill="none" stroke="#8feeff" strokeWidth={2.2} strokeLinecap="round" filter="url(#arc-glow)" />;
        })}
      </g>

      {/* внутреннее кольцо */}
      <g className="ring-inner">
        <circle cx={CX} cy={CY} r={38} fill="none" stroke="rgba(143,238,255,0.9)" strokeWidth={1.5} strokeDasharray="6 4" />
        <circle cx={CX} cy={CY} r={34} fill="none" stroke="rgba(93,228,255,0.5)" strokeWidth={0.8} />
        {Array.from({ length: 3 }, (_, i) => {
          const [x1, y1] = polar(30, i * 120);
          const [x2, y2] = polar(30, i * 120 + 120);
          const [mx, my] = polar(8, i * 120 + 60);
          return <path key={`t${i}`} d={`M ${x1} ${y1} L ${mx} ${my} L ${x2} ${y2}`} fill="none" stroke="rgba(216,246,255,0.85)" strokeWidth={1.4} filter="url(#arc-glow)" />;
        })}
      </g>

      {/* ядро */}
      <circle className="glow" cx={CX} cy={CY} r={30} fill="none" stroke="#5de4ff" strokeWidth={2} opacity={0.6} />
      <circle cx={CX} cy={CY} r={26} fill="#5de4ff" opacity={0.35} filter="url(#arc-soft)" />
      <circle className="core" cx={CX} cy={CY} r={22} fill="url(#arc-core)" filter="url(#arc-glow)" />
      <circle cx={CX} cy={CY} r={9} fill="#ffffff" opacity={0.95} />
    </svg>
  );
}
