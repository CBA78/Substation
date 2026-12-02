/**
 * Голосовой ввод/вывод — полностью локально, без облачных сервисов.
 *  • Распознавание: vosk-browser (WASM, модель .tar.gz в public/models), запасной вариант — Web Speech API браузера.
 *  • Синтез: window.speechSynthesis (голоса ОС).
 */

export type SttEngine = 'vosk' | 'webspeech' | 'none';
export type ReactorState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface SttStatus {
  engine: SttEngine;
  loading: boolean;
  ready: boolean;
  message: string;
  modelUrl: string;
}

interface DesktopBridge {
  isDesktop?: boolean;
  modelUrl?: (name: string) => string;
  listModels?: () => Promise<string[]>;
  openExternal?: (url: string) => Promise<void>;
}

const MODEL_KEY = 'substation.stt.model';
export const DEFAULT_MODEL = 'vosk-model-small-ru-0.22.tar.gz';

function bridge(): DesktopBridge {
  return (window as unknown as { substation?: DesktopBridge }).substation ?? {};
}

/** Полный URL модели: в Electron — через протокол models://, в браузере — относительно приложения. */
export function resolveModelUrl(nameOrUrl: string): string {
  if (/^(models|https?|file|blob):/.test(nameOrUrl)) return nameOrUrl;
  const b = bridge();
  const file = nameOrUrl.replace(/^\.?\/?models\//, '');
  if (b.modelUrl) return b.modelUrl(file);
  // Абсолютный URL: модель загружается из Web Worker (blob:), относительные пути там не разрешаются
  try {
    return new URL(`./models/${file}`, document.baseURI).toString();
  } catch {
    return `./models/${file}`;
  }
}

export function storedModelName(): string {
  try {
    return localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
}

export function storeModelName(name: string): void {
  try {
    localStorage.setItem(MODEL_KEY, name);
  } catch {
    /* приватный режим — игнорируем */
  }
}

/* ---------------- Синтез речи ---------------- */

export interface TtsOptions {
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
}

export const tts = {
  supported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  },
  voices(): SpeechSynthesisVoice[] {
    if (!this.supported()) return [];
    return window.speechSynthesis.getVoices();
  },
  /** Русские голоса в приоритете, затем любые. */
  pickVoice(name?: string): SpeechSynthesisVoice | null {
    const all = this.voices();
    if (!all.length) return null;
    if (name) {
      const byName = all.find((v) => v.name === name);
      if (byName) return byName;
    }
    const ru = all.filter((v) => v.lang.toLowerCase().startsWith('ru'));
    const pool = ru.length ? ru : all;
    return pool.find((v) => /google|milena|yuri|irina|pavel|natural|neural/i.test(v.name)) ?? pool[0];
  },
  speak(text: string, opts: TtsOptions = {}, onEnd?: () => void): boolean {
    if (!this.supported() || !text.trim()) {
      onEnd?.();
      return false;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pickVoice(opts.voice);
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'ru-RU';
    u.rate = opts.rate ?? 1.0;
    u.pitch = opts.pitch ?? 1.0;
    u.volume = opts.volume ?? 1;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    window.speechSynthesis.speak(u);
    return true;
  },
  cancel(): void {
    if (this.supported()) window.speechSynthesis.cancel();
  },
  /** Голоса грузятся асинхронно — дождаться. */
  whenVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
    return new Promise((resolve) => {
      if (!this.supported()) return resolve([]);
      const have = this.voices();
      if (have.length) return resolve(have);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(this.voices());
      };
      window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      setTimeout(finish, timeoutMs);
    });
  },
};

/* ---------------- Распознавание речи ---------------- */

type PartialCb = (text: string) => void;
type FinalCb = (text: string) => void;
type ErrCb = (err: string) => void;

interface WebSpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> & { length: number } }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type VoskModel = import('vosk-browser').Model;

class Stt {
  status: SttStatus = {
    engine: 'none',
    loading: false,
    ready: false,
    message: 'Голосовой ввод не инициализирован',
    modelUrl: '',
  };
  private listeners = new Set<(s: SttStatus) => void>();
  private voskModel: VoskModel | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private recognizer: any = null;
  private voskFailed = false;
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: AudioNode | null = null;
  private wsRec: WebSpeechRecognitionLike | null = null;
  private active = false;
  private continuous = false;
  private onPartial: PartialCb | null = null;
  private onFinal: FinalCb | null = null;
  private onError: ErrCb | null = null;

