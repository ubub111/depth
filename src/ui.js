// The interface: the dive computer, the ruler of stations, the cards on the way down
// and the same journey as a plain log for screen readers and for browsers without WebGL.

import { STATIONS, fmtDepth, fmtPressure, fmtTemp, fmtLight, zoneAt, cardVisibility } from './data.js';

// which marks stay on narrow screens: `major` on any phone, `mid` only on tall ones
const TIER = new Map([[0, 'major'], [1000, 'major'], [3800, 'major'], [10994, 'major'], [100, 'mid'], [6000, 'mid'], [8848, 'mid']]);

const lampText = (depth) => (depth > 640 ? 'включён' : depth > 230 ? 'разогревается' : 'выключен · светло');

export function createUI({ jump }) {
  const byId = (id) => document.getElementById(id);
  const cardsRoot = byId('cards');
  const ruler = byId('ruler');
  const log = byId('log-list');
  const intro = byId('intro');
  const fin = document.querySelector('.fin');
  const ascend = byId('ascend');
  const cursor = byId('cursor');
  const out = {
    depth: byId('depth'), pressure: byId('pressure'), temp: byId('temp'), light: byId('light'),
    zone: byId('zone'), zoneSub: byId('zone-sub'), lamp: byId('lamp'),
  };

  const rows = STATIONS.map((station, index) => {
    const middle = (station.p0 + station.p1) / 2;
    const button = document.createElement('button');
    button.type = 'button';
    const tier = TIER.get(station.d) || 'minor';
    button.className = `ruler-btn ruler-btn--${tier}`;
    button.style.top = `${middle * 100}%`;
    button.setAttribute('aria-label', `Перейти на ${fmtDepth(station.d)} метров: ${station.title}`);
    const label = document.createElement('span');
    label.className = 'ruler-label';
    label.textContent = fmtDepth(station.d);
    const dot = document.createElement('span');
    dot.className = 'ruler-dot';
    button.append(label, dot);
    button.addEventListener('click', () => jump(middle));
    ruler.appendChild(button);

    if (!station.text) return { station, button, card: null, last: -1 };

    const card = document.createElement('article');
    card.className = `card ${index % 2 ? 'card--right' : 'card--left'}`;
    const depth = document.createElement('p');
    depth.className = 'card-depth';
    depth.textContent = `${fmtDepth(station.d)} м`;
    const title = document.createElement('h2');
    title.textContent = station.title;
    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = station.text;
    card.append(depth, title, text);
    cardsRoot.appendChild(card);

    const item = document.createElement('li');
    const itemDepth = document.createElement('p');
    itemDepth.className = 'log-depth';
    itemDepth.textContent = `${fmtDepth(station.d)} м`;
    const itemTitle = document.createElement('h2');
    itemTitle.textContent = station.title;
    const itemText = document.createElement('p');
    itemText.textContent = station.text;
    item.append(itemDepth, itemTitle, itemText);
    log.appendChild(item);

    return { station, button, card, last: -1 };
  });

  ascend.addEventListener('click', () => jump(0));

  const first = rows[0];
  const final = rows[rows.length - 1];
  let lastDepth = -1;
  let lastZone = '';
  let lastLamp = '';
  let lastCursor = -1;
  let lastIntro = -1;
  let lastFinal = null;

  return {
    update(depth, p) {
      const rounded = Math.round(depth);
      if (rounded !== lastDepth) {
        lastDepth = rounded;
        out.depth.textContent = fmtDepth(depth);
        out.pressure.textContent = fmtPressure(depth);
        out.temp.textContent = fmtTemp(depth);
        out.light.textContent = fmtLight(depth);
        const lamp = lampText(depth);
        if (lamp !== lastLamp) { lastLamp = lamp; out.lamp.textContent = lamp; }
      }
      const zone = zoneAt(depth);
      if (zone[0] !== lastZone) {
        lastZone = zone[0];
        out.zone.textContent = zone[0];
        out.zoneSub.textContent = zone[1];
      }

      if (Math.abs(p - lastCursor) > 0.0005) {
        lastCursor = p;
        cursor.style.top = `${p * 100}%`;
      }

      // the title leaves with the first metres
      const t = Math.min(1, Math.max(0, (p - first.station.p0) / (first.station.p1 * 0.85 - first.station.p0)));
      const introOpacity = 1 - t * t * (3 - 2 * t);
      if (Math.abs(introOpacity - lastIntro) > 0.004) {
        lastIntro = introOpacity;
        intro.style.setProperty('--intro-o', introOpacity.toFixed(3));
        intro.classList.toggle('is-off', introOpacity < 0.01);
      }

      const firstCurrent = p < first.station.p1;
      first.button.classList.toggle('is-current', firstCurrent);
      first.button.setAttribute('aria-current', firstCurrent ? 'true' : 'false');

      for (const row of rows) {
        if (!row.card) continue;
        const v = cardVisibility(p, row.station);
        if (Math.abs(v - row.last) < 0.004 && row.last !== -1) continue;
        row.last = v;
        row.card.style.setProperty('--o', v.toFixed(3));
        row.card.style.setProperty('--ty', `${((1 - v) * 28).toFixed(1)}px`);
        row.card.classList.toggle('is-off', v < 0.02);
        const current = v > 0.5;
        row.button.classList.toggle('is-current', current);
        row.button.setAttribute('aria-current', current ? 'true' : 'false');
      }

      const done = cardVisibility(p, final.station) > 0.5;
      if (done !== lastFinal) {
        lastFinal = done;
        fin.classList.toggle('is-on', done);
        ascend.tabIndex = done ? 0 : -1;
      }
    },
  };
}
