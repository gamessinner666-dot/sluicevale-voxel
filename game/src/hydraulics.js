// The heart of Sluicevale: a fast cellular water simulation. Every water cell holds a level
// from 1 to 7. Water falls straight down, spreads sideways one level weaker, and keeps its
// full head while it runs along a carved Aqueduct Stone floor, so a trough can carry spring
// water across a gorge. Break a gate or plug a channel and the next ticks reroute the valley.
import { W, H, D, AIR, AQUEDUCT, GATE, CHUNKS_X } from './world.js';

const N = W * H * D;
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class Hydraulics {
  constructor(world) {
    this.world = world;
    this.level = new Uint8Array(N);
    this.next = new Uint8Array(N);
    this.source = new Uint8Array(N);
    this.cells = [];
    this.reservoirs = [];
    this.flowing = 0;
    this.tick = 0;
    this.splashes = [];
    // The dry season: 0 while the valley is damp, rising as the sun takes the spring.
    this.drought = 0;
    this.evapClock = 0;
    this.evapIndex = 0;
  }

  index(x, y, z) {
    return (y * D + z) * W + x;
  }

  xyz(i) {
    return { x: i % W, y: Math.floor(i / (W * D)), z: Math.floor(i / W) % D };
  }

  levelAt(x, y, z) {
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return 0;
    return this.level[(y * D + z) * W + x];
  }

  addSource(x, y, z) {
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return;
    const i = this.index(x, y, z);
    this.source[i] = 1;
    this.level[i] = 7;
    if (!this.cells.includes(i)) this.cells.push(i);
  }

  seed(x, y, z, level = 7) {
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return;
    const i = this.index(x, y, z);
    if (this.level[i] === 0) this.cells.push(i);
    this.level[i] = Math.max(this.level[i], level);
  }

  addReservoir(cells, gate) {
    for (const i of cells) {
      this.level[i] = 7;
      this.cells.push(i);
    }
    this.reservoirs.push({ cells, gate, released: false });
  }

  clearAt(x, y, z) {
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return;
    this.level[this.index(x, y, z)] = 0;
  }

  /** A carved trough: an Aqueduct Stone floor, or water walled in on both sides of a line. */
  isChannel(x, y, z) {
    const w = this.world;
    if (w.get(x, y - 1, z) === AQUEDUCT) return true;
    const walledX = w.get(x - 1, y, z) !== AIR && w.get(x + 1, y, z) !== AIR;
    if (walledX) return true;
    return w.get(x, y, z - 1) !== AIR && w.get(x, y, z + 1) !== AIR;
  }

  /** One fixed simulation tick. Returns the number of cells whose level changed. */
  step() {
    const { world, level, next, source, cells } = this;
    next.fill(0);
    const nextCells = [];
    const dirty = this.world.dirty;
    const splashes = [];

    for (const res of this.reservoirs) {
      if (!res.released && world.get(res.gate.x, res.gate.y, res.gate.z) !== GATE) res.released = true;
    }

    for (let c = 0; c < cells.length; c++) {
      const i = cells[c];
      const x = i % W;
      const z = Math.floor(i / W) % D;
      const y = Math.floor(i / (W * D));
      const lv = level[i];
      if (!lv) continue;
      if (world.get(x, y, z) !== AIR) {
        level[i] = 0;
        continue;
      }

      let keep = false;
      if (source[i]) keep = true;
      if (!keep) {
        for (const res of this.reservoirs) {
          if (!res.released && res.cells.includes(i)) {
            keep = true;
            break;
          }
        }
      }
      if (keep && next[i] < 7) {
        if (next[i] === 0) nextCells.push(i);
        next[i] = 7;
      }

      // Straight down: falling water runs at full force.
      if (y > 0 && world.get(x, y - 1, z) === AIR) {
        const b = i - W * D;
        if (next[b] < 7) {
          if (next[b] === 0) nextCells.push(b);
          next[b] = 7;
        }
      }

      // A fall that lands on stone or in a pool throws spray at its foot.
      if (splashes.length < 18 && lv > 3 && y > 1 && world.get(x, y - 1, z) === AIR && world.get(x, y - 2, z) !== AIR) {
        splashes.push({ x: x + 0.5, y: y - 1.1, z: z + 0.5 });
      }

      // Sideways flow, one level weaker unless the floor is a carved channel.
      if (lv >= 2) {
        const channel = this.isChannel(x, y, z);
        const give = channel ? lv : lv - 1;
        const supported = world.get(x, y - 1, z) !== AIR;
        for (const [dx, dz] of DIRS) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nx >= W || nz < 0 || nz >= D) continue;
          if (world.get(nx, y, nz) !== AIR) continue;
          // Water runs along floors and pours off ledges, but a falling column never fans
          // out sideways in mid-air: only a supported cell, or a supported target, may spread.
          if (!supported && world.get(nx, y - 1, nz) === AIR) continue;
          const n = (y * D + nz) * W + nx;
          if (next[n] < give) {
            if (next[n] === 0) nextCells.push(n);
            next[n] = give;
          }
        }
      }
    }

    let changed = 0;
    const mark = (i) => {
      const x = i % W;
      const z = Math.floor(i / W) % D;
      const cx = Math.floor(x / 16);
      const cz = Math.floor(z / 16);
      dirty.add(cz * CHUNKS_X + cx);
      if (x % 16 === 0 && cx > 0) dirty.add(cz * CHUNKS_X + cx - 1);
      if (x % 16 === 15) dirty.add(cz * CHUNKS_X + cx + 1);
      if (z % 16 === 0 && cz > 0) dirty.add((cz - 1) * CHUNKS_X + cx);
      if (z % 16 === 15) dirty.add((cz + 1) * CHUNKS_X + cx);
    };
    for (let c = 0; c < cells.length; c++) {
      const i = cells[c];
      if (level[i] !== next[i]) {
        changed++;
        mark(i);
      }
    }
    for (let c = 0; c < nextCells.length; c++) {
      const i = nextCells[c];
      if (level[i] !== next[i]) {
        changed++;
        mark(i);
      }
    }

    this.level = next;
    this.next = level;
    this.cells = nextCells;
    this.flowing = nextCells.length;
    this.splashes = splashes;
    this.tick++;
    this.evaporate();
    return changed;
  }

  /** Sun on shallow open water: one exposed puddle thins every few ticks as the drought deepens. */
  evaporate() {
    if (this.drought <= 0 || this.cells.length === 0) return;
    this.evapClock += this.drought * 0.06;
    while (this.evapClock >= 1) {
      this.evapClock -= 1;
      const total = this.cells.length;
      for (let tries = 0; tries < 24; tries++) {
        this.evapIndex = (this.evapIndex + 37) % total;
        const i = this.cells[this.evapIndex];
        const lv = this.level[i];
        if (lv !== 1) continue;
        const x = i % W;
        const z = Math.floor(i / W) % D;
        const y = Math.floor(i / (W * D));
        if (this.world.get(x, y + 1, z) !== AIR) continue;
        this.level[i] = 0;
        break;
      }
    }
  }

  /** Pushes a fixed number of ticks without touching meshes (used while priming a scene). */
  prime(ticks) {
    for (let i = 0; i < ticks; i++) this.step();
  }
}
