// All of Sluicevale's art is drawn here, at load time, on small canvases: 16x16 stylised
// pixel tiles packed into one 64x64 atlas, plus water, clouds, the sun and break cracks.
import * as THREE from 'three';

export const TILE_PX = 16;
export const ATLAS_COLS = 4;
export const ATLAS_PX = TILE_PX * ATLAS_COLS;

export const TILES = {
  GRASS: 0,
  GRASS_SIDE: 1,
  MEADOW: 2,
  SOIL: 3,
  LIMESTONE: 4,
  AQUEDUCT_SIDE: 5,
  AQUEDUCT_TOP: 6,
  TERRACOTTA: 7,
  TIMBER: 8,
  TIMBER_TOP: 9,
  GATE: 10,
  CRYSTAL: 11,
  LANTERN: 12,
  CYPRESS: 13,
  OLIVE: 14,
  ROCK: 15,
};

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function hsl(h, s, l) {
  return `hsl(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`;
}

/** Paints one tile of the atlas, clipped and translated to its own 16x16 square. */
function paintTile(ctx, tile, draw) {
  const tx = (tile % ATLAS_COLS) * TILE_PX;
  const ty = Math.floor(tile / ATLAS_COLS) * TILE_PX;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx, ty, TILE_PX, TILE_PX);
  ctx.clip();
  ctx.translate(tx, ty);
  draw(ctx);
  ctx.restore();
}

function speckle(ctx, seed, count, x0, y0, x1, y1, color, size = 1) {
  for (let i = 0; i < count; i++) {
    const x = x0 + Math.floor(hash(i, seed, 41) * (x1 - x0));
    const y = y0 + Math.floor(hash(i, seed, 43) * (y1 - y0));
    ctx.fillStyle = color;
    ctx.fillRect(x, y, size, size);
  }
}

function drawGrass(ctx, seed) {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const n = hash(x, y, seed);
      const clump = hash(x >> 1, y >> 1, seed + 5);
      px(ctx, x, y, hsl(108 + n * 22, 40 + clump * 18, 27 + n * 10 + clump * 5));
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(hash(i, seed, 61) * TILE_PX);
    const y = Math.floor(hash(i, seed, 67) * (TILE_PX - 2));
    px(ctx, x, y, hsl(96 + hash(x, y, 3) * 18, 52, 46 + hash(x, y, 9) * 12));
  }
}

function drawSoil(ctx, seed) {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const n = hash(x, y, seed);
      const band = Math.sin(y * 0.9 + hash(x >> 2, 0, seed) * 2.4) * 3;
      px(ctx, x, y, hsl(31 + n * 12, 33 + n * 12, 47 + n * 9 + band));
    }
  }
  speckle(ctx, seed, 26, 0, 0, TILE_PX, TILE_PX, 'rgba(87, 55, 30, 0.42)');
  speckle(ctx, seed + 2, 20, 0, 0, TILE_PX, TILE_PX, 'rgba(248, 215, 158, 0.28)');
  speckle(ctx, seed + 4, 5, 0, 0, TILE_PX, TILE_PX, 'rgba(120, 88, 52, 0.55)', 2);
}

function drawLimestone(ctx, seed) {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const n = hash(x, y, seed);
      const strata = Math.sin(y * 0.72 + 1.1) * 2.4;
      px(ctx, x, y, hsl(39 + n * 7, 21 + n * 9, 72 + n * 7 + strata));
    }
  }
  for (let y = 2; y < TILE_PX; y += 5) {
    for (let x = 0; x < TILE_PX; x++) {
      if (hash(x, y, seed + 7) > 0.34) px(ctx, x, y, 'rgba(150, 125, 88, 0.28)');
    }
  }
  speckle(ctx, seed, 16, 0, 0, TILE_PX, TILE_PX, 'rgba(255, 250, 232, 0.5)');
  speckle(ctx, seed + 9, 10, 0, 0, TILE_PX, TILE_PX, 'rgba(138, 110, 74, 0.3)');
}

