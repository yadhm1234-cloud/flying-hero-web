import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js';

const CFG = {
  BLOCK: 52,
  HALF: 19,
  NB: 10,
  CHUNK_BLOCKS: 2,
  LOD_MID: 200,
  LOD_FAR: 470,
  PARK_CHANCE: 0.14,
  TIME_LIMIT: 120,
  WIN_SCORE: 1500,
  START: [0, 45, 60],
  HERO_R: 1.6,
  RING_COUNT: 30,
  RING_POINTS: 100,
  RING_RADIUS: 5.4,
  FLAG_COUNT: 6,
  FLAG_POINTS: 250,
  FLAG_RESPAWN: 7,
  FLAG_RADIUS: 9,
  DRONE_COUNT: 7,
  DRONE_POINTS: 150,
  DRONE_RESPAWN: 6,
  DRONE_SHOOT_RANGE: 150,
  ENEMY_SPEED: 64,
  ENEMY_DAMAGE: 8,
  ENEMY_HIT_R: 2.4,
  RAM_DAMAGE: 12,
  PLAYER_SPEED: 190,
  PLAYER_LIFE: 1.2,
  FIRE_INTERVAL: 0.14,
  FIRE_COST: 3,
  PLAYER_SHOTS: 22,
  ENEMY_SHOTS: 16,
  PARTICLES: 48,
  BEST_KEY: 'flyingHeroBest',
  JOY_R: 56,
  LOOK_R: 110,
};

const $ = (id) => document.getElementById(id);
const body = document.body;
const isTouch = matchMedia('(pointer: coarse)').matches
  || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
if (isTouch) body.classList.add('is-touch');
const DPR_CAP = isTouch ? 1.5 : 2;
const SHADOW_SIZE = isTouch ? 512 : 2048;

const ui = {
  hpFill: $('hpFill'),
  enFill: $('enFill'),
  score: $('score'),
  timer: $('timer'),
  best: $('best'),
  btnPause: $('btnPause'),
  toast: $('toast'),
  hitFlash: $('hitFlash'),
  joyZone: $('joyZone'),
  joyKnob: $('joyKnob'),
  lookZone: $('lookZone'),
  btnRise: $('btnRise'),
  btnBoost: $('btnBoost'),
  btnFire: $('btnFire'),
  startScreen: $('startScreen'),
  pauseScreen: $('pauseScreen'),
  overScreen: $('overScreen'),
  winScreen: $('winScreen'),
  btnPlay: $('btnPlay'),
  btnResume: $('btnResume'),
  btnRestartPause: $('btnRestartPause'),
  btnRestartOver: $('btnRestartOver'),
  btnRestartWin: $('btnRestartWin'),
  controlsHint: $('controlsHint'),
  overText: $('overText'),
  overScore: $('overScore'),
  overBest: $('overBest'),
  winScore: $('winScore'),
  winBest: $('winBest'),
};

// ---------- helpers ----------
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(2026);
const rnd = (a, b) => a + (b - a) * rng();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const colorCache = new Map();
function col(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _e = new THREE.Euler();

// ---------- renderer ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe3ee, 140, 520);
const camera = new THREE.PerspectiveCamera(66, 1, 0.5, 1200);
const BASE_FOV = 66;
let renderScale = 1;

function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP) * renderScale);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
applySize();
window.addEventListener('resize', applySize);

// ---------- sky, environment, light ----------
const SUN_DIR = new THREE.Vector3(0.55, 0.85, 0.35).normalize();
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    topColor: { value: new THREE.Color(0x2f7fb8) },
    horizonColor: { value: new THREE.Color(0xbfe3ee) },
    sunDir: { value: SUN_DIR.clone() },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 sunDir;
    varying vec3 vDir;
    void main() {
      float h = clamp(vDir.y, 0.0, 1.0);
      vec3 col = mix(horizonColor, topColor, pow(h, 0.6));
      float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
      col += vec3(1.0, 0.85, 0.55) * (pow(s, 48.0) * 0.6 + pow(s, 8.0) * 0.12);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  toneMapped: false,
});
const skyGeo = new THREE.SphereGeometry(900, 32, 16);
const sky = new THREE.Mesh(skyGeo, skyMat);
sky.frustumCulled = false;
scene.add(sky);

const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(skyGeo, skyMat));
scene.environment = pmrem.fromScene(envScene, 0.04, 0.1, 2000).texture;
pmrem.dispose();
scene.environmentIntensity = 0.75;