  subscribe(fn: (s: SttStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<SttStatus>): void {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((l) => l(this.status));
  }

  micSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  webSpeechAvailable(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  private initPromise: Promise<void> | null = null;
  private initName = '';
  private lastTriedName = '';

  /** Загружает модель Vosk (один раз; при неудаче — Web Speech API, если доступен). Параллельные вызовы сливаются. */
  init(modelName?: string): Promise<void> {
    const name = modelName ?? storedModelName();
    if (this.initPromise && this.initName === name) return this.initPromise;
    this.initName = name;
    this.initPromise = this.doInit(name).finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  private async doInit(name: string): Promise<void> {
    if (name !== this.lastTriedName) this.voskFailed = false; // другая модель — пробуем Vosk заново
    this.lastTriedName = name;
    const url = resolveModelUrl(name);
    this.set({ modelUrl: url, message: `Загрузка модели ${name}…`, loading: true });
    if (!this.micSupported()) {
      this.set({ loading: false, engine: 'none', ready: false, message: 'Нет доступа к микрофону (браузер или встроенная страница заблокировали). Разрешите микрофон в настройках сайта или откройте приложение в отдельной вкладке / десктоп-версии. Текстовый ввод работает.' });
      return;
    }
    if (!this.voskFailed && !this.voskModel) {
      try {
        // Сначала — быстрая проверка доступности файла модели (иначе createModel может «зависнуть»)
        if (!(await modelReachable(url))) throw new Error(`модель не найдена: ${url}`);
        // динамический импорт — тяжёлая WASM-библиотека не нужна, пока не нажали микрофон
        const mod = await import('vosk-browser');
        const model = await withTimeout(mod.createModel(url), 10 * 60 * 1000, 'загрузка модели прервана по таймауту');
        this.voskModel = model;
        this.set({ engine: 'vosk', loading: false, ready: true, message: `Модель ${name} загружена (офлайн, WASM)` });
        return;
      } catch (e) {
        this.voskFailed = true;
        console.warn('[stt] vosk unavailable, falling back', e);
      }
    }
    if (this.voskModel) {
      this.set({ engine: 'vosk', loading: false, ready: true, message: `Модель ${name} загружена (офлайн, WASM)` });
      return;
    }
    if (this.webSpeechAvailable()) {
      this.set({ engine: 'webspeech', loading: false, ready: true, message: 'Web Speech API браузера (модель Vosk не найдена — см. public/models/README.md)' });
      return;
    }
    this.set({
      engine: 'none',
      loading: false,
      ready: false,
      message: `Модель ${name} не найдена. Положите .tar.gz в public/models/ (сборка: resources/assets/models).`,
    });
  }

  /**
   * Начать прослушивание. Возвращает false, если движок не готов.
   */
  async start(onPartial: PartialCb, onFinal: FinalCb, onError: ErrCb, opts: { continuous?: boolean } = {}): Promise<boolean> {
    if (this.active) return true;
    this.continuous = !!opts.continuous;
    this.onPartial = onPartial;
    this.onFinal = onFinal;
    this.onError = onError;
    if (!this.status.ready) await this.init();
    if (!this.status.ready) {
      onError(this.status.message);
      return false;
    }
    try {
      if (this.status.engine === 'vosk' && this.voskModel) await this.startVosk();
      else this.startWebSpeech();
      this.active = true;
      return true;
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
      this.active = false;
      return false;
    }
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    if (this.wsRec) {
      try {
        this.wsRec.stop();
      } catch {
        /* ignore */
      }
      this.wsRec = null;
    }
    this.teardownAudio();
    // финальный результат Vosk
    if (this.recognizer && this.onFinal) {
      try {
        this.recognizer.retrieveFinalResult();
      } catch {
        /* ignore */
      }
    }
    this.onPartial = null;
    this.onFinal = null;
    this.onError = null;
  }

  get listening(): boolean {
    return this.active;
  }

  private teardownAudio(): void {
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
    } catch {
      /* ignore */
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.processor = null;
    this.source = null;
    this.stream = null;
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
    this.recognizer = null;
  }

  private async startVosk(): Promise<void> {
    const model = this.voskModel!;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
    const track = this.stream.getAudioTracks()[0];
    const sampleRate = (track.getSettings().sampleRate as number | undefined) ?? 16000;
    this.audioCtx = new AudioContext({ sampleRate });
    await this.audioCtx.resume();
    this.source = this.audioCtx.createMediaStreamSource(this.stream);
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    const Recognizer = model.KaldiRecognizer;
    this.recognizer = new Recognizer(this.audioCtx.sampleRate);
    this.recognizer.on('result', (m: { result?: { text?: string } }) => {
      const t = (m.result?.text ?? '').trim();
      if (t) this.onFinal?.(t);
    });
    this.recognizer.on('partialresult', (m: { result?: { partial?: string } }) => {
      const t = (m.result?.partial ?? '').trim();
      if (t) this.onPartial?.(t);
    });
    this.processor.onaudioprocess = (ev: AudioProcessingEvent) => {
      if (!this.active || !this.recognizer) return;
      const buf = ev.inputBuffer.getChannelData(0);
      this.recognizer.acceptWaveformFloat(new Float32Array(buf), this.audioCtx!.sampleRate);
    };
    this.source.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);
  }

  private startWebSpeech(): void {
    const w = window as unknown as { SpeechRecognition?: new () => WebSpeechRecognitionLike; webkitSpeechRecognition?: new () => WebSpeechRecognitionLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) throw new Error('Web Speech API недоступен');
    const rec = new Ctor();
    rec.lang = 'ru-RU';
    rec.interimResults = true;
    rec.continuous = this.continuous;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '';
      let final = '';
      for (let i = 0; i < e.results.length; i++) {
        const alt = e.results[i][0];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((e.results[i] as any).isFinal) final += alt.transcript;
        else interim += alt.transcript;
      }
      if (interim.trim()) this.onPartial?.(interim.trim());
      if (final.trim()) this.onFinal?.(final.trim());
    };
    rec.onerror = (e) => this.onError?.(e.error ?? 'Ошибка распознавания');
    rec.onend = () => {
      if (!this.active) return;
      if (this.continuous) {
        // режим «всегда на связи»: перезапускаем распознавание
        try {
          rec.start();
        } catch {
          this.active = false;
        }
        return;
      }
      this.active = false;
      this.onPartial = null;
      this.onFinal = null;
      this.onError = null;
    };
    this.wsRec = rec;
    rec.start();
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(msg)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Доступен ли файл модели (HEAD, при 405/501 — GET с Range). */
async function modelReachable(url: string): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    let res = await fetch(url, { method: 'HEAD', signal: ctrl.signal });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0' }, signal: ctrl.signal });
    }
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

export const stt = new Stt();

/** Короткая «озвучка» для UI-состояний. */
export function describeEngine(s: SttStatus): string {
  if (s.loading) return 'Загрузка модели…';
  if (s.engine === 'vosk') return 'Vosk (офлайн)';
  if (s.engine === 'webspeech') return 'Web Speech API';
  return 'Голос недоступен';
}
