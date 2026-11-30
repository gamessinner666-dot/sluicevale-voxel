// One instanced mesh carries every chip of debris, every wildflower spark and every splash.
import * as THREE from 'three';

const MAX = 240;

export class Effects {
  constructor(scene) {
    const geometry = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const material = new THREE.MeshLambertMaterial({ vertexColors: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    this.particles = [];
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.scene = scene;
    this.enabled = true;
  }

  spawn(position, color, opts = {}) {
    if (!this.enabled || this.particles.length >= MAX) return;
    const spread = opts.spread ?? 2.2;
    const lift = opts.lift ?? 2.6;
    const life = opts.life ?? 0.9;
    this.particles.push({
      x: position.x + (Math.random() - 0.5) * (opts.jitter ?? 0.6),
      y: position.y + (Math.random() - 0.5) * (opts.jitter ?? 0.6),
      z: position.z + (Math.random() - 0.5) * (opts.jitter ?? 0.6),
      vx: (Math.random() - 0.5) * spread,
      vy: Math.random() * lift + (opts.rise ?? 0.6),
      vz: (Math.random() - 0.5) * spread,
      life,
      maxLife: life,
      size: opts.size ?? 0.7,
      gravity: opts.gravity ?? 9,
      color: new THREE.Color(color),
    });
  }

  burst(position, colors, count = 8, opts = {}) {
    for (let i = 0; i < count; i++) {
      this.spawn(position, colors[i % colors.length], opts);
    }
  }

  debris(position, blockColor, count = 10) {
    this.burst(position, blockColor, count, { spread: 3.4, lift: 3.4, life: 0.8, size: 1, gravity: 14 });
  }

  bloom(position, count = 3) {
    for (let i = 0; i < count; i++) {
      this.spawn(
        { x: position.x, y: position.y + 0.25, z: position.z },
        Math.random() < 0.4 ? 0xffd9ea : Math.random() < 0.5 ? 0x9ef07a : 0xfff0a8,
        { spread: 1.4, lift: 2.2, life: 1.1, rise: 0.4, size: 0.5, gravity: 2.4, jitter: 0.9 },
      );
    }
  }

  splash(position, count = 3) {
    for (let i = 0; i < count; i++) {
      this.spawn(position, Math.random() < 0.6 ? 0xd8fffa : 0x7fe6dc, {
        spread: 2.4, lift: 2.6, life: 0.55, rise: 0.5, size: 0.5, gravity: 7, jitter: 0.8,
      });
    }
  }

  update(dt) {
    let write = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.985;
      p.vz *= 0.985;
    }

    for (const p of this.particles) {
      const t = Math.max(0, p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 5, p.life * 7, 0);
      const s = p.size * (0.4 + t * 0.9);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(write, this.dummy.matrix);
      this.mesh.setColorAt(write, p.color);
      write++;
    }
    this.mesh.count = write;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.particles = [];
  }
}