const hemi = new THREE.HemisphereLight(0xcfe9ff, 0x4a5b52, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d2, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 520 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.5;
scene.add(sun, sun.target);

// ---------- ground and water ----------
function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2b3136';
  g.fillRect(0, 0, 256, 256);
  const s = 256 / 52;
  const x0 = 7 * s;
  const x1 = 45 * s;
  g.fillStyle = '#56616b';
  g.fillRect(x0, x0, x1 - x0, x1 - x0);
  g.fillStyle = '#4a545d';
  for (let i = 0; i < 40; i++) {
    g.fillRect(x0 + ((i * 37) % (x1 - x0)), x0 + ((i * 61) % (x1 - x0)), 3, 3);
  }
  g.strokeStyle = 'rgba(242,193,78,0.6)';
  g.lineWidth = 2;
  g.setLineDash([12, 12]);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 256);
  g.moveTo(0, 0);
  g.lineTo(256, 0);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(620 / 52, 620 / 52);
  tex.offset.set(2 / 52, 2 / 52);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(620, 620),
  new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 0.92, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(3200, 3200),
  new THREE.MeshStandardMaterial({ color: 0x1b6e84, roughness: 0.22, metalness: 0.1 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -0.8;
scene.add(water);

// ---------- city ----------
const NB = CFG.NB;
const BLK = CFG.BLOCK;
const blockCentre = (i) => (i - 4.5) * BLK;
const chunkN = NB / CFG.CHUNK_BLOCKS;
const chunks = [];
for (let ci = 0; ci < chunkN; ci++) {
  chunks.push([]);
  for (let cj = 0; cj < chunkN; cj++) {
    chunks[ci].push({
      cx: (ci * CFG.CHUNK_BLOCKS - 4) * BLK,
      cz: (cj * CFG.CHUNK_BLOCKS - 4) * BLK,
      items: [],
      windows: [],
      trees: [],
    });
  }
}
const chunkOf = (bi, bj) => chunks[bi >> 1][bj >> 1];

const blockBoxes = [];
const towers = [];
const parkList = [];
const palette = [0xd9c9a3, 0xc9d3d8, 0xe8dcc4, 0x9fb7bd, 0xb98f6a, 0xdfe6ec, 0xc7b79a];
const glassPalette = [0x9af3ff, 0x5fb3d4, 0xffd27a, 0x1d3340, 0x7fc8e0, 0xbfeaf5];

function addWindows(list, it, glass) {
  const floors = Math.floor((it.h - 4) / 3.4);
  for (let f = 0; f < floors; f++) {
    const y = 3.4 + f * 3.4;
    const faces = [
      [it.w, 0, 'z', it.d / 2 + 0.05],
      [it.w, Math.PI, 'z', -(it.d / 2 + 0.05)],
      [it.d, Math.PI / 2, 'x', it.w / 2 + 0.05],
      [it.d, -Math.PI / 2, 'x', -(it.w / 2 + 0.05)],
    ];
    for (const [span, ry, axis, off] of faces) {
      const cols = Math.max(1, Math.floor((span - 1) / 2.6));
      const step = (span - 1) / cols;
      for (let c = 0; c < cols; c++) {
        const u = -(span - 1) / 2 + (c + 0.5) * step;
        list.push({
          x: axis === 'z' ? it.x + u : it.x + off,
          y,
          z: axis === 'z' ? it.z + off : it.z + u,
          ry,
          sx: step * 0.6,
          color: rng() < 0.12 ? 0xffd27a : glass,
        });
      }
    }
  }
}

for (let bi = 0; bi < NB; bi++) {
  for (let bj = 0; bj < NB; bj++) {
    const idx = bi * NB + bj;
    const cx = blockCentre(bi);
    const cz = blockCentre(bj);
    const ch = chunkOf(bi, bj);
    blockBoxes[idx] = [];
    if (rng() < CFG.PARK_CHANCE) {
      parkList.push({ x: cx, z: cz });
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          ch.trees.push({
            x: cx + (i - 1) * 11 + rnd(-1.5, 1.5) - ch.cx,
            z: cz + (j - 1) * 11 + rnd(-1.5, 1.5) - ch.cz,
          });
        }
      }
      continue;
    }
    const core = clamp(1 - Math.hypot(cx, cz) / 260, 0, 1);
    for (const lx of [-9.5, 9.5]) {
      for (const lz of [-9.5, 9.5]) {
        if (rng() < 0.08) continue;
        const w = rnd(9, 16);
        const d = rnd(9, 16);
        const x = cx + lx + rnd(-1, 1);
        const z = cz + lz + rnd(-1, 1);
        const h = 8 + Math.pow(rng(), 1.8) * 62 * (0.45 + core) + rng() * 6;
        const glass = glassPalette[(rng() * glassPalette.length) | 0];
        const b = {
          x, z, w, d, h, top: h,
          minX: x - w / 2, maxX: x + w / 2,
          minZ: z - d / 2, maxZ: z + d / 2,
        };
        blockBoxes[idx].push(b);
        if (h > 30) towers.push(b);
        const item = {
          x: x - ch.cx,
          z: z - ch.cz,
          w, d, h,
          color: palette[(rng() * palette.length) | 0],
        };
        ch.items.push(item);
        addWindows(ch.windows, item, glass);
      }
    }
  }
}

const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04 });
const windowGeo = new THREE.PlaneGeometry(1, 1);
const windowMat = new THREE.MeshStandardMaterial({
  roughness: 0.12,
  metalness: 0.5,
  emissive: 0x0a1820,
  emissiveIntensity: 0.6,
});
const treeGeo = new THREE.ConeGeometry(2.6, 7, 7);
const treeMat = new THREE.MeshStandardMaterial({ color: 0x3e8a4f, roughness: 0.85 });

function makeBodies(items, shadow) {
  const im = new THREE.InstancedMesh(bodyGeo, bodyMat, items.length);
  items.forEach((it, i) => {
    _p.set(it.x, it.h / 2, it.z);
    _s.set(it.w, it.h, it.d);
    _q.identity();
    _m.compose(_p, _q, _s);
    im.setMatrixAt(i, _m);
    im.setColorAt(i, col(it.color));
  });
  im.instanceMatrix.needsUpdate = true;
  im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  im.castShadow = shadow;
  im.receiveShadow = true;
  return im;
}

function makeWindows(list) {
  const im = new THREE.InstancedMesh(windowGeo, windowMat, list.length);
  list.forEach((w, i) => {
    _q.setFromAxisAngle(Y_AXIS, w.ry);
    _p.set(w.x, w.y, w.z);
    _s.set(w.sx, 1.5, 1);
    _m.compose(_p, _q, _s);
    im.setMatrixAt(i, _m);
    im.setColorAt(i, col(w.color));
  });
  im.instanceMatrix.needsUpdate = true;
  im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  im.castShadow = false;
  im.receiveShadow = true;
  return im;
}

