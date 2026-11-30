// Sluicevale's world: block kinds, the terraced limestone canyon, the mountain spring,
// the old headrace and its broken aqueduct, five watermill terraces, cisterns and wild trees.
import { TILES } from './textures.js';

export const W = 56;
export const H = 32;
export const D = 56;
export const CHUNK = 16;
export const CHUNKS_X = Math.ceil(W / CHUNK);
export const CHUNKS_Z = Math.ceil(D / CHUNK);

export const AIR = 0;
export const LIMESTONE = 1;
export const AQUEDUCT = 2;
export const TERRACOTTA = 3;
export const TIMBER = 4;
export const GATE = 5;
export const CRYSTAL = 6;
export const LANTERN = 7;
export const SOIL = 8;
export const GRASS = 9;
export const MEADOW = 10;
export const CYPRESS = 11;
export const OLIVE = 12;
export const ROCK = 13;

const block = (name, top, side, bottom, hardness, drops) => ({ name, top, side, bottom, hardness, drops });

export const BLOCKS = [
  { name: 'Air', top: 0, side: 0, bottom: 0, hardness: 0, drops: null },
  block('Warm Limestone', TILES.LIMESTONE, TILES.LIMESTONE, TILES.LIMESTONE, 0.55, LIMESTONE),
  block('Aqueduct Stone', TILES.AQUEDUCT_TOP, TILES.AQUEDUCT_SIDE, TILES.AQUEDUCT_SIDE, 0.55, AQUEDUCT),
  block('Terracotta Sluice', TILES.TERRACOTTA, TILES.TERRACOTTA, TILES.TERRACOTTA, 0.5, TERRACOTTA),
  block('Cedar Timber', TILES.TIMBER_TOP, TILES.TIMBER, TILES.TIMBER_TOP, 0.65, TIMBER),
  block('Sluice Gate', TILES.GATE, TILES.GATE, TILES.GATE, 0.32, GATE),
  block('Spring Crystal', TILES.CRYSTAL, TILES.CRYSTAL, TILES.CRYSTAL, 1.0, null),
  block('Brass Lantern', TILES.LANTERN, TILES.LANTERN, TILES.LANTERN, 0.35, LANTERN),
  block('Dry Ochre Soil', TILES.SOIL, TILES.SOIL, TILES.SOIL, 0.3, null),
  block('Meadow Grass', TILES.GRASS, TILES.GRASS_SIDE, TILES.SOIL, 0.3, null),
  block('Wildflower Meadow', TILES.MEADOW, TILES.GRASS_SIDE, TILES.SOIL, 0.3, null),
  block('Cypress Needles', TILES.CYPRESS, TILES.CYPRESS, TILES.CYPRESS, 0.25, null),
  block('Olive Leaves', TILES.OLIVE, TILES.OLIVE, TILES.OLIVE, 0.25, null),
  block('Canyon Bedrock', TILES.ROCK, TILES.ROCK, TILES.ROCK, Infinity, null),
];

export const HOTBAR = [AQUEDUCT, LIMESTONE, TERRACOTTA, TIMBER, GATE, LANTERN];

export const isOpaque = (id) => id !== AIR;

export class World {
  constructor() {
    this.blocks = new Uint8Array(W * H * D);
    this.dirty = new Set();
    this.abyss = null;
  }

  index(x, y, z) {
    return (y * D + z) * W + x;
  }

  inside(x, y, z) {
    return x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
  }

  get(x, y, z) {
    if (y < 0) return ROCK;
    if (x < 0 || x >= W || z < 0 || z >= D) return ROCK;
    if (y >= H) return AIR;
    return this.blocks[(y * D + z) * W + x];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    this.blocks[(y * D + z) * W + x] = id;
    this.markDirty(x, z);
    return true;
  }

  markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx >= 0 && nx < CHUNKS_X && nz >= 0 && nz < CHUNKS_Z) this.dirty.add(nz * CHUNKS_X + nx);
      }
    }
  }

  surfaceY(x, z) {
    for (let y = H - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== AIR) return y;
    }
    return -1;
  }

  /** Fills a column below y with solid ground, used when flattening mill terraces. */
  flatten(x, z, y) {
    for (let yy = 0; yy <= y; yy++) {
      const id = yy === y ? SOIL : yy > y - 4 ? LIMESTONE : ROCK;
      this.set(x, yy, z, id);
    }
    for (let yy = y + 1; yy < H; yy++) this.set(x, yy, z, AIR);
  }
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function canyonCenter(z) {
  return 28 + 5.4 * Math.sin(z * 0.117) + 2.4 * Math.sin(z * 0.29 + 1.3);
}

