// The journey: stations, the scroll -> depth mapping and the instruments' formulas.
// Depths and facts are real; temperature and light are labelled approximations in the UI.

import * as THREE from 'three';

export const MAX_DEPTH = 10994;
export const UNITS_PER_M = 0.0382; // world units per metre
export const SCROLL_SCREENS = 18; // viewport heights of the page

export const yOf = (m) => -4 - m * UNITS_PER_M;

// where the submersible is in the horizontal plane at a given depth: a lazy S-curve
export const pathAt = (m) => [5 * Math.sin(m * 0.0019 + 0.4), 4 * Math.sin(m * 0.0013)];

export const STATIONS = [
  { d: 0, title: 'Поверхность', text: '', side: 'intro' },
  { d: 10, title: 'Красный исчезает первым', text: 'Вода сильнее всего поглощает красный цвет. Уже здесь красный предмет кажется серым, а кровь — зелёной. Поэтому глубоководные животные чаще всего красные: в темноте их не видно.' },
  { d: 40, title: 'Предел акваланга', text: '40 метров — граница рекреационного дайвинга. Глубже обычный воздух становится ядом: азот — наркотиком, кислород — токсичным. Дальше дышат только особыми смесями.' },
  { d: 100, title: 'Один процент света', text: 'Сюда доходит около процента солнечного света. Ниже фотосинтез почти прекращается — всё, что живёт глубже, ест то, что падает сверху.' },
  { d: 200, title: 'Сумеречная зона', text: 'Солнечная зона закончилась. Дальше единственный источник света — живой: около трёх четвертей обитателей открытого океана умеют светиться.' },
  { d: 332, title: 'Рекорд человека', text: '332,35 метра — самое глубокое погружение с аквалангом. Ахмед Габр опустился за 12 минут, а поднимался почти 15 часов: иначе кровь вскипит пузырями газа.' },
  { d: 500, title: 'Световая сигнализация', text: 'Медуза атолла при нападении запускает по краю колокола «сирену» — бегущее кольцо синих вспышек. Оно привлекает хищника покрупнее, чтобы тот разобрался с обидчиком.' },
  { d: 564, title: 'Императорский пингвин', text: 'Пингвин ныряет сюда за рыбой и кальмарами, задерживая дыхание больше чем на 20 минут. Рекорд — 564 метра.' },
  { d: 700, title: 'Животное длиной с кит', text: 'Сифонофоры — колонии из тысяч сросшихся организмов. В 2020 году у берегов Австралии сняли такую нить длиной около 45 метров.' },
  { d: 1000, title: 'Полуночная зона', text: 'Солнечного света нет совсем. Здесь охотится кашалот: он ныряет за кальмарами глубже двух километров и видит в темноте ушами — по эху.' },
  { d: 1280, title: 'Кожистая черепаха', text: 'Рекорд среди рептилий — 1 280 метров. Кожистая черепаха держит тепло лучше любого другого пресмыкающегося и почти не чувствует холод.' },
  { d: 1600, title: 'Удильщик', text: 'Самка удильщика приманивает добычу светящейся «удочкой» — в ней живут светящиеся бактерии. Самец в десять раз меньше и, найдя самку, навсегда прирастает к ней.' },
  { d: 2992, title: 'Рекорд млекопитающих', text: 'Клюворыл Кювье — рекордсмен по глубине среди всех животных, дышащих воздухом: 2 992 метра и больше двух часов без единого вдоха.' },
  { d: 3700, title: 'Средняя глубина океана', text: 'Мировой океан в среднем глубок на 3 700 метров. Мы уже ниже, но до дна — ещё вдвое больше.' },
  { d: 3800, title: '«Титаник»', text: 'На 3 800 метрах лежит «Титаник». Его нашли только в 1985 году — через 73 года после катастрофы.' },
  { d: 6000, title: 'Хадаль', text: 'Ниже шести километров начинается хадальная зона — названа в честь Аида, бога подземного мира. Давление — 600 атмосфер, температура около 2 °C. Сюда спускались лишь несколько аппаратов.' },
  { d: 6500, title: 'Предел «Алвина»', text: 'Батискаф «Алвин» — на нём люди впервые спустились к «Титанику» в 1986 году — опускается максимум на 6 500 метров. Ему дальше нельзя.' },
  { d: 8178, title: 'Самая глубокая рыба', text: 'Марианский липарис — полупрозрачная рыбка без плавательного пузыря — снят на видео здесь, на 8 178 метрах. Глубже рыб не встречали: их белки перестают работать примерно на 8 200 метрах.' },
  { d: 8848, title: 'Эверест утонул бы', text: 'Если опустить Эверест (8 849 м) на это дно, над его вершиной останется ещё два километра воды.' },
  { d: 10898, title: 'Пластиковый пакет', text: 'В базе морского мусора JAMSTEC есть пакет, найденный на 10 898 метрах — то есть здесь. До дна — сто метров.' },
  { d: 10916, title: '«Триест», 1960', text: '23 января 1960 года Жак Пикар и Дон Уолш первыми коснулись дна Бездны Челленджера. Спуск занял почти пять часов; от давления треснул наружный иллюминатор.' },
  { d: 10994, title: 'Дно', text: 'Бездна Челленджера: по разным измерениям — от 10 900 до 10 994 метров. Давление — около 1 100 атмосфер: килограмм на каждый квадратный миллиметр. И даже здесь есть жизнь: голотурии, рачки-бокоплавы, микробы.', final: true },
];