function makeTrees(list, shadow) {
  const im = new THREE.InstancedMesh(treeGeo, treeMat, list.length);
  list.forEach((t, i) => {
    _p.set(t.x, 3.5, t.z);
    _q.identity();
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    im.setMatrixAt(i, _m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  im.castShadow = shadow;
  im.receiveShadow = true;
  return im;
}

// Park grass patches
if (parkList.length) {
  const grass = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(38, 38),
    new THREE.MeshStandardMaterial({ color: 0x3f7a4d, roughness: 0.95 }),
    parkList.length
  );
  _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  _s.set(1, 1, 1);
  parkList.forEach((p, i) => {
    _p.set(p.x, 0.04, p.z);
    _m.compose(_p, _q, _s);
    grass.setMatrixAt(i, _m);
  });
  grass.instanceMatrix.needsUpdate = true;
  grass.computeBoundingSphere();
  grass.receiveShadow = true;
  scene.add(grass);
}

// Chunks: each chunk is a LOD with detail, mid and empty levels
for (let ci = 0; ci < chunkN; ci++) {
  for (let cj = 0; cj < chunkN; cj++) {
    const ch = chunks[ci][cj];
    const lod = new THREE.LOD();
    lod.position.set(ch.cx, 0, ch.cz);
    const detail = new THREE.Group();
    const mid = new THREE.Group();
    const far = new THREE.Group();
    if (ch.items.length) {
      detail.add(makeBodies(ch.items, true));
      mid.add(makeBodies(ch.items, false));
    }
    if (ch.windows.length) detail.add(makeWindows(ch.windows));
    if (ch.trees.length) {
      detail.add(makeTrees(ch.trees, true));
      mid.add(makeTrees(ch.trees, false));
    }
    lod.addLevel(detail, 0);
    lod.addLevel(mid, CFG.LOD_MID);
    lod.addLevel(far, CFG.LOD_FAR);
    scene.add(lod);
  }
}

function insideBuildingAt(x, y, z, margin) {
  const bi = Math.round(x / BLK + 4.5);
  const bj = Math.round(z / BLK + 4.5);
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const ni = bi + di;
      const nj = bj + dj;
      if (ni < 0 || nj < 0 || ni >= NB || nj >= NB) continue;
      for (const b of blockBoxes[ni * NB + nj]) {
        if (
          y < b.top + margin &&
          x > b.minX - margin && x < b.maxX + margin &&
          z > b.minZ - margin && z < b.maxZ + margin
        ) return true;
      }
    }
  }
  return false;
}

// ---------- rings ----------
const ringGeo = new THREE.TorusGeometry(4.5, 0.42, 10, 28);
const ringMat = new THREE.MeshStandardMaterial({
  color: 0xf2c14e,
  emissive: 0xf2c14e,
  emissiveIntensity: 0.55,
  roughness: 0.3,
  metalness: 0.6,
});
const rings = new THREE.InstancedMesh(ringGeo, ringMat, CFG.RING_COUNT);
const ringPos = [];
for (let i = 0; i < CFG.RING_COUNT; i++) ringPos.push(new THREE.Vector3());
scene.add(rings);

// ---------- hero model ----------
const heroGroup = new THREE.Group();
heroGroup.rotation.order = 'YXZ';
heroGroup.scale.setScalar(1.3);
scene.add(heroGroup);
const suitMat = new THREE.MeshStandardMaterial({ color: 0x2aa2b8, roughness: 0.45, metalness: 0.15 });
const silverMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.3, metalness: 0.6 });
const visorMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffb347, emissiveIntensity: 0.6, roughness: 0.2 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.3, metalness: 0.7 });
function heroPart(geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  heroGroup.add(m);
  return m;
}
const torso = heroPart(new THREE.CapsuleGeometry(0.5, 1.2, 6, 14), suitMat, 0, 0, 0);
torso.rotation.x = Math.PI / 2;
heroPart(new THREE.SphereGeometry(0.48, 18, 14), silverMat, 0, 0.1, -1.15);
const visor = heroPart(new THREE.SphereGeometry(0.36, 16, 10), visorMat, 0, 0.1, -1.55);
visor.scale.set(1.25, 0.5, 0.55);
const chevL = heroPart(new THREE.BoxGeometry(0.9, 0.14, 0.14), goldMat, -0.25, 0.35, 1.0);
chevL.rotation.z = 0.5;
const chevR = heroPart(new THREE.BoxGeometry(0.9, 0.14, 0.14), goldMat, 0.25, 0.35, 1.0);
chevR.rotation.z = -0.5;
const armL = heroPart(new THREE.CapsuleGeometry(0.14, 0.9, 4, 8), suitMat, 0.75, -0.05, -0.3);
armL.rotation.set(0, 0, -1.2);
const armR = heroPart(new THREE.CapsuleGeometry(0.14, 0.9, 4, 8), suitMat, -0.75, -0.05, -0.3);
armR.rotation.set(0, 0, 1.2);
const legL = heroPart(new THREE.CapsuleGeometry(0.2, 0.9, 4, 8), suitMat, 0.22, -0.25, 0.85);
legL.rotation.x = Math.PI / 2;
const legR = heroPart(new THREE.CapsuleGeometry(0.2, 0.9, 4, 8), suitMat, -0.22, -0.25, 0.85);
legR.rotation.x = Math.PI / 2;
const boostGlow = new THREE.Mesh(
  new THREE.ConeGeometry(0.45, 2.4, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x9af3ff, transparent: true, opacity: 0.8 })
);
boostGlow.position.set(0, 0, 2.2);
boostGlow.rotation.x = Math.PI / 2;
boostGlow.visible = false;
heroGroup.add(boostGlow);

