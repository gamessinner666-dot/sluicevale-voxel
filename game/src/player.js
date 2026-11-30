// The surveyor's hands. Walking, swimming, jumping with coyote time and a jump buffer, a DDA
// voxel ray, a break crack, flying debris, and the brass-and-stone mattock held low in the corner.
import * as THREE from 'three';
import { W, H, D, AIR, BLOCKS, HOTBAR, CRYSTAL } from './world.js';
import { createCrackTextures, tileMaterial } from './textures.js';

const EYE = 1.62;
const WIDTH = 0.3;

export class Player {
  constructor({ scene, camera, renderer, world, hydraulics, effects, audio, hooks, atlasTexture, spawn }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.world = world;
    this.hydraulics = hydraulics;
    this.effects = effects;
    this.audio = audio;
    this.hooks = hooks;
    this.atlasTexture = atlasTexture;

    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = spawn.yaw;
    this.pitch = spawn.pitch;
    this.keys = new Set();
    this.active = false;
    this.locked = false;
    this.hearts = 3;
    this.selected = 0;
    this.counts = HOTBAR.map(() => 64);
    this.target = null;
    this.breakKey = '';
    this.breakProgress = 0;
    this.mining = false;
    this.placing = false;
    this.placeTimer = 0;
    this.walkTime = 0;
    this.swing = 0;
    this.shake = 0;
    this.fallFrom = this.position.y;
    this.onGround = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.inWater = false;
    this.dead = false;

    this.crackTextures = createCrackTextures();
    this.setupMarkers();
    this.setupViewmodel();
    this.listen();
    this.updateCamera();
  }