// ---- scroll layout: the camera dwells at every station and travels between them ----
const table = new Float32Array(4097);
{
  const n = STATIONS.length;
  const holds = STATIONS.map((s, i) => (i === 0 ? 0.05 : i === n - 1 ? 0.07 : 0.032));
  const gap = (1 - holds.reduce((a, b) => a + b, 0)) / (n - 1);
  let p = 0;
  STATIONS.forEach((s, i) => {
    s.p0 = p;
    p += holds[i];
    s.p1 = Math.min(1, p);
    p += gap;
  });
  STATIONS[n - 1].p1 = 1;
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i <= 4096; i++) {
    const x = i / 4096;
    let k = n - 1;
    for (let j = 0; j < n - 1; j++) {
      if (x < STATIONS[j + 1].p0) { k = j; break; }
    }
    const a = STATIONS[k], b = STATIONS[Math.min(k + 1, n - 1)];
    const span = Math.max(1e-6, b.p0 - a.p1);
    table[i] = a.d + (b.d - a.d) * smoother(Math.min(1, Math.max(0, (x - a.p1) / span)));
  }
}

export const depthAt = (p) => {
  const x = Math.min(1, Math.max(0, p)) * 4096;
  const i = Math.floor(x);
  return table[i] + (table[Math.min(4096, i + 1)] - table[i]) * (x - i);
};

export const scrollOf = (depth) => {
  let best = 0, bestDiff = Infinity;
  for (let i = 0; i <= 4096; i += 8) {
    const diff = Math.abs(table[i] - depth);
    if (diff < bestDiff) { bestDiff = diff; best = i / 4096; }
  }
  return best;
};

// visibility of a station card: fades in at the start of the dwell and out at its end
export const cardVisibility = (p, station, margin = 0.006) => {
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return smooth(station.p0 - margin, station.p0 + margin * 0.6, p) * (1 - smooth(station.p1 - margin * 0.6, station.p1 + margin, p));
};

// ---- instruments ----
export const pressureAt = (m) => 1 + m / 10; // atmospheres, hydrostatic approximation

const THERMO = [[0, 29], [75, 24], [150, 16], [300, 10], [600, 6.2], [1000, 4.3], [2000, 2.7], [4000, 1.7], [6000, 1.6], [8000, 1.8], [10994, 2.3]];
export function temperatureAt(m) {
  for (let i = 1; i < THERMO.length; i++) {
    if (m <= THERMO[i][0]) {
      const [x0, y0] = THERMO[i - 1], [x1, y1] = THERMO[i];
      return y0 + ((y1 - y0) * (m - x0)) / (x1 - x0);
    }
  }
  return THERMO[THERMO.length - 1][1];
}

export const lightAt = (m) => Math.exp(-0.045 * m); // share of surface light, clear open ocean

export function zoneAt(m) {
  if (m < 200) return ['Солнечная зона', 'эпипелагиаль'];
  if (m < 1000) return ['Сумеречная зона', 'мезопелагиаль'];
  if (m < 4000) return ['Полуночная зона', 'батипелагиаль'];
  if (m < 6000) return ['Бездна', 'абиссопелагиаль'];
  return ['Хадаль', 'хадальная зона'];
}

// ---- water colour (linear RGB) ----
const WATER = [
  [0, 0.04, 0.31, 0.5],
  [60, 0.028, 0.23, 0.43],
  [200, 0.013, 0.1, 0.28],
  [500, 0.005, 0.04, 0.145],
  [1000, 0.0018, 0.013, 0.052],
  [2500, 0.0009, 0.0042, 0.017],
  [6000, 0.0006, 0.0024, 0.01],
  [11000, 0.0005, 0.0018, 0.008],
];
const tmpColor = new THREE.Color();
export function waterColor(m, target = tmpColor) {
  for (let i = 1; i < WATER.length; i++) {
    if (m <= WATER[i][0]) {
      const a = WATER[i - 1], b = WATER[i];
      const t = (m - a[0]) / (b[0] - a[0]);
      return target.setRGB(a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t);
    }
  }
  const last = WATER[WATER.length - 1];
  return target.setRGB(last[1], last[2], last[3]);
}

// strength of the living light: none in the sunlit water, full in the dark
export const biolumAt = (m) => {
  const t = Math.min(1, Math.max(0, (m - 120) / 500));
  return t * t * (3 - 2 * t);
};

// ---- formatting ----
const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmtDepth = (m) => nf0.format(Math.round(m));
export const fmtPressure = (m) => nf0.format(Math.round(pressureAt(m)));
export const fmtTemp = (m) => nf1.format(temperatureAt(m));
export function fmtLight(m) {
  const percent = lightAt(m) * 100;
  if (percent >= 10) return `${Math.round(percent)} %`;
  if (percent >= 0.1) return `${nf1.format(percent)} %`;
  if (percent >= 0.005) return percent.toFixed(2).replace('.', ',') + ' %';
  return '0 %';
}
