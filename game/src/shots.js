// The four staged screenshots, posed in the live engine: a player-built arched aqueduct pouring
// onto a turning mill, a sluice wall bursting open, the title vista and the dry dusk ending.
// Each scene seeds its own water, blooms its own meadow, and hands the HUD one consistent run.
import { AIR, AQUEDUCT, LIMESTONE, TERRACOTTA, GATE } from './world.js';

/** The sampled frame is fixed: seed the global RNG so spray and chips fall the same way twice. */
function installRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function eyeAt(game, eye, look, walk = 1.4) {
  const player = game.player;
  player.active = true;
  player.position.set(eye.x, eye.y - 1.62, eye.z);
  const dx = look.x - eye.x;
  const dy = look.y - eye.y;
  const dz = look.z - eye.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  player.walkTime = walk;
  player.swing = 0.6;
  player.updateCamera();
  player.tool.position.set(0.41, -0.33, -0.64);
  player.tool.rotation.set(-0.22 - player.swing * 0.9, 0.42, -0.3 + player.swing * 0.25);
  player.heldBlock.visible = false;
}

/**
 * Aims the eye exactly at a solid block, then re-aims at whatever the crosshair actually
 * landed on, so the reticle, selection box and crack always share one block centre.
 */
function workOn(game, eye, target, stage) {
  eyeAt(game, eye, { x: target.x + 0.5, y: target.y + 0.5, z: target.z + 0.5 });
  const hit = game.player.raycast(6.4);
  if (!hit) return null;
  eyeAt(game, eye, { x: hit.x + 0.5, y: hit.y + 0.5, z: hit.z + 0.5 });
  return focusBlock(game, game.player.raycast(6.4) || hit, stage);
}

/** Freezes the crosshair on the first solid block within reach and cracks it open. */
function breakTarget(game, stage = 3) {
  return focusBlock(game, game.player.raycast(7.2), stage);
}

function focusBlock(game, hit, stage) {
  if (!hit) return null;
  const player = game.player;
  player.target = hit;
  const at = { x: hit.x + 0.5, y: hit.y + 0.5, z: hit.z + 0.5 };
  for (const mark of [player.selection, player.selectionHalo, player.selectionFill]) {
    mark.visible = true;
    mark.position.set(at.x, at.y, at.z);
  }
  player.crack.visible = true;
  player.crack.material.map = player.crackTextures[stage];
  player.crack.material.needsUpdate = true;
  player.crack.position.set(at.x, at.y, at.z);
  const palette = hit.id === TERRACOTTA || hit.id === GATE
    ? [0xd98a5f, 0xb85c38, 0xefc19a]
    : [0xe8d5ae, 0xc9a86f, 0x9a7c4c];
  game.effects.debris(at, palette, 12);
  return hit;
}

/** An arched stone aqueduct that carries water from a high ledge over a mill and pours it in. */
function bridge(game, mill, span) {
  const { world, hydraulics } = game;
  const z = mill.z - 4;
  const top = mill.y + 9;
  for (let i = 0; i <= span; i++) {
    const x = mill.x + i;
    world.set(x, top, z, AQUEDUCT);
    world.set(x, top + 1, z - 1, AQUEDUCT);
    world.set(x, top + 1, z + 1, AQUEDUCT);
    for (let yy = top + 1; yy <= top + 3; yy++) world.set(x, yy, z, AIR);
    hydraulics.seed(x, top + 1, z, 7);
  }
  for (const px of [mill.x + 3, mill.x + span - 1]) {
    const ground = Math.max(1, world.surfaceY(px, z));
    for (let y = ground; y < top; y++) world.set(px, y, z, y > top - 3 ? AQUEDUCT : LIMESTONE);
    for (const dz of [-1, 1]) {
      for (let y = ground; y < top - 2; y++) world.set(px, y, z + dz, LIMESTONE);
    }
  }
  for (let t = 0; t <= 1.0001; t += 0.07) {
    const x = Math.round(mill.x + 3 + t * (span - 4));
    const y = Math.round(top - 4 + Math.sin(Math.PI * t) * 3.2);
    world.set(x, y, z, LIMESTONE);
    if (t < 0.2 || t > 0.8) world.set(x, y - 1, z, LIMESTONE);
  }
  return { z, top };
}