// ---------- drones ----------
const droneBodyGeo = new THREE.BoxGeometry(1.6, 0.5, 1.6);
const rotorGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.08, 10);
const droneMat = new THREE.MeshStandardMaterial({ color: 0xe4572e, emissive: 0x7a1a08, roughness: 0.4, metalness: 0.3 });
const rotorMat = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.6 });
const drones = [];
for (let i = 0; i < CFG.DRONE_COUNT; i++) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(droneBodyGeo, droneMat);
  body.castShadow = true;
  group.add(body);
  const rotors = [];
  for (const [x, z] of [[0.9, 0.9], [0.9, -0.9], [-0.9, 0.9], [-0.9, -0.9]]) {
    const r = new THREE.Mesh(rotorGeo, rotorMat);
    r.position.set(x, 0.35, z);
    group.add(r);
    rotors.push(r);
  }
  group.visible = false;
  scene.add(group);
  drones.push({ group, rotors, active: false, cx: 0, cz: 0, r: 20, alt: 50, a: 0, spd: 0.5, hp: 2, shootT: 2, respawn: 0 });
}

// ---------- rooftop flags ----------
const flagPoleGeo = new THREE.CylinderGeometry(0.14, 0.14, 5.2, 6);
const flagClothGeo = new THREE.PlaneGeometry(3.2, 1.9);
const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0x2b3a44, roughness: 0.5, metalness: 0.6 });
const flagClothMat = new THREE.MeshStandardMaterial({
  color: 0xffb347,
  emissive: 0x6b3a00,
  emissiveIntensity: 0.4,
  roughness: 0.6,
  side: THREE.DoubleSide,
});
const flags = [];
for (let i = 0; i < CFG.FLAG_COUNT; i++) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  group.add(pole);
  const pivot = new THREE.Group();
  pivot.position.y = 4.6;
  group.add(pivot);
  const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
  cloth.position.x = 1.6;
  cloth.castShadow = true;
  pivot.add(cloth);
  group.visible = false;
  scene.add(group);
  flags.push({ group, pivot, active: false, b: null, rx: 0, ry: 0, rz: 0, respawn: 0, phase: i });
}

// ---------- shots and particles (pooled) ----------
const shotGeo = new THREE.SphereGeometry(0.35, 8, 6);
const playerShotMat = new THREE.MeshBasicMaterial({ color: 0x9af3ff });
const enemyShotMat = new THREE.MeshBasicMaterial({ color: 0xff6b4a });
function makeShotPool(count, mat) {
  const pool = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(shotGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    pool.push({ mesh, active: false, life: 0, vel: new THREE.Vector3() });
  }
  return pool;
}
const playerShots = makeShotPool(CFG.PLAYER_SHOTS, playerShotMat);
const enemyShots = makeShotPool(CFG.ENEMY_SHOTS, enemyShotMat);

const partGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
const particles = [];
for (let i = 0; i < CFG.PARTICLES; i++) {
  const mesh = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 }));
  mesh.visible = false;
  scene.add(mesh);
  particles.push({ mesh, active: false, life: 0, max: 1, vel: new THREE.Vector3() });
}

function spawnShot(pool, pos, vel, life) {
  for (const s of pool) {
    if (s.active) continue;
    s.active = true;
    s.life = life;
    s.mesh.position.copy(pos);
    s.vel.copy(vel);
    s.mesh.visible = true;
    return;
  }
}
function deactivateShot(s) {
  s.active = false;
  s.mesh.visible = false;
}
function burst(pos, hex, n) {
  let k = 0;
  for (const p of particles) {
    if (p.active) continue;
    p.active = true;
    p.life = p.max = rnd(0.4, 0.9);
    p.mesh.position.copy(pos);
    p.vel.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(10, 30));
    p.mesh.material.color.setHex(hex);
    p.mesh.material.opacity = 1;
    p.mesh.visible = true;
    if (++k >= n) break;
  }
}
function updateParticles(dt) {
  for (const p of particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    p.vel.multiplyScalar(Math.exp(-2 * dt));
    p.vel.y -= 9 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const k = p.life / p.max;
    p.mesh.material.opacity = k;
    p.mesh.scale.setScalar(0.5 + k * 0.5);
  }
}

// ---------- state ----------
const hero = {
  pos: new THREE.Vector3(...CFG.START),
  yaw: 0,
  pitch: 0,
  roll: 0,
  speed: 30,
  hp: 100,
  energy: 100,
  score: 0,
  time: CFG.TIME_LIMIT,
  boosting: false,
  hitCool: 0,
  shake: 0,
  flash: 0,
};
const fwd = new THREE.Vector3(0, 0, -1);
function computeForward() {
  const cp = Math.cos(hero.pitch);
  fwd.set(-Math.sin(hero.yaw) * cp, Math.sin(hero.pitch), -Math.cos(hero.yaw) * cp);
}

let state = 'menu'; // menu | playing | paused | over | won
let pendingEnd = null;
let simT = 0;
let fireTimer = 0;
let toastTimer = 0;
let toastHide = null;
let frameAvg = 16;
let adaptT = 0;
let snapCamera = true;
const camBase = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const lookAtP = new THREE.Vector3();
const shakeV = new THREE.Vector3();

const keys = Object.create(null);
const touch = { rise: false, boost: false, fire: false };
const mouse = { fire: false };
const joy = { id: -1, cx: 0, cy: 0, x: 0, y: 0 };
const look = { id: -1, sx: 0, sy: 0, x: 0, y: 0 };

