// Five ancient timber watermills wait on the terraces. Each has a stone apron, a cedar frame,
// an open intake flume and a huge paddlewheel. Bring water into the flume and the wheel turns,
// the brass beacon lights, the spring gains head and the valley score climbs.
import * as THREE from 'three';
import { AIR, AQUEDUCT, LIMESTONE, TIMBER, LANTERN } from './world.js';

const WOOD = new THREE.MeshLambertMaterial({ color: 0x8f5a32 });
const WOOD_DARK = new THREE.MeshLambertMaterial({ color: 0x5b3820 });
const BRASS = new THREE.MeshLambertMaterial({ color: 0xc9a45e });
const MARKER = new THREE.MeshBasicMaterial({ color: 0x6ff0dc, transparent: true, opacity: 0.9 });

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 226, 164, 0.95)');
  grad.addColorStop(0.34, 'rgba(255, 190, 100, 0.4)');
  grad.addColorStop(1, 'rgba(255, 170, 80, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Watermills {
  constructor(scene, world, hydraulics, effects, onPowered) {
    this.scene = scene;
    this.world = world;
    this.hydraulics = hydraulics;
    this.effects = effects;
    this.onPowered = onPowered;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.mills = [];
    this.splashClock = 0;
  }

  build(sites) {
    for (let i = 0; i < sites.length; i++) this.buildOne(sites[i], i);
  }

  buildOne(site, index) {
    const { world } = this;
    const { x, y, z } = site;

    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dz) > 2.5) continue;
        world.set(x + dx, y - 1, z + dz, LIMESTONE);
        for (let yy = y; yy <= y + 5; yy++) world.set(x + dx, yy, z + dz, AIR);
      }
    }

    for (const dx of [-2, 2]) {
      for (let yy = y; yy <= y + 3; yy++) world.set(x + dx, yy, z, TIMBER);
      world.set(x + dx, y + 4, z, dx === -2 ? LANTERN : AIR);
    }

    for (let dz = -4; dz <= -1; dz++) {
      world.set(x, y + 3, z + dz, AQUEDUCT);
      world.set(x - 1, y + 4, z + dz, TIMBER);
      world.set(x + 1, y + 4, z + dz, TIMBER);
    }
    for (const dz of [-4, -2]) {
      for (let yy = y; yy <= y + 2; yy++) world.set(x, yy, z + dz, TIMBER);
      world.set(x - 1, y + 3, z + dz, AQUEDUCT);
      world.set(x + 1, y + 3, z + dz, AQUEDUCT);
    }
    world.set(x, y + 4, z, AIR);

    const wheel = new THREE.Group();
    wheel.position.set(x + 0.5, y + 1.6, z + 0.5);

    const hub = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.15, 0.15), BRASS);
    wheel.add(hub);

    for (const offset of [-0.64, 0.64]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.07, 5, 22), WOOD_DARK);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = offset;
      wheel.add(rim);
    }

    const paddleGeo = new THREE.BoxGeometry(1.22, 0.09, 0.4);
    for (let p = 0; p < 10; p++) {
      const angle = (p / 10) * Math.PI * 2;
      const paddle = new THREE.Mesh(paddleGeo, WOOD);
      paddle.position.set(0, Math.cos(angle) * 1.28, Math.sin(angle) * 1.28);
      paddle.rotation.x = angle;
      wheel.add(paddle);
    }

    const spokeGeo = new THREE.BoxGeometry(0.08, 1.2, 0.08);
    for (let s = 0; s < 6; s++) {
      const angle = (s / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, WOOD_DARK);
      spoke.position.set(0, Math.cos(angle) * 0.62, Math.sin(angle) * 0.62);
      spoke.rotation.x = angle;
      wheel.add(spoke);
    }

    wheel.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.group.add(wheel);

    const lantern = new THREE.PointLight(0xffc56a, 0, 18, 2);
    lantern.position.set(x - 1.5, y + 4.6, z + 0.5);
    this.group.add(lantern);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowMap || (this.glowMap = glowTexture()),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }));
    halo.position.copy(lantern.position);
    halo.scale.setScalar(4.2);
    this.group.add(halo);

    const marker = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.07, 6, 24), MARKER.clone());
    marker.position.set(x + 0.5, y + 6.4, z + 0.5);
    marker.rotation.x = Math.PI / 2;
    this.group.add(marker);

    this.mills.push({
      index,
      site,
      wheel,
      lantern,
      halo,
      marker,
      powered: false,
      spin: 0,
      speed: 0,
      glow: 0,
      intake: { x, y: y + 4, z },
      flumeMouth: { x, y: y + 4, z: z - 4 },
    });
  }

  get poweredCount() {
    return this.mills.filter((m) => m.powered).length;
  }

  update(dt, elapsed) {
    this.splashClock += dt;
    let splash = false;
    if (this.splashClock > 0.11) {
      this.splashClock = 0;
      splash = true;
    }

    for (const mill of this.mills) {
      const hyd = this.hydraulics;
      const intakeLevel = Math.max(
        hyd.levelAt(mill.intake.x, mill.intake.y, mill.intake.z),
        hyd.levelAt(mill.intake.x, mill.intake.y, mill.intake.z - 1),
        hyd.levelAt(mill.intake.x, mill.intake.y, mill.intake.z - 2),
      );
      if (!mill.powered && intakeLevel >= 2) {
        mill.powered = true;
        if (this.onPowered) this.onPowered(mill);
      }

      const target = mill.powered ? 2.5 : 0;
      mill.speed += (target - mill.speed) * Math.min(1, dt * 1.6);
      mill.spin += mill.speed * dt;
      mill.wheel.rotation.x = mill.spin;

      const glowTarget = mill.powered ? 3.6 : 0;
      mill.glow += (glowTarget - mill.glow) * Math.min(1, dt * 1.4);
      mill.lantern.intensity = mill.glow;
      mill.halo.material.opacity = Math.min(0.72, mill.glow * 0.2);
      mill.halo.scale.setScalar(3.8 + Math.sin(elapsed * 3 + mill.index) * 0.16);
      mill.marker.visible = !mill.powered && !this.hideMarkers;
      mill.marker.rotation.z = elapsed * 0.6;
      mill.marker.position.y = mill.site.y + 6.4 + Math.sin(elapsed * 1.2 + mill.index) * 0.14;
      mill.marker.material.opacity = 0.6 + Math.sin(elapsed * 2) * 0.2;

      if (mill.powered && splash && this.effects) {
        const pos = new THREE.Vector3(mill.site.x + 0.5, mill.site.y + 2.6, mill.site.z + 0.5);
        this.effects.splash(pos, 3);
        if (Math.random() < 0.35) {
          this.effects.spawn({ x: pos.x, y: pos.y + 1.1, z: pos.z }, 0xffd98a, {
            spread: 2.6, lift: 3, life: 0.7, size: 0.5, gravity: 8, jitter: 0.9,
          });
        }
      }
    }
  }

  /** Screenshot helper: mark a mill powered without the water test. */
  forcePower(index) {
    const mill = this.mills[index];
    if (!mill || mill.powered) return;
    mill.powered = true;
    if (this.onPowered) this.onPowered(mill);
  }

  dispose() {
    for (const mill of this.mills) {
      mill.marker.material.dispose();
      mill.marker.geometry.dispose();
      mill.halo.material.dispose();
    }
    if (this.glowMap) this.glowMap.dispose();
    this.mills = [];
    this.scene.remove(this.group);
  }
}
