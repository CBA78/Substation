/**
 * Конвертер единиц измерения (СИ + популярные внесистемные) с русскими синонимами для голосовых команд.
 */

export type Dimension =
  | 'length'
  | 'area'
  | 'volume'
  | 'mass'
  | 'time'
  | 'speed'
  | 'temperature'
  | 'angle'
  | 'current'
  | 'voltage'
  | 'resistance'
  | 'conductance'
  | 'capacitance'
  | 'inductance'
  | 'frequency'
  | 'rotationalSpeed'
  | 'power'
  | 'apparentPower'
  | 'reactivePower'
  | 'energy'
  | 'force'
  | 'torque'
  | 'pressure'
  | 'charge'
  | 'magneticFlux'
  | 'magneticFluxDensity'
  | 'data'
  | 'luminousFlux'
  | 'illuminance'
  | 'luminousIntensity'
  | 'powerRatio'
  | 'percent';

export interface Unit {
  id: string;
  dim: Dimension;
  /** Название по-русски (именительный падеж, ед. число). */
  name: string;
  /** Символ для отображения. */
  symbol: string;
  /** Множитель перевода в базовую единицу размерности. */
  k: number;
  /** Аддитивная поправка (для температур: toBase = k*x + offset). */
  offset?: number;
  /** Словесные синонимы (нормализованные: lowercase, без ё). */
  aliases: string[];
}

export const DIMENSION_NAMES: Record<Dimension, string> = {
  length: 'Длина',
  area: 'Площадь',
  volume: 'Объём',
  mass: 'Масса',
  time: 'Время',
  speed: 'Скорость',
  temperature: 'Температура',
  angle: 'Угол',
  current: 'Ток',
  voltage: 'Напряжение',
  resistance: 'Сопротивление',
  conductance: 'Проводимость',
  capacitance: 'Ёмкость',
  inductance: 'Индуктивность',
  frequency: 'Частота',
  rotationalSpeed: 'Частота вращения',
  power: 'Активная мощность',
  apparentPower: 'Полная мощность',
  reactivePower: 'Реактивная мощность',
  energy: 'Энергия',
  force: 'Сила',
  torque: 'Момент силы',
  pressure: 'Давление',
  charge: 'Электрический заряд',
  magneticFlux: 'Магнитный поток',
  magneticFluxDensity: 'Магнитная индукция',
  data: 'Информация',
  luminousFlux: 'Световой поток',
  illuminance: 'Освещённость',
  luminousIntensity: 'Сила света',
  powerRatio: 'Отношение мощностей',
  percent: 'Доля',
};

const PREFIXES: { p: string; name: string; k: number }[] = [
  { p: 'G', name: 'гига', k: 1e9 },
  { p: 'M', name: 'мега', k: 1e6 },
  { p: 'k', name: 'кило', k: 1e3 },
  { p: '', name: '', k: 1 },
  { p: 'm', name: 'милли', k: 1e-3 },
  { p: 'u', name: 'микро', k: 1e-6 },
  { p: 'n', name: 'нано', k: 1e-9 },
  { p: 'p', name: 'пико', k: 1e-12 },
];

/** Род словесных окончаний для автоматических синонимов (киловатт/киловатта…). */
type Gender = 'm' | 'f' | 'n';

function wordForms(stem: string, g: Gender): string[] {
  switch (g) {
    case 'm':
      return [stem, `${stem}а`, `${stem}ов`];
    case 'f':
      return [stem, `${stem}ы`, `${stem}`];
    case 'n':
      return [stem, `${stem}а`, `${stem}`];
  }
}

const CYR_PREFIX: Record<string, string> = { G: 'Г', M: 'М', k: 'к', m: 'м', u: 'мк', n: 'н', p: 'п', '': '' };
/** Префикс СИ в символе: кириллицей для кириллических единиц (кВт), латиницей для латинских (kΩ). */
function cyrPrefix(p: string, symbol: string): string {
  if (!p) return '';
  if (/[а-яёА-ЯЁ]/.test(symbol)) return CYR_PREFIX[p] ?? p;
  return p === 'u' ? 'µ' : p;
}

const OBLIQUE_SUFFIXES = ['ах', 'ях', 'ами', 'ями', 'ам', 'ям', 'ом', 'ем', 'ой', 'ей', 'ов', 'ев', 'ми', 'и', 'ы', 'а', 'я', 'у', 'ю', 'е', 'ь', 'й'];

/** Кандидаты формы слова для косвенных падежей («киловаттах» → «киловатт»). */
function stemForms(w: string): string[] {
  const out: string[] = [];
  for (const suf of OBLIQUE_SUFFIXES) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) out.push(w.slice(0, -suf.length));
  }
  return out;
}

function prefixed(
  dim: Dimension,
  idStem: string,
  symbol: string,
  nameStem: string,
  gender: Gender,
  prefixes: string[],
  extraAliases: Record<string, string[]> = {},
): Unit[] {
  return PREFIXES.filter((pr) => prefixes.includes(pr.p)).map((pr) => ({
    id: `${pr.p}${idStem}`,
    dim,
    name: `${pr.name}${nameStem}`,
    symbol: `${cyrPrefix(pr.p, symbol)}${symbol}`,
    k: pr.k,
    aliases: [
      `${pr.p}${idStem}`,
      ...wordForms(`${pr.name}${nameStem}`, gender),
      ...(extraAliases[pr.p] ?? []),
    ],
  }));
}

