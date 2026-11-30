// Irrigation is the twist's reward. Flowing water soaks the soil grid; moisture spreads a few
// columns outward and, wherever it reaches dry ochre earth, that block blooms into meadow grass
// and then wildflowers. The share of the valley turned green is the run's second score.
import { W, H, D, SOIL, GRASS, MEADOW, AIR } from './world.js';

export class Irrigation {
  constructor(world) {
    this.world = world;
    this.moist = new Float32Array(W * D);
    this.next = new Float32Array(W * D);
    this.total = 0;
    this.greened = 0;
    this.percent = 0;
    this.survey();
  }

  survey() {
    let total = 0;
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const y = this.world.surfaceY(x, z);
        const id = y >= 0 ? this.world.get(x, y, z) : 0;
        if (id === SOIL || id === GRASS || id === MEADOW) total++;
      }
    }
    this.total = Math.max(1, total);
  }

  /** Advances moisture one step and returns the blocks that bloomed. */
  step(hydraulics) {
    const { world, moist, next } = this;
    const seed = new Uint8Array(W * D);

    for (let c = 0; c < hydraulics.cells.length; c++) {
      const i = hydraulics.cells[c];
      const x = i % W;
      const z = Math.floor(i / W) % D;
      const y = Math.floor(i / (W * D));
      const surface = world.surfaceY(x, z);
      if (surface < 0 || y < surface - 2 || y > surface + 1) continue;
      seed[z * W + x] = 1;
      if (x > 0) seed[z * W + x - 1] = 1;
      if (x < W - 1) seed[z * W + x + 1] = 1;
      if (z > 0) seed[(z - 1) * W + x] = 1;
      if (z < D - 1) seed[(z + 1) * W + x] = 1;
    }

    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const i = z * W + x;
        let m = moist[i] * 0.986;
        if (seed[i]) m = Math.max(m, 1);
        if (x > 0) m = Math.max(m, moist[i - 1] * 0.68);
        if (x < W - 1) m = Math.max(m, moist[i + 1] * 0.68);
        if (z > 0) m = Math.max(m, moist[i - W] * 0.68);
        if (z < D - 1) m = Math.max(m, moist[i + W] * 0.68);
        next[i] = m;
      }
    }

    const blooms = [];
    let converted = 0;
    const order = this.stepOffset || 0;
    this.stepOffset = (order + 41) % (W * D);

    for (let k = 0; k < W * D && converted < 18; k++) {
      const i = (k * 7 + order) % (W * D);
      const m = next[i];
      if (m < 0.24) continue;
      const x = i % W;
      const z = Math.floor(i / W);
      const y = world.surfaceY(x, z);
      if (y < 0) continue;
      const id = world.get(x, y, z);
      if (id === SOIL) {
        world.set(x, y, z, m > 0.8 && (k * 13) % 5 === 0 ? MEADOW : GRASS);
        this.greened++;
        converted++;
        blooms.push({ x, y, z, level: m, meadow: false });
      } else if (id === GRASS && m > 0.86 && (k * 11) % 4 === 0) {
        world.set(x, y, z, MEADOW);
        converted++;
        blooms.push({ x, y, z, level: m, meadow: true });
      }
    }

    const swap = this.moist;
    this.moist = next;
    this.next = swap;
    this.percent = Math.min(100, (this.greened / this.total) * 100);
    return blooms;
  }

  /** For screenshots: bloom quickly around all standing water, as the game would over time. */
  soak(hydraulics, rounds = 90) {
    const blooms = [];
    for (let i = 0; i < rounds; i++) blooms.push(...this.step(hydraulics));
    return blooms;
  }
}