function loadBest() {
  try {
    return Number(localStorage.getItem(CFG.BEST_KEY)) || 0;
  } catch (e) {
    return 0;
  }
}
function saveBest(v) {
  try {
    localStorage.setItem(CFG.BEST_KEY, String(v));
  } catch (e) {
    // storage may be blocked, the game still works
  }
}
let best = loadBest();

function fmtTime(t) {
  const s = Math.ceil(Math.max(0, t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastHide);
  toastHide = setTimeout(() => ui.toast.classList.remove('show'), 1400);
}

function addScore(n) {
  hero.score += n;
  if (hero.score >= CFG.WIN_SCORE) pendingEnd = 'won';
}

function hurt(amount, flashStrength) {
  hero.hp = clamp(hero.hp - amount, 0, 100);
  hero.flash = flashStrength || 0.35;
  hero.shake = Math.max(hero.shake, 0.8);
}

function showScreen(el) {
  for (const s of [ui.startScreen, ui.pauseScreen, ui.overScreen, ui.winScreen]) {
    s.classList.remove('show');
  }
  if (el) el.classList.add('show');
}

// Find a free spot in the air around the hero, outside buildings
function freeSpot(out, minD, maxD, yMin, yMax) {
  for (let t = 0; t < 40; t++) {
    const a = rng() * Math.PI * 2;
    const d = rnd(minD, maxD);
    const x = hero.pos.x + Math.cos(a) * d;
    const z = hero.pos.z + Math.sin(a) * d;
    const y = rnd(yMin, yMax);
    if (!insideBuildingAt(x, y, z, 4)) {
      out.set(x, y, z);
      return;
    }
  }
  out.set(hero.pos.x + 60, 30, hero.pos.z + 60);
}

function placeRing(i) {
  freeSpot(ringPos[i], 50, 190, 8, 70);
  _q.setFromEuler(_e.set(rnd(-0.25, 0.25), rnd(0, Math.PI), 0));
  _s.set(1, 1, 1);
  _m.compose(ringPos[i], _q, _s);
  rings.setMatrixAt(i, _m);
  rings.instanceMatrix.needsUpdate = true;
  rings.computeBoundingSphere();
}

function pickTower(minD, maxD) {
  let pick = null;
  for (let tries = 0; tries < 60 && !pick; tries++) {
    const t = towers[(rng() * towers.length) | 0];
    const d = Math.hypot(t.x - hero.pos.x, t.z - hero.pos.z);
    if (d < minD || d > maxD) continue;
    if (flags.some((f) => f.active && f.b === t)) continue;
    pick = t;
  }
  return pick || towers[(rng() * towers.length) | 0];
}

function activateFlag(f) {
  const t = pickTower(40, 320);
  f.b = t;
  f.rx = t.x;
  f.ry = t.top + 5.2;
  f.rz = t.z;
  f.group.position.set(t.x, t.top, t.z);
  f.group.visible = true;
  f.active = true;
  f.phase = rng() * 6;
}

function activateDrone(d) {
  const a = rng() * Math.PI * 2;
  const dist = rnd(140, 240);
  d.cx = hero.pos.x + Math.cos(a) * dist;
  d.cz = hero.pos.z + Math.sin(a) * dist;
  d.r = rnd(18, 34);
  d.alt = rnd(42, 68);
  d.a = rng() * Math.PI * 2;
  d.spd = rnd(0.35, 0.6) * (rng() < 0.5 ? -1 : 1);
  d.hp = 2;
  d.shootT = rnd(1.2, 2.6);
  d.active = true;
  d.group.visible = true;
}

function killDrone(d) {
  d.active = false;
  d.group.visible = false;
  d.respawn = CFG.DRONE_RESPAWN;
  burst(d.group.position, 0xff6b4a, 28);
  addScore(CFG.DRONE_POINTS);
  toast('Drone down +' + CFG.DRONE_POINTS);
}

function resetWorld() {
  hero.pos.set(...CFG.START);
  hero.yaw = 0;
  hero.pitch = 0;
  hero.roll = 0;
  hero.speed = 30;
  hero.hp = 100;
  hero.energy = 100;
  hero.score = 0;
  hero.time = CFG.TIME_LIMIT;
  hero.boosting = false;
  hero.hitCool = 0;
  hero.shake = 0;
  hero.flash = 0;
  fireTimer = 0;
  pendingEnd = null;
  for (const s of playerShots) deactivateShot(s);
  for (const s of enemyShots) deactivateShot(s);
  for (const p of particles) {
    p.active = false;
    p.mesh.visible = false;
  }
  for (const f of flags) {
    f.b = null;
    activateFlag(f);
  }
  for (const d of drones) activateDrone(d);
  for (let i = 0; i < CFG.RING_COUNT; i++) placeRing(i);
  snapCamera = true;
  ui.hitFlash.style.opacity = '0';
}

function startGame() {
  resetWorld();
  state = 'playing';
  body.classList.add('playing');
  showScreen(null);
  toast('Fly through the gold rings');
}

function restartGame() {
  startGame();
}

function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  for (const k of Object.keys(keys)) keys[k] = false;
  touch.rise = touch.boost = touch.fire = false;
  mouse.fire = false;
  body.classList.remove('boosting');
  showScreen(ui.pauseScreen);
}

function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  showScreen(null);
}

function togglePause() {
  if (state === 'playing') pauseGame();
  else if (state === 'paused') resumeGame();
}

function endGame(won, reason) {
  state = won ? 'won' : 'over';
  body.classList.remove('boosting');
  if (hero.score > best) {
    best = hero.score;
    saveBest(best);
  }
  ui.overText.textContent = reason || '';
  ui.overScore.textContent = String(hero.score);
  ui.overBest.textContent = String(best);
  ui.winScore.textContent = String(hero.score);
  ui.winBest.textContent = String(best);
  showScreen(won ? ui.winScreen : ui.overScreen);
}

