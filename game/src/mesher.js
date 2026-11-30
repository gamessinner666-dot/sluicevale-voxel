// Chunk meshing: face culling plus true four-neighbour ambient occlusion on every corner.
// Water gets a separate translucent mesh whose surface height follows its level, with a bright
// foam tint wherever a fall is pouring over a crest.
import * as THREE from 'three';
import { W, H, D, CHUNK, CHUNKS_X, CHUNKS_Z, AIR, BLOCKS } from './world.js';
import { tileUV } from './textures.js';

const AO_SHADE = [0.62, 0.78, 0.9, 1.0];
const FACE_SHADE = { top: 1.06, bottom: 0.7, x: 0.9, z: 0.97 };

const FACES = [
  {
    n: [1, 0, 0], shade: FACE_SHADE.x, axis: 'x', verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  },
  {
    n: [-1, 0, 0], shade: FACE_SHADE.x, axis: 'x', verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  },
  {
    n: [0, 1, 0], shade: FACE_SHADE.top, axis: 'top', verts: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  },
  {
    n: [0, -1, 0], shade: FACE_SHADE.bottom, axis: 'bottom', verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  },
  {
    n: [0, 0, 1], shade: FACE_SHADE.z, axis: 'z', verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  },
  {
    n: [0, 0, -1], shade: FACE_SHADE.z, axis: 'z', verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
  },
];

function tileFor(faceAxis, block) {
  if (faceAxis === 'top') return block.top;
  if (faceAxis === 'bottom') return block.bottom;
  return block.side;
}

function quadUV(face, vert, uv) {
  const [u0, v0, u1, v1] = uv;
  if (face.axis === 'top' || face.axis === 'bottom') {
    return [vert[0] ? u1 : u0, vert[2] ? v0 : v1];
  }
  return [vert[0] === 1 || vert[2] === 1 ? u1 : u0, vert[1] ? v1 : v0];
}

export class ChunkRenderer {
  constructor(scene, world, hydraulics, atlasTexture, waterTexture) {
    this.scene = scene;
    this.world = world;
    this.hydraulics = hydraulics;
    this.atlasTexture = atlasTexture;
    this.waterTexture = waterTexture;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.solidMaterial = new THREE.MeshLambertMaterial({ map: atlasTexture, vertexColors: true });
    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: waterTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.meshes = new Map();
    this.dirty = new Set();
    for (let i = 0; i < CHUNKS_X * CHUNKS_Z; i++) this.dirty.add(i);
    this.flush();
  }

  mark(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (cx >= 0 && cx < CHUNKS_X && cz >= 0 && cz < CHUNKS_Z) this.dirty.add(cz * CHUNKS_X + cx);
    if (x % CHUNK === 0 && cx > 0) this.dirty.add(cz * CHUNKS_X + cx - 1);
    if (x % CHUNK === CHUNK - 1 && cx < CHUNKS_X - 1) this.dirty.add(cz * CHUNKS_X + cx + 1);
    if (z % CHUNK === 0 && cz > 0) this.dirty.add((cz - 1) * CHUNKS_X + cx);
    if (z % CHUNK === CHUNK - 1 && cz < CHUNKS_Z - 1) this.dirty.add((cz + 1) * CHUNKS_X + cx);
  }

  flush() {
    for (const key of this.world.dirty) this.dirty.add(key);
    this.world.dirty.clear();
    if (this.dirty.size === 0) return;
    for (const key of this.dirty) this.rebuild(key);
    this.dirty.clear();
  }

  rebuild(key) {
    const cx = key % CHUNKS_X;
    const cz = Math.floor(key / CHUNKS_X);
    const x0 = cx * CHUNK;
    const x1 = Math.min(W, x0 + CHUNK);
    const z0 = cz * CHUNK;
    const z1 = Math.min(D, z0 + CHUNK);

    let entry = this.meshes.get(key);
    if (!entry) {
      const solid = new THREE.Mesh(new THREE.BufferGeometry(), this.solidMaterial);
      solid.castShadow = true;
      solid.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.BufferGeometry(), this.waterMaterial);
      water.renderOrder = 3;
      this.group.add(solid, water);
      entry = { solid, water };
      this.meshes.set(key, entry);
    }

    const solidGeo = this.buildSolid(x0, x1, z0, z1);
    entry.solid.geometry.dispose();
    entry.solid.geometry = solidGeo;