/** A stone chute stepping down the terrace, its first few courses lined in clay. */
function chute(game, x, y, z, length, dir = -1) {
  const { world } = game;
  for (let i = 1; i <= length; i++) {
    const zz = z + i * dir;
    const yy = y - Math.floor(i / 4);
    const wall = i < 5 ? TERRACOTTA : AQUEDUCT;
    world.set(x, yy - 1, zz, wall);
    for (const dx of [-1, 1]) {
      world.set(x + dx, yy, zz, wall);
      world.set(x + dx, yy + 1, zz, wall);
    }
    for (let k = 0; k <= 2; k++) world.set(x, yy + k, zz, AIR);
  }
  const endZ = z + length * dir;
  const endY = y - Math.floor(length / 4);
  for (let i = 1; i <= 7; i++) {
    world.set(x, endY - 1, endZ + i * dir, AQUEDUCT);
    world.set(x - 1, endY, endZ + i * dir, AQUEDUCT);
    world.set(x + 1, endY, endZ + i * dir, AQUEDUCT);
    for (let k = 0; k <= 2; k++) world.set(x, endY + k, endZ + i * dir, AIR);
  }
}

function hideMarkers(game) {
  game.mills.hideMarkers = true;
  for (const mill of game.mills.mills) mill.marker.visible = false;
}

function stats(game, { mills, green, spring, score, counts, selected = 0, hint = '', chain = 1, drought = 0 }) {
  game.spring = spring;
  game.score = score;
  game.millCount = mills;
  game.chain = chain;
  game.irrigation.percent = green;
  game.player.counts = counts.slice();
  game.player.selected = selected;
  game.hud.clearToasts();
  game.hud.update({ spring, hearts: 3, mills, greened: green, score, counts, selected, hint, chain, drought });
}

function cover(game) {
  const mill = game.gen.mills[3];
  const world = game.world;
  const canalY = world.surfaceY(29, 44);
  for (let i = 0; i <= 10; i++) {
    const x = 29 + i;
    world.set(x, canalY, 44, AQUEDUCT);
    world.set(x, canalY + 1, 43, AQUEDUCT);
    world.set(x, canalY + 1, 45, AQUEDUCT);
    game.hydraulics.seed(x, canalY + 1, 44, 5);
  }
  game.hydraulics.prime(20);
  for (let i = 0; i <= 10; i++) game.hydraulics.seed(29 + i, canalY + 1, 44, 5);
  game.chunks.flush();
  game.irrigation.soak(game.hydraulics, 240);
  game.chunks.flush();
  game.mills.forcePower(3);
  game.mills.forcePower(2);
  game.mills.forcePower(1);
  hideMarkers(game);

  // The eye looks down the carved trough, and the mattock opens the solid stone wall
  // dead under the reticle: one aimed block for reticle, wireframe, crack and chips.
  workOn(game, { x: 34.2, y: canalY + 4.6, z: 47 }, { x: 31, y: canalY + 1, z: 43 }, 3);
  for (let i = 0; i < 14; i++) {
    game.effects.mistPoint({ x: 33.5, y: canalY + 1.2, z: 44.5 });
  }
  stats(game, {
    mills: 3, green: 64, spring: 72, score: 3420, chain: 3, drought: 1,
    counts: [42, 38, 19, 27, 12, 8], selected: 0,
    hint: 'The trough runs full: follow it to the wheel and the meadow follows the water.',
  });
  game.finishShot(48);
}

