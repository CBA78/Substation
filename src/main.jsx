import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CircuitBoard,
  Clock3,
  Cpu,
  ExternalLink,
  FileText,
  FlaskConical,
  Gauge,
  GraduationCap,
  Layers3,
  ListChecks,
  LockKeyhole,
  Menu,
  Play,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import "./styles.css";

const sections = [
  {
    title: "Архитектура блока",
    short: "Архитектура",
    icon: Cpu,
    time: "18 мин",
    desc: "От разъёма до микроконтроллера",
  },
  {
    title: "Карта неисправностей",
    short: "Неисправности",
    icon: Activity,
    time: "25 мин",
    desc: "От кода ошибки к гипотезе",
  },
  {
    title: "Проверка на столе",
    short: "Bench Testing",
    icon: FlaskConical,
    time: "30 мин",
    desc: "Питание, CAN и первый запуск",
  },
  {
    title: "Контрольные точки",
    short: "Test Points",
    icon: Target,
    time: "20 мин",
    desc: "Проверяем дерево питания",
  },
  {
    title: "Безопасность и пайка",
    short: "Безопасность",
    icon: ShieldCheck,
    time: "22 мин",
    desc: "Не навреди блоку и автомобилю",
  },
];
const architecture = [
  [
    "MCU",
    "Микроконтроллер",
    "Обрабатывает сигналы датчиков, выполняет алгоритмы ABS/ESP и самодиагностику.",
    "Маркировка, частота и ядро зависят от модели и ревизии. Не подключать отладчик без документации.",
  ],
  [
    "PMIC",
    "Контроллер питания",
    "Формирует внутренние линии, выполняет сброс и контроль напряжения.",
    "Проверить вход, выход, сигнал сброса и отсутствие короткого замыкания.",
  ],
  [
    "DRIVER",
    "Силовые драйверы",
    "Управляют клапанами гидроблока и электродвигателем насоса.",
    "Отдельные MOSFET или специализированная ASIC. Топология зависит от исполнения.",
  ],
  [
    "CAN",
    "CAN-трансивер",
    "Физический интерфейс между MCU и автомобильной сетью.",
    "Проверить питание, режим standby и линии CAN. Не путать с защитной сборкой.",
  ],
  [
    "MEM",
    "Память и кодировки",
    "Хранит конфигурацию, калибровки и служебные данные.",
    "Внешняя EEPROM либо эмуляция во Flash MCU. Определяется только по конкретной плате.",
  ],
];
const failures = [
  [
    "C0035",
    "Цепь датчика скорости левого переднего колеса*",
    "Датчик, магнитное кольцо, жгут, разъём; затем входной каскад ЭБУ.",
    "Сверить OEM-расшифровку и подтип DTC. Сравнить live data колёс; проверить жгут по схеме.",
  ],
  [
    "01130",
    "Недостоверный сигнал / работа ABS (VAG)*",
    "Питание, массы, конфигурация, внутренние связи или логика блока.",
    "Сохранить полный текст и статус ошибки. Проверить питание под нагрузкой; не считать бондинг доказанной причиной.",
  ],
  [
    "01276",
    "Цепь насоса ABS V64 (VAG)*",
    "Предохранитель, жгут, мотор, соединения, драйвер/MOSFET.",
    "Сначала питание и сопротивление цепи при снятом питании. Проверка насоса — только по OEM-процедуре.",
  ],
  [
    "Нет связи",
    "Блок не отвечает диагностике",
    "+30 / +15 / wake-up, масса, CAN, PMIC, MCU.",
    "Начать с питания и схемы сети. Проверить диагностический интерфейс и требования шлюза.",
  ],
  [
    "Ошибка памяти",
    "Внутренняя ошибка / конфигурация*",
    "Питание при записи, несовместимый дамп, EEPROM / Flash.",
    "Снять несколько согласованных чтений; сохранить оригиналы. Не записывать случайный «исправный» дамп.",
  ],
];
const checks = [
  [
    "Идентификация",
    "Сфотографировать наклейку, разъём с нумерацией и обе стороны платы.",
  ],
  [
    "Исходное состояние",
    "Сохранить полный диагностический отчёт, кодировки и условия появления DTC.",
  ],
  [
    "Пассивная проверка",
    "Отключить питание. Проверить вход на короткое замыкание, осмотреть коррозию.",
  ],
  [
    "Схема подключения",
    "Найти OEM-схему именно для номера и ревизии. Подтвердить вид разъёма.",
  ],
];
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function App() {
  const [tab, setTab] = useState(0),
    [view, setView] = useState("course"),
    [done, setDone] = useState(() => load("ss-progress", [])),
    [checked, setChecked] = useState(() => load("ss-checks", [])),
    [saved, setSaved] = useState(() => load("ss-bookmark", false)),
    [model, setModel] = useState(() => load("ss-model", "")),
    [draft, setDraft] = useState(""),
    [modal, setModal] = useState(null),
    [query, setQuery] = useState(""),
    [open, setOpen] = useState(0),
    [answer, setAnswer] = useState(null),
    [notes, setNotes] = useState(() => load("ss-notes", "")),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState("");
  const navigateView = (v) => {
    setView(v);
    setMobile(false);
  };
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    const dialog = document.querySelector("[role=dialog]");
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (
      dialog?.querySelector("input, textarea") ||
      dialog?.querySelector("button")
    )?.focus();
    const handler = (e) => {
      if (e.key === "Escape") setModal(null);
      if (e.key === "Tab") {
        const elements = [
          ...dialog.querySelectorAll("button, input, textarea, [href]"),
        ].filter((el) => !el.disabled);
        const first = elements[0],
          last = elements.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = oldOverflow;
      previous?.focus();
    };
  }, [modal]);
  const store = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      setToast("Хранилище браузера недоступно. Экспортируйте записи в файл.");
    }
  };
  const notify = (t) => {
    setToast(t);
    window.setTimeout(() => setToast(""), 3500);
  };
  const go = (i) => {
    setTab(i);
    setView("course");
    setMobile(false);
    setOpen(0);
  };
  const toggleCheck = (i) => {
    const n = checked.includes(i)
      ? checked.filter((x) => x !== i)
      : [...checked, i];
    setChecked(n);
    store("ss-checks", n);
  };
  const complete = () => {
    if (!done.includes(tab)) {
      const n = [...done, tab];
      setDone(n);
      store("ss-progress", n);
    }
    if (tab < 4) go(tab + 1);
    else setModal("quiz");
  };
  const download = () => {
    const text = `SUBSTATION · Технический скил ABS/ESP\nУчебный материал. Не заменяет OEM-документацию.\nБлок: ${model || "не идентифицирован"}\n\n1. АРХИТЕКТУРА\n${architecture.map((x) => x.join(" — ")).join("\n")}\n\n2. DTC → ГИПОТЕЗА\n${failures.map((x) => x.join(" — ")).join("\n")}\n*Расшифровка зависит от производителя и подтипа.\n\n3. BENCH TESTING\nТочные номера +30, +15, GND, CAN-H и CAN-L неизвестны до сверки OEM-схемы. Универсальной распиновки и нормы тока нет. Подключение запрещено до подтверждения схемы. Питание с ограничением тока по документации; силовую цепь насоса не активировать.\n\n4. TEST POINTS\nНайти PMIC по маркировке. Сначала проверить замыкания при снятом питании. Затем вход PMIC и его выходные конденсаторы относительно сигнальной массы. Линии 5 / 3,3 / 1,2 В — возможные, не обязательные; номиналы сверить с даташитом. Не подавать питание в неизвестную линию.\n\n5. БЕЗОПАСНОСТЬ\nСброс давления и демонтаж по OEM. ESD-защита, вытяжка, контроль глубины вскрытия. Не снимать гель и не паять алюминиевый бондинг обычным припоем. Универсального профиля пайки нет. Перед записью памяти — повторные чтения, сравнение, оригинал, кодировки. После ремонта — OEM-проверка тормозной системы.\n\nЗаметки мастера:\n${notes}`;
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "substation-abs-skill.txt";
    a.click();
    URL.revokeObjectURL(url);
    notify("Справочник сохранён в файл");
  };
  return (
    <div className="app">
      {mobile && (
        <button
          className="mobile-shade"
          aria-label="Закрыть меню"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            go(0);
          }}
        >
          <span className="brand-icon">
            <Zap size={22} fill="currentColor" />
          </span>
          SUBSTATION<span className="brand-dot">®</span>
        </a>
        <div className="workspace">
          <span className="workspace-icon">
            <CircuitBoard size={19} />
          </span>
          <div>
            Лаборатория мастера<small>Ваше рабочее пространство</small>
          </div>
          <ChevronDown size={14} />
        </div>
        <div className="nav-label">ОБУЧЕНИЕ</div>
        <nav>
          <button
            className={view === "course" ? "nav-item active" : "nav-item"}
            onClick={() => navigateView("course")}
          >
            <BookOpen size={19} />
            Мои курсы<span className="count">1</span>
          </button>
          <button
            className={view === "library" ? "nav-item active" : "nav-item"}
            onClick={() => navigateView("library")}
          >
            <Layers3 size={19} />
            База знаний
          </button>
          <button
            className="nav-item"
            onClick={() => {
              setModal("practice");
            }}
          >
            <FlaskConical size={19} />
            Практикум
            <span className="nav-dot" />
          </button>
          <button
            className={view === "notes" ? "nav-item active" : "nav-item"}
            onClick={() => navigateView("notes")}
          >
            <FileText size={19} />
            Мои заметки
          </button>
        </nav>
        <div className="sidebar-divider" />
        <div className="nav-label course-label">
          ТЕКУЩИЙ КУРС<span>01</span>
        </div>
        <button className="current-course" onClick={() => go(0)}>
          <span className="tiny-icon">
            <Cpu size={18} />
          </span>
          <span>
            Ремонт блоков ABS<small>Базовый → продвинутый</small>
          </span>
        </button>
        <div className="lesson-nav">
          {sections.map((s, i) => (
            <button
              key={s.title}
              className={tab === i && view === "course" ? "selected" : ""}
              onClick={() => go(i)}
            >
              <span
                className={
                  done.includes(i) ? "lesson-index finished" : "lesson-index"
                }
              >
                {done.includes(i) ? (
                  <Check size={12} />
                ) : (
                  String(i + 1).padStart(2, "0")
                )}
              </span>
              {s.title}
              {tab === i && view === "course" && (
                <span className="little-green" />
              )}
            </button>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="approach">
            <span>
              <Sparkles size={16} /> LEARN BY DOING
            </span>
            <p>
              Понимать. Измерять.
              <br />
              Ремонтировать.
            </p>
            <small>От первых принципов — к практике.</small>
          </div>
          <button className="help" onClick={() => setModal("help")}>
            <CircleHelp size={18} />
            Помощь и обратная связь
            <ExternalLink size={13} />
          </button>
          <div className="profile">
            <div className="avatar">ИМ</div>
            <div>
              Инженер-мастер<small>Личное пространство</small>
            </div>
            <span className="online" />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="crumb">
            <button
              className="mobile-toggle"
              aria-label="Открыть меню"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={20} />
            </button>
            <span>Обучение</span>
            <ChevronRight size={13} />
            <span>Мои курсы</span>
            <ChevronRight size={13} />
            <strong>Ремонт блоков ABS</strong>
          </div>
          <div className="header-actions">
            <button
              aria-label="Поиск по курсу"
              onClick={() => setModal("search")}
            >
              <Search size={19} />
            </button>
            <span className="header-line" />
            <span className="system-status">
              <i />
              Лаборатория онлайн
            </span>
          </div>
        </header>
        <main>
          <div className="page-kicker">
            <span>
              <span className="green-line" />
              ИНЖЕНЕРНАЯ ПРАКТИКА
            </span>
            <span className="course-id">КУРС / AE–001</span>
          </div>
          <div className="title-row">
            <div>
              <h1>
                {view === "notes"
                  ? "Заметки мастера"
                  : view === "library"
                    ? "База знаний"
                    : "Ремонт блоков ABS"}
              </h1>
              <p className="subtitle">
                С нуля до уверенной диагностики. Через понимание и практику.
              </p>
            </div>
            <button
              className={`icon-button bookmark ${saved ? "is-saved" : ""}`}
              title={saved ? "Убрать из избранного" : "Сохранить курс"}
              aria-label="Сохранить курс"
              onClick={() => {
                setSaved(!saved);
                store("ss-bookmark", !saved);
                notify(
                  saved
                    ? "Курс убран из избранного"
                    : "Курс добавлен в избранное",
                );
              }}
            >
              <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
            </button>
          </div>
          {view === "course" ? (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="eyebrow">
                    <span className="green-tag">ПРАКТИЧЕСКИЙ КУРС</span>
                    <span className="hero-level">БАЗОВЫЙ → PRO</span>
                  </div>
                  <h2>
                    Не меняй детали.
                    <br />
                    Понимай систему.
                  </h2>
                  <p>
                    Изучите архитектуру ABS, научитесь читать
                    <br className="desktop-break" /> неисправности и проверять
                    гипотезы измерениями.
                  </p>
                  <div className="hero-meta">
                    <span>
                      <BookOpen size={15} />5 модулей
                    </span>
                    <span>
                      <Clock3 size={15} />1 ч 55 мин
                    </span>
                    <span>
                      <Wrench size={15} />4 шага практики
                    </span>
                  </div>
                  <button
                    className="primary hero-button"
                    onClick={() =>
                      document
                        .getElementById("lesson")
                        .scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    Продолжить обучение
                    <ArrowRight size={17} />
                  </button>
                </div>
                <div className="hero-photo">
                  <img
                    src="/abs-workbench.png"
                    alt="Учебная иллюстрация открытого электронного блока ABS на антистатическом рабочем столе"
                  />
                  <div className="photo-vignette" />
                  <div className="photo-badge">
                    <span className="crosshair">⌖</span> ABS / ESP CONTROL UNIT
                  </div>
                  <span className="photo-caption">
                    УЧЕБНАЯ ИЛЛЮСТРАЦИЯ · НЕ ЭТАЛОН ПЛАТЫ
                  </span>
                </div>
              </section>
              <div className="course-overview">
                <div className="overview-heading">
                  <div className="overview-icon">
                    <GraduationCap size={21} />
                  </div>
                  <div>
                    <strong>Ваш путь к результату</strong>
                    <small>Теория, которая работает на вашем столе</small>
                  </div>
                </div>
                <div className="progress-area">
                  <div>
                    <span>Прогресс курса</span>
                    <strong>
                      {Math.round((done.length / 5) * 100)}
                      <em>%</em>
                    </strong>
                  </div>
                  <div className="progress-track">
                    <i style={{ width: `${(done.length / 5) * 100}%` }} />
                  </div>
                </div>
                <div className="completed-label">
                  <CheckCheck size={17} />
                  <span>
                    <strong>{done.length} из 5</strong>
                    <small>модулей пройдено</small>
                  </span>
                </div>
              </div>
              <div className="content-grid" id="lesson">
                <section className="lesson-content">
                  <div className="section-topline">
                    <h3>Программа курса</h3>
                    <span>ПОШАГОВО. ПО СУЩЕСТВУ.</span>
                  </div>
                  <div
                    className="tabs"
                    role="tablist"
                    aria-label="Разделы курса"
                  >
                    {sections.map((s, i) => (
                      <button
                        key={s.short}
                        role="tab"
                        aria-selected={tab === i}
                        onClick={() => go(i)}
                        className={tab === i ? "active" : ""}
                      >
                        <s.icon size={16} />
                        <span>{s.short}</span>
                      </button>
                    ))}
                  </div>
                  <article className="lesson-card">
                    <div className="lesson-heading">
                      <div>
                        <div className="module-label">
                          МОДУЛЬ {String(tab + 1).padStart(2, "0")}{" "}
                          <span>/ 05</span>
                        </div>
                        <h2>{sections[tab].title}</h2>
                        <p>{sections[tab].desc}</p>
                      </div>
                      <span className="time-pill">
                        <Clock3 size={13} />
                        {sections[tab].time}
                      </span>
                    </div>
                    {tab === 0 && (
                      <>
                        <div className="info-box">
                          <span>
                            <CircuitBoard size={19} />
                          </span>
                          <p>
                            <strong>
                              Сначала — система. Потом — паяльник.
                            </strong>{" "}
                            Разберите путь питания и сигнала. Каждый компонент
                            решает конкретную задачу.
                          </p>
                        </div>
                        <div className="diagram">
                          <div className="diagram-label">
                            ФУНКЦИОНАЛЬНАЯ СХЕМА <span>ОБЩИЙ ПРИНЦИП</span>
                          </div>
                          <div className="diagram-flow">
                            <div className="diagram-node">
                              <Zap size={20} />
                              <strong>Питание</strong>
                              <small>Клеммы 30 / 15*</small>
                            </div>
                            <ArrowRight className="flow-arrow" size={18} />
                            <div className="diagram-node">
                              <SlidersHorizontal size={20} />
                              <strong>PMIC</strong>
                              <small>Внутренние линии</small>
                            </div>
                            <ArrowRight className="flow-arrow" size={18} />
                            <div className="diagram-node highlighted">
                              <Cpu size={21} />
                              <strong>MCU</strong>
                              <small>Логика управления</small>
                            </div>
                            <ArrowRight className="flow-arrow" size={18} />
                            <div className="diagram-node">
                              <Settings2 size={20} />
                              <strong>Драйверы</strong>
                              <small>Клапаны · насос</small>
                            </div>
                          </div>
                          <div className="diagram-foot">
                            <span>CAN-трансивер ↔ MCU ↔ EEPROM / Flash</span>
                            <span>* Зависит от исполнения</span>
                          </div>
                        </div>
                        <h4 className="subheading">
                          Пять ключевых узлов{" "}
                          <span>Нажмите, чтобы изучить</span>
                        </h4>
                        <div className="components">
                          {architecture.map((x, i) => (
                            <div
                              className={`component ${open === i ? "expanded" : ""}`}
                              key={x[0]}
                            >
                              <button
                                onClick={() => setOpen(open === i ? -1 : i)}
                                aria-expanded={open === i}
                              >
                                <span className="component-code">{x[0]}</span>
                                <strong>{x[1]}</strong>
                                <ChevronDown size={16} />
                              </button>
                              {open === i && (
                                <div className="component-detail">
                                  <p>{x[2]}</p>
                                  <small>{x[3]}</small>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {tab === 1 && (
                      <>
                        <div className="info-box amber">
                          <ShieldCheck size={20} />
                          <p>
                            <strong>DTC — симптом, а не диагноз.</strong>{" "}
                            Расшифровка зависит от OEM, подтипа и версии ПО.
                            Бондинг, MOSFET и память нельзя обвинять только по
                            коду.
                          </p>
                        </div>
                        <div className="faults">
                          {failures.map((x, i) => (
                            <div className="fault" key={x[0]}>
                              <button
                                onClick={() => setOpen(open === i ? -1 : i)}
                                aria-expanded={open === i}
                              >
                                <code>{x[0]}</code>
                                <strong>{x[1]}</strong>
                                <ChevronDown size={16} />
                              </button>
                              {open === i && (
                                <div>
                                  <p>
                                    <b>Возможная цепь:</b> {x[2]}
                                  </p>
                                  <p>
                                    <b>Как проверить:</b> {x[3]}
                                  </p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                        <p className="footnote">
                          * Не универсальная OEM-расшифровка. Выгоревшая
                          подтяжка или трещина бондинга подтверждаются схемой,
                          осмотром и измерениями, а не названием ошибки.
                        </p>
                      </>
                    )}
                    {tab === 2 && (
                      <>
                        <div className="info-box amber">
                          <LockKeyhole size={20} />
                          <p>
                            <strong>
                              Точная распиновка пока не определена.
                            </strong>{" "}
                            Нужны OEM/Bosch/ATE номер, ревизия и вид разъёма. Не
                            подключайте блок по фотографии похожей модели.
                          </p>
                        </div>
                        <DataTable
                          headers={["Цепь", "Назначение", "Номер контакта"]}
                          rows={[
                            [
                              "+30",
                              "Постоянное питание",
                              "Требуется OEM-схема",
                            ],
                            [
                              "+15 / wake-up",
                              "Зажигание / пробуждение",
                              "Зависит от исполнения",
                            ],
                            [
                              "GND",
                              "Силовая / сигнальная масса",
                              "Проверить все массы",
                            ],
                            [
                              "CAN-H / CAN-L",
                              "Диагностика и обмен",
                              "Требуется OEM-схема",
                            ],
                          ]}
                        />
                        <h4>Последовательность запуска</h4>
                        <ol className="steps">
                          <li>
                            Сохранить исходную диагностику. Отключить питание;
                            проверить короткие замыкания и полярность.
                          </li>
                          <li>
                            Сверить схему, вид разъёма, силовые и логические
                            цепи. Использовать защищённый стенд с
                            предохранителем.
                          </li>
                          <li>
                            Задать питание и ограничение тока по документации
                            блока. Не угадывать номинал предохранителя или ток.
                          </li>
                          <li>
                            Подключить диагностическую сеть по её схеме.
                            Согласование и шлюз зависят от стенда; около 60 Ом
                            между H/L характерно только для сети с двумя
                            терминаторами 120 Ом, питание выключено.
                          </li>
                          <li>
                            Подать питание и записать профиль тока, напряжения и
                            ответ диагностики. При нагреве или ограничении тока
                            сразу отключить.
                          </li>
                        </ol>
                        <div className="plain-note">
                          <Gauge size={19} />
                          <p>
                            <b>Ток покоя / инициализации:</b> универсальной
                            нормы нет. Сравнивайте с документацией или исправным
                            блоком того же номера и ПО. Насос и клапаны без
                            безопасной гидравлической оснастки не активировать.
                          </p>
                        </div>
                      </>
                    )}
                    {tab === 3 && (
                      <>
                        <div className="info-box">
                          <Target size={20} />
                          <p>
                            <strong>Измеряйте от входа к нагрузке.</strong>{" "}
                            Обозначения TP и номера конденсаторов можно нанести
                            только после получения фото вашей платы.
                          </p>
                        </div>
                        <DataTable
                          headers={["Узел / точка", "Что измерить", "Ожидание"]}
                          rows={[
                            [
                              "Вход PMIC",
                              "Входной фильтрующий конденсатор",
                              "По схеме питания",
                            ],
                            [
                              "Выходы PMIC / LDO",
                              "Выходные конденсаторы стабилизаторов",
                              "5 В / 3,3 В — если предусмотрены",
                            ],
                            [
                              "Питание ядра MCU",
                              "Развязка у MCU / DC–DC",
                              "1,2 В или другое по даташиту",
                            ],
                            [
                              "CAN-трансивер",
                              "Конденсатор питания VCC / VIO",
                              "Согласно маркировке микросхемы",
                            ],
                            [
                              "RESET / clock",
                              "Сигнал сброса, тактирование",
                              "По даташиту, осциллографом",
                            ],
                          ]}
                        />
                        <h4>Порядок измерений</h4>
                        <ol className="steps">
                          <li>
                            Без питания: осмотр, поиск массы и измерение
                            сопротивления линий. Низкое сопротивление ядра не
                            всегда означает КЗ.
                          </li>
                          <li>
                            Идентифицировать PMIC и стабилизаторы, проследить
                            дорожки до конденсаторов. Не считать каждый
                            конденсатор выходным.
                          </li>
                          <li>
                            Под питанием: измерять напряжение относительно
                            подтверждённой сигнальной массы изолированным щупом.
                          </li>
                          <li>
                            Проверить пульсации осциллографом. Учитывать
                            заземление прибора; не замкнуть узлы земляным
                            зажимом.
                          </li>
                        </ol>
                        <p className="footnote">
                          5 / 3,3 / 1,2 В — примеры доменов, а не спецификация
                          конкретного ABS. Не инжектировать напряжение в
                          неизвестную линию.
                        </p>
                      </>
                    )}
                    {tab === 4 && (
                      <>
                        <div className="info-box amber">
                          <ShieldCheck size={20} />
                          <p>
                            <strong>ABS — система безопасности.</strong>{" "}
                            Успешная связь на столе не подтверждает исправность
                            тормозов. Дорожные испытания неисправного блока
                            недопустимы.
                          </p>
                        </div>
                        {[
                          [
                            "Вскрытие корпуса",
                            "До демонтажа — сброс давления по OEM-процедуре. Определить шов и расположение платы. Ограничить глубину инструмента; стружка и усилие способны повредить проводники.",
                          ],
                          [
                            "Гель, компаунд и бондинг",
                            "Состав покрытия неизвестен без идентификации. Не применять случайные растворители и не тянуть гель с проводников. Алюминиевый wire bonding требует специализированной сварки; обычная пайка не равноценна.",
                          ],
                          [
                            "Пайка и температурный профиль",
                            "Универсальной температуры нет: учитывать корпус, сплав, покрытие и даташит. Контролировать термопарой, применять нижний подогрев при обоснованной необходимости, ограничить время нагрева. Не греть весь модуль вслепую.",
                          ],
                          [
                            "ESD и рабочее место",
                            "Антистатический коврик, исправный браслет с защитным сопротивлением, общая ESD-точка, вытяжка. Силовые цепи обесточить. Не работать с накопленной энергией гидравлики.",
                          ],
                          [
                            "Чтение памяти и кодировки",
                            "Сначала сохранить кодировки и идентификаторы. Читать при стабильном питании, в правильном режиме; сравнить повторные чтения и хэши. ISP может подпитать MCU через сигнальные линии. Защита чтения может вызвать стирание. Не снимать её без документации.",
                          ],
                          [
                            "Приёмка после ремонта",
                            "Проверить герметизацию и совместимость. Выполнить OEM-кодирование, базовые установки, удаление воздуха и функциональные проверки на безопасном стенде у квалифицированного специалиста.",
                          ],
                        ].map((x, i) => (
                          <div className="safety-item" key={x[0]}>
                            <span>{String(i + 1).padStart(2, "0")}</span>
                            <div>
                              <h4>{x[0]}</h4>
                              <p>{x[1]}</p>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                    <div className="lesson-footer">
                      <span>
                        <Check size={15} />
                        {done.includes(tab)
                          ? "Модуль пройден"
                          : "Разобрались? Закрепите результат."}
                      </span>
                      <button className="primary" onClick={complete}>
                        {tab === 4
                          ? "Завершить и проверить себя"
                          : "Изучено. Следующий модуль"}
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </article>
                </section>
                <aside className="right-column">
                  <div className="device-card">
                    <div className="card-eyebrow">
                      <span className="square-dot" />
                      РАБОЧИЙ ОБЪЕКТ
                      <Settings2 size={15} />
                    </div>
                    <div className="device-title">
                      <div className="device-icon">
                        <CircuitBoard size={25} />
                      </div>
                      <div>
                        <h3>{model || "Блок ABS / ESP"}</h3>
                        <span>
                          {model
                            ? "Номер указан пользователем"
                            : "Модель не выбрана"}
                        </span>
                      </div>
                    </div>
                    <p>
                      Распиновка, компоненты и нормы измерений зависят от
                      ревизии блока.
                    </p>
                    <button
                      className="outline-button"
                      onClick={() => {
                        setDraft(model);
                        setModal("model");
                      }}
                    >
                      <Plus size={16} />
                      {model ? "Изменить номер блока" : "Указать модель блока"}
                      <ArrowRight size={15} />
                    </button>
                    <div className="device-warning">
                      <LockKeyhole size={13} />
                      <span>Распиновка — после идентификации</span>
                    </div>
                  </div>
                  <div className="practice-card">
                    <div className="card-eyebrow">
                      <span>
                        <FlaskConical size={15} />
                        ПРАКТИКА № 01
                      </span>
                      <span className="live-tag">НА СТОЛЕ</span>
                    </div>
                    <h3>Знакомство с блоком</h3>
                    <p>
                      Подготовьте основу для точной и безопасной диагностики.
                    </p>
                    <div className="checklist">
                      {checks.map((c, i) => (
                        <label
                          key={c[0]}
                          className={checked.includes(i) ? "checked" : ""}
                        >
                          <input
                            type="checkbox"
                            checked={checked.includes(i)}
                            onChange={() => toggleCheck(i)}
                          />
                          <span className="custom-check">
                            {checked.includes(i) && <Check size={12} />}
                          </span>
                          <span>
                            <b>{c[0]}</b>
                            <small>{c[1]}</small>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="practice-bottom">
                      <span>{checked.length} / 4 выполнено</span>
                      <div className="mini-track">
                        <i style={{ width: `${checked.length * 25}%` }} />
                      </div>
                    </div>
                  </div>
                  <button className="resource-card" onClick={download}>
                    <span className="file-icon">
                      <FileText size={22} />
                    </span>
                    <span>
                      <b>Справочник инженера</b>
                      <small>Технический скил · TXT</small>
                    </span>
                    <ArrowDownToLine size={18} />
                  </button>
                  <div className="quote">
                    <span>“</span>
                    <p>
                      Вы не понимаете систему,
                      <br />
                      пока не попробовали
                      <br />
                      собрать её понимание с нуля.
                    </p>
                    <small>НАШ ПРИНЦИП ОБУЧЕНИЯ</small>
                  </div>
                </aside>
              </div>
            </>
          ) : view === "notes" ? (
            <section className="standalone-card">
              <div className="section-topline">
                <h3>Лабораторный журнал</h3>
                <span>СОХРАНЯЕТСЯ НА ЭТОМ УСТРОЙСТВЕ</span>
              </div>
              <p>
                Записывайте номер блока, условия измерений, DTC и проверенные
                гипотезы. Не храните персональные данные клиента.
              </p>
              <textarea
                aria-label="Заметки мастера"
                placeholder="Дата / номер блока / жалоба / измерение / результат…"
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  store("ss-notes", e.target.value);
                }}
              />
              <button className="primary" onClick={download}>
                <ArrowDownToLine size={17} />
                Скачать журнал и справочник
              </button>
            </section>
          ) : (
            <section className="library-grid">
              {sections.map((s, i) => (
                <button
                  className="library-card"
                  onClick={() => go(i)}
                  key={s.title}
                >
                  <s.icon size={26} />
                  <span>СПРАВОЧНИК / 0{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.desc}</p>
                  <span className="library-link">
                    Открыть материал
                    <ArrowRight size={17} />
                  </span>
                </button>
              ))}
            </section>
          )}
          <footer className="page-footer">
            <span>
              SUBSTATION <i>/</i> Знания, проверенные измерениями.
            </span>
            <span>
              <ShieldCheck size={13} />
              Обучение не заменяет OEM-документацию
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Закрыть"
              onClick={() => setModal(null)}
            >
              <X size={20} />
            </button>
            {modal === "model" ? (
              <>
                <div className="modal-symbol">
                  <CircuitBoard size={28} />
                </div>
                <h2 id="modal-title">Идентификация блока</h2>
                <p>
                  Укажите полный номер с наклейки Bosch, ATE или OEM. Например,
                  семейства Bosch 8.0 недостаточно для выбора распиновки.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.trim()) {
                      setModel(draft.trim());
                      store("ss-model", draft.trim());
                      setModal(null);
                      notify("Номер сохранён. Распиновка ещё не подтверждена.");
                    }
                  }}
                >
                  <label className="form-label">
                    Номер и ревизия блока
                    <input
                      autoFocus
                      required
                      maxLength={100}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Производитель · номер · HW / SW"
                    />
                  </label>
                  <div className="info-box amber">
                    <ShieldCheck size={19} />
                    <p>
                      Запись номера не подтверждает совместимость. Для проверки
                      подготовьте фото наклейки, обеих сторон платы и разъёма с
                      нумерацией. Автоматическое распознавание не используется.
                    </p>
                  </div>
                  <button className="primary" type="submit">
                    Сохранить рабочий объект
                    <Check size={16} />
                  </button>
                </form>
              </>
            ) : modal === "search" ? (
              <>
                <h2 id="modal-title">Поиск по курсу</h2>
                <div className="search-field">
                  <Search size={19} />
                  <input
                    autoFocus
                    aria-label="Поисковый запрос"
                    placeholder="Например, питание или CAN"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="search-results">
                  {sections
                    .filter((s, i) =>
                      (
                        s.title +
                        " " +
                        s.desc +
                        " " +
                        [
                          "MCU PMIC CAN EEPROM Flash питание микроконтроллер",
                          "DTC C0035 01130 01276 насос ошибки",
                          "CAN распиновка ток питание разъём",
                          "напряжение 5 3.3 1.2 конденсаторы",
                          "пайка память кодировки ESD",
                        ][i]
                      )
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    )
                    .map((s) => (
                      <button
                        key={s.title}
                        onClick={() => {
                          go(sections.indexOf(s));
                          setModal(null);
                        }}
                      >
                        <s.icon size={19} />
                        <span>
                          <b>{s.title}</b>
                          <small>{s.desc}</small>
                        </span>
                        <ArrowRight size={17} />
                      </button>
                    ))}
                  {query &&
                    !sections.some((s, i) =>
                      (
                        s.title +
                        " " +
                        s.desc +
                        " " +
                        [
                          "MCU PMIC CAN EEPROM Flash питание микроконтроллер",
                          "DTC C0035 01130 01276 насос ошибки",
                          "CAN распиновка ток питание разъём",
                          "напряжение 5 3.3 1.2 конденсаторы",
                          "пайка память кодировки ESD",
                        ][i]
                      )
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    ) && (
                      <p>
                        Ничего не найдено. Попробуйте «питание», «CAN» или
                        «DTC».
                      </p>
                    )}
                </div>
              </>
            ) : modal === "quiz" ? (
              <>
                <div className="modal-symbol">
                  <GraduationCap size={28} />
                </div>
                <h2 id="modal-title">Проверьте инженерное мышление</h2>
                <p>
                  Диагностика показывает 01276. Какой первый шаг наиболее
                  обоснован?
                </p>
                <div className="quiz-options">
                  {[
                    "Сразу заменить MOSFET насоса",
                    "Сохранить подтип DTC и проверить питание и цепь насоса по OEM-схеме",
                    "Загрузить дамп из похожего блока",
                  ].map((a, i) => (
                    <button
                      className={
                        answer === i ? (i === 1 ? "correct" : "incorrect") : ""
                      }
                      onClick={() => setAnswer(i)}
                      key={a}
                    >
                      <span>{String.fromCharCode(65 + i)}</span>
                      {a}
                    </button>
                  ))}
                </div>
                {answer !== null && (
                  <div
                    className={`quiz-feedback ${answer === 1 ? "success" : ""}`}
                  >
                    {answer === 1
                      ? "Верно. Сначала проверяем внешние цепи и измеряем, затем локализуем дефект. Это проверка знаний, не допуск к ремонту тормозных систем."
                      : "Пока нет. Код ошибки не доказывает отказ конкретного компонента. Начните с проверяемой гипотезы."}
                  </div>
                )}
              </>
            ) : modal === "practice" ? (
              <>
                <div className="modal-symbol">
                  <FlaskConical size={28} />
                </div>
                <h2 id="modal-title">Практикум: рабочее место</h2>
                <p>
                  Четыре шага до подачи питания. Отмечайте только реально
                  выполненные действия.
                </p>
                <div className="modal-checks">
                  {checks.map((c, i) => (
                    <label key={c[0]}>
                      <input
                        type="checkbox"
                        checked={checked.includes(i)}
                        onChange={() => toggleCheck(i)}
                      />
                      <span>
                        <b>{c[0]}</b>
                        <small>{c[1]}</small>
                      </span>
                    </label>
                  ))}
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    setModal(null);
                    go(2);
                  }}
                >
                  Перейти к проверке на столе
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                <div className="modal-symbol">
                  <CircleHelp size={28} />
                </div>
                <h2 id="modal-title">Ваша учебная лаборатория</h2>
                <p>
                  Проходите модули по порядку, проверяйте себя измерениями и
                  фиксируйте результаты в заметках. Прогресс сохраняется
                  локально в браузере.
                </p>
                <h4>Нужна конкретная схема?</h4>
                <p>
                  Подготовьте номер Bosch/ATE/OEM, HW/SW, фото наклейки, разъёма
                  и обеих сторон платы. Пока этих данных нет, модельные значения
                  остаются неподтверждёнными.
                </p>
                <div className="info-box amber">
                  <ShieldCheck size={20} />
                  <p>
                    Материал учебный. Для реального ремонта используйте
                    официальную сервисную документацию и безопасный
                    испытательный стенд.
                  </p>
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    setModal(null);
                    setView("notes");
                  }}
                >
                  Открыть заметки
                  <FileText size={16} />
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
function DataTable({ headers, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