    const waterGeo = this.buildWater(x0, x1, z0, z1);
    entry.water.geometry.dispose();
    entry.water.geometry = waterGeo;
  }

  solidAt(x, y, z) {
    return this.world.get(x, y, z) !== AIR;
  }

  buildSolid(x0, x1, z0, z1) {
    const world = this.world;
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    for (let y = 0; y < H; y++) {
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const block = BLOCKS[id];
          // A whisper of per-block tint breaks up the repetition of a single tile.
          const grain = 0.93 + (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 15) * 0.008;
          for (const face of FACES) {
            const nx = x + face.n[0];
            const ny = y + face.n[1];
            const nz = z + face.n[2];
            if (world.get(nx, ny, nz) !== AIR) continue;

            const tile = tileFor(face.axis, block);
            const uv = tileUV(tile);
            const base = positions.length / 3;
            const aoValues = [0, 0, 0, 0];

            for (let v = 0; v < 4; v++) {
              const vert = face.verts[v];
              let ao = 3;
              if (face.axis === 'top' || face.axis === 'bottom') {
                const sx = vert[0] ? 1 : -1;
                const sz = vert[2] ? 1 : -1;
                const s1 = this.solidAt(nx + sx, ny, nz) ? 1 : 0;
                const s2 = this.solidAt(nx, ny, nz + sz) ? 1 : 0;
                const c = this.solidAt(nx + sx, ny, nz + sz) ? 1 : 0;
                ao = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
              } else if (face.n[0] !== 0) {
                const sy = vert[1] ? 1 : -1;
                const sz = vert[2] ? 1 : -1;
                const s1 = this.solidAt(nx, ny + sy, nz) ? 1 : 0;
                const s2 = this.solidAt(nx, ny, nz + sz) ? 1 : 0;
                const c = this.solidAt(nx, ny + sy, nz + sz) ? 1 : 0;
                ao = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
              } else {
                const sy = vert[1] ? 1 : -1;
                const sx = vert[0] ? 1 : -1;
                const s1 = this.solidAt(nx, ny + sy, nz) ? 1 : 0;
                const s2 = this.solidAt(nx + sx, ny, nz) ? 1 : 0;
                const c = this.solidAt(nx + sx, ny + sy, nz) ? 1 : 0;
                ao = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
              }
              aoValues[v] = ao;

              positions.push(x + vert[0], y + vert[1], z + vert[2]);
              normals.push(face.n[0], face.n[1], face.n[2]);
              const [u, vv] = quadUV(face, vert, [uv.u0, uv.v0, uv.u1, uv.v1]);
              uvs.push(u, vv);
              const shade = AO_SHADE[ao] * face.shade * grain;
              colors.push(shade, shade, shade);
            }

            if (aoValues[0] + aoValues[2] >= aoValues[1] + aoValues[3]) {
              indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            } else {
              indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            }
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  buildWater(x0, x1, z0, z1) {
    const hyd = this.hydraulics;
    const world = this.world;
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const height = (level) => 0.12 + 0.88 * (level / 7);

    const pushQuad = (verts, normal, color, level) => {
      const base = positions.length / 3;
      for (const vert of verts) {
        positions.push(vert[0], vert[1], vert[2]);
        normals.push(normal[0], normal[1], normal[2]);
        uvs.push((vert[0] - x0) * 0.5 + 0.5, (vert[2] - z0) * 0.5 + 0.5);
        colors.push(color[0], color[1], color[2]);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    for (let y = 0; y < H; y++) {
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          if (world.get(x, y, z) !== AIR) continue;
          const level = hyd.levelAt(x, y, z);
          if (level === 0) continue;
          const h = height(level);
          const above = hyd.levelAt(x, y + 1, z);
          const falling = above > 0;
          const foam = falling ? 1 : 0;
          const top = falling ? 0.98 : h;
          const tint = foam ? [0.72, 0.96, 1.0] : level > 4 ? [0.24, 0.7, 0.74] : [0.34, 0.84, 0.84];

          if (above === 0) {
            pushQuad(
              [[x, y + top, z + 1], [x + 1, y + top, z + 1], [x + 1, y + top, z], [x, y + top, z]],
              [0, 1, 0], tint, level,
            );
          }

          const sides = [
            [[x + 1, y, z + 1], [x + 1, y, z], [x + 1, y + top, z], [x + 1, y + top, z + 1], 1, 0, 0],
            [[x, y, z], [x, y, z + 1], [x, y + top, z + 1], [x, y + top, z], -1, 0, 0],
            [[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + top, z + 1], [x, y + top, z + 1], 0, 0, 1],
            [[x + 1, y, z], [x, y, z], [x, y + top, z], [x + 1, y + top, z], 0, 0, -1],
          ];
          for (const s of sides) {
            const dx = s[4];
            const dz = s[5];
            const neighbour = world.get(x + dx, y, z + dz) !== AIR ? -1 : hyd.levelAt(x + dx, y, z + dz);
            if (neighbour >= level) continue;
            const bottom = neighbour > 0 ? height(neighbour) : 0;
            const verts = s.slice(0, 4).map((v) => [v[0], v[1] + bottom, v[2]]);
            const sideTint = foam ? [0.5, 0.86, 0.94] : [tint[0] * 0.82, tint[1] * 0.9, tint[2] * 0.92];
            pushQuad(verts, [dx, 0, dz], sideTint, level);

            // A falling column wears crisp white foam ribbons over its outer face.
            if (foam && neighbour <= 0) {
              const fx = dx ? x + (dx > 0 ? 1 : 0) + dx * 0.015 : 0;
              const fz = dz ? z + (dz > 0 ? 1 : 0) + dz * 0.015 : 0;
              for (const [c0, w] of [[0.2, 0.11], [0.46, 0.09], [0.7, 0.13]]) {
                const strip = dx
                  ? [[fx, y, z + c0], [fx, y, z + c0 + w], [fx, y + top, z + c0 + w], [fx, y + top, z + c0]]
                  : [[x + c0, y, fz], [x + c0 + w, y, fz], [x + c0 + w, y + top, fz], [x + c0, y + top, fz]];
                const mark = uvs.length;
                pushQuad(strip, [dx, 0, dz], [1, 1, 1], level);
                for (let k = 0; k < 4; k++) {
                  uvs[mark + k * 2] = c0 * 3.1;
                  uvs[mark + k * 2 + 1] = k < 2 ? 0 : 1.7;
                }
              }
            }
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  update(elapsed) {
    this.waterTexture.offset.y = (elapsed * 0.08) % 1;
    this.waterTexture.offset.x = Math.sin(elapsed * 0.22) * 0.06;
  }

  dispose() {
    for (const entry of this.meshes.values()) {
      entry.solid.geometry.dispose();
      entry.water.geometry.dispose();
    }
    this.scene.remove(this.group);
    this.solidMaterial.dispose();
    this.waterMaterial.dispose();
    this.meshes.clear();
  }
}