  setupMarkers() {
    const geo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const edges = new THREE.EdgesGeometry(geo);
    this.selection = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xfffdf0, transparent: true, opacity: 1, depthTest: false }),
    );
    this.selection.renderOrder = 7;
    this.selection.visible = false;
    this.scene.add(this.selection);

    this.selectionHalo = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x4ff0d8, transparent: true, opacity: 0.8, depthTest: false }),
    );
    this.selectionHalo.scale.setScalar(1.03);
    this.selectionHalo.renderOrder = 6;
    this.selectionHalo.visible = false;
    this.scene.add(this.selectionHalo);

    this.selectionFill = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0xd8fff4, transparent: true, opacity: 0.16, depthWrite: false, depthTest: false }),
    );
    this.selectionFill.visible = false;
    this.selectionFill.renderOrder = 5;
    this.scene.add(this.selectionFill);

    this.crack = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.02, 1.02),
      new THREE.MeshBasicMaterial({ map: this.crackTextures[0], transparent: true, opacity: 0.96, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    this.crack.visible = false;
    this.crack.renderOrder = 4;
    this.scene.add(this.crack);
  }

  setupViewmodel() {
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(52, 1, 0.01, 12);
    this.viewScene.add(new THREE.AmbientLight(0xfff0d6, 1.6));
    const light = new THREE.DirectionalLight(0xffd7a0, 2.6);
    light.position.set(-0.8, 1.6, 1.2);
    this.viewScene.add(light);
    const rim = new THREE.DirectionalLight(0x8fe8ff, 0.9);
    rim.position.set(1.2, 0.4, -1);
    this.viewScene.add(rim);

    const wood = new THREE.MeshLambertMaterial({ color: 0x8d5a34 });
    const brass = new THREE.MeshLambertMaterial({ color: 0xd7ac63 });
    const stone = new THREE.MeshLambertMaterial({ color: 0xcfc0a0 });

    this.tool = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.7, 0.042), wood);
    handle.position.set(0, 0.06, 0);
    this.tool.add(handle);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.075), brass);
    collar.position.set(0, 0.32, 0);
    this.tool.add(collar);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.075), brass);
    head.position.set(0.02, 0.38, 0);
    head.rotation.z = 0.06;
    this.tool.add(head);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.075), stone);
    blade.position.set(0.16, 0.33, 0);
    this.tool.add(blade);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.055), stone);
    pick.position.set(-0.12, 0.41, 0);
    pick.rotation.z = -0.34;
    this.tool.add(pick);

    this.tool.position.set(0.44, -0.4, -0.7);
    this.tool.rotation.set(-0.22, 0.42, -0.3);
    this.tool.scale.setScalar(0.9);
    this.viewScene.add(this.tool);

    this.heldMaterials = new Map();
    this.heldBlock = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.21, 0.21), this.materialsFor(HOTBAR[0]));
    this.heldBlock.position.set(0.49, -0.4, -0.84);
    this.heldBlock.rotation.set(0.3, 0.7, 0.15);
    this.viewScene.add(this.heldBlock);
  }

  materialsFor(blockId) {
    if (this.heldMaterials.has(blockId)) return this.heldMaterials.get(blockId);
    const def = BLOCKS[blockId];
    const top = tileMaterial(this.atlasTexture, def.top);
    const side = tileMaterial(this.atlasTexture, def.side);
    const bottom = tileMaterial(this.atlasTexture, def.bottom);
    const materials = [side, side, top, bottom, side, side];
    this.heldMaterials.set(blockId, materials);
    return materials;
  }

  listen() {
    const canvas = this.renderer.domElement;

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpBuffer = 0.14;
      if (e.code.startsWith('Digit')) {
        const slot = Number(e.code.slice(5)) - 1;
        if (slot >= 0 && slot < HOTBAR.length) this.select(slot);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (e.button === 0) this.mining = true;
      if (e.button === 2) {
        this.placing = true;
        this.place();
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mining = false;
      if (e.button === 2) this.placing = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch -= e.movementY * 0.0022;
      this.pitch = Math.max(-1.53, Math.min(1.53, this.pitch));
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.active) {
        this.mining = false;
        this.placing = false;
        if (this.hooks.onUnlock) this.hooks.onUnlock();
      }
    });

    canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      this.select((this.selected + dir + HOTBAR.length) % HOTBAR.length);
    }, { passive: false });
  }

  requestLock() {
    const canvas = this.renderer.domElement;
    if (canvas.requestPointerLock) canvas.requestPointerLock();
  }

  select(slot) {
    this.selected = slot;
    const id = HOTBAR[slot];
    this.heldBlock.material = this.materialsFor(id);
    if (this.hooks.onSelect) this.hooks.onSelect(slot);
  }

  arm() {
    this.active = true;
    this.requestLock();
  }

  disarm() {
    this.active = false;
    this.keys.clear();
    this.mining = false;
    this.placing = false;
    this.selection.visible = false;
    this.selectionHalo.visible = false;
    this.selectionFill.visible = false;
    this.crack.visible = false;
  }

  eyePosition() {
    return new THREE.Vector3(this.position.x, this.position.y + EYE, this.position.z);
  }

  updateCamera() {
    this.camera.position.set(this.position.x, this.position.y + EYE, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.12;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.12;
    }
  }

  collides(px, py, pz) {
    const minX = Math.floor(px - WIDTH);
    const maxX = Math.floor(px + WIDTH);
    const minY = Math.floor(py + 0.02);
    const maxY = Math.floor(py + 1.76);
    const minZ = Math.floor(pz - WIDTH);
    const maxZ = Math.floor(pz + WIDTH);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (this.world.get(x, y, z) !== AIR) return true;
        }
      }
    }
    return false;
  }

  submerged() {
    const y = this.position.y + 0.9;
    return this.hydraulics.levelAt(
      Math.floor(this.position.x), Math.floor(y), Math.floor(this.position.z),
    ) > 0;
  }

  update(dt) {
    if (!this.active) return;
    this.shake = Math.max(0, this.shake - dt * 4);

    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.inWater = this.submerged();

    const speed = this.inWater ? 3.2 : sprint ? 7.2 : 4.5;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let vx = (-sin * forward + cos * strafe) * speed;
    let vz = (-cos * forward - sin * strafe) * speed;
    if (vx !== 0 && vz !== 0) {
      vx *= 0.7071;
      vz *= 0.7071;
    }

    const control = this.onGround ? 14 : this.inWater ? 8 : 4.5;
    this.velocity.x += (vx - this.velocity.x) * Math.min(1, control * dt);
    this.velocity.z += (vz - this.velocity.z) * Math.min(1, control * dt);

    this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.jumpBuffer > 0 && this.coyote > 0 && !this.inWater) {
      this.velocity.y = 8.7;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.onGround = false;
      if (this.audio) this.audio.step(1.2);
    }
    if (this.inWater && this.keys.has('Space')) {
      this.velocity.y = Math.min(this.velocity.y + 18 * dt, 3.6);
    }

    this.velocity.y -= (this.inWater ? 9 : 25) * dt;
    if (this.inWater) this.velocity.y = Math.max(this.velocity.y, -3.4);

    const wasGround = this.onGround;
    this.onGround = false;
    this.moveAxis('x', this.velocity.x * dt);
    this.moveAxis('z', this.velocity.z * dt);
    this.moveAxis('y', this.velocity.y * dt);

    if (this.onGround) {
      const fell = this.fallFrom - this.position.y;
      if (!wasGround && fell > 13) {
        const hearts = fell > 22 ? 2 : 1;
        this.hurt(hearts, 'fall');
      }
      this.fallFrom = this.position.y;
      this.velocity.y = 0;
    } else {
      this.fallFrom = Math.max(this.fallFrom, this.position.y);
    }

    const moving = Math.hypot(this.velocity.x, this.velocity.z);
    this.walkTime += dt * (moving > 0.4 ? (sprint ? 11 : 8) : 2);
    this.updateCamera();
    this.updateTarget(dt);

    if (this.position.y < -3) {
      this.hookDeath('abyss');
      return;
    }

    if (this.mining) this.mine(dt);
    else {
      this.breakKey = '';
      this.breakProgress = 0;
      this.crack.visible = false;
    }

    this.placeTimer = Math.max(0, this.placeTimer - dt);
    if (this.placing && this.placeTimer <= 0) this.place();

    this.swing = Math.max(0, this.swing - dt * 4.2);
    const bob = Math.sin(this.walkTime) * (moving > 0.4 ? 0.014 : 0.004);
    this.tool.position.set(0.44 + bob * 0.5, -0.4 + Math.abs(bob), -0.7);
    this.tool.rotation.set(-0.22 + Math.sin(this.walkTime * 0.5) * 0.02 - this.swing * 0.9, 0.42, -0.3 + this.swing * 0.25);
    this.heldBlock.rotation.y += dt * 0.7;
    this.heldBlock.position.y = -0.4 + bob * 0.8;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.18));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      this.position[axis] += step;
      if (this.collides(this.position.x, this.position.y, this.position.z)) {
        this.position[axis] -= step;
        if (axis === 'y') {
          if (step < 0) this.onGround = true;
          this.velocity.y = 0;
        } else {
          this.velocity[axis] = 0;
        }
        return;
      }
    }
  }

  hurt(amount, cause) {
    if (this.dead) return;
    this.hearts = Math.max(0, this.hearts - amount);
    this.shake = 1.4;
    if (this.audio) this.audio.hurt();
    if (this.hooks.onHurt) this.hooks.onHurt(amount, cause);
    if (this.hearts <= 0) this.hookDeath(cause);
  }

  hookDeath(cause) {
    if (this.dead) return;
    this.dead = true;
    if (this.hooks.onDeath) this.hooks.onDeath(cause);
  }

  /** Amanatides and Woo voxel traversal, picking the first solid block within reach. */
  raycast(reach = 6.4) {
    const eye = this.eyePosition();
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    let x = Math.floor(eye.x);
    let y = Math.floor(eye.y);
    let z = Math.floor(eye.z);
    const stepX = Math.sign(dir.x);
    const stepY = Math.sign(dir.y);
    const stepZ = Math.sign(dir.z);
    const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
    let tMaxX = stepX === 0 ? Infinity : stepX > 0 ? (x + 1 - eye.x) / dir.x : (eye.x - x) / -dir.x;
    let tMaxY = stepY === 0 ? Infinity : stepY > 0 ? (y + 1 - eye.y) / dir.y : (eye.y - y) / -dir.y;
    let tMaxZ = stepZ === 0 ? Infinity : stepZ > 0 ? (z + 1 - eye.z) / dir.z : (eye.z - z) / -dir.z;
    let normal = [0, 0, 0];
    let distance = 0;

    if (this.world.get(x, y, z) !== AIR) {
      return { x, y, z, id: this.world.get(x, y, z), normal: [0, 1, 0], distance: 0 };
    }

    for (let i = 0; i < 96; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        distance = tMaxX;
        tMaxX += tDeltaX;
        normal = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        distance = tMaxY;
        tMaxY += tDeltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        distance = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = [0, 0, -stepZ];
      }
      if (distance > reach) break;
      if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) break;
      const id = this.world.get(x, y, z);
      if (id !== AIR) return { x, y, z, id, normal, distance };
    }
    return null;
  }

  updateTarget() {
    this.target = this.raycast();
    if (this.target) {
      this.selection.visible = true;
      this.selectionHalo.visible = true;
      this.selectionFill.visible = true;
      this.selection.position.set(this.target.x + 0.5, this.target.y + 0.5, this.target.z + 0.5);
      this.selectionHalo.position.copy(this.selection.position);
      this.selectionFill.position.copy(this.selection.position);
    } else {
      this.selection.visible = false;
      this.selectionHalo.visible = false;
      this.selectionFill.visible = false;
    }
  }

  mine(dt) {
    if (!this.target) {
      this.breakProgress = 0;
      this.crack.visible = false;
      return;
    }
    const key = `${this.target.x},${this.target.y},${this.target.z}`;
    if (key !== this.breakKey) {
      this.breakKey = key;
      this.breakProgress = 0;
    }
    const def = BLOCKS[this.target.id];
    if (!isFinite(def.hardness)) {
      this.breakProgress = 0;
      this.crack.visible = false;
      return;
    }
    this.breakProgress += dt / def.hardness;
    this.swing = 0.75;
    if (this.audio && Math.random() < dt * 7) this.audio.dig(this.target.id);

    if (this.breakProgress > 0.03) {
      const stage = Math.min(4, Math.floor(this.breakProgress * 5));
      this.crack.material.map = this.crackTextures[stage];
      this.crack.material.needsUpdate = true;
      this.crack.visible = true;
      this.crack.position.set(this.target.x + 0.5, this.target.y + 0.5, this.target.z + 0.5);
    }

    if (this.breakProgress >= 1) {
      this.breakBlock(this.target);
      this.breakProgress = 0;
      this.breakKey = '';
      this.crack.visible = false;
      this.updateTarget();
    }
  }

  breakBlock(hit) {
    const id = hit.id;
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.hydraulics.clearAt(hit.x, hit.y, hit.z);
    const colors = id === CRYSTAL ? [0x9ffff2, 0xe8fffb, 0x4fd0c6] : [0xe8d5ae, 0xc9a86f, 0x9a7c4c];
    this.effects.debris({ x: hit.x + 0.5, y: hit.y + 0.5, z: hit.z + 0.5 }, colors, 11);
    if (this.audio) this.audio.breakBlock(id);

    const drops = BLOCKS[id].drops;
    if (drops) {
      const slot = HOTBAR.indexOf(drops);
      if (slot >= 0) this.counts[slot] = Math.min(99, this.counts[slot] + 1);
    }
    if (id === CRYSTAL && this.hooks.onCrystal) this.hooks.onCrystal(hit);
  }

  place() {
    if (this.placeTimer > 0) return;
    const hit = this.raycast();
    if (!hit) return;
    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return;
    if (this.world.get(x, y, z) !== AIR) return;
    const slot = this.selected;
    const id = HOTBAR[slot];
    if (this.counts[slot] <= 0) {
      if (this.audio) this.audio.empty();
      if (this.hooks.onEmpty) this.hooks.onEmpty();
      return;
    }
    if (this.intersectsBlock(x, y, z)) return;
    this.world.set(x, y, z, id);
    this.hydraulics.clearAt(x, y, z);
    this.counts[slot]--;
    this.placeTimer = 0.16;
    this.swing = 0.5;
    const colors = id === CRYSTAL ? [0x9ffff2, 0x4fd0c6] : [0xe8d5ae, 0xc9a86f];
    this.effects.burst({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, colors, 4, { spread: 1.2, lift: 1.4, life: 0.4, size: 0.5 });
    if (this.audio) this.audio.place(id);
    if (this.hooks.onPlace) this.hooks.onPlace(id);

    if (id === 5) {
      this.hooks.onGateBrokenHint?.();
    }
  }

  intersectsBlock(x, y, z) {
    const p = this.position;
    return (
      x + 1 > p.x - WIDTH && x < p.x + WIDTH &&
      y + 1 > p.y && y < p.y + 1.78 &&
      z + 1 > p.z - WIDTH && z < p.z + WIDTH
    );
  }

  renderViewmodel(renderer) {
    if (!this.active) return;
    this.viewCamera.aspect = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
    this.viewCamera.updateProjectionMatrix();
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.viewScene, this.viewCamera);
    renderer.autoClear = true;
  }

  dispose() {
    this.scene.remove(this.selection, this.selectionHalo, this.selectionFill, this.crack);
    this.selection.geometry.dispose();
    this.selectionHalo.geometry.dispose();
    this.selectionFill.geometry.dispose();
    this.crack.geometry.dispose();
    this.crack.material.dispose();
    for (const tex of this.crackTextures) tex.dispose();
    for (const mats of this.heldMaterials.values()) {
      for (const m of mats) {
        m.map.dispose();
        m.dispose();
      }
    }
    this.tool.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    this.heldBlock.geometry.dispose();
  }

  selectSlot(slot) {
    this.select(slot);
  }
}