export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  paintTile(ctx, TILES.GRASS, (c) => drawGrass(c, 3));

  paintTile(ctx, TILES.GRASS_SIDE, (c) => {
    drawSoil(c, 13);
    for (let x = 0; x < TILE_PX; x++) {
      const fringe = 3 + Math.floor(hash(x, 0, 17) * 2.4);
      for (let y = 0; y < fringe; y++) {
        const n = hash(x, y, 19);
        px(c, x, y, hsl(106 + n * 20, 42, 29 + n * 10));
      }
      if (fringe < 5 && hash(x, 1, 23) > 0.5) px(c, x, fringe, 'hsl(112, 40%, 32%)');
    }
  });

  paintTile(ctx, TILES.MEADOW, (c) => {
    drawGrass(c, 29);
    const petals = ['#ffcb52', '#8fd0ff', '#fff8ea', '#ffb238', '#ffd9e3', '#7ec4ff', '#ffe89a', '#ffffff', '#ff9a5c'];
    for (let i = 0; i < 9; i++) {
      const x = 1 + Math.floor(hash(i, 1, 31) * 14);
      const y = 2 + Math.floor(hash(i, 2, 37) * 12);
      px(c, x, y + 1, 'rgba(30, 78, 40, 0.7)');
      c.fillStyle = petals[i % petals.length];
      c.fillRect(x, y, 1, 1);
      c.fillRect(x + 1, y + 1, 1, 1);
      c.fillRect(x - 1, y + 1, 1, 1);
      c.fillRect(x, y + 2, 1, 1);
      px(c, x, y + 1, '#e6a53c');
    }
  });

  paintTile(ctx, TILES.SOIL, (c) => drawSoil(c, 41));

  paintTile(ctx, TILES.LIMESTONE, (c) => drawLimestone(c, 53));

  paintTile(ctx, TILES.AQUEDUCT_SIDE, (c) => {
    drawLimestone(c, 61);
    for (let x = 0; x < TILE_PX; x++) {
      px(c, x, 5, 'rgba(120, 96, 62, 0.42)');
      px(c, x, 6, 'rgba(255, 249, 228, 0.35)');
      px(c, x, 11, 'rgba(120, 96, 62, 0.34)');
      px(c, x, 12, 'rgba(255, 249, 228, 0.3)');
    }
    for (let y = 0; y < TILE_PX; y++) {
      px(c, 0, y, 'rgba(110, 88, 58, 0.22)');
      px(c, 15, y, 'rgba(110, 88, 58, 0.22)');
    }
    speckle(c, 63, 10, 2, 1, 14, 15, 'rgba(88, 126, 96, 0.32)');
  });

  paintTile(ctx, TILES.AQUEDUCT_TOP, (c) => {
    drawLimestone(c, 71);
    c.fillStyle = 'rgba(255, 251, 235, 0.55)';
    c.fillRect(1, 1, 14, 1);
    c.fillRect(1, 1, 1, 14);
    c.fillStyle = 'rgba(126, 100, 64, 0.4)';
    c.fillRect(1, 14, 14, 1);
    c.fillRect(14, 1, 1, 14);
    for (let y = 4; y < 12; y++) {
      for (let x = 4; x < 12; x++) {
        const n = hash(x, y, 73);
        px(c, x, y, hsl(34 + n * 8, 24, 56 + n * 8));
      }
    }
    c.fillStyle = 'rgba(78, 128, 108, 0.34)';
    c.fillRect(5, 5, 6, 1);
    c.fillRect(5, 9, 4, 1);
  });

  paintTile(ctx, TILES.TERRACOTTA, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hash(x, y, 83);
        px(c, x, y, hsl(17 + n * 8, 46 + n * 10, 42 + n * 8));
      }
    }
    for (let x = 0; x < TILE_PX; x++) {
      px(c, x, 0, 'rgba(94, 44, 27, 0.55)');
      px(c, x, 8, 'rgba(94, 44, 27, 0.45)');
      px(c, x, 9, 'rgba(255, 197, 152, 0.28)');
    }
    for (let y = 0; y < TILE_PX; y++) {
      px(c, 0, y, 'rgba(94, 44, 27, 0.4)');
      px(c, 8, y, 'rgba(94, 44, 27, 0.32)');
    }
    speckle(c, 85, 12, 0, 0, TILE_PX, TILE_PX, 'rgba(255, 205, 160, 0.24)');
    speckle(c, 87, 6, 1, 1, 15, 15, 'rgba(70, 32, 20, 0.4)', 2);
  });

  paintTile(ctx, TILES.TIMBER, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hash(x, y, 97);
        const grain = Math.sin(x * 1.35 + hash(0, y, 99) * 4) * 4;
        px(c, x, y, hsl(26 + n * 8, 40 + n * 12, 39 + n * 7 + grain));
      }
    }
    for (let y = 0; y < TILE_PX; y++) {
      const x = Math.floor(hash(1, y, 101) * TILE_PX);
      px(c, x, y, 'rgba(70, 40, 20, 0.3)');
    }
    c.fillStyle = 'rgba(255, 208, 152, 0.2)';
    c.fillRect(2, 3, 1, 5);
    c.fillRect(11, 9, 1, 4);
  });

  paintTile(ctx, TILES.TIMBER_TOP, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        const ring = Math.sin(d * 2.1) * 5;
        const n = hash(x, y, 103);
        px(c, x, y, hsl(27, 38, 39 + n * 5 + ring));
      }
    }
    c.fillStyle = 'rgba(60, 34, 17, 0.5)';
    c.fillRect(7, 7, 2, 2);
  });

  paintTile(ctx, TILES.GATE, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const plank = Math.floor(x / 4);
        const n = hash(x, y, 107 + plank);
        px(c, x, y, hsl(22 + plank * 2, 34, 26 + n * 7));
      }
    }
    for (let x = 4; x < TILE_PX; x += 4) {
      for (let y = 0; y < TILE_PX; y++) px(c, x, y, 'rgba(10, 8, 6, 0.5)');
    }
    c.fillStyle = '#d8ae66';
    c.fillRect(1, 3, 14, 2);
    c.fillRect(1, 11, 14, 2);
    c.fillStyle = '#8a6a35';
    c.fillRect(1, 5, 14, 1);
    c.fillRect(1, 13, 14, 1);
    c.fillStyle = '#ffe3a4';
    for (let x = 2; x < 15; x += 4) {
      c.fillRect(x, 3, 1, 1);
      c.fillRect(x, 11, 1, 1);
    }
  });

  paintTile(ctx, TILES.CRYSTAL, (c) => {
    drawLimestone(c, 109);
    const facets = [
      [[3, 12], [6, 4], [9, 12]],
      [[8, 13], [12, 6], [14, 13]],
      [[5, 6], [8, 2], [10, 6]],
    ];
    for (const f of facets) {
      c.beginPath();
      c.moveTo(f[0][0], f[0][1]);
      c.lineTo(f[1][0], f[1][1]);
      c.lineTo(f[2][0], f[2][1]);
      c.closePath();
      c.fillStyle = '#3fc7c0';
      c.fill();
      c.strokeStyle = '#b8fff4';
      c.lineWidth = 1;
      c.stroke();
    }
    speckle(c, 111, 8, 0, 0, TILE_PX, TILE_PX, 'rgba(220, 255, 250, 0.85)');
  });

  paintTile(ctx, TILES.LANTERN, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const border = x < 2 || y < 2 || x > 13 || y > 13;
        if (border) {
          const n = hash(x, y, 113);
          px(c, x, y, hsl(38, 48, 42 + n * 14));
        } else {
          const d = Math.hypot(x - 7.5, y - 7.5);
          const glow = Math.max(0.2, 1 - d / 8);
          px(c, x, y, `hsl(${42 + glow * 8}, ${88}%, ${58 + glow * 30}%)`);
        }
      }
    }
    c.fillStyle = 'rgba(100, 70, 28, 0.65)';
    c.fillRect(7, 2, 2, 12);
    c.fillRect(2, 7, 12, 2);
    c.fillStyle = 'rgba(255, 255, 236, 0.85)';
    c.fillRect(6, 5, 4, 1);
  });

  paintTile(ctx, TILES.CYPRESS, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hash(x, y, 127);
        const needle = hash(x, y >> 1, 131) > 0.6;
        px(c, x, y, hsl(138 + n * 12, 34 + n * 14, 15 + n * 8 + (needle ? 5 : 0)));
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = Math.floor(hash(i, 1, 133) * 15);
      const y = Math.floor(hash(i, 2, 137) * 13);
      c.fillStyle = 'rgba(120, 190, 128, 0.4)';
      c.fillRect(x, y, 1, 3);
    }
  });

  paintTile(ctx, TILES.OLIVE, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hash(x, y, 139);
        px(c, x, y, hsl(88 + n * 20, 22 + n * 14, 33 + n * 12));
      }
    }
    speckle(c, 141, 20, 0, 0, TILE_PX, TILE_PX, 'rgba(196, 214, 158, 0.45)');
    speckle(c, 143, 10, 0, 0, TILE_PX, TILE_PX, 'rgba(52, 68, 40, 0.55)');
  });

  paintTile(ctx, TILES.ROCK, (c) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hash(x, y, 149);
        const strata = Math.sin(y * 1.2 + x * 0.2) * 4;
        px(c, x, y, hsl(30 + n * 10, 16 + n * 8, 34 + n * 8 + strata));
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(hash(i, 3, 151) * 14);
      const y = Math.floor(hash(i, 4, 153) * 14);
      c.fillStyle = 'rgba(12, 12, 10, 0.4)';
      c.fillRect(x, y, 1, 3);
      c.fillRect(x + 1, y + 2, 2, 1);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { canvas, texture };
}