function twist(game) {
  const gate = game.gen.gates[0].gate;
  const { x: gx, y: gy, z: gz } = gate;
  game.world.set(gx, gy, gz, AIR);
  game.world.set(gx, gy + 1, gz, AIR);
  chute(game, gx, gy, gz - 1, 12, -1);
  game.hydraulics.addSource(gx, gy + 1, gz + 1);
  game.hydraulics.addSource(gx + 1, gy + 1, gz + 1);
  game.hydraulics.prime(16);
  game.chunks.flush();
  game.irrigation.soak(game.hydraulics, 150);
  game.chunks.flush();
  game.mills.forcePower(0);
  game.mills.forcePower(3);
  hideMarkers(game);

  // Pulled back off the cistern, with the reticle and crack on a solid clay block of its wall.
  const eye = { x: 29, y: game.world.surfaceY(29, 35) + 3.6, z: 34.6 };
  workOn(game, eye, { x: gx + 1, y: gy, z: gz }, 4);
  for (let i = 0; i < 18; i++) {
    game.effects.mistPoint({ x: gx + 0.5, y: gy - 0.2, z: gz - 1.6 });
  }
  stats(game, {
    mills: 2, green: 41, spring: 84, score: 1850, chain: 2, drought: 1,
    counts: [27, 12, 8, 19, 42, 38], selected: 2,
    hint: 'Clay gates hold whole cisterns: break one and the water picks its own road.',
  });
  game.finishShot(44);
}

function title(game) {
  const mill = game.gen.mills[1];
  const { z, top } = bridge(game, mill, 12);
  game.hydraulics.prime(24);
  for (let i = 0; i <= 12; i++) {
    game.hydraulics.seed(mill.x + i, top + 1, z, 6);
    const gx = mill.x + i;
    const gz = z + 4;
    game.hydraulics.seed(gx, game.world.surfaceY(gx, gz) + 1, gz, 4);
  }
  game.chunks.flush();
  game.irrigation.soak(game.hydraulics, 320);
  game.chunks.flush();
  game.mills.forcePower(1);
  game.mills.forcePower(2);
  hideMarkers(game);
  game.player.disarm();

  const camera = game.camera;
  camera.position.set(40, 25.5, 50);
  camera.lookAt(22.5, 12.6, 31);
  camera.rotation.z = 0.006;
  for (let i = 0; i < 18; i++) {
    game.effects.mistPoint({ x: mill.x + 0.5, y: mill.y + 4.2, z: mill.z - 3.5 });
  }
  game.hud.showTitle();
  game.finishShot(36);
}

function gameover(game) {
  const mill = game.gen.mills[1];
  game.hydraulics.level.fill(0);
  game.hydraulics.cells = [];
  game.hydraulics.splashes = [];
  game.clouds.visible = false;
  for (let i = 0; i < 16; i++) game.chunks.dirty.add(i);
  game.chunks.flush();
  hideMarkers(game);
  game.player.disarm();

  const scene = game.scene;
  scene.fog.color.setHex(0xdda173);
  scene.fog.near = 38;
  scene.fog.far = 158;
  const sky = game.skyUniforms;
  if (sky) {
    sky.topColor.value.setHex(0x2f4a72);
    sky.midColor.value.setHex(0xb9776a);
    sky.horizonColor.value.setHex(0xf6b072);
    sky.sunColor.value.setHex(0xffc088);
  }
  game.sunLight.color.setHex(0xffb27a);
  game.sunLight.intensity = 1.6;
  game.hemi.color.setHex(0x8fa9d8);
  game.hemi.groundColor.setHex(0x7d4c30);
  game.hemi.intensity = 0.8;
  game.renderer.toneMappingExposure = 1.08;
  game.sunLight.intensity = 2.1;

  const camera = game.camera;
  const ex = mill.x + 16;
  const ez = mill.z + 16;
  camera.position.set(ex, Math.max(mill.y + 11, game.world.surfaceY(ex, ez) + 3), ez);
  camera.lookAt(mill.x - 2, mill.y + 2, mill.z - 4);
  camera.rotation.z = 0;
  game.hud.showEnd('over', {
    mills: 4, greened: 78, score: 4840, time: '6:14',
    line: 'The last thread of water sank into the ochre.',
  });
  game.finishShot(26);
}

export function runShot(game, name) {
  installRandom(42);
  const key = String(name).replace(/^\d-/, '');
  if (key === 'cover') cover(game);
  else if (key === 'twist') twist(game);
  else if (key === 'title') title(game);
  else if (key === 'gameover' || key === 'dry') gameover(game);
  else game.finishShot(2);
}

export const SHOT_NAMES = ['1-cover', '2-twist', '3-title', '4-gameover'];