function terrainHeight(x, z) {
  const cx = canyonCenter(z);
  const d = Math.abs(x - cx);
  const wobble = (hash(x, z, 17) - 0.5) * 1.0 + Math.sin(z * 0.24) * 0.35;
  const dd = d + wobble;

  let h;
  if (dd < 2.4) h = 4;
  else h = 4 + Math.floor((dd - 2.4) / 1.15);
  h = Math.min(h, 18);

  // A shallow side ravine cuts west out of the canyon.
  const gully = 1 - Math.min(1, Math.abs(z - (20 + Math.sin(x * 0.2) * 1.4)) / 3.0);
  if (x < cx - 2 && gully > 0) h -= Math.round(gully * 4);

  if (dd > 21) h = 18 + Math.floor(hash(x >> 1, z >> 1, 5) * 2);
  return Math.max(3, Math.min(20, h));
}

function fillTerrain(world) {
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const h = terrainHeight(x, z);
      for (let y = 0; y < H; y++) {
        let id = AIR;
        if (y > h) id = AIR;
        else if (y === h) id = SOIL;
        else if (y === 0) id = ROCK;
        else if (y > h - 4) id = LIMESTONE;
        else id = ROCK;
        world.set(x, y, z, id);
      }
      world.dirty.clear();
    }
  }
}

function buildCypress(world, x, y, z, rng) {
  const height = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < height; i++) world.set(x, y + i, z, TIMBER);
  for (let i = 1; i <= height - 1; i++) {
    const yy = y + i;
    const radius = i < 2 ? 1 : i % 2 === 0 ? 2 : 1;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dz === 0) continue;
        if (Math.abs(dx) + Math.abs(dz) > radius + 0.4) continue;
        if (world.get(x + dx, yy, z + dz) === AIR) world.set(x + dx, yy, z + dz, CYPRESS);
      }
    }
  }
  world.set(x, y + height - 1, z, CYPRESS);
}

function buildOlive(world, x, y, z, rng) {
  const height = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < height; i++) world.set(x, y + i, z, TIMBER);
  const cy = y + height;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist > 2.4) continue;
      if (dist > 1.4 && rng() < 0.3) continue;
      for (let dy = 0; dy <= 1; dy++) {
        if (dy === 1 && dist > 1.4) continue;
        if (world.get(x + dx, cy + dy, z + dz) === AIR) world.set(x + dx, cy + dy, z + dz, OLIVE);
      }
    }
  }
}

function buildTree(world, x, z, rng) {
  const ground = world.surfaceY(x, z);
  if (ground < 1 || world.get(x, ground, z) !== SOIL) return false;
  if (world.get(x, ground + 1, z) !== AIR) return false;
  if (rng() < 0.55) buildCypress(world, x, ground + 1, z, rng);
  else buildOlive(world, x, ground + 1, z, rng);
  return true;
}

function buildArch(world, cx, z, halfSpan, baseY, lift) {
  for (let t = 0; t <= 1.0001; t += 1 / (halfSpan * 6)) {
    const x = Math.round(cx - halfSpan + t * halfSpan * 2);
    const y = Math.round(baseY + Math.sin(Math.PI * t) * lift);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (world.get(x, y + dy, z + dz) !== AIR) continue;
        const shell = Math.abs(dz) + Math.abs(dy) > 1;
        if (shell && hash(x, dz + dy * 3, 55) > 0.55) continue;
        world.set(x, y + dy, z + dz, LIMESTONE);
      }
    }
  }
  // Both springing points are driven down onto the valley wall, stepped wider at the foot,
  // so the span is anchored in rock instead of hanging out over the fog.
  for (const endX of [cx - halfSpan, cx + halfSpan]) {
    let ground = H;
    for (let dz = -2; dz <= 2; dz++) ground = Math.min(ground, world.surfaceY(endX, z + dz));
    ground = Math.max(1, Math.min(ground, baseY - 2));
    for (let y = ground; y <= baseY + 1; y++) {
      const r = baseY + 1 - y < 3 ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r + 1; dx <= r - 1; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > r + 1) continue;
          if (world.get(endX + dx, y, z + dz) === AIR) world.set(endX + dx, y, z + dz, LIMESTONE);
        }
      }
    }
  }
}