/** The atlas UV rectangle of a tile, inset half a texel so neighbours never bleed. */
export function tileUV(tile) {
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const u0 = (col * TILE_PX + 0.5) / ATLAS_PX;
  const u1 = (col * TILE_PX + TILE_PX - 0.5) / ATLAS_PX;
  const v1 = 1 - (row * TILE_PX + 0.5) / ATLAS_PX;
  const v0 = 1 - (row * TILE_PX + TILE_PX - 0.5) / ATLAS_PX;
  return { u0, v0, u1, v1 };
}

/** A separate texture for a single tile, used by the held block and the hotbar icons. */
export function tileMaterial(atlasTexture, tile) {
  const uv = tileUV(tile);
  const tex = atlasTexture.clone();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(uv.u1 - uv.u0, uv.v1 - uv.v0);
  tex.offset.set(uv.u0, uv.v0);
  tex.needsUpdate = true;
  return new THREE.MeshLambertMaterial({ map: tex });
}

export function tileIcon(atlasCanvas, tile, scale = 4) {
  const out = document.createElement('canvas');
  out.width = TILE_PX * scale;
  out.height = TILE_PX * scale;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const tx = (tile % ATLAS_COLS) * TILE_PX;
  const ty = Math.floor(tile / ATLAS_COLS) * TILE_PX;
  ctx.drawImage(atlasCanvas, tx, ty, TILE_PX, TILE_PX, 0, 0, out.width, out.height);
  return out.toDataURL();
}

