// Sluicevale's spine. The two modules a visitor should read first are imported before
// everything else: the water simulation, the irrigation that blooms it, and the watermills.
import { Hydraulics } from './hydraulics.js';
import { Irrigation } from './irrigation.js';
import { Watermills } from './waterwheels.js';
import * as THREE from 'three';
import { createAtlas, createWaterTexture, createCloudTexture, createSunTexture } from './textures.js';
import { generateWorld, HOTBAR } from './world.js';
import { ChunkRenderer } from './mesher.js';
import { Player } from './player.js';
import { Hud } from './hud.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';
import { runShot } from './shots.js';

const SEED = 1993;
const SUN_DIR = new THREE.Vector3(0.52, 0.72, 0.24).normalize();

const canvas = document.getElementById('world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2d4a0, 46, 172);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 420);

// ---- golden-hour sky, sun and drifting clouds ---------------------------------------------
const skyUniforms = {
  topColor: { value: new THREE.Color(0x3a86c8) },
  midColor: { value: new THREE.Color(0x9fcfe8) },
  horizonColor: { value: new THREE.Color(0xf8dca6) },
  sunColor: { value: new THREE.Color(0xfff0c8) },
  sunDir: { value: SUN_DIR.clone() },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(300, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.1, h));
        col = mix(col, topColor, smoothstep(0.08, 0.46, h));
        float sun = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sun, 220.0) * 1.6;
        col += sunColor * pow(sun, 12.0) * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }),
);
scene.add(sky);

const sunSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: createSunTexture(),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  }),
);
sunSprite.position.copy(SUN_DIR.clone().multiplyScalar(240));
sunSprite.scale.setScalar(90);
scene.add(sunSprite);

const clouds = new THREE.Group();
{
  const texture = createCloudTexture();
  for (let i = 0; i < 14; i++) {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.34 + (i % 3) * 0.1,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    plane.scale.set(24 + (i % 5) * 9, 14 + (i % 4) * 6, 1);
    plane.rotation.x = -Math.PI / 2;
    plane.rotation.z = i * 0.7;
    plane.position.set((i * 37) % 150 - 30, 34 + (i % 4) * 3, ((i * 23) % 120) - 30);
    clouds.add(plane);
  }
}
scene.add(clouds);

// Distant horizon: broad, low, softly stepped canyon mesas. Wide slabs stacked in shrinking
// shoulders are mixed further into the warm haze the farther out they stand, so the skyline
// reads as a sunlit valley rim rather than a row of pale towers.
{
  const near = new THREE.Color(0xbb8a5a);
  const haze = new THREE.Color(0xf6dcae);
  const ridges = 18;
  for (let i = 0; i < ridges; i++) {
    const angle = (i / ridges) * Math.PI * 2 + 0.12;
    const radius = 100 + (i % 4) * 24;
    const width = 78 + ((i * 41) % 56);
    const height = 8 + ((i * 29) % 5);
    const tint = near.clone().lerp(haze, Math.min(0.76, 0.42 + radius / 420));
    const rockMat = new THREE.MeshLambertMaterial({ color: tint });
    for (let s = 0; s < 3; s++) {
      const w = width * (1 - s * 0.15);
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, height * 2, w * 0.62), rockMat);
      block.position.set(
        28 + Math.cos(angle) * radius + Math.cos(angle + 1.6) * s * 6,
        -11 + s * height * 1.1 + height,
        28 + Math.sin(angle) * radius + Math.sin(angle + 1.6) * s * 6,
      );
      block.rotation.y = angle + i * 0.36 + s * 0.12;
      scene.add(block);
    }
  }
}

const sunLight = new THREE.DirectionalLight(0xffe0b0, 2.9);
sunLight.position.copy(SUN_DIR.clone().multiplyScalar(60));
sunLight.target.position.set(28, 8, 30);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -46;
sunLight.shadow.camera.right = 46;
sunLight.shadow.camera.top = 46;
sunLight.shadow.camera.bottom = -46;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 170;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.035;
scene.add(sunLight, sunLight.target);

const hemi = new THREE.HemisphereLight(0xc4e6ff, 0xad7a44, 1.15);
scene.add(hemi);
const bounce = new THREE.DirectionalLight(0xffb887, 0.4);
bounce.position.set(-30, 12, -24);
scene.add(bounce);