function carveCistern(world, ox, oy, oz, gateDx, gateDz) {
  const cells = [];
  for (let dz = 0; dz < 3; dz++) {
    for (let dx = 0; dx < 3; dx++) {
      const x = ox + dx;
      const z = oz + dz;
      world.set(x, oy - 1, z, AQUEDUCT);
      world.set(x, oy, z, AIR);
      world.set(x, oy + 1, z, AIR);
      world.set(x, oy + 2, z, AIR);
      for (let y = oy; y <= oy + 1; y++) cells.push(world.index(x, y, z));
    }
  }
  for (let dz = -1; dz <= 3; dz++) {
    for (let dx = -1; dx <= 3; dx++) {
      if (dx >= 0 && dx <= 2 && dz >= 0 && dz <= 2) continue;
      const x = ox + dx;
      const z = oz + dz;
      world.set(x, oy - 1, z, AQUEDUCT);
      world.set(x, oy, z, TERRACOTTA);
      world.set(x, oy + 1, z, TERRACOTTA);
      world.set(x, oy + 2, z, AIR);
    }
  }
  const gx = ox + gateDx;
  const gz = oz + gateDz;
  world.set(gx, oy, gz, GATE);
  world.set(gx, oy + 1, gz, GATE);
  for (let dz = -1; dz <= 3; dz++) {
    for (let dx = -1; dx <= 3; dx++) {
      const top = world.surfaceY(ox + dx, oz + dz);
      if (top >= 0 && top < oy - 1) {
        for (let y = top + 1; y < oy; y++) world.set(ox + dx, y, oz + dz, AQUEDUCT);
      }
    }
  }
  return { cells, gate: { x: gx, y: oy, z: gz } };
}