export const UNITS: Unit[] = [
  // ─── Длина ───
  ...prefixed('length', 'm', 'м', 'метр', 'm', ['n', 'u', 'm', 'c', 'd', '', 'k'], {
    c: ['см', 'сантиметр', 'сантиметра', 'сантиметров'],
    d: ['дм', 'дециметр', 'дециметра', 'дециметров'],
    m: ['мм', 'миллиметр', 'миллиметра', 'миллиметров'],
    k: ['км', 'километр', 'километра', 'километров'],
    '': ['м', 'метр', 'метра', 'метров', 'метру', 'метре', 'метрах'],
    u: ['мкм', 'микрон', 'микрона'],
    n: ['нм', 'нанометр', 'нанометра'],
  }),
  { id: 'in', dim: 'length', name: 'дюйм', symbol: 'дюйм', k: 0.0254, aliases: ['дюйм', 'дюйма', 'дюймов', 'inch', 'in'] },
  { id: 'ft', dim: 'length', name: 'фут', symbol: 'фут', k: 0.3048, aliases: ['фут', 'фута', 'футов', 'футы', 'feet', 'ft'] },
  { id: 'mi', dim: 'length', name: 'миля', symbol: 'миля', k: 1609.344, aliases: ['миля', 'мили', 'миль', 'mile', 'mi'] },

  // ─── Площадь ───
  { id: 'mm2', dim: 'area', name: 'квадратный миллиметр', symbol: 'мм²', k: 1e-6, aliases: ['мм2', 'мм²', 'квадратный миллиметр', 'квадратного миллиметра', 'квадратных миллиметров', 'миллиметр квадратный', 'миллиметра квадратного', 'миллиметров квадратных', 'квадратных мм'] },
  { id: 'cm2', dim: 'area', name: 'квадратный сантиметр', symbol: 'см²', k: 1e-4, aliases: ['см2', 'см²', 'квадратный сантиметр', 'квадратных сантиметров', 'сантиметров квадратных'] },
  { id: 'm2', dim: 'area', name: 'квадратный метр', symbol: 'м²', k: 1, aliases: ['м2', 'м²', 'квадратный метр', 'квадратного метра', 'квадратных метров', 'метров квадратных', 'метра квадратного'] },
  { id: 'km2', dim: 'area', name: 'квадратный километр', symbol: 'км²', k: 1e6, aliases: ['км2', 'км²', 'квадратный километр', 'квадратных километров'] },
  { id: 'ha', dim: 'area', name: 'гектар', symbol: 'га', k: 1e4, aliases: ['га', 'гектар', 'гектара', 'гектаров'] },
  { id: 'acre', dim: 'area', name: 'акр', symbol: 'акр', k: 4046.8564224, aliases: ['акр', 'акра', 'акров', 'acre'] },
  { id: 'in2', dim: 'area', name: 'квадратный дюйм', symbol: 'дюйм²', k: 0.00064516, aliases: ['квадратный дюйм', 'квадратных дюймов'] },

  // ─── Объём (база — литр) ───
  { id: 'L', dim: 'volume', name: 'литр', symbol: 'л', k: 1, aliases: ['л', 'литр', 'литра', 'литров', 'литре', 'l'] },
  { id: 'mL', dim: 'volume', name: 'миллилитр', symbol: 'мл', k: 1e-3, aliases: ['мл', 'миллилитр', 'миллилитра', 'миллилитров', 'ml'] },
  { id: 'm3', dim: 'volume', name: 'кубический метр', symbol: 'м³', k: 1000, aliases: ['м3', 'м³', 'кубометр', 'кубический метр', 'кубических метров', 'метров кубических', 'кубометра', 'кубометров'] },
  { id: 'cm3', dim: 'volume', name: 'кубический сантиметр', symbol: 'см³', k: 1e-3, aliases: ['см3', 'см³', 'кубический сантиметр', 'кубических сантиметров', 'сантиметров кубических'] },
  { id: 'gal', dim: 'volume', name: 'галлон (США)', symbol: 'гал', k: 3.785411784, aliases: ['галлон', 'галлона', 'галлонов', 'gal'] },
  { id: 'bbl', dim: 'volume', name: 'баррель', symbol: 'барр.', k: 158.987295, aliases: ['баррель', 'барреля', 'баррелей'] },

  // ─── Масса ───
  ...prefixed('mass', 'g', 'г', 'грамм', 'm', ['u', 'm', '', 'k'], {
    k: ['кг', 'килограмм', 'килограмма', 'килограммов', 'кило', 'килограмм'],
    m: ['мг', 'миллиграмм', 'миллиграмма'],
    '': ['г', 'грамм', 'грамма', 'граммов'],
  }),
  { id: 't', dim: 'mass', name: 'тонна', symbol: 'т', k: 1e6, aliases: ['т', 'тонна', 'тонны', 'тонн', 'тонну', 'тоннах'] },
  { id: 'lb', dim: 'mass', name: 'фунт', symbol: 'фунт', k: 453.59237, aliases: ['фунт', 'фунта', 'фунтов', 'фунты', 'lbs', 'lb'] },
  { id: 'oz', dim: 'mass', name: 'унция', symbol: 'унц.', k: 28.349523125, aliases: ['унция', 'унции', 'унций', 'oz'] },

  // ─── Время ───
  ...prefixed('time', 's', 'с', 'секунд', 'f', ['n', 'u', 'm', ''], {
    m: ['мс', 'миллисекунд', 'миллисекунды', 'миллисекунд'],
    u: ['мкс', 'микросекунд', 'микросекунды'],
    n: ['нс', 'наносекунд'],
    '': ['с', 'сек', 'секунд', 'секунда', 'секунды', 'секунд'],
  }),
  { id: 'min', dim: 'time', name: 'минута', symbol: 'мин', k: 60, aliases: ['мин', 'минут', 'минута', 'минуты', 'минуту', 'минутам'] },
  { id: 'h', dim: 'time', name: 'час', symbol: 'ч', k: 3600, aliases: ['ч', 'час', 'часа', 'часов', 'часу', 'часам'] },
  { id: 'd', dim: 'time', name: 'сутки', symbol: 'сут', k: 86400, aliases: ['сут', 'сутки', 'суток', 'день', 'дня', 'дней'] },

  // ─── Скорость ───
  { id: 'mps', dim: 'speed', name: 'метр в секунду', symbol: 'м/с', k: 1, aliases: ['м/с', 'метров в секунду', 'метра в секунду', 'метр в секунду'] },
  { id: 'kmh', dim: 'speed', name: 'километр в час', symbol: 'км/ч', k: 1 / 3.6, aliases: ['км/ч', 'километров в час', 'километра в час', 'километр в час', 'км ч'] },
  { id: 'mph', dim: 'speed', name: 'миля в час', symbol: 'миль/ч', k: 0.44704, aliases: ['миль в час', 'миля в час', 'mph', 'миль/ч'] },
  { id: 'kn', dim: 'speed', name: 'узел', symbol: 'уз', k: 0.514444, aliases: ['узел', 'узла', 'узлов', 'узл'] },

  // ─── Температура (особая: offset) ───
  { id: 'K', dim: 'temperature', name: 'кельвин', symbol: 'К', k: 1, aliases: ['кельвин', 'кельвина', 'кельвинов', 'к', 'k'] },
  { id: 'degC', dim: 'temperature', name: 'градус Цельсия', symbol: '°C', k: 1, offset: 273.15, aliases: ['градус цельсия', 'градуса цельсия', 'градусов цельсия', 'цельсия', 'цельси', '°c', '°с'] },
  { id: 'degF', dim: 'temperature', name: 'градус Фаренгейта', symbol: '°F', k: 5 / 9, offset: 459.67 * (5 / 9), /* K = F/1,8 + 255,372 */ aliases: ['градус фаренгейта', 'градуса фаренгейта', 'градусов фаренгейта', 'фаренгейт', 'фаренгейта', 'фаренгейтов', '°f', 'f'] },

  // ─── Угол ───
  { id: 'rad', dim: 'angle', name: 'радиан', symbol: 'рад', k: 1, aliases: ['рад', 'радиан', 'радиана', 'радиан', 'rad'] },
  { id: 'deg', dim: 'angle', name: 'градус', symbol: '°', k: Math.PI / 180, aliases: ['°', 'градус', 'градуса', 'градусов', 'deg'] },
  { id: 'turn', dim: 'angle', name: 'оборот', symbol: 'об.', k: 2 * Math.PI, aliases: ['оборот', 'оборота', 'оборотов', 'полный оборот'] },

  // ─── Ток ───
  ...prefixed('current', 'A', 'А', 'ампер', 'm', ['n', 'u', 'm', '', 'k'], {
    k: ['ка', 'килоампер', 'килоампера', 'килоампер'],
    m: ['ма', 'миллиампер', 'миллиампера', 'миллиампер'],
    u: ['мка', 'микроампер', 'микроампера'],
    '': ['а', 'ампер', 'ампера', 'ампер', 'амперам', 'amper', 'a'],
  }),

  // ─── Напряжение ───
  ...prefixed('voltage', 'V', 'В', 'вольт', 'm', ['u', 'm', '', 'k', 'M'], {
    M: ['мв', 'мегавольт', 'мегавольта', 'мегавольтов'],
    k: ['кв', 'киловольт', 'киловольта', 'киловольтов', 'киловольт'],
    m: ['милливольт', 'милливольта'],
    u: ['мкв', 'микровольт', 'микровольта'],
    '': ['в', 'вольт', 'вольта', 'вольтов', 'вольт', 'volt', 'v'],
  }),

  // ─── Сопротивление ───
  ...prefixed('resistance', 'Ohm', 'Ом', 'ом', 'm', ['u', 'm', '', 'k', 'M', 'G'], {
    G: ['гом', 'гигаом', 'гигаома'],
    M: ['мом', 'мегаом', 'мегаома', 'мегаом'],
    k: ['ком', 'килоом', 'килоома', 'килоом', 'килоомов'],
    m: ['мом', 'миллиом', 'миллиома'],
    u: ['мком', 'микроом', 'микроома'],
    '': ['ом', 'ома', 'омов', 'ом', 'ohm'],
  }),

  // ─── Проводимость ───
  ...prefixed('conductance', 'S', 'См', 'сименс', 'm', ['u', 'm', '', 'k'], {
    k: ['ксм', 'килосименс', 'килосименса'],
    m: ['мсм', 'миллисименс', 'миллисименса'],
    u: ['мксм', 'микросименс', 'микросименса'],
    '': ['сименс', 'сименса', 'сименов'],
  }),

  // ─── Ёмкость ───
  ...prefixed('capacitance', 'F', 'Ф', 'фарад', 'm', ['p', 'n', 'u', 'm', ''], {
    m: ['мф', 'миллифарад', 'миллифарада'],
    u: ['мкф', 'микрофарад', 'микрофарада', 'микрофарад'],
    n: ['нф', 'нанофарад', 'нанофарада'],
    p: ['пф', 'пикофарад', 'пикофарада'],
    '': ['ф', 'фарад', 'фарада', 'фарад', 'farad'],
  }),

  // ─── Индуктивность ───
  ...prefixed('inductance', 'H', 'Гн', 'генри', 'm', ['n', 'u', 'm', ''], {
    m: ['мгн', 'миллигенри', 'мг'],
    u: ['мкгн', 'микрогенри', 'мкг'],
    n: ['нгн', 'наногенри', 'нгенри', 'нг'],
    '': ['гн', 'генри', 'h'],
  }),

  // ─── Частота ───
  ...prefixed('frequency', 'Hz', 'Гц', 'герц', 'm', ['k', 'M', 'G', ''], {
    G: ['ггц', 'гигагерц', 'гигагерца'],
    M: ['мгц', 'мегагерц', 'мегагерца', 'мегагерц'],
    k: ['кгц', 'килогерц', 'килогерца', 'килогерц'],
    '': ['гц', 'герц', 'герца', 'герц', 'hz'],
  }),
  { id: 'rpm', dim: 'rotationalSpeed', name: 'оборот в минуту', symbol: 'об/мин', k: 1, aliases: ['об/мин', 'об мин', 'оборотов в минуту', 'оборот в минуту', 'оборотах в минуту', 'об/мин', 'rpm'] },
  { id: 'rps', dim: 'rotationalSpeed', name: 'оборот в секунду', symbol: 'об/с', k: 60, aliases: ['об/с', 'оборотов в секунду', 'оборот в секунду'] },

  // ─── Мощность ───
  ...prefixed('power', 'W', 'Вт', 'ватт', 'm', ['u', 'm', '', 'k', 'M', 'G'], {
    G: ['гвт', 'гигаватт', 'гигаватта'],
    M: ['мвт', 'мегаватт', 'мегаватта', 'мегаватт'],
    k: ['квт', 'киловатт', 'киловатта', 'киловатт', 'kw'],
    m: ['милливатт', 'милливатта'],
    u: ['мквт', 'микроватт', 'микроватта'],
    '': ['вт', 'ватт', 'ватта', 'ватт', 'w'],
  }),
  { id: 'hp', dim: 'power', name: 'лошадиная сила (метрическая)', symbol: 'л.с.', k: 735.49875, aliases: ['л.с.', 'лс', 'лошадиная сила', 'лошадиные силы', 'лошадиных сил', 'лошадок', 'лошадиная', 'лошадиных', 'лошадь'] },
  { id: 'hpM', dim: 'power', name: 'лошадиная сила (механическая)', symbol: 'hp', k: 745.6998715823, aliases: ['hp', 'bhp'] },
  { id: 'BTUh', dim: 'power', name: 'BTU в час', symbol: 'BTU/ч', k: 0.29307107, aliases: ['btu/h', 'бту в час', 'btu ч', 'бту/ч'] },
  { id: 'kcalh', dim: 'power', name: 'килокалория в час', symbol: 'ккал/ч', k: 1.163, aliases: ['ккал/ч', 'килокалорий в час', 'килокалория в час', 'ккал ч'] },

  // ─── Полная и реактивная мощность ───
  ...prefixed('apparentPower', 'VA', 'ВА', 'вольт-ампер', 'm', ['', 'k', 'M'], {
    M: ['мва', 'мегавольт-ампер', 'мегавольт-ампера', 'мегавольт-ампер', 'мегавольтампер'],
    k: ['ква', 'киловольт-ампер', 'киловольт-ампера', 'киловольт-ампер', 'киловольтампер', 'ква'],
    '': ['ва', 'вольт-ампер', 'вольт-ампера', 'вольт-ампер', 'ва'],
  }),
  ...prefixed('reactivePower', 'var', 'вар', 'вар', 'm', ['', 'k', 'M'], {
    M: ['мвар', 'мегавар', 'мегавара', 'мегавар'],
    k: ['квар', 'киловар', 'киловара', 'киловар', 'квар'],
    '': ['вар', 'вара', 'вар'],
  }),

  // ─── Энергия ───
  ...prefixed('energy', 'J', 'Дж', 'джоуль', 'm', ['m', '', 'k', 'M'], {
    M: ['мдж', 'мегаджоуль', 'мегаджоуля'],
    k: ['кдж', 'килоджоуль', 'килоджоуля', 'килоджоулей'],
    m: ['миллиджоуль', 'миллиджоуля'],
    '': ['дж', 'джоуль', 'джоуля', 'джоулей', 'j'],
  }),
  { id: 'Wh', dim: 'energy', name: 'ватт-час', symbol: 'Вт·ч', k: 3600, aliases: ['вт-ч', 'ватт-час', 'ватт-часа', 'ватт-часов', 'wh'] },
  { id: 'kWh', dim: 'energy', name: 'киловатт-час', symbol: 'кВт·ч', k: 3.6e6, aliases: ['квт-ч', 'квтч', 'киловатт-час', 'киловатт-часа', 'киловатт-часов', 'киловатт час', 'kwh'] },
  { id: 'MWh', dim: 'energy', name: 'мегаватт-час', symbol: 'МВт·ч', k: 3.6e9, aliases: ['мвт-ч', 'мегаватт-час', 'мегаватт-часа', 'мегаватт-часов'] },
  { id: 'cal', dim: 'energy', name: 'калория', symbol: 'кал', k: 4.1868, aliases: ['кал', 'калория', 'калории', 'калорий'] },
  { id: 'kcal', dim: 'energy', name: 'килокалория', symbol: 'ккал', k: 4186.8, aliases: ['ккал', 'килокалория', 'килокалории', 'килокалорий'] },
  { id: 'BTU', dim: 'energy', name: 'BTU', symbol: 'BTU', k: 1055.05585262, aliases: ['btu', 'бту', 'btus'] },
  { id: 'eV', dim: 'energy', name: 'электронвольт', symbol: 'эВ', k: 1.602176634e-19, aliases: ['эв', 'электронвольт', 'электронвольта', 'электронвольтов', 'ev'] },

  // ─── Сила и момент ───
  ...prefixed('force', 'N', 'Н', 'ньютон', 'm', ['m', '', 'k', 'M'], {
    M: ['мн', 'меганьютон', 'меганьютона'],
    k: ['кн', 'килоньютон', 'килоньютона', 'килоньютонов'],
    m: ['миллиньютон', 'миллиньютона'],
    '': ['н', 'ньютон', 'ньютона', 'ньютонов', 'n'],
  }),
  { id: 'kgf', dim: 'force', name: 'килограмм-сила', symbol: 'кгс', k: 9.80665, aliases: ['кгс', 'килограмм-сила', 'килограмм силы', 'килограммсил', 'килограмм-сил'] },
  { id: 'lbf', dim: 'force', name: 'фунт-сила', symbol: 'lbf', k: 4.4482216153, aliases: ['lbf', 'фунт-сила', 'фунт силы'] },
  ...prefixed('torque', 'Nm', 'Н·м', 'ньютон-метр', 'm', ['m', '', 'k'], {
    k: ['кн-м', 'килоньютон-метр', 'килоньютон-метра'],
    m: ['мн-м', 'миллиньютон-метр'],
    '': ['н-м', 'ньютон-метр', 'ньютон-метра', 'ньютон-метров', 'н·м', 'nm'],
  }),
  { id: 'kgfm', dim: 'torque', name: 'килограмм-сила-метр', symbol: 'кгс·м', k: 9.80665, aliases: ['кгс-м', 'кгсм', 'килограмм-сила метр', 'килограмм-силометр', 'кгс·м'] },
  { id: 'lbft', dim: 'torque', name: 'фунт-сила-фут', symbol: 'lbf·ft', k: 1.3558179483, aliases: ['lbf-ft', 'фунт-фут', 'фунто-фут', 'lbft'] },

  // ─── Давление ───
  ...prefixed('pressure', 'Pa', 'Па', 'паскаль', 'm', ['m', '', 'k', 'M', 'G'], {
    G: ['гпа', 'гигапаскаль', 'гигапаскаля'],
    M: ['мпа', 'мегапаскаль', 'мегапаскаля', 'мегапаскалей'],
    k: ['кпа', 'килопаскаль', 'килопаскаля', 'килопаскалей'],
    m: ['миллипаскаль', 'миллипаскаля'],
    '': ['па', 'паскаль', 'паскаля', 'паскалей', 'pa'],
  }),
  { id: 'bar', dim: 'pressure', name: 'бар', symbol: 'бар', k: 1e5, aliases: ['бар', 'бара', 'баров', 'bar'] },
  { id: 'mbar', dim: 'pressure', name: 'миллибар', symbol: 'мбар', k: 100, aliases: ['мбар', 'миллибар', 'миллибара', 'миллибаров'] },
  { id: 'atm', dim: 'pressure', name: 'атмосфера', symbol: 'атм', k: 101325, aliases: ['атм', 'атмосфера', 'атмосферы', 'атмосфер', 'атмосфера'] },
  { id: 'mmHg', dim: 'pressure', name: 'миллиметр ртутного столба', symbol: 'мм рт. ст.', k: 133.322368421, aliases: ['мм рт ст', 'мм ртутного столба', 'миллиметров ртутного столба', 'миллиметр ртутного столба', 'торр', 'torr', 'mmhg'] },
  { id: 'psi', dim: 'pressure', name: 'фунт на квадратный дюйм', symbol: 'psi', k: 6894.757293168, aliases: ['psi', 'пси', 'фунтов на квадратный дюйм', 'фунт на квадратный дюйм'] },
  { id: 'kgfcm2', dim: 'pressure', name: 'килограмм-сила на см²', symbol: 'кгс/см²', k: 98066.5, aliases: ['кгс/см2', 'кгс/см²', 'килограмм силы на квадратный сантиметр', 'техническая атмосфера', 'ат'] },

  // ─── Заряд ───
  ...prefixed('charge', 'C', 'Кл', 'кулон', 'm', ['n', 'u', 'm', '', 'k'], {
    k: ['ккл', 'килокулон'],
    m: ['мкл', 'милликулон'],
    u: ['мккл', 'микрокулон'],
    n: ['нкл', 'нанокулон'],
    '': ['кл', 'кулон', 'кулона', 'кулонов', 'c'],
  }),
  { id: 'Ah', dim: 'charge', name: 'ампер-час', symbol: 'А·ч', k: 3600, aliases: ['а-ч', 'ач', 'ампер-час', 'ампер-часа', 'ампер-часов', 'ах', 'ah'] },
  { id: 'mAh', dim: 'charge', name: 'миллиампер-час', symbol: 'мА·ч', k: 3.6, aliases: ['ма-ч', 'мач', 'мач', 'миллиампер-час', 'миллиампер-часа', 'миллиампер-часов', 'mah'] },

  // ─── Магнетизм ───
  ...prefixed('magneticFlux', 'Wb', 'Вб', 'вебер', 'm', ['n', 'u', 'm', '', 'k'], {
    k: ['квб', 'киловебер'],
    m: ['мвб', 'милливебер'],
    u: ['мквб', 'микровебер'],
    n: ['нвб', 'нановебер'],
    '': ['вб', 'вебер', 'вебера', 'вебер', 'wb'],
  }),
  { id: 'Mx', dim: 'magneticFlux', name: 'максвелл', symbol: 'Мкс', k: 1e-8, aliases: ['мкс', 'максвелл', 'максвелла', 'максвелл'] },
  ...prefixed('magneticFluxDensity', 'T', 'Тл', 'тесла', 'f', ['n', 'u', 'm', '', 'k'], {
    k: ['ктл', 'килотесла'],
    m: ['мтл', 'миллитесла', 'мтл'],
    u: ['мктл', 'микротесла'],
    n: ['нтл', 'нанотесла'],
    '': ['тл', 'тесла', 'тесла', 'тесл', 't'],
  }),
  { id: 'Gs', dim: 'magneticFluxDensity', name: 'гаусс', symbol: 'Гс', k: 1e-4, aliases: ['гс', 'гаусс', 'гаусса', 'гаусс'] },

  // ─── Свет ───
  { id: 'lm', dim: 'luminousFlux', name: 'люмен', symbol: 'лм', k: 1, aliases: ['лм', 'люмен', 'люмена', 'люменов', 'lm'] },
  ...prefixed('illuminance', 'lx', 'лк', 'люкс', 'm', ['', 'k'], { k: ['клк', 'килолюкс'], '': ['лк', 'люкс', 'люкса', 'люксов', 'lx'] }),
  { id: 'cd', dim: 'luminousIntensity', name: 'кандела', symbol: 'кд', k: 1, aliases: ['кд', 'кандела', 'канделы', 'кандел', 'cd'] },

  // ─── Информация ───
  { id: 'bit', dim: 'data', name: 'бит', symbol: 'бит', k: 1 / 8, aliases: ['бит', 'бита', 'битов', 'bit'] },
  { id: 'B', dim: 'data', name: 'байт', symbol: 'Б', k: 1, aliases: ['байт', 'байта', 'байтов', 'байте', 'b'] },
  { id: 'KB', dim: 'data', name: 'килобайт', symbol: 'кБ', k: 1e3, aliases: ['кб', 'килобайт', 'килобайта', 'килобайтов', 'kb'] },
  { id: 'MB', dim: 'data', name: 'мегабайт', symbol: 'МБ', k: 1e6, aliases: ['мб', 'мегабайт', 'мегабайта', 'мегабайтов', 'mb'] },
  { id: 'GB', dim: 'data', name: 'гигабайт', symbol: 'ГБ', k: 1e9, aliases: ['гб', 'гигабайт', 'гигабайта', 'гигабайтов', 'gb'] },
  { id: 'TB', dim: 'data', name: 'терабайт', symbol: 'ТБ', k: 1e12, aliases: ['тб', 'терабайт', 'терабайта', 'терабайтов', 'tb'] },
  { id: 'KiB', dim: 'data', name: 'кибибайт', symbol: 'КиБ', k: 1024, aliases: ['киб', 'кибибайт', 'кибибайта'] },
  { id: 'MiB', dim: 'data', name: 'мебибайт', symbol: 'МиБ', k: 1024 ** 2, aliases: ['миб', 'мебибайт', 'мебибайта'] },
  { id: 'GiB', dim: 'data', name: 'гибибайт', symbol: 'ГиБ', k: 1024 ** 3, aliases: ['гиб', 'гибибайт', 'гибибайта'] },
  { id: 'Kbit', dim: 'data', name: 'килобит', symbol: 'кбит', k: 125, aliases: ['кбит', 'килобит', 'килобита', 'килобитов'] },
  { id: 'Mbit', dim: 'data', name: 'мегабит', symbol: 'Мбит', k: 125e3, aliases: ['мбит', 'мегабит', 'мегабита', 'мегабитов', 'мегабит'] },
  { id: 'Gbit', dim: 'data', name: 'гигабит', symbol: 'Гбит', k: 125e6, aliases: ['гбит', 'гигабит', 'гигабита', 'гигабитов'] },

  // ─── Отношения (дБ) и доли (%) ───
  { id: 'dB', dim: 'powerRatio', name: 'децибел', symbol: 'дБ', k: 1, aliases: ['дб', 'децибел', 'децибела', 'децибел', 'db'] },
  { id: 'ratio', dim: 'powerRatio', name: 'раз', symbol: 'раз', k: 1, aliases: ['раз', 'раза', 'раз', 'отношение', 'коэффициент'] },
  { id: 'percent', dim: 'percent', name: 'процент', symbol: '%', k: 1, aliases: ['%', 'процент', 'процента', 'процентов', 'проценты', 'procent'] },
  { id: 'ppm', dim: 'percent', name: 'миллионная доля', symbol: 'ppm', k: 1e-4, aliases: ['ppm', 'млн-1', 'миллионных долей', 'миллионная доля'] },
];