// ---------- input ----------
function readInput() {
  const k = keys;
  let accel = k.KeyW || k.ArrowUp ? 1 : 0;
  let pull = k.KeyS || k.ArrowDown ? 1 : 0;
  let steer = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
  accel = Math.max(accel, clamp(joy.y, 0, 1));
  pull = Math.max(pull, clamp(-joy.y, 0, 1));
  steer = clamp(steer - joy.x - look.x, -1, 1);
  return {
    accel,
    pull,
    steer,
    lookY: clamp(look.y, -1, 1),
    rise: !!(k.Space || touch.rise),
    boost: !!(k.ShiftLeft || k.ShiftRight || touch.boost),
    fire: !!(k.KeyF || mouse.fire || touch.fire),
  };
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    togglePause();
    return;
  }
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  pauseGame();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});

canvas.addEventListener('pointerdown', () => {
  if (!isTouch && state === 'playing') mouse.fire = true;
});
window.addEventListener('pointerup', () => {
  mouse.fire = false;
});

function bindHoldButton(btn, key) {
  const down = (e) => {
    e.preventDefault();
    touch[key] = true;
    btn.classList.add('held');
    try {
      btn.setPointerCapture(e.pointerId);
    } catch (err) {
      // capture is optional
    }
  };
  const up = (e) => {
    if (e) e.preventDefault();
    touch[key] = false;
    btn.classList.remove('held');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
}
bindHoldButton(ui.btnRise, 'rise');
bindHoldButton(ui.btnBoost, 'boost');
bindHoldButton(ui.btnFire, 'fire');

function setJoy(e) {
  const dx = e.clientX - joy.cx;
  const dy = e.clientY - joy.cy;
  const len = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, CFG.JOY_R / len);
  const kx = dx * k;
  const ky = dy * k;
  joy.x = kx / CFG.JOY_R;
  joy.y = -ky / CFG.JOY_R;
  ui.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
}
ui.joyZone.addEventListener('pointerdown', (e) => {
  joy.id = e.pointerId;
  ui.joyZone.setPointerCapture(e.pointerId);
  const r = ui.joyZone.getBoundingClientRect();
  joy.cx = r.left + r.width / 2;
  joy.cy = r.top + r.height / 2;
  setJoy(e);
});
ui.joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId === joy.id) setJoy(e);
});
const joyEnd = (e) => {
  if (e.pointerId !== joy.id) return;
  joy.id = -1;
  joy.x = 0;
  joy.y = 0;
  ui.joyKnob.style.transform = '';
};
ui.joyZone.addEventListener('pointerup', joyEnd);
ui.joyZone.addEventListener('pointercancel', joyEnd);

ui.lookZone.addEventListener('pointerdown', (e) => {
  look.id = e.pointerId;
  look.sx = e.clientX;
  look.sy = e.clientY;
  look.x = 0;
  look.y = 0;
  try {
    ui.lookZone.setPointerCapture(e.pointerId);
  } catch (err) {
    // capture is optional
  }
});
ui.lookZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== look.id) return;
  look.x = clamp((e.clientX - look.sx) / CFG.LOOK_R, -1, 1);
  look.y = clamp((e.clientY - look.sy) / CFG.LOOK_R, -1, 1);
});
const lookEnd = (e) => {
  if (e.pointerId !== look.id) return;
  look.id = -1;
  look.x = 0;
  look.y = 0;
};
ui.lookZone.addEventListener('pointerup', lookEnd);
ui.lookZone.addEventListener('pointercancel', lookEnd);

ui.btnPlay.addEventListener('click', startGame);
ui.btnPause.addEventListener('click', pauseGame);
ui.btnResume.addEventListener('click', resumeGame);
ui.btnRestartPause.addEventListener('click', restartGame);
ui.btnRestartOver.addEventListener('click', restartGame);
ui.btnRestartWin.addEventListener('click', restartGame);

ui.controlsHint.textContent = isTouch
  ? 'The left circle flies. Drag the right side to steer and tilt. Boost, Rise and Fire are on the right.'
  : 'WASD or arrow keys fly. Shift boosts, Space rises, F or click fires, P pauses.';

// ---------- simulation ----------
function resolveHero() {
  const bi = Math.round(hero.pos.x / BLK + 4.5);
  const bj = Math.round(hero.pos.z / BLK + 4.5);
  let hitNx = 0;
  let hitNz = 0;
  let hit = false;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const ni = bi + di;
      const nj = bj + dj;
      if (ni < 0 || nj < 0 || ni >= NB || nj >= NB) continue;
      for (const b of blockBoxes[ni * NB + nj]) {
        if (hero.pos.y - CFG.HERO_R >= b.top) continue;
        const minX = b.minX - CFG.HERO_R;
        const maxX = b.maxX + CFG.HERO_R;
        const minZ = b.minZ - CFG.HERO_R;
        const maxZ = b.maxZ + CFG.HERO_R;
        if (hero.pos.x < minX || hero.pos.x > maxX || hero.pos.z < minZ || hero.pos.z > maxZ) continue;
        const pxMin = hero.pos.x - minX;
        const pxMax = maxX - hero.pos.x;
        const pzMin = hero.pos.z - minZ;
        const pzMax = maxZ - hero.pos.z;
        const m = Math.min(pxMin, pxMax, pzMin, pzMax);
        if (m === pxMin) {
          hero.pos.x = minX;
          hitNx = -1;
          hitNz = 0;
        } else if (m === pxMax) {
          hero.pos.x = maxX;
          hitNx = 1;
          hitNz = 0;
        } else if (m === pzMin) {
          hero.pos.z = minZ;
          hitNx = 0;
          hitNz = -1;
        } else {
          hero.pos.z = maxZ;
          hitNx = 0;
          hitNz = 1;
        }
        hit = true;
      }
    }
  }
  return hit ? { nx: hitNx, nz: hitNz } : null;
}