// ---- the run -------------------------------------------------------------------------------
class Game {
  constructor() {
    const atlas = createAtlas();
    this.atlas = atlas;
    this.atlasTexture = atlas.texture;
    this.waterTexture = createWaterTexture();
    this.camera = camera;
    this.scene = scene;
    this.skyUniforms = skyUniforms;
    this.sunLight = sunLight;
    this.hemi = hemi;
    this.renderer = renderer;
    this.clouds = clouds;
    this.hud = new Hud(atlas.canvas);
    this.audio = new Audio();
    this.effects = null;
    this.run = null;
    this.state = 'title';
    this.mode = new URLSearchParams(window.location.search).get('shot');
    this.frame = 0;
    this.waterAcc = 0;
    this.irrigAcc = 0;
    this.hudAcc = 0;
    this.elapsed = 0;

    this.hud.setStartHandler(() => this.start());
    this.hud.setResumeHandler(() => this.resume());
    this.hud.setRestartHandlers(() => this.restart());

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' && this.state !== 'title' && this.state !== 'staged') this.restart();
      if (e.code === 'KeyM') this.toggleSound();
      if (e.code === 'Escape' && this.state === 'playing') this.pause();
    });

    this.newRun();
    if (this.mode) this.stageShot(this.mode);
    else {
      this.hud.showTitle();
      this.setTitleCamera(0);
    }
  }

  toggleSound() {
    const enabled = this.audio.toggle();
    this.hud.toast(enabled ? 'Sound on' : 'Sound off', enabled ? '' : 'bad');
  }

  newRun() {
    this.disposeRun();
    const gen = generateWorld(SEED);
    this.gen = gen;
    this.world = gen.world;
    this.effects = new Effects(scene);
    this.hydraulics = new Hydraulics(this.world);
    this.irrigation = new Irrigation(this.world);

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.hydraulics.addSource(gen.spring.x + dx, gen.spring.y, gen.spring.z + dz);
      }
    }
    for (const seed of gen.waterSeeds) this.hydraulics.seed(seed.x, seed.y, seed.z, seed.level);
    for (const gate of gen.gates) this.hydraulics.addReservoir(gate.cells, gate.gate);
    this.hydraulics.prime(28);

    this.mills = new Watermills(scene, this.world, this.hydraulics, this.effects, (mill) => this.onMill(mill));
    this.mills.build(gen.mills);

    this.chunks = new ChunkRenderer(scene, this.world, this.hydraulics, this.atlasTexture, this.waterTexture);
    this.player = new Player({
      scene,
      camera,
      renderer,
      world: this.world,
      hydraulics: this.hydraulics,
      effects: this.effects,
      audio: this.audio,
      atlasTexture: this.atlasTexture,
      spawn: gen.spawn,
      hooks: {
        onDeath: (cause) => this.gameOver(cause),
        onUnlock: () => this.pause(),
        onCrystal: () => this.onCrystal(),
        onSelect: () => this.hud.setCounts(this.player.counts, this.player.selected),
        onEmpty: () => this.hud.toast('That slot is spent: mine more of it', 'bad'),
      },
    });

    this.spring = 100;
    this.score = 0;
    this.combo = 0;
    this.chain = 1;
    this.lastMillTime = -99;
    this.millCount = 0;
    this.elapsed = 0;
    this.waterAcc = 0;
    this.irrigAcc = 0;
    this.hudAcc = 0;
    this.hint = 'Lead the spring to the five timber wheels.';
    this.player.disarm();
    this.hud.setCounts(this.player.counts, this.player.selected);
  }

  disposeRun() {
    if (this.player) this.player.dispose();
    if (this.mills) this.mills.dispose();
    if (this.chunks) this.chunks.dispose();
    if (this.effects) this.effects.dispose();
    this.player = null;
    this.mills = null;
    this.chunks = null;
    this.effects = null;
  }

  start() {
    this.audio.start();
    if (this.state === 'over' || this.state === 'won') this.newRun();
    this.state = 'playing';
    this.hud.showPlaying();
    this.player.arm();
  }

  resume() {
    this.state = 'playing';
    this.hud.showPlaying();
    this.player.arm();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.player.disarm();
    this.hud.showPause();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  restart() {
    this.newRun();
    this.start();
  }

  gameOver(cause) {
    if (this.state === 'over' || this.state === 'won') return;
    this.state = 'over';
    this.player.disarm();
    this.hud.showEnd('over', {
      mills: this.millCount,
      greened: this.irrigation.percent,
      score: this.score,
      time: this.clock(),
      line: cause === 'abyss'
        ? 'The canyon keeps whatever falls into it.'
        : cause === 'hearts'
          ? 'Three hearts spent, and the terraces still waiting.'
          : 'The last thread of water sank into the ochre.',
    });
    this.audio.dry();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  victor() {
    if (this.state === 'won') return;
    this.state = 'won';
    this.player.disarm();
    this.hud.showEnd('win', {
      mills: 5,
      greened: this.irrigation.percent,
      score: this.score,
      time: this.clock(),
      line: 'Green climbs the canyon behind the water.',
    });
    this.audio.fanfare();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  onMill(mill) {
    this.millCount = this.mills.poweredCount;
    const combo = this.elapsed - this.lastMillTime < 26;
    this.combo = combo ? this.combo + 1 : 1;
    this.chain = Math.min(9, this.combo);
    this.lastMillTime = this.elapsed;
    this.spring = Math.min(100, this.spring + 16);
    this.score += 100 * this.combo + 25;
    this.hud.toast(`Watermill ${this.millCount} of 5 turning  +${100 * this.combo + 25}`, 'gold');
    this.audio.chime(this.millCount - 1);
    this.effects.burst(
      { x: mill.site.x + 0.5, y: mill.site.y + 3, z: mill.site.z + 0.5 },
      [0xffd98a, 0xfff4d0, 0x7ff0dc],
      22,
      { spread: 4, lift: 5, life: 1.4, size: 0.6, gravity: 4 },
    );
    if (this.millCount >= 5) this.victor();
  }

  onCrystal() {
    this.spring = Math.min(100, this.spring + 5);
    this.score += 40;
    this.hud.toast('Spring crystal: +5% head', '');
    this.audio.chime(2);
  }

  clock() {
    const s = Math.floor(this.elapsed);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  /** The dry season deepens as wheels turn: sun, parched air, then the scorch surge. */
  droughtPhase() {
    if (this.millCount >= 4 || this.spring < 34) return 2;
    if (this.millCount >= 2 || this.elapsed > 75) return 1;
    return 0;
  }

  resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  setTitleCamera(elapsed) {
    const sway = Math.sin(elapsed * 0.13) * 2.4;
    camera.position.set(35.2 + sway, 19.6 + Math.sin(elapsed * 0.27) * 0.3, 46.8 - sway * 0.5);
    camera.lookAt(21.5, 12.4, 28.5);
    camera.rotation.z = Math.sin(elapsed * 0.11) * 0.006;
  }

  update(dt) {
    this.elapsed += this.state === 'playing' ? dt : 0;
    const simulate = this.state !== 'paused' && this.state !== 'over' && this.state !== 'won' && !this.mode;

    if (simulate) {
      this.waterAcc += dt;
      let steps = 0;
      while (this.waterAcc >= 0.125 && steps < 4) {
        this.waterAcc -= 0.125;
        this.hydraulics.step();
        steps++;
      }
      if (steps > 0) {
        this.chunks.flush();
        const blooms = this.irrigation.step(this.hydraulics);
        for (const bloom of blooms) {
          this.effects.bloom({ x: bloom.x + 0.5, y: bloom.y + 1, z: bloom.z + 0.5 }, bloom.meadow ? 4 : 2);
        }
        if (blooms.length > 0) this.chunks.flush();
        this.effects.mist(this.hydraulics.splashes);
      }
    }

    const phase = this.droughtPhase();
    this.hydraulics.drought = phase;

    if (this.state === 'playing') {
      this.player.update(dt);
      const drain = (0.3 + this.elapsed * 0.0007) * (1 + phase * 0.6);
      this.spring = Math.max(0, this.spring - drain * dt);
      if (this.spring <= 0) this.gameOver('dry');
      this.audio.setRiver(this.hydraulics.flowing);
    }

    this.mills.update(dt, this.elapsed);
    this.effects.update(dt);
    this.chunks.update(this.elapsed);

    for (const cloud of clouds.children) {
      cloud.position.x += dt * (0.5 + cloud.scale.x * 0.012);
      if (cloud.position.x > 120) cloud.position.x = -50;
    }

    this.hudAcc += dt;
    if (this.hudAcc > 0.12 && this.state === 'playing') {
      this.hudAcc = 0;
      this.hud.update({
        spring: this.spring,
        hearts: this.player.hearts,
        mills: this.millCount,
        greened: this.irrigation.percent,
        score: this.score,
        counts: this.player.counts,
        selected: this.player.selected,
        chain: this.chain,
        drought: phase,
        hint: this.state === 'playing' ? this.hint : undefined,
      });
    }

    if (this.state === 'title') {
      this.setTitleCamera(this.elapsed + performance.now() * 0.001);
      camera.rotation.z = Math.sin(performance.now() * 0.00011) * 0.008;
    }
  }

  render() {
    sky.position.copy(camera.position);
    sunSprite.position.copy(camera.position).add(SUN_DIR.clone().multiplyScalar(240));
    renderer.render(scene, camera);
    if (this.player.active) this.player.renderViewmodel(renderer);
  }

  // ---- screenshot scenes: real game states, posed and primed -----------------------------
  stageShot(name) {
    this.mode = name;
    this.state = 'staged';
    this.hud.showPlaying();
    this.player.disarm();
    runShot(this, name);
  }

  finishShot(frames) {
    this.shotFrames = frames;
    this.shotDone = false;
    window.__shotReady = false;
  }

  tickShot() {
    if (!this.mode) return;
    if (this.shotFrames > 0) {
      this.shotFrames--;
      this.mills.update(1 / 60, this.elapsed + (60 - this.shotFrames) / 60);
      this.effects.update(1 / 60);
      this.chunks.update(this.elapsed);
    } else if (!this.shotDone) {
      this.shotDone = true;
      window.__shotReady = true;
    }
  }
}

const game = new Game();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (performance.now() - (animate.last || performance.now())) / 1000);
  animate.last = performance.now();
  game.update(dt);
  game.tickShot();
  game.render();
}
animate();

window.game = game;