export const UNIT_BY_ID: Record<string, Unit> = Object.fromEntries(UNITS.map((u) => [u.id, u]));

export function unitsOf(dim: Dimension): Unit[] {
  return UNITS.filter((u) => u.dim === dim);
}

/** Базовые (СИ) единицы размерностей. */
export const DIMENSION_BASE: Record<Dimension, string> = {
  length: 'm',
  area: 'm2',
  volume: 'L',
  mass: 'g',
  time: 's',
  speed: 'mps',
  temperature: 'K',
  angle: 'rad',
  current: 'A',
  voltage: 'V',
  resistance: 'Ohm',
  conductance: 'S',
  capacitance: 'F',
  inductance: 'H',
  frequency: 'Hz',
  rotationalSpeed: 'rpm',
  power: 'W',
  apparentPower: 'VA',
  reactivePower: 'var',
  energy: 'J',
  force: 'N',
  torque: 'Nm',
  pressure: 'Pa',
  charge: 'C',
  magneticFlux: 'Wb',
  magneticFluxDensity: 'T',
  data: 'B',
  luminousFlux: 'lm',
  illuminance: 'lx',
  luminousIntensity: 'cd',
  powerRatio: 'ratio',
  percent: 'percent',
};

function toBase(u: Unit, x: number): number {
  if (u.dim === 'powerRatio') {
    return u.id === 'dB' ? Math.pow(10, x / 10) : x;
  }
  return u.k * x + (u.offset ?? 0);
}

