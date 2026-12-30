// 달빛 호수: 낚시터 장면과 낚시 진행 (던지기 → 입질 → 챔질 → 끌어올리기 미니게임 → 결과)
import * as THREE from 'three';
import { FISH, RODS, rollFish, rollSize } from './fish.js';
import { RARITY } from './blocks.js';

const $ = id => document.getElementById(id);
const EYE = { x: 0, y: 2.95, z: -6.2 };      // 선창 끝에 선 눈 위치
const WATER_Y = 0;
const BITE_WINDOW = 0.95;                     // 입질 뒤 챔질할 수 있는 시간(초)

// ---------- 물고기 그림 (캔버스) ----------
export function drawFish(c, kind, W, H) {
  const f = FISH[kind];
  c.clearRect(0, 0, W, H);
  c.save();
  const cx = W * 0.47, cy = H * 0.5, rx = W * 0.34, ry = H * (kind === 'moon' ? 0.16 : kind === 'sturgeon' ? 0.2 : 0.27);
  if (f.shine) { c.shadowColor = f.fin; c.shadowBlur = W * 0.08; }
  // 꼬리
  c.fillStyle = f.fin;
  c.beginPath();
  c.moveTo(cx + rx * 0.85, cy);
  c.quadraticCurveTo(cx + rx * 1.25, cy - ry * 1.4, cx + rx * 1.42, cy - ry * 1.3);
  c.quadraticCurveTo(cx + rx * 1.22, cy, cx + rx * 1.42, cy + ry * 1.3);
  c.quadraticCurveTo(cx + rx * 1.25, cy + ry * 1.4, cx + rx * 0.85, cy);
  c.fill();
  // 지느러미
  c.beginPath();
  c.moveTo(cx - rx * 0.2, cy - ry * 0.9);
  c.quadraticCurveTo(cx + rx * 0.1, cy - ry * 1.8, cx + rx * 0.45, cy - ry * 0.85);
  c.fill();
  c.beginPath();
  c.moveTo(cx, cy + ry * 0.85);
  c.quadraticCurveTo(cx + rx * 0.15, cy + ry * 1.45, cx + rx * 0.35, cy + ry * 0.8);
  c.fill();
  // 몸통
  c.shadowBlur = 0;
  const g = c.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, shade(f.color, 0.65));
  g.addColorStop(0.45, f.color);
  g.addColorStop(1, shade(f.color, 1.45));
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.clip();
  if (f.stripe) { c.fillStyle = f.stripe; c.globalAlpha = 0.55; c.fillRect(cx - rx, cy - ry * 0.12, rx * 2, ry * 0.3); c.globalAlpha = 1; }
  if (f.spots) { c.fillStyle = f.spots; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(cx - rx * 0.6 + (i % 5) * rx * 0.3, cy - ry * 0.3 + Math.floor(i / 5) * ry * 0.5, ry * 0.12, 0, 7); c.fill(); } }
  // 비늘 무늬
  c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = Math.max(1, W * 0.006);
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(cx - rx * 0.3 + i * rx * 0.22, cy, ry * 0.9, -0.9, 0.9); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.beginPath(); c.ellipse(cx - rx * 0.15, cy - ry * 0.45, rx * 0.55, ry * 0.18, -0.05, 0, 7); c.fill();
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = Math.max(1, W * 0.008);
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.stroke();
  // 아가미, 눈
  c.beginPath(); c.arc(cx - rx * 0.45, cy, ry * 0.75, -0.9, 0.9); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(cx - rx * 0.68, cy - ry * 0.22, ry * 0.2, 0, 7); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(cx - rx * 0.71, cy - ry * 0.22, ry * 0.11, 0, 7); c.fill();
  if (kind === 'catfish' || kind === 'lord') {
    c.strokeStyle = shade(f.color, 0.6); c.lineWidth = Math.max(1, W * 0.01);
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx - rx * 0.92, cy + ry * 0.1); c.quadraticCurveTo(cx - rx * 1.2, cy + s * ry * 0.6, cx - rx * 1.1, cy + s * ry * 1.1); c.stroke(); }
  }
  if (kind === 'lord') { // 왕관 같은 등지느러미 빛
    c.shadowColor = '#ff4f7a'; c.shadowBlur = W * 0.06;
    c.fillStyle = '#ffd0dc';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(cx - rx * 0.4 + i * rx * 0.25, cy - ry * 0.95, ry * 0.08, 0, 7); c.fill(); }
  }
  c.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k), g = Math.min(255, ((n >> 8) & 255) * k), b = Math.min(255, (n & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ---------- 장면 ----------
function makeWater() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sunDir: { value: new THREE.Vector3(0, 0.12, -1).normalize() },
      deep: { value: new THREE.Color('#0f2a3a') },
      horizon: { value: new THREE.Color('#ffb27a') },
      zenith: { value: new THREE.Color('#4a5a8a') },
      sunCol: { value: new THREE.Color('#ffd9a0') },
      camPos: { value: new THREE.Vector3() },
      ripple: { value: new THREE.Vector4(0, 0, -100, 0) }, // x, z, 시작 시간, 세기
    },
    vertexShader: /* glsl */`
      varying vec3 wp;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float time; uniform vec3 sunDir, deep, horizon, zenith, sunCol, camPos; uniform vec4 ripple;
      varying vec3 wp;
      vec2 wave(vec2 p, vec2 d, float f, float s, float a) { float ph = dot(d, p) * f + time * s; return d * cos(ph) * a * f; }
      void main() {
        vec2 p = wp.xz;
        vec2 g = wave(p, normalize(vec2(1.0, 0.3)), 0.35, 1.1, 0.08) + wave(p, normalize(vec2(-0.4, 1.0)), 0.6, 1.7, 0.04)
               + wave(p, normalize(vec2(0.7, -0.8)), 1.4, 2.6, 0.015) + wave(p, normalize(vec2(-1.0, -0.2)), 2.9, 3.9, 0.007);
        // 찌 주변 물결
        float rd = distance(p, ripple.xy); float rt = time - ripple.z;
        if (rt > 0.0 && rt < 3.0) { float k = sin(rd * 9.0 - rt * 9.0) * exp(-rd * 0.9) * exp(-rt * 1.3) * ripple.w; g += normalize(p - ripple.xy + 1e-4) * k; }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(camPos - wp);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(horizon, zenith, clamp(r.y * 2.2, 0.0, 1.0));
        float sd = max(dot(r, sunDir), 0.0);
        vec3 col = mix(deep, sky, 0.18 + 0.82 * fres);
        col += sunCol * (pow(sd, 600.0) * 14.0 + pow(sd, 60.0) * 0.6);
        float dist = length(wp.xz - camPos.xz);
        col = mix(col, horizon * 0.95, smoothstep(120.0, 420.0, dist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = WATER_Y;
  return m;
}

function makeSkyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sunDir: { value: new THREE.Vector3(0, 0.12, -1).normalize() } },
    vertexShader: `varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir; varying vec3 d;
      void main() {
        float h = d.y;
        vec3 zen = vec3(0.16, 0.2, 0.42), mid = vec3(0.85, 0.45, 0.45), hor = vec3(1.0, 0.68, 0.42);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.18, h));
        col = mix(col, zen, smoothstep(0.15, 0.7, h));
        col = mix(col, vec3(0.32, 0.2, 0.25), smoothstep(0.0, -0.2, h));
        float s = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.75, 0.45) * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.45 + pow(s, 3.0) * 0.12);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), mat);
}

