// The HUD is ordinary DOM over the canvas: spring head, hearts, five mill pips, the green
// share of the valley, the score, a six-slot hotbar with live counts, and the run's screens.
import { HOTBAR, BLOCKS } from './world.js';
import { tileIcon } from './textures.js';

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8.2-5.1-8.2-11A4.8 4.8 0 0 1 12 6.6 4.8 4.8 0 0 1 20.2 10c0 5.9-8.2 11-8.2 11z"/></svg>';

const DROUGHT = ['Dry Season · Arid', 'High Sun · Parched', 'Scorch Surge'];

const HINTS = [
  'The spring pours off the broken aqueduct. Lay a channel to carry it across the canyon.',
  'A walled channel carries water at full head; bare ochre ground drinks it and blooms green.',
  'Break a clay Sluice Gate to loose a torrent. Plug a leak with any block you can place.',
  'Dry soil turns to meadow wherever water runs beside it. Watch the valley green behind you.',
  'Every timber wheel you turn returns 16% of the Spring Head. Keep a channel clear to the last five.',
];

export class Hud {
  constructor(atlasCanvas) {
    this.atlasCanvas = atlasCanvas;
    this.icons = new Map();
    for (const id of HOTBAR) this.icons.set(id, tileIcon(atlasCanvas, BLOCKS[id].top));
    this.lastCounts = HOTBAR.map(() => -1);
    this.lastSelected = -1;
    this.toasts = [];

    this.el = {
      hud: document.getElementById('hud'),
      spring: document.getElementById('spring-fill'),
      hearts: document.getElementById('hearts'),
      pips: document.getElementById('mill-pips'),
      millCount: document.getElementById('mill-count'),
      green: document.getElementById('green-pct'),
      score: document.getElementById('score'),
      chain: document.getElementById('flow-chain'),
      drought: document.getElementById('drought-badge'),
      hotbar: document.getElementById('hotbar'),
      blockName: document.getElementById('block-name'),
      hint: document.getElementById('hint'),
      toastWrap: document.getElementById('toasts'),
      title: document.getElementById('title-screen'),
      pause: document.getElementById('pause-screen'),
      over: document.getElementById('over-screen'),
      win: document.getElementById('win-screen'),
      overLine: document.getElementById('over-line'),
      overStats: document.getElementById('over-stats'),
      winStats: document.getElementById('win-stats'),
    };

    this.buildHearts();
    this.buildPips();
    this.buildHotbar();
    this.el.hint.textContent = HINTS[0];
  }

  buildHearts() {
    this.el.hearts.innerHTML = HEART.repeat(3);
  }

  buildPips() {
    this.el.pips.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
  }

  buildHotbar() {
    this.el.hotbar.innerHTML = '';
    this.slots = HOTBAR.map((id, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `<span class="key">${index + 1}</span><img alt="" src="${this.icons.get(id)}" /><span class="count">0</span>`;
      this.el.hotbar.appendChild(slot);
      return { el: slot, count: slot.querySelector('.count') };
    });
  }

  setCounts(counts, selected) {
    for (let i = 0; i < this.slots.length; i++) {
      if (this.lastCounts[i] !== counts[i]) {
        this.slots[i].count.textContent = counts[i];
        this.slots[i].el.classList.toggle('empty', counts[i] <= 0);
        this.lastCounts[i] = counts[i];
      }
    }
    if (this.lastSelected !== selected) {
      this.slots.forEach((s, i) => s.el.classList.toggle('sel', i === selected));
      this.el.blockName.textContent = BLOCKS[HOTBAR[selected]].name;
      this.lastSelected = selected;
    }
  }

  update(stats) {
    const spring = Math.max(0, Math.min(100, stats.spring));
    this.el.spring.style.width = `${spring}%`;
    this.el.spring.classList.toggle('low', spring < 28);
    const hearts = this.el.hearts.children;
    for (let i = 0; i < hearts.length; i++) hearts[i].classList.toggle('spent', i >= stats.hearts);
    const pips = this.el.pips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < stats.mills);
    this.el.millCount.textContent = stats.mills;
    this.el.green.textContent = `${Math.floor(stats.greened)}%`;
    this.el.score.textContent = stats.score;
    const chain = Math.max(1, stats.chain || 1);
    this.el.chain.textContent = `×${chain} Flow Chain`;
    this.el.chain.classList.toggle('lit', chain > 1);
    const phase = Math.max(0, Math.min(2, stats.drought || 0));
    this.el.drought.textContent = DROUGHT[phase];
    this.el.drought.dataset.phase = phase;
    this.setCounts(stats.counts, stats.selected);
    this.el.hint.textContent = stats.hint ?? HINTS[Math.min(HINTS.length - 1, Math.floor(stats.mills / 1.6))];
  }

  clearToasts() {
    this.el.toastWrap.innerHTML = '';
  }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.el.toastWrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2200);
    setTimeout(() => el.remove(), 2800);
  }

  hideScreens() {
    for (const key of ['title', 'pause', 'over', 'win']) this.el[key].classList.add('hidden');
  }

  showTitle() {
    this.hideScreens();
    this.el.title.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
  }

  showPlaying() {
    this.hideScreens();
    this.el.hud.classList.remove('hidden');
  }

  showPause() {
    this.el.pause.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
  }

  showEnd(kind, stats) {
    this.hideScreens();
    this.el.hud.classList.add('hidden');
    const screen = kind === 'win' ? this.el.win : this.el.over;
    screen.classList.remove('hidden');
    const target = kind === 'win' ? this.el.winStats : this.el.overStats;
    this.el.overLine.textContent = stats.line;
    target.innerHTML = `
      <div><span>Watermills</span><b class="aqua">${stats.mills} / 5</b></div>
      <div><span>Valley greened</span><b class="gold">${Math.floor(stats.greened)}%</b></div>
      <div><span>Score</span><b>${stats.score}</b></div>
      <div><span>Time</span><b>${stats.time}</b></div>
    `;
  }

  setStartHandler(fn) {
    document.getElementById('start-button').addEventListener('click', fn);
  }

  setResumeHandler(fn) {
    document.getElementById('resume-button').addEventListener('click', fn);
  }

  setRestartHandlers(fn) {
    document.getElementById('over-button').addEventListener('click', fn);
    document.getElementById('win-button').addEventListener('click', fn);
  }
}