function fromBase(u: Unit, b: number): number {
  if (u.dim === 'powerRatio') {
    return u.id === 'dB' ? 10 * Math.log10(b) : b;
  }
  return (b - (u.offset ?? 0)) / u.k;
}

export function canConvert(fromId: string, toId: string): boolean {
  const a = UNIT_BY_ID[fromId];
  const b = UNIT_BY_ID[toId];
  return !!a && !!b && a.dim === b.dim;
}

/** Переводит значение. Бросает ошибку, если размерности не совпадают. */
export function convert(value: number, fromId: string, toId: string): number {
  const a = UNIT_BY_ID[fromId];
  const b = UNIT_BY_ID[toId];
  if (!a || !b) throw new Error(`Неизвестная единица: ${!a ? fromId : toId}`);
  if (a.dim !== b.dim) throw new Error(`Нельзя перевести ${a.name} → ${b.name}`);
  return fromBase(b, toBase(a, value));
}

/** Нормализация фразы для поиска единицы: lowercase, ё→е, только буквы/цифры/пробелы, скобки-проценты-градусы. */
export function normalizePhrase(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/µ/g, 'мк')
    .replace(/·/g, '-')
    .replace(/[(),]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PhraseEntry {
  phrase: string;
  unit: Unit;
}

/** Все словесные синонимы единиц, отсортированные по длине (для поиска «жадным»匹配). */
export const UNIT_PHRASES: PhraseEntry[] = UNITS.flatMap((u) =>
  u.aliases.map((a) => ({ phrase: normalizePhrase(a), unit: u })),
).sort((a, b) => b.phrase.length - a.phrase.length);

/** Ищет единицу по точной нормализованной фразе. */
export function findUnitByPhrase(phrase: string): Unit | undefined {
  const p = normalizePhrase(phrase);
  if (!p) return undefined;
  // Предпочтение: сначала точное совпадение по символу/идентификатору, затем по алиасу
  const direct = UNITS.find((u) => u.id.toLowerCase() === p || normalizePhrase(u.symbol) === p);
  if (direct) return direct;
  const entry = UNIT_PHRASES.find((e) => e.phrase === p);
  if (entry) return entry.unit;
  // Косвенные падежи: «5 киловаттах», «при 220 вольт» → пробуем усечь окончание последнего слова
  const words = p.split(' ');
  const last = words[words.length - 1];
  for (const stem of stemForms(last)) {
    const c = [...words.slice(0, -1), stem].join(' ');
    const e = UNIT_PHRASES.find((x) => x.phrase === c);
    if (e) return e.unit;
  }
  if (words.length >= 2) {
    const first = words[0];
    for (const s1 of stemForms(first)) {
      for (const s2 of [...stemForms(last), last]) {
        const c = [s1, s2, ...words.slice(2)].join(' ');
        const e = UNIT_PHRASES.find((x) => x.phrase === c);
        if (e) return e.unit;
      }
    }
  }
  return undefined;
}

/** Таблица AWG → мм² (стандартные значения). */
export const AWG_TABLE: { awg: number; mm2: number; diameterMm: number }[] = [
  { awg: 4 / 0, mm2: 107.2, diameterMm: 11.68 },
  { awg: 3 / 0, mm2: 85.0, diameterMm: 10.4 },
  { awg: 2 / 0, mm2: 67.4, diameterMm: 9.27 },
  { awg: 1 / 0, mm2: 53.5, diameterMm: 8.25 },
  { awg: 1, mm2: 42.4, diameterMm: 7.35 },
  { awg: 2, mm2: 33.6, diameterMm: 6.54 },
  { awg: 3, mm2: 26.7, diameterMm: 5.83 },
  { awg: 4, mm2: 21.2, diameterMm: 5.19 },
  { awg: 5, mm2: 16.8, diameterMm: 4.62 },
  { awg: 6, mm2: 13.3, diameterMm: 4.11 },
  { awg: 7, mm2: 10.5, diameterMm: 3.66 },
  { awg: 8, mm2: 8.37, diameterMm: 3.26 },
  { awg: 9, mm2: 6.63, diameterMm: 2.91 },
  { awg: 10, mm2: 5.26, diameterMm: 2.59 },
  { awg: 11, mm2: 4.17, diameterMm: 2.3 },
  { awg: 12, mm2: 3.31, diameterMm: 2.05 },
  { awg: 13, mm2: 2.62, diameterMm: 1.83 },
  { awg: 14, mm2: 2.08, diameterMm: 1.63 },
  { awg: 15, mm2: 1.65, diameterMm: 1.45 },
  { awg: 16, mm2: 1.31, diameterMm: 1.29 },
  { awg: 17, mm2: 1.04, diameterMm: 1.15 },
  { awg: 18, mm2: 0.823, diameterMm: 1.02 },
  { awg: 19, mm2: 0.653, diameterMm: 0.91 },
  { awg: 20, mm2: 0.518, diameterMm: 0.81 },
  { awg: 21, mm2: 0.41, diameterMm: 0.72 },
  { awg: 22, mm2: 0.326, diameterMm: 0.64 },
  { awg: 23, mm2: 0.258, diameterMm: 0.57 },
  { awg: 24, mm2: 0.205, diameterMm: 0.51 },
  { awg: 25, mm2: 0.162, diameterMm: 0.45 },
  { awg: 26, mm2: 0.129, diameterMm: 0.4 },
  { awg: 27, mm2: 0.102, diameterMm: 0.36 },
  { awg: 28, mm2: 0.081, diameterMm: 0.32 },
  { awg: 29, mm2: 0.064, diameterMm: 0.29 },
  { awg: 30, mm2: 0.051, diameterMm: 0.25 },
  { awg: 31, mm2: 0.04, diameterMm: 0.23 },
  { awg: 32, mm2: 0.032, diameterMm: 0.2 },
  { awg: 33, mm2: 0.025, diameterMm: 0.18 },
  { awg: 34, mm2: 0.02, diameterMm: 0.16 },
  { awg: 35, mm2: 0.016, diameterMm: 0.14 },
  { awg: 36, mm2: 0.0127, diameterMm: 0.13 },
  { awg: 40, mm2: 0.0087, diameterMm: 0.08 },
];

export function awgLabel(awg: number): string {
  return awg < 1 ? `${Math.round(1 / awg)}/0` : String(awg);
}

export function awgToMm2(awg: number): number {
  const found = AWG_TABLE.find((r) => Math.abs(r.awg - awg) < 1e-9);
  if (found) return found.mm2;
  // ASTM B258: d = 0,127 мм · 92^((36−n)/39)
  const d = 0.127 * Math.pow(92, (36 - awg) / 39);
  return (Math.PI / 4) * d * d;
}

export function nearestAwg(mm2: number): { awg: number; mm2: number; diameterMm: number } | undefined {
  let best: (typeof AWG_TABLE)[number] | undefined;
  let bestDiff = Infinity;
  for (const r of AWG_TABLE) {
    const d = Math.abs(Math.log(r.mm2 / mm2));
    if (d < bestDiff) {
      bestDiff = d;
      best = r;
    }
  }
  return best;
}