export function generateWorld(seed = 1993) {
  const world = new World();
  const rng = makeRng(seed * 7919 + 13);
  fillTerrain(world);

  // ---- five watermill terraces -------------------------------------------------------------
  const plans = [
    { z: 47, side: 1, depth: 4 },
    { z: 38, side: -1, depth: 7 },
    { z: 25, side: 1, depth: 9 },
    { z: 15, side: -1, depth: 8 },
    { z: 8, side: 1, depth: 11 },
  ];
  const mills = [];
  for (const plan of plans) {
    const z = plan.z;
    const x = Math.round(canyonCenter(z) + plan.side * plan.depth);
    const y = world.surfaceY(x, z);
    if (y < 2) continue;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (Math.hypot(dx, dz) > 3.4) continue;
        world.flatten(x + dx, z + dz, y);
      }
    }
    mills.push({ x, y: y + 1, z, facing: plan.side });
  }

  // ---- the mountain spring, its headrace and the broken aqueduct --------------------------
  const springX = 12;
  const springZ = 6;
  const springFloor = world.surfaceY(springX, springZ);
  const springTop = springFloor + 1;
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = springX + dx;
      const z = springZ + dz;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.6) continue;
      for (let y = springFloor; y < H; y++) world.set(x, y, z, AIR);
      world.set(x, springFloor, z, CRYSTAL);
      const rim = dist > 2.1;
      const spill = dz >= 2 && dx === 0;
      world.set(x, springTop, z, rim && !spill ? CRYSTAL : AIR);
    }
  }
  const springCells = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = springX + dx;
      const z = springZ + dz;
      world.set(x, springTop, z, AIR);
      springCells.push(world.index(x, springTop, z));
    }
  }
  // A short apron carries the overflow from the spring bowl into the cut headrace.
  for (let z = springZ + 2; z <= springZ + 3; z++) {
    world.set(springX, springFloor, z, AQUEDUCT);
    for (let y = springFloor + 1; y < springFloor + 4; y++) world.set(springX, y, z, AIR);
  }

  const waterSeeds = [];
  for (const cell of springCells) {
    const x = cell % W;
    const z = Math.floor(cell / W) % D;
    waterSeeds.push({ x, y: Math.floor(cell / (W * D)), z, level: 7 });
  }

  // The headrace: a rock-cut channel on the west rim that steps down as it runs south.
  const channelY = (z) => springFloor - Math.round(((z - 9) * 3) / 22);
  for (let z = 9; z <= 31; z++) {
    const y = channelY(z);
    world.set(springX, y, z, AQUEDUCT);
    for (let yy = y + 1; yy < y + 6; yy++) world.set(springX, yy, z, AIR);
    for (const sx of [-1, 1]) {
      if (sx === 1 && z === 31) continue;
      world.set(springX + sx, y, z, LIMESTONE);
      for (let yy = y + 1; yy <= y + 3; yy++) world.set(springX + sx, yy, z, LIMESTONE);
    }
    if (z % 3 === 0) {
      const ground = Math.max(1, terrainHeight(springX, z));
      for (let yy = ground; yy < y; yy++) world.set(springX, yy, z, AQUEDUCT);
    }
    if (z % 2 === 0) waterSeeds.push({ x: springX, y: y + 1, z, level: 7 });
  }
  for (let yy = channelY(31) + 1; yy <= channelY(31) + 3; yy++) world.set(springX, yy, 32, LIMESTONE);

  // The aqueduct: carved stone spans running east over the canyon, ending in open air.
  const deckY = channelY(31);
  const deckZ = 31;
  const deckEnd = springX + 12;
  for (let x = springX + 1; x <= deckEnd; x++) {
    world.set(x, deckY, deckZ, AQUEDUCT);
    for (const dz of [-1, 1]) {
      world.set(x, deckY, deckZ + dz, AQUEDUCT);
      world.set(x, deckY + 1, deckZ + dz, AQUEDUCT);
    }
    world.set(x, deckY + 1, deckZ, AIR);
    for (let yy = deckY + 2; yy < deckY + 5; yy++) world.set(x, yy, deckZ, AIR);
    if (x % 2 === 0) waterSeeds.push({ x, y: deckY + 1, z: deckZ, level: 7 });
  }
  for (const px of [springX + 5, springX + 10]) {
    const ground = Math.max(1, terrainHeight(px, deckZ));
    for (let y = ground; y < deckY; y++) world.set(px, y, deckZ, AQUEDUCT);
  }
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const x = Math.round(springX + 5 + t * 5);
    const y = Math.round(deckY - 4.6 + Math.sin(Math.PI * t) * 3.6);
    if (world.get(x, y, deckZ) === AIR) world.set(x, y, deckZ, AQUEDUCT);
  }

  // A sunken cistern catches the aqueduct's fall so the terraces below stay dry.
  const poolX = deckEnd + 1;
  const poolZ = deckZ;
  const poolGround = world.surfaceY(poolX, poolZ);
  for (let dz = -5; dz <= 5; dz++) {
    for (let dx = -5; dx <= 5; dx++) {
      const x = poolX + dx;
      const z = poolZ + dz;
      const ring = Math.max(Math.abs(dx), Math.abs(dz));
      if (ring <= 4) {
        world.set(x, poolGround - 2, z, AQUEDUCT);
        for (let y = poolGround - 1; y <= poolGround + 2; y++) world.set(x, y, z, AIR);
      } else if (ring === 5) {
        for (let y = poolGround - 2; y <= poolGround; y++) world.set(x, y, z, AQUEDUCT);
        world.set(x, poolGround + 1, z, LIMESTONE);
      }
    }
  }
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) > 4) continue;
      if (world.get(poolX + dx, poolGround - 2, poolZ + dz) === AIR) {
        world.set(poolX + dx, poolGround - 2, poolZ + dz, AQUEDUCT);
      }
    }
  }

  // ---- two clay-sluice cisterns, brimming until broken -----------------------------------
  const gates = [];
  const c1y = world.surfaceY(31, 41);
  const c1 = carveCistern(world, 32, c1y + 1, 41, 0, -1);
  gates.push({ cells: c1.cells, gate: c1.gate });
  const c2y = world.surfaceY(mills[2] ? mills[2].x - 4 : 30, mills[2] ? mills[2].z + 4 : 27);
  const c2 = carveCistern(world, (mills[2]?.x ?? 30) - 5, c2y + 1, (mills[2]?.z ?? 27) + 3, 1, 0);
  gates.push({ cells: c2.cells, gate: c2.gate });

  // ---- the abyss at the end of the canyon ------------------------------------------------
  const abyssZ = 53;
  const abyssX = Math.round(canyonCenter(abyssZ));
  for (let z = abyssZ - 2; z <= abyssZ + 1; z++) {
    for (let x = abyssX - 2; x <= abyssX + 1; x++) {
      for (let y = 0; y < H; y++) world.set(x, y, z, AIR);
    }
  }
  for (let z = abyssZ - 3; z <= abyssZ + 2; z++) {
    for (let x = abyssX - 3; x <= abyssX + 2; x++) {
      const inside = x >= abyssX - 2 && x <= abyssX + 1 && z >= abyssZ - 2 && z <= abyssZ + 1;
      if (inside) continue;
      for (let y = 0; y < 7; y++) {
        if (world.get(x, y, z) === AIR) world.set(x, y, z, ROCK);
      }
    }
  }
  world.abyss = { x0: abyssX - 2, x1: abyssX + 1, z0: abyssZ - 2, z1: abyssZ + 1 };

  // ---- natural arches and cliffs --------------------------------------------------------
  buildArch(world, Math.round(canyonCenter(45)), 45, 8, 14, 4);
  buildArch(world, Math.round(canyonCenter(4)), 4, 7, 15, 3);

  // ---- trees: cypress and olive on quiet terraces ---------------------------------------
  const protectedSpots = [
    { x: springX, z: springZ, r: 5 },
    { x: springX, z: 31, r: 6 },
    { x: springX + 6, z: 31, r: 7 },
    { x: springX, z: 20, r: 4 },
    { x: Math.round(canyonCenter(37) + 9), z: 38, r: 9 },
    { x: springX + 12, z: 36, r: 8 },
    { x: springX + 14, z: 24, r: 6 },
    ...mills.map((m) => ({ x: m.x, z: m.z, r: 5 })),
  ];
  for (let attempt = 0; attempt < 64; attempt++) {
    const x = 2 + Math.floor(rng() * (W - 4));
    const z = 2 + Math.floor(rng() * (D - 4));
    if (protectedSpots.some((s) => Math.hypot(s.x - x, s.z - z) < s.r)) continue;
    let flat = true;
    const h = world.surfaceY(x, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (Math.abs(world.surfaceY(x + dx, z + dz) - h) > 1) flat = false;
    }
    if (!flat) continue;
    if (buildTree(world, x, z, rng)) {
      if (rng() < 0.2) buildTree(world, Math.min(W - 2, x + 2), Math.min(D - 2, z + 1), rng);
    }
  }

  for (let i = 0; i < 26; i++) {
    const x = 3 + Math.floor(rng() * (W - 6));
    const z = 3 + Math.floor(rng() * (D - 6));
    const h = world.surfaceY(x, z);
    if (h < 2) continue;
    const floor = world.get(x, h, z);
    if (floor !== SOIL && floor !== LIMESTONE) continue;
    if (Math.abs(x - springX) < 4 && z > 3 && z < 34) continue;
    const size = 1 + Math.floor(rng() * 2);
    for (let dz = -size; dz <= size; dz++) {
      for (let dx = -size; dx <= size; dx++) {
        if (Math.hypot(dx, dz) > size) continue;
        world.set(x + dx, h + 1, z + dz, LIMESTONE);
      }
    }
  }

  // ---- spawn: a cleared east terrace looking at the broken aqueduct ----------------------
  const spawnX = Math.round(canyonCenter(37) + 9);
  const spawnZ = 38;
  const spawnGround = world.surfaceY(spawnX, spawnZ);
  for (let dz = -6; dz <= 6; dz++) {
    for (let dx = -6; dx <= 6; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist > 6.2) continue;
      const x = spawnX + dx;
      const z = spawnZ + dz;
      for (let y = spawnGround + 1; y < H; y++) world.set(x, y, z, AIR);
      if (dist <= 3.4) world.flatten(x, z, spawnGround);
    }
  }
  const spawn = { x: spawnX + 0.5, y: spawnGround + 2.4, z: spawnZ + 0.5 };
  const target = { x: springX + 7, y: deckY + 1.4, z: deckZ };
  const dx = target.x - spawn.x;
  const dz = target.z - spawn.z;
  const dy = target.y - spawn.y;
  spawn.yaw = Math.atan2(-dx, -dz);
  spawn.pitch = Math.atan2(dy, Math.hypot(dx, dz));

  world.dirty.clear();
  return { world, spawn, mills, spring: { x: springX, y: springTop, z: springZ }, waterSeeds, gates, deck: { y: deckY, z: deckZ } };
}