// 호수를 둘러싼 언덕과 산 (낮은 폴리곤 링)
function ring(radius, height, rough, color, seg = 96, yOff = 0) {
  const pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const h = height * (0.55 + 0.45 * Math.sin(a * 3.1 + 1) * Math.sin(a * 1.7 + 2) + rough * Math.sin(a * 13.0) * Math.sin(a * 7.0));
    const x = Math.cos(a), z = Math.sin(a);
    pos.push(x * radius, yOff - 4, z * radius, x * (radius + 60), yOff + Math.max(2, h), z * (radius + 60));
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.DoubleSide }));
}

function plankTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#7a5434'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = `hsl(28, 35%, ${30 + Math.random() * 10}%)`;
    c.fillRect(i * 32 + 1, 0, 30, 256);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(i * 32, 0, 2, 256);
    for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,180'},0.08)`; c.fillRect(i * 32 + Math.random() * 30, 0, 1, 256); }
    c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(i * 32 + 6, 20, 2, 0, 7); c.arc(i * 32 + 26, 236, 2, 0, 7); c.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function softDot() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#f0a878', 140, 700);
  scene.add(new THREE.HemisphereLight('#ffd2b0', '#3a3048', 1.25));
  const sun = new THREE.DirectionalLight('#ffc48a', 2.2);
  sun.position.set(0, 30, -200);
  scene.add(sun);
  scene.add(makeSkyDome());
  const water = makeWater();
  scene.add(water);
  // 주변 언덕 3겹
  scene.add(ring(150, 18, 0.25, '#3c4a2c', 120));
  scene.add(ring(260, 55, 0.35, '#4a3c52', 96));
  scene.add(ring(420, 120, 0.4, '#6a4a5e', 72));
  // 뒤쪽 물가 (선창이 이어지는 땅)
  const shore = new THREE.Mesh(new THREE.BoxGeometry(160, 3, 80), new THREE.MeshLambertMaterial({ color: '#4a6a32' }));
  shore.position.set(0, 0.2, 48);
  scene.add(shore);
  // 물가 나무
  const trunkM = new THREE.MeshLambertMaterial({ color: '#4a3020' });
  const leafM = new THREE.MeshLambertMaterial({ color: '#2e4a26', flatShading: true });
  const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 3, 6), leafG = new THREE.ConeGeometry(2.2, 6, 7);
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 90; i++) {
    let x, z;
    if (i < 30) { x = (rnd() - 0.5) * 140; z = 14 + rnd() * 40; if (Math.abs(x) < 7) x += 14 * Math.sign(x || 1); }
    else { const a = rnd() * Math.PI * 2, r = 150 + rnd() * 30; x = Math.cos(a) * r; z = Math.sin(a) * r; }
    const s = 0.8 + rnd() * 0.9;
    const t = new THREE.Mesh(trunkG, trunkM); t.position.set(x, 1.5 * s + 1.5, z); t.scale.setScalar(s);
    const l = new THREE.Mesh(leafG, leafM); l.position.set(x, 6 * s + 1.5, z); l.scale.setScalar(s);
    scene.add(t, l);
  }
  // 선창
  const plank = new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.85 });
  plank.map.repeat.set(1, 4);
  const post = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.9 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 24), plank);
  deck.position.set(0, 1.15, 4);
  scene.add(deck);
  for (let z = -7.5; z <= 15; z += 3) for (const x of [-1.6, 1.6]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8), post);
    p.position.set(x, -0.4, z);
    scene.add(p);
  }
  // 난간 기둥과 랜턴
  const lanterns = [];
  const glowTex = softDot();
  for (const [x, z] of [[-1.55, -7.6], [1.55, -7.6], [-1.55, 2], [1.55, 2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 8), post);
    pole.position.set(x, 2.1, z);
    scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), new THREE.MeshStandardMaterial({ color: '#2a2018', emissive: '#ffae50', emissiveIntensity: 2.2 }));
    lamp.position.set(x, 3.15, z);
    scene.add(lamp);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2, 1.3, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.copy(lamp.position); glow.scale.setScalar(1.6);
    scene.add(glow);
    lanterns.push(glow);
  }
  const lampLight = new THREE.PointLight('#ffae50', 6, 12, 1.6);
  lampLight.position.set(0, 3.2, -7.4);
  scene.add(lampLight);
  // 어시장 오두막 (물가)
  const hut = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 });
  const roofM = new THREE.MeshStandardMaterial({ color: '#2f5d6a', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 4.5), wall); body.position.y = 1.6 + 1.7; hut.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.2, 4), roofM); roof.position.y = 5.3 + 1.7; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.8); hut.add(roof);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), new THREE.MeshStandardMaterial({ color: '#ffcf80', emissive: '#ffae50', emissiveIntensity: 1.6 }));
  win.position.set(0, 3.6, -2.27); win.rotation.y = Math.PI; hut.add(win);
  hut.position.set(-7, 0, 20); hut.rotation.y = 0.5;
  scene.add(hut);
  // 반딧불
  const N = 70;
  const fpos = new Float32Array(N * 3), fseed = new Float32Array(N);
  for (let i = 0; i < N; i++) { fpos[i * 3] = (rnd() - 0.5) * 50; fpos[i * 3 + 1] = 1 + rnd() * 4; fpos[i * 3 + 2] = -rnd() * 40 + 10; fseed[i] = rnd() * 10; }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  const flies = new THREE.Points(fg, new THREE.PointsMaterial({ map: glowTex, size: 0.35, color: new THREE.Color(1.6, 1.5, 0.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flies.userData = { base: fpos.slice(), seed: fseed };
  scene.add(flies);
  return { scene, water, lanterns, flies, glowTex };
}

// ---------- 낚시 진행 ----------
export class Fishing {
  constructor(camera, vm, sound, ui) {
    this.camera = camera; this.vm = vm; this.sound = sound; this.ui = ui;
    const b = buildScene();
    Object.assign(this, b);
    // 찌
    this.bobber = new THREE.Group();
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ff3a2a', emissive: '#ff2a10', emissiveIntensity: 0.6 }));
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4f4f4' }));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), new THREE.MeshStandardMaterial({ color: '#ffe040', emissive: '#ffc000', emissiveIntensity: 0.8 }));
    stick.position.y = 0.13;
    this.bobber.add(red, white, stick);
    this.bobber.visible = false;
    this.scene.add(this.bobber);
    // 낚싯줄
    this.lineN = 28;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.lineN * 3), 3));
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#f0f0f0', transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.scene.add(this.line);
    // 물보라
    const SP = 80;
    this.splashPos = new Float32Array(SP * 3);
    this.splashVel = new Float32Array(SP * 3);
    this.splashLife = new Float32Array(SP);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    this.splash = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.glowTex, size: 0.18, color: new THREE.Color(1.6, 1.7, 1.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.splash.frustumCulled = false;
    this.scene.add(this.splash);
    // 멀리서 뛰어오르는 물고기 (분위기)
    this.jumper = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#c0c8d0', metalness: 0.6, roughness: 0.3 }));
    this.jumper.visible = false;
    this.scene.add(this.jumper);
    this.jumpT = 4;

    this.yaw = 0; this.pitch = -0.12;
    this.time = 0;
    this.phase = 'idle';
    this.t = 0;
    this.tip = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.cardOpen = false;
  }

  enter(state) {
    this.state = state;
    this.yaw = 0; this.pitch = -0.12;
    this.reset();
    $('fishhud').classList.remove('hidden');
    this.hint();
  }
  exit() {
    this.reset();
    $('fishhud').classList.add('hidden');
    $('fishgame').classList.add('hidden');
    $('catchcard').classList.add('hidden');
    this.cardOpen = false;
  }
  reset() {
    this.phase = 'idle';
    this.t = 0;
    this.holding = false;
    this.bobber.visible = false;
    this.line.visible = false;
    this.power = 0;
    $('fg-power').classList.add('hidden');
    $('fg-bite').classList.add('hidden');
    $('fishgame').classList.add('hidden');
  }

  get rod() { return RODS[this.state.rod]; }
  busy() { return this.phase !== 'idle' || this.cardOpen; }

  look(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch = Math.max(-1.2, Math.min(0.9, this.pitch - dy * 0.0022));
  }

  // 정면(-z)에서 좌우로 얼마나 돌아봤는지 (-π~π)
  facing() { return Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); }

  hint(text) {
    const t = text || {
      idle: '클릭을 꾹 눌러 힘을 모으고, 놓아서 던지기',
      charge: '알맞은 힘에서 놓으세요! (멀리 던질수록 큰 물고기)',
      cast: '휙!',
      wait: '입질을 기다리는 중… 찌가 쏙 들어가면 바로 클릭! (우클릭: 거두기)',
      bite: '지금! 클릭!',
      reel: '꾹 누르면 초록 칸이 올라가요. 물고기를 칸 안에 붙잡아 두세요!',
      reelin: '',
    }[this.phase];
    $('fishhint').textContent = t || '';
  }

  // ---- 입력 ----
  down() {
    if (this.cardOpen) { this.closeCard(); return; }
    if (this.phase === 'idle') {
      if (Math.abs(this.facing()) > 1.25) { this.ui.toast('호수 쪽을 바라보고 던지세요', 'bad', 1400); this.sound.deny(); return; }
      this.phase = 'charge'; this.t = 0;
      $('fg-power').classList.remove('hidden');
      this.hint();
    } else if (this.phase === 'wait') {
      // 입질 전에 당기면 물고기가 놀라 달아난다
      this.ui.toast('너무 일찍 당겼어요! 물고기가 도망갔다', 'bad', 1600);
      this.sound.deny();
      this.reelIn();
    } else if (this.phase === 'bite') {
      this.startMinigame();
    }
    this.holding = true;
  }
  up() {
    this.holding = false;
    if (this.phase === 'charge') this.cast();
  }
  // 마우스 잠금이 풀릴 때 (Esc 등): 모으던 힘은 취소, 누르고 있던 것은 놓은 것으로
  release() {
    this.holding = false;
    if (this.phase === 'charge') { this.reset(); this.hint(); }
  }
  cancel() { // 우클릭: 찌 거두기
    if (this.phase === 'wait' || this.phase === 'bite') this.reelIn();
  }

  cast() {
    this.phase = 'cast';
    this.t = 0;
    $('fg-power').classList.add('hidden');
    const p = this.power;
    const dist = 7 + p * 26;
    const a = this.facing();
    this.castFrom = this.tip.clone();
    this.castTo = new THREE.Vector3(EYE.x - Math.sin(a) * dist, WATER_Y, EYE.z - Math.cos(a) * dist);
    this.castDur = 0.6 + p * 0.35;
    this.castPower = p;
    this.sound.cast();
    this.hint();
  }

  startWait() {
    this.phase = 'wait';
    this.t = 0;
    const rod = this.rod;
    this.biteAt = (2.5 + Math.random() * 6.5) * rod.wait;
    // 입질 전 툭툭 건드리는 시간들 (0~3번)
    this.nibbles = [];
    const n = Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.nibbles.push(0.8 + Math.random() * (this.biteAt - 1.2));
    this.nibbles.sort((a, b) => a - b);
    this.dip = 0;
    this.ripple(0.6);
    this.sound.plop(0.6);
    this.splashAt(this.castTo, 10, 1.4);
    this.hint();
  }

  bite() {
    this.phase = 'bite';
    this.t = 0;
    this.kind = rollFish(this.state.rod, this.castPower);
    this.size = rollSize(this.kind);
    this.dip = 1;
    this.ripple(1.4);
    this.splashAt(this.bobber.position, 24, 2.6);
    this.sound.bite();
    $('fg-bite').classList.remove('hidden');
    this.hint();
  }

  startMinigame() {
    const f = FISH[this.kind];
    this.phase = 'reel';
    this.t = 0;
    $('fg-bite').classList.add('hidden');
    this.mg = {
      bar: 0.2, vel: 0, size: this.rod.bar,
      fish: 0.35 + Math.random() * 0.3, target: 0.5, retarget: 0, fv: 0,
      prog: 0.3, move: f.move,
    };
    $('fishgame').classList.remove('hidden');
    $('fg-bar').style.height = `${this.mg.size * 100}%`;
    $('fg-name').textContent = '???';
    $('fg-name').style.color = '';
    const cv = $('fg-fishicon').getContext('2d');
    drawFish(cv, this.kind, 64, 40);
    this.sound.reelStart();
    this.hint();
  }

  reelIn() {
    this.phase = 'reelin';
    this.t = 0;
    this.reelFrom = this.bobber.position.clone();
    $('fg-bite').classList.add('hidden');
    $('fishgame').classList.add('hidden');
    this.hint();
  }

  ripple(strength) {
    const u = this.water.material.uniforms;
    u.ripple.value.set(this.bobber.position.x, this.bobber.position.z, this.time, strength * 0.35);
  }

  splashAt(p, n, speed) {
    const L = this.splashLife;
    for (let i = 0, made = 0; i < L.length && made < n; i++) {
      if (L[i] > 0) continue;
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
      this.splashPos.set([p.x, WATER_Y + 0.05, p.z], i * 3);
      this.splashVel.set([Math.cos(a) * s * 0.5, 1.5 + Math.random() * speed, Math.sin(a) * s * 0.5], i * 3);
      L[i] = 0.6 + Math.random() * 0.5;
      made++;
    }
  }

  // ---- 매 프레임 ----
  update(dt, locked) {
    if (!locked) dt = 0; // 일시정지·어시장 창을 연 동안에는 시간이 멈춘다
    this.time += dt;
    this.t += dt;
    const cam = this.camera;
    cam.position.set(EYE.x, EYE.y + Math.sin(this.time * 0.8) * 0.015, EYE.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // 카메라는 광산 장면에 붙어 있어서, 이 장면을 그릴 땐 행렬을 직접 갱신해야 한다
    cam.updateMatrixWorld(true);
    const u = this.water.material.uniforms;
    u.time.value = this.time;
    u.camPos.value.copy(cam.position);

    // 낚싯대 끝 위치 (1인칭 모델의 화면 좌표 → 월드)
    const ndc = this.vm.rodTipNDC(this.tmp);
    if (ndc) {
      this.tip.set(ndc.x, ndc.y, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(0.9).add(cam.position);
    }

    let bend = 0, charge = 0, cast = 0, reeling = false;
    switch (this.phase) {
      case 'charge': {
        // 힘 게이지는 0→1→0 으로 왕복: 타이밍을 맞춰 놓아야 한다
        const k = (this.t * 1.15) % 2;
        this.power = k < 1 ? k : 2 - k;
        charge = 0.25 + this.power * 0.75;
        $('fg-power-fill').style.height = `${Math.round(this.power * 100)}%`;
        $('fg-power').classList.toggle('max', this.power > 0.92);
        break;
      }
      case 'cast': {
        const k = Math.min(1, this.t / this.castDur);
        cast = Math.min(1, this.t / 0.35);
        const p = this.bobber.position.lerpVectors(this.castFrom, this.castTo, k);
        p.y = THREE.MathUtils.lerp(this.castFrom.y, WATER_Y, k) + Math.sin(k * Math.PI) * (2 + this.castPower * 4);
        this.bobber.visible = true;
        if (k >= 1) { this.bobber.position.copy(this.castTo); this.startWait(); }
        break;
      }
      case 'wait': {
        if (this.nibbles.length && this.t >= this.nibbles[0]) {
          this.nibbles.shift();
          this.dip = 0.35;
          this.ripple(0.4);
          this.sound.plop(0.25);
        }
        if (this.t >= this.biteAt) this.bite();
        break;
      }
      case 'bite': {
        bend = 0.3;
        if (this.t > BITE_WINDOW) {
          this.ui.toast('놓쳤다… 입질이 오면 바로 클릭하세요', 'bad', 1800);
          this.sound.deny();
          this.reelIn();
        }
        break;
      }
      case 'reel': {
        reeling = this.holding;
        bend = this.updateMinigame(dt);
        break;
      }
      case 'reelin': {
        const k = Math.min(1, this.t / 0.45);
        this.bobber.position.lerpVectors(this.reelFrom, this.tip, k);
        reeling = true;
        if (k >= 1) { this.reset(); this.hint(); }
        break;
      }
    }

    // 찌 출렁임
    if (this.bobber.visible && (this.phase === 'wait' || this.phase === 'bite' || this.phase === 'reel')) {
      this.dip = Math.max(0, this.dip - dt * (this.phase === 'bite' ? 0.6 : 2.5));
      const pull = this.phase === 'reel' ? 0.12 : 0;
      this.bobber.position.y = WATER_Y + 0.02 + Math.sin(this.time * 2.3) * 0.025 - this.dip * 0.28 - pull;
      if (this.phase === 'reel') {
        this.bobber.position.x += Math.sin(this.time * 7) * 0.01 * this.mg.move;
        if (Math.random() < dt * 6) this.splashAt(this.bobber.position, 2, 1.2);
      }
    }

    this.updateLine(bend);
    this.updateFx(dt);
    this.rodPose = { charge, cast, bend, reeling };
  }

  updateMinigame(dt) {
    const m = this.mg;
    // 잡는 칸: 누르면 올라가고 놓으면 떨어진다, 바닥·천장에서 튕긴다
    m.vel += (this.holding ? 3.4 : -2.3) * dt;
    m.vel = Math.max(-1.6, Math.min(1.6, m.vel));
    m.bar += m.vel * dt;
    const top = 1 - m.size;
    if (m.bar < 0) { m.bar = 0; m.vel = -m.vel * 0.35; }
    if (m.bar > top) { m.bar = top; m.vel = -m.vel * 0.3; }
    // 물고기: 정해진 목표로 헤엄치다가 목표를 바꾼다. 희귀할수록 크게, 자주 날뛴다
    m.retarget -= dt;
    if (m.retarget <= 0) {
      const jump = 0.15 + m.move * 0.75;
      m.target = Math.max(0.03, Math.min(0.97, m.fish + (Math.random() * 2 - 1) * jump));
      m.retarget = (0.35 + Math.random() * 1.1) * (1.25 - m.move * 0.8);
    }
    const accel = 2 + m.move * 9;
    m.fv += ((m.target - m.fish) * accel - m.fv * (2.2 - m.move)) * dt * 4;
    m.fish = Math.max(0.02, Math.min(0.98, m.fish + m.fv * dt));
    // 진행도
    const inside = m.fish >= m.bar - 0.02 && m.fish <= m.bar + m.size + 0.02;
    if (inside) m.prog += 0.3 * this.rod.reel * (1.15 - m.move * 0.4) * dt;
    else m.prog -= (0.2 + m.move * 0.16) * dt;
    m.prog = Math.max(0, Math.min(1, m.prog));
    $('fg-bar').style.bottom = `${m.bar * 100}%`;
    $('fg-bar').classList.toggle('on', inside);
    $('fg-fish').style.bottom = `calc(${m.fish * 100}% - 14px)`;
    $('fg-prog-fill').style.height = `${m.prog * 100}%`;
    $('fg-prog-fill').classList.toggle('low', m.prog < 0.25);
    if (inside && Math.random() < dt * 9) this.sound.reelTick();
    if (m.prog >= 1) this.caught();
    else if (m.prog <= 0) {
      this.ui.toast('줄이 풀려 물고기가 달아났다…', 'bad', 2000);
      this.sound.lose();
      this.reelIn();
    }
    return inside ? 0.55 + Math.abs(m.fv) * 0.2 : 0.85;
  }

  caught() {
    const kind = this.kind, size = this.size, f = FISH[kind];
    const r = this.state.addFish(kind, size);
    const price = this.state.fishPrice(kind, size);
    this.reelIn();
    this.sound.catch(f.rarity);
    // 결과 카드
    const rar = RARITY[f.rarity];
    $('cc-rarity').textContent = rar.name;
    $('cc-rarity').style.color = rar.color;
    $('cc-name').textContent = f.name;
    $('cc-size').textContent = `${size} cm`;
    $('cc-price').textContent = `약 ${price.toLocaleString()} G`;
    $('cc-tags').innerHTML = (r.isNew ? '<span class="cc-tag new">NEW! 도감 등록</span>' : '') + (r.record && !r.isNew ? '<span class="cc-tag rec">최고 기록!</span>' : '');
    const card = $('catchcard');
    card.style.setProperty('--rc', rar.color);
    card.className = `rar${f.rarity}`;
    drawFish($('cc-canvas').getContext('2d'), kind, 360, 200);
    card.classList.remove('hidden');
    this.cardOpen = true;
    this.cardT = 0;
    if (this.onCatch) this.onCatch(kind, size, f.rarity);
  }

  closeCard() {
    if (this.t < 0.4 && this.phase === 'reelin') return; // 끌어올리는 중 클릭이 바로 닫지 않게
    $('catchcard').classList.add('hidden');
    this.cardOpen = false;
    this.hint();
  }

  updateLine(bend) {
    const show = this.bobber.visible;
    this.line.visible = show;
    if (!show) return;
    const a = this.tip, b = this.bobber.position;
    const arr = this.line.geometry.attributes.position.array;
    const sag = this.phase === 'reel' ? 0.05 : this.phase === 'cast' ? 0.3 : 0.9 * (1 - bend);
    const len = a.distanceTo(b);
    for (let i = 0; i < this.lineN; i++) {
      const k = i / (this.lineN - 1);
      arr[i * 3] = a.x + (b.x - a.x) * k;
      arr[i * 3 + 1] = a.y + (b.y + 0.05 - a.y) * k - Math.sin(k * Math.PI) * sag * Math.min(1, len / 10);
      arr[i * 3 + 2] = a.z + (b.z - a.z) * k;
    }
    this.line.geometry.attributes.position.needsUpdate = true;
  }

  updateFx(dt) {
    // 물보라
    const L = this.splashLife, P = this.splashPos, V = this.splashVel;
    for (let i = 0; i < L.length; i++) {
      if (L[i] <= 0) { P[i * 3 + 1] = -50; continue; }
      L[i] -= dt;
      V[i * 3 + 1] -= 9 * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < WATER_Y) L[i] = 0;
    }
    this.splash.geometry.attributes.position.needsUpdate = true;
    // 반딧불
    const fp = this.flies.geometry.attributes.position.array, base = this.flies.userData.base, sd = this.flies.userData.seed;
    for (let i = 0; i < sd.length; i++) {
      const s = sd[i] + this.time * 0.4;
      fp[i * 3] = base[i * 3] + Math.sin(s * 1.3) * 1.2;
      fp[i * 3 + 1] = base[i * 3 + 1] + Math.sin(s * 2.1) * 0.5;
      fp[i * 3 + 2] = base[i * 3 + 2] + Math.cos(s * 1.1) * 1.2;
    }
    this.flies.geometry.attributes.position.needsUpdate = true;
    this.flies.material.opacity = 0.6 + Math.sin(this.time * 3) * 0.3;
    for (const l of this.lanterns) l.scale.setScalar(1.5 + Math.sin(this.time * 9 + l.position.x) * 0.08);
    // 멀리서 물고기가 뛰어오른다
    this.jumpT -= dt;
    if (this.jumpT <= 0 && !this.jumper.visible) {
      const a = (Math.random() - 0.5) * 1.6, r = 25 + Math.random() * 60;
      this.jumper.userData = { x: Math.sin(a) * r, z: EYE.z - Math.cos(a) * r, t: 0, dir: Math.random() < 0.5 ? 1 : -1 };
      this.jumper.visible = true;
      this.splashAt(new THREE.Vector3(this.jumper.userData.x, 0, this.jumper.userData.z), 8, 1.5);
    }
    if (this.jumper.visible) {
      const d = this.jumper.userData;
      d.t += dt;
      const k = d.t / 0.9;
      this.jumper.position.set(d.x + d.dir * k * 2.4, Math.sin(k * Math.PI) * 1.6, d.z);
      this.jumper.rotation.set(0, 0, d.dir * (-Math.PI / 2 + (k - 0.5) * 2));
      if (k >= 1) {
        this.jumper.visible = false;
        this.splashAt(this.jumper.position, 10, 1.6);
        this.jumpT = 5 + Math.random() * 9;
      }
    }
  }
}
