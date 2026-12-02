/**
 * Substation — Джарвис (голосовой ассистент с ARC-реактором) + Версаль (инженерный калькулятор и справочник).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JarvisPanel, type ChatMessage } from './components/JarvisPanel';
import { Versal, type VersalParams } from './components/Versal';
import { respond, type BrainReply } from './jarvis/brain';
import type { BrainAction, PendingDialog, VersalTab } from './jarvis/brain/intents';
import { stt, storeModelName, storedModelName, tts, type ReactorState, type SttStatus } from './engine/voice';

const LS = {
  voice: 'substation.voice.enabled',
  voiceName: 'substation.voice.name',
  rate: 'substation.voice.rate',
  tab: 'substation.versal.tab',
  wake: 'substation.wake',
};

function lsGet<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function lsSet(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

const GREETING_TEXT =
  'Добро пожаловать. Все системы в норме, справочники ПУЭ и ГОСТ загружены.\n' +
  'Я — Джарвис: скажите «рассчитай ток КЗ за трансформатором 630 кВА», «какое сечение для 32 ампер», «переведи 5 киловатт в лошадиные силы» или «что такое TN-C-S».\n' +
  'Справа — Версаль: инженерный калькулятор. Скажите «открой Версаль», чтобы перейти к расчёту.';

const isDesktop = typeof window !== 'undefined' && !!(window as unknown as { substation?: unknown }).substation;

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingDialog | null>(null);
  const [reactor, setReactor] = useState<ReactorState>('idle');
  const [listening, setListening] = useState(false);
  const [sttStatus, setSttStatus] = useState<SttStatus>(stt.status);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => lsGet(LS.voice, true));
  const [voiceName, setVoiceName] = useState<string>(() => lsGet(LS.voiceName, ''));
  const [rate, setRate] = useState<number>(() => lsGet(LS.rate, 1.0));
  const [tab, setTab] = useState<VersalTab>(() => lsGet<VersalTab>(LS.tab, 'sc'));
  const [params, setParams] = useState<VersalParams | undefined>(undefined);
  const [nonce, setNonce] = useState(0);
  const [wakeMode, setWakeMode] = useState<boolean>(() => lsGet(LS.wake, false));
  const armedUntil = useRef(0);
  const [toast, setToast] = useState<string | null>(null);
  const idRef = useRef(1);
  const interimIdRef = useRef<number | null>(null);

  useEffect(() => stt.subscribe(setSttStatus), []);

  // Приветствие при старте
  useEffect(() => {
    setMessages([{ id: idRef.current++, role: 'jarvis', text: GREETING_TEXT, suggestions: ['Что ты умеешь?', 'Рассчитай ток КЗ за трансформатором 630 кВА', 'Переведи 5 киловатт в лошадиные силы', 'Открой Версаль'] }]);
    void stt.init(storedModelName()).catch(() => undefined);
    // Голосовое приветствие — только в Electron (в браузере autoplay-политика блокирует без жеста)
    if (isDesktop && lsGet(LS.voice, true)) {
      const t = setTimeout(() => {
        tts.speak('Все системы в норме. Чем могу помочь?', { voice: voiceName, rate }, () => setReactor('idle'));
        setReactor('speaking');
      }, 600);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const speak = useCallback(
    (text: string) => {
      if (!voiceEnabled || !tts.supported()) return;
      setReactor('speaking');
      tts.speak(text, { voice: voiceName, rate }, () => setReactor((r) => (r === 'speaking' ? 'idle' : r)));
    },
    [voiceEnabled, voiceName, rate],
  );

  const applyReply = useCallback(
    (reply: BrainReply) => {
      setPending(reply.pending ?? null);
      setMessages((m) => [...m, { id: idRef.current++, role: 'jarvis', text: reply.text, actions: reply.actions, suggestions: reply.suggestions }]);
      for (const a of reply.actions ?? []) {
        if (a.type === 'open-versal') {
          setTab(a.tab);
          lsSet(LS.tab, a.tab);
          setParams(a.params);
          setNonce((n) => n + 1);
          break;
        }
      }
      if (listening && !wakeMode) {
        stt.stop();
        setListening(false);
      }
      speak(reply.speech);
    },
    [listening, wakeMode, speak],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      if (interimIdRef.current !== null) {
        const iid = interimIdRef.current;
        interimIdRef.current = null;
        setMessages((m) => m.filter((x) => x.id !== iid));
      }
      setMessages((m) => [...m, { id: idRef.current++, role: 'user', text }]);
      setReactor('thinking');
      // Небольшая задержка — чтобы «thinking» был виден и чтобы не блокировать отрисовку
      setTimeout(() => {
        try {
          const reply = respond(text, { pending, sttProvider: stt.status.engine, ttsVoice: voiceName, isDesktop, now: new Date() });
          applyReply(reply);
        } catch (e) {
          setMessages((m) => [...m, { id: idRef.current++, role: 'jarvis', text: `Сбой расчёта: ${e instanceof Error ? e.message : String(e)}` }]);
          setReactor('idle');
        }
      }, 120);
    },
    [pending, voiceName, applyReply],
  );

  /** В режиме «всегда на связи» реагируем только на реплики со словом «Джарвис» или в течение 12 с после него. */
  const handleHeard = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t) return;
      if (!wakeMode) {
        send(t);
        return;
      }
      const wake = /(^|\s)(эй\s+)?джарвис([,.!?]?)(?=\s|$)/i.exec(t);
      if (wake) {
        const rest = t.replace(wake[0], ' ').replace(/^\s*[,.!?]\s*/, '').trim();
        if (rest) send(rest);
        else {
          armedUntil.current = Date.now() + 12000;
          setToast('Слушаю…');
          setReactor('listening');
        }
        return;
      }
      if (Date.now() < armedUntil.current) {
        armedUntil.current = 0;
        send(t);
      }
    },
    [send, wakeMode],
  );

  const toggleMic = useCallback(() => {
    if (listening) {
      stt.stop();
      setListening(false);
      setReactor('idle');
      if (interimIdRef.current !== null) {
        const iid = interimIdRef.current;
        interimIdRef.current = null;
        setMessages((m) => m.filter((x) => x.id !== iid));
      }
      return;
    }
    tts.cancel();
    void stt
      .start(
        (partial) => {
          const id = interimIdRef.current ?? (interimIdRef.current = idRef.current++);
          setMessages((m) => {
            const exists = m.some((x) => x.id === id);
            return exists ? m.map((x) => (x.id === id ? { ...x, text: partial } : x)) : [...m, { id, role: 'user', text: partial, interim: true }];
          });
        },
        (final) => {
          interimIdRef.current = null;
          if (!wakeMode) setListening(false);
          handleHeard(final);
        },
        (err) => {
          setListening(false);
          setReactor('idle');
          setToast(`Микрофон: ${err}`);
        },
        { continuous: wakeMode },
      )
      .then((ok) => {
        if (ok) {
          setListening(true);
          setReactor('listening');
        } else {
          setToast(stt.status.message);
        }
      });
  }, [listening, wakeMode, handleHeard]);

  const toggleWake = useCallback(() => {
    setWakeMode((v) => {
      lsSet(LS.wake, !v);
      return !v;
    });
  }, []);

  const onAction = useCallback(
    (a: BrainAction) => {
      if (a.type === 'open-versal') {
        setTab(a.tab);
        lsSet(LS.tab, a.tab);
        setParams(a.params);
        setNonce((n) => n + 1);
      }
    },
    [],
  );

  const changeTab = useCallback((t: VersalTab) => {
    setTab(t);
    lsSet(LS.tab, t);
    setParams(undefined);
  }, []);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((v) => {
      lsSet(LS.voice, !v);
      if (v) tts.cancel();
      return !v;
    });
  }, []);

  const headerStatus = useMemo(() => {
    const engine = sttStatus.engine === 'vosk' ? 'Vosk WASM (офлайн)' : sttStatus.engine === 'webspeech' ? 'Web Speech API' : 'нет';
    return engine;
  }, [sttStatus.engine]);

  return (
    <div className="app">
      <div className="scanline" />
      <header className="header">
        <div className="logo">
          <span className="dot" />
          Substation
        </div>
        <span className="title">Джарвис · Версаль</span>
        <div className="spacer" />
        <div className="meta">
          <span className={`chip ${sttStatus.engine === 'none' ? 'off' : ''}`}>
            <span className="led" />
            STT {headerStatus}
          </span>
          <span className={`chip ${voiceEnabled ? '' : 'off'}`}>
            <span className="led" />
            TTS {tts.supported() ? (voiceEnabled ? 'вкл' : 'выкл') : 'недоступен'}
          </span>
          <span className="chip">
            <span className="led" />
            {isDesktop ? 'Electron' : 'Web'}
          </span>
          <span>
            движок: <b>ПУЭ · ГОСТ</b>, локально
          </span>
        </div>
      </header>
      <main className="main">
        <JarvisPanel
          messages={messages}
          reactor={listening ? 'listening' : reactor}
          sttStatus={sttStatus}
          listening={listening}
          voiceEnabled={voiceEnabled}
          voiceName={voiceName}
          rate={rate}
          onToggleMic={toggleMic}
          wakeMode={wakeMode}
          onToggleWake={toggleWake}
          onSend={send}
          onAction={onAction}
          onToggleVoice={toggleVoice}
          onVoiceChange={(v) => {
            setVoiceName(v);
            lsSet(LS.voiceName, v);
          }}
          onRateChange={(r) => {
            setRate(r);
            lsSet(LS.rate, r);
          }}
          onModelChange={(name) => {
            storeModelName(name);
            void stt.init(name).catch(() => undefined);
          }}
        />
        <Versal tab={tab} params={params} nonce={nonce} onTab={changeTab} />
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
