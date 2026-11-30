// One instanced mesh carries every chip of debris and wildflower spark; a second, translucent
// instanced mesh carries the cool spray that rises where a waterfall or wheel hits water.
import * as THREE from 'three';

const MAX = 240;
const MIST_MAX = 110;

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

    const mistGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0xe8fff8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, MIST_MAX);
    this.mistMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mistMesh.frustumCulled = false;
    this.mistMesh.count = 0;
    scene.add(this.mistMesh);

    this.particles = [];
    this.mists = [];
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

  mistPoint(position) {
    if (this.mists.length >= MIST_MAX) return;
    const life = 1.1 + Math.random() * 0.9;
    this.mists.push({
      x: position.x + (Math.random() - 0.5) * 1.1,
      y: position.y + Math.random() * 0.5,
      z: position.z + (Math.random() - 0.5) * 1.1,
      vx: (Math.random() - 0.5) * 0.8,
      vy: 0.7 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 0.8,
      life,
      maxLife: life,
      size: 0.6 + Math.random() * 0.8,
    });
  }

  /** A batch of waterfall splashes: two plumes each, so a fall keeps a soft white halo. */
  mist(positions, budget = 2) {
    if (!this.enabled || !positions || positions.length === 0) return;
    for (let i = 0; i < budget; i++) {
      this.mistPoint(positions[(Math.random() * positions.length) | 0]);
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

    let mistWrite = 0;
    for (let i = this.mists.length - 1; i >= 0; i--) {
      const m = this.mists[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.mists.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.vy *= 0.99;
      const age = 1 - m.life / m.maxLife;
      this.dummy.position.set(m.x, m.y, m.z);
      this.dummy.rotation.set(m.life * 1.3, m.life * 1.7, 0);
      const s = m.size * (0.5 + age * 1.7) * Math.min(1, m.life * 2.2);
      this.dummy.scale.set(s, s * 0.6, s);
      this.dummy.updateMatrix();
      this.mistMesh.setMatrixAt(mistWrite, this.dummy.matrix);
      mistWrite++;
    }
    this.mistMesh.count = mistWrite;
    this.mistMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh, this.mistMesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mistMesh.geometry.dispose();
    this.mistMesh.material.dispose();
    this.particles = [];
    this.mists = [];
  }
}