function updateHero(dt, inp) {
  const h = hero;
  h.roll = lerp(h.roll, inp.steer * 0.7, damp(4, dt));
  h.yaw += inp.steer * 1.7 * dt * (0.55 + 0.45 * Math.min(1, h.speed / 40));
  const pitchGoal = clamp(0.55 * inp.pull + 0.35 * inp.lookY - 0.1 * inp.accel, -0.45, 0.6);
  h.pitch = lerp(h.pitch, pitchGoal, damp(3, dt));

  const hovering = inp.rise && inp.accel < 0.1;
  h.boosting = inp.boost && h.energy > 0;
  let target = hovering ? 5 : 40 + 22 * inp.accel;
  target *= 1 - 0.35 * Math.max(0, Math.sin(h.pitch));
  if (h.boosting) target *= 1.75;
  h.speed = lerp(h.speed, target, damp(1.8, dt));

  computeForward();
  h.pos.addScaledVector(fwd, h.speed * dt);
  if (inp.rise) h.pos.y += (hovering ? 16 : 11) * dt;
  h.pos.x = clamp(h.pos.x, -1500, 1500);
  h.pos.z = clamp(h.pos.z, -1500, 1500);
  h.pos.y = clamp(h.pos.y, 2.5, 260);

  h.energy = clamp(h.energy + dt * (h.boosting ? -30 : inp.rise ? -4 : 9), 0, 100);

  const hit = resolveHero();
  if (hit) {
    const closing = -(fwd.x * hit.nx + fwd.z * hit.nz) * h.speed;
    if (closing > 0) h.speed = Math.max(5, h.speed * 0.4);
    if (closing > 18 && h.hitCool <= 0) {
      hurt(clamp((closing - 18) * 0.5 + 6, 6, 30), 0.5);
      h.hitCool = 0.8;
    }
  }
  h.hitCool -= dt;
  body.classList.toggle('boosting', h.boosting);
}

function fireLogic(dt, inp) {
  fireTimer -= dt;
  if (!inp.fire || fireTimer > 0 || hero.energy < CFG.FIRE_COST) return;
  fireTimer = CFG.FIRE_INTERVAL;
  hero.energy -= CFG.FIRE_COST;
  const dir = _v.copy(fwd);
  let bestDot = 0.97;
  let aim = null;
  for (const d of drones) {
    if (!d.active) continue;
    const dx = d.group.position.x - hero.pos.x;
    const dy = d.group.position.y - hero.pos.y;
    const dz = d.group.position.z - hero.pos.z;
    const len = Math.hypot(dx, dy, dz);
    if (len > 150 || len < 1) continue;
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
    if (dot > bestDot) {
      bestDot = dot;
      aim = { x: dx / len, y: dy / len, z: dz / len };
    }
  }
  if (aim) {
    dir.lerp(_p.set(aim.x, aim.y, aim.z), 0.35).normalize();
  }
  _s.copy(dir).multiplyScalar(CFG.PLAYER_SPEED);
  _p.copy(hero.pos).addScaledVector(fwd, 3);
  spawnShot(playerShots, _p, _s, CFG.PLAYER_LIFE);
}

function updateShots(dt) {
  for (const s of playerShots) {
    if (!s.active) continue;
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    const pos = s.mesh.position;
    if (s.life <= 0) {
      deactivateShot(s);
      continue;
    }
    if (insideBuildingAt(pos.x, pos.y, pos.z, 0)) {
      burst(pos, 0xcfd8dc, 6);
      deactivateShot(s);
      continue;
    }
    for (const d of drones) {
      if (d.active && pos.distanceTo(d.group.position) < 3.2) {
        deactivateShot(s);
        burst(pos, 0xffd27a, 8);
        d.hp -= 1;
        if (d.hp <= 0) killDrone(d);
        break;
      }
    }
  }
  for (const s of enemyShots) {
    if (!s.active) continue;
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    const pos = s.mesh.position;
    if (s.life <= 0 || insideBuildingAt(pos.x, pos.y, pos.z, 0)) {
      deactivateShot(s);
      continue;
    }
    if (pos.distanceTo(hero.pos) < CFG.ENEMY_HIT_R) {
      deactivateShot(s);
      burst(hero.pos, 0xff6b4a, 10);
      hurt(CFG.ENEMY_DAMAGE, 0.5);
    }
  }
}

function updateRings() {
  for (let i = 0; i < CFG.RING_COUNT; i++) {
    if (ringPos[i].distanceTo(hero.pos) < CFG.RING_RADIUS) {
      addScore(CFG.RING_POINTS);
      burst(ringPos[i], 0xf2c14e, 14);
      toast('Ring +' + CFG.RING_POINTS);
      placeRing(i);
    }
  }
}

function updateFlags(dt) {
  for (const f of flags) {
    if (!f.active) {
      f.respawn -= dt;
      if (f.respawn <= 0) activateFlag(f);
      continue;
    }
    f.pivot.rotation.y = Math.sin(simT * 2.5 + f.phase) * 0.5;
    const dx = hero.pos.x - f.rx;
    const dy = hero.pos.y - f.ry;
    const dz = hero.pos.z - f.rz;
    if (dx * dx + dy * dy + dz * dz < CFG.FLAG_RADIUS * CFG.FLAG_RADIUS) {
      f.active = false;
      f.group.visible = false;
      f.respawn = CFG.FLAG_RESPAWN;
      burst(new THREE.Vector3(f.rx, f.ry, f.rz), 0xffd27a, 24);
      addScore(CFG.FLAG_POINTS);
      toast('Rooftop flag rescued +' + CFG.FLAG_POINTS);
    }
  }
}