export function createWaterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const wave = Math.sin(x * 0.42 + Math.sin(y * 0.3) * 1.8) * 0.5 + 0.5;
      const ripple = Math.sin((x + y) * 0.7) * 0.5 + 0.5;
      const n = hash(x, y, 211);
      const light = 56 + wave * 14 + ripple * 5 + n * 6;
      px(ctx, x, y, `hsl(${174 + n * 8}, 66%, ${light}%)`);
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(hash(i, 5, 213) * 30);
    const y = Math.floor(hash(i, 6, 217) * 30);
    ctx.fillStyle = 'rgba(240, 255, 252, 0.75)';
    ctx.fillRect(x, y, 2, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Five stages of a block-break crack, drawn as dark fractures on transparent pixels. */
export function createCrackTextures() {
  const textures = [];
  for (let stage = 1; stage <= 5; stage++) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const branches = 2 + stage * 2;
    for (let i = 0; i < branches; i++) {
      let x = 8;
      let y = 8;
      const angle = hash(i, stage, 221) * Math.PI * 2;
      const len = 2 + stage * 1.2 + hash(i, stage, 223) * 3;
      for (let s = 0; s < len; s++) {
        x += Math.cos(angle + (hash(s, i, 227) - 0.5) * 0.9);
        y += Math.sin(angle + (hash(s, i, 229) - 0.5) * 0.9);
        if (x < 0 || y < 0 || x > 15 || y > 15) break;
        ctx.fillStyle = `rgba(12, 10, 8, ${0.55 + stage * 0.08})`;
        ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    textures.push(texture);
  }
  return textures;
}

export function createCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 18; i++) {
    const x = 18 + hash(i, 1, 233) * 92;
    const y = 18 + hash(i, 2, 239) * 28;
    const r = 10 + hash(i, 3, 241) * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255, 252, 244, 0.62)');
    g.addColorStop(0.55, 'rgba(255, 246, 230, 0.3)');
    g.addColorStop(1, 'rgba(255, 246, 230, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createSunTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 244, 1)');
  g.addColorStop(0.16, 'rgba(255, 244, 198, 0.95)');
  g.addColorStop(0.42, 'rgba(255, 214, 140, 0.42)');
  g.addColorStop(1, 'rgba(255, 198, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
