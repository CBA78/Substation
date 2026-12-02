/**
 * Панель Джарвиса: ARC-реактор, журнал диалога, микрофон, текстовый ввод, настройки голоса.
 */
import { useEffect, useRef, useState } from 'react';
import { ArcReactor } from './ArcReactor';
import { DEFAULT_MODEL, describeEngine, storedModelName, storeModelName, tts, type ReactorState, type SttStatus } from '../engine/voice';
import type { BrainAction, VersalTab } from '../jarvis/brain/intents';

export interface ChatMessage {
  id: number;
  role: 'user' | 'jarvis' | 'sys';
  text: string;
  actions?: BrainAction[];
  interim?: boolean;
  suggestions?: string[];
}

const TAB_LABEL: Record<VersalTab, string> = {
  sc: 'расчёт тока КЗ',
  cable: 'выбор кабеля',
  drop: 'потери напряжения',
  power: 'мощность и ток',
  transformer: 'трансформатор',
  pfc: 'компенсация реактивной мощности',
  grounding: 'заземляющее устройство',
  electronics: 'электроника',
  units: 'конвертер единиц',
  reference: 'справочник',
};

const STATE_LABEL: Record<ReactorState, string> = {
  idle: 'в режиме ожидания',
  listening: 'слушаю',
  thinking: 'обрабатываю',
  speaking: 'отвечаю',
};

const MIC_ON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
const STOP = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </svg>
);

export function JarvisPanel({
  messages,
  reactor,
  sttStatus,
  listening,
  voiceEnabled,
  voiceName,
  rate,
  onToggleMic,
  wakeMode,
  onToggleWake,
  onSend,
  onAction,
  onToggleVoice,
  onVoiceChange,
  onRateChange,
  onModelChange,
}: {
  messages: ChatMessage[];
  reactor: ReactorState;
  sttStatus: SttStatus;
  listening: boolean;
  voiceEnabled: boolean;
  voiceName: string;
  rate: number;
  onToggleMic: () => void;
  wakeMode: boolean;
  onToggleWake: () => void;
  onSend: (text: string) => void;
  onAction: (a: BrainAction) => void;
  onToggleVoice: () => void;
  onVoiceChange: (name: string) => void;
  onRateChange: (r: number) => void;
  onModelChange: (name: string) => void;
}) {
  const [text, setText] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [model, setModel] = useState(storedModelName());
  const [showSettings, setShowSettings] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void tts.whenVoices().then(setVoices);
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const last = messages[messages.length - 1];
  const suggestions = last?.role === 'jarvis' ? last.suggestions : undefined;

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    onSend(t);
  };

  return (
    <aside className="jarvis">
      <div className="arc-wrap" data-state={reactor}>
        <ArcReactor state={reactor} />
        <div className="arc-status">{listening && wakeMode ? 'жду команду — скажите «Джарвис»' : STATE_LABEL[reactor]}</div>
        <div className="arc-caption">{sttStatus.message || describeEngine(sttStatus)}</div>
      </div>

      <div className="log" ref={logRef}>
        {messages.length === 0 && <div className="msg sys">Нажмите микрофон или введите команду.</div>}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role} ${m.interim ? 'interim' : ''}`}>
            {m.role === 'jarvis' && <span className="who">J.A.R.V.I.S.</span>}
            {m.text}
            {m.actions?.map((a, i) => (
              <button key={i} className="act" onClick={() => onAction(a)}>
                Открыть Версаль → {TAB_LABEL[a.tab]}
              </button>
            ))}
          </div>
        ))}
      </div>

      {suggestions && suggestions.length > 0 && (
        <div className="suggest">
          {suggestions.map((s) => (
            <button key={s} onClick={() => onSend(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="composer">
        <button className={`icon-btn ${voiceEnabled ? 'active' : ''}`} title={voiceEnabled ? 'Выключить голос' : 'Включить голос'} onClick={onToggleVoice}>
          {voiceEnabled ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" />
            </svg>
          )}
        </button>
        <button className={`icon-btn ${wakeMode ? 'active' : ''}`} title={wakeMode ? 'Режим «всегда на связи» включён — нажмите, чтобы выключить' : 'Режим «всегда на связи» (ждать слово «Джарвис»)'} onClick={onToggleWake}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="2" />
            <path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14" />
          </svg>
        </button>
        <button className={`icon-btn ${showSettings ? 'active' : ''}`} title="Настройки голоса" onClick={() => setShowSettings((v) => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </button>
        <input
          value={text}
          placeholder="Команда Джарвису… (Enter — отправить)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
        />
        <button className={`mic ${listening ? 'on' : ''}`} title={listening ? 'Остановить' : sttStatus.ready ? 'Говорить' : 'Говорить (микрофон пока недоступен — нажмите, чтобы узнать причину)'} onClick={onToggleMic}>
          {listening ? STOP : MIC_ON}
        </button>
        <button className="send" onClick={submit}>
          →
        </button>
      </div>

      {showSettings && (
        <div className="voice-settings">
          <label>Голос</label>
          <select value={voiceName} onChange={(e) => onVoiceChange(e.target.value)}>
            <option value="">Авто (русский)</option>
            {voices.map((v) => (
              <option key={v.name + v.lang} value={v.name}>
                {v.name} · {v.lang}
              </option>
            ))}
          </select>
          <label>Темп</label>
          <input type="range" min={0.7} max={1.4} step={0.05} value={rate} onChange={(e) => onRateChange(Number(e.target.value))} />
          <label>Модель Vosk</label>
          <input
            value={model}
            placeholder={DEFAULT_MODEL}
            onChange={(e) => setModel(e.target.value)}
            onBlur={() => {
              storeModelName(model.trim() || DEFAULT_MODEL);
              onModelChange(model.trim() || DEFAULT_MODEL);
            }}
            title="Имя файла в public/models или полный URL (https://…, models://…)"
          />
          <span title="Движок распознавания">{describeEngine(sttStatus)}</span>
        </div>
      )}
    </aside>
  );
}