function updateDrones(dt) {
  for (const d of drones) {
    if (!d.active) {
      d.respawn -= dt;
      if (d.respawn <= 0) activateDrone(d);
      continue;
    }
    d.a += d.spd * dt;
    const g = d.group;
    g.position.set(
      d.cx + Math.cos(d.a) * d.r,
      d.alt + Math.sin(d.a * 2) * 2,
      d.cz + Math.sin(d.a) * d.r
    );
    const vx = -Math.sin(d.a) * d.spd;
    const vz = Math.cos(d.a) * d.spd;
    g.rotation.y = Math.atan2(-vx, -vz);
    for (const r of d.rotors) r.rotation.y += dt * 30;

    d.shootT -= dt;
    const dist = g.position.distanceTo(hero.pos);
    if (dist < CFG.DRONE_SHOOT_RANGE && d.shootT <= 0) {
      d.shootT = rnd(2.2, 3.2);
      _v.subVectors(hero.pos, g.position).normalize();
      _v.x += rnd(-0.04, 0.04);
      _v.y += rnd(-0.04, 0.04);
      _v.z += rnd(-0.04, 0.04);
      _v.normalize().multiplyScalar(CFG.ENEMY_SPEED);
      spawnShot(enemyShots, g.position, _v, 3);
    }
    if (dist < 3.4) {
      killDrone(d);
      hurt(CFG.RAM_DAMAGE, 0.5);
    }
  }
}

function step(dt) {
  const inp = readInput();
  hero.time -= dt;
  updateHero(dt, inp);
  fireLogic(dt, inp);
  updateShots(dt);
  updateRings();
  updateFlags(dt);
  updateDrones(dt);
  updateParticles(dt);
  if (pendingEnd === 'won') {
    endGame(true, '');
    return;
  }
  if (hero.hp <= 0) {
    endGame(false, 'Your flyer went down over the bay.');
  } else if (hero.time <= 0) {
    hero.time = 0;
    endGame(false, 'Time ran out before Veyra Bay was saved.');
  }
}

function updateHud() {
  ui.hpFill.style.width = Math.round(hero.hp) + '%';
  ui.enFill.style.width = Math.round(hero.energy) + '%';
  ui.score.textContent = String(hero.score);
  ui.timer.textContent = fmtTime(hero.time);
  ui.best.textContent = String(Math.max(best, hero.score));
  if (hero.flash > 0) {
    hero.flash = Math.max(0, hero.flash - 0.016);
    ui.hitFlash.style.opacity = String(Math.min(0.85, hero.flash * 2.4));
  } else {
    ui.hitFlash.style.opacity = '0';
  }
}

function syncHero(dt) {
  heroGroup.position.copy(hero.pos);
  const bob = state === 'menu' ? Math.sin(simT * 1.6) * 0.3 : 0;
  heroGroup.position.y += bob;
  heroGroup.rotation.set(hero.pitch, hero.yaw, hero.roll);
  boostGlow.visible = hero.boosting;
  if (hero.boosting) {
    const pulse = 0.85 + Math.sin(simT * 40) * 0.15;
    boostGlow.scale.set(pulse, 1, pulse);
  }
}

function updateCamera(dt) {
  const menu = state === 'menu';
  if (menu) {
    const a = simT * 0.12;
    camDesired.set(hero.pos.x + Math.sin(a) * 34, hero.pos.y + 14, hero.pos.z + Math.cos(a) * 34);
    lookAtP.set(hero.pos.x, hero.pos.y + 4, hero.pos.z);
  } else {
    camDesired.set(
      hero.pos.x + Math.sin(hero.yaw) * 13,
      hero.pos.y + 4 + Math.max(0, -hero.pitch) * 3,
      hero.pos.z + Math.cos(hero.yaw) * 13
    );
    computeForward();
    lookAtP.copy(hero.pos).addScaledVector(fwd, 12);
  }
  if (snapCamera) {
    camBase.copy(camDesired);
    snapCamera = false;
  } else {
    camBase.lerp(camDesired, damp(7, dt));
  }
  hero.shake *= Math.exp(-dt * 6);
  shakeV.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(hero.shake * 0.8);
  camera.position.copy(camBase).add(shakeV);
  camera.lookAt(lookAtP);

  const targetFov = BASE_FOV + (hero.boosting ? 14 : 0) + Math.min(6, hero.speed / 12);
  const nextFov = lerp(camera.fov, targetFov, damp(4, dt));
  if (Math.abs(nextFov - camera.fov) > 0.001) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }

  sky.position.copy(camera.position);
  sun.target.position.set(hero.pos.x, 0, hero.pos.z);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 200);
}

function adapt(dt) {
  frameAvg = frameAvg * 0.9 + dt * 1000 * 0.1;
  adaptT += dt;
  if (adaptT < 1.5) return;
  adaptT = 0;
  let s = renderScale;
  if (frameAvg > 26) s = Math.max(0.6, s - 0.1);
  else if (frameAvg < 17) s = Math.min(1, s + 0.05);
  if (s !== renderScale) {
    renderScale = s;
    applySize();
  }
}

// ---------- start the world, then run the loop ----------
resetWorld();
state = 'menu';
showScreen(ui.startScreen);

window.addEventListener('load', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
});

let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  simT += dt;
  if (state === 'playing') {
    adapt(dt);
    step(dt);
  }
  syncHero(dt);
  updateCamera(dt);
  if (state === 'playing') updateHud();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
