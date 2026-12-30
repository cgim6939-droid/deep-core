// 1인칭 손에 든 도구. 별도 장면으로 그려서 벽에 파묻히지 않는다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PICKS } from './items.js';
import { RODS } from './fish.js';

function woodTexture(base = '#8a5a30') {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = base; c.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 70; i++) {
    c.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,5' : '255,220,170'},${0.05 + Math.random() * 0.18})`;
    c.lineWidth = 0.5 + Math.random() * 1.5;
    const x = Math.random() * 64;
    c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 6, 80, x - 6, 170, x + 2, 256); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function leatherTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#4a2a18'; c.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 10) {
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, y, 64, 2);
    c.fillStyle = 'rgba(255,200,150,0.12)'; c.fillRect(0, y + 2, 64, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 반짝이는 점 (보석 곡괭이 주변에 떠다님)
function sparkTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fillRect(30, 4, 4, 56); c.fillRect(4, 30, 56, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const smooth = t => t * t * (3 - 2 * t);
// 곡괭이 휘두르기 곡선 (p: 0~1)
function pickCurve(p) {
  let lift = 0, strike = 0, shake = 0;
  if (p < 0.28) {                       // 들어올림
    lift = smooth(p / 0.28);
  } else if (p < 0.4) {                 // 가속하며 내려찍기
    const t = (p - 0.28) / 0.12;
    lift = 1 - t;
    strike = t * t;
  } else if (p < 0.5) {                 // 박힌 채 짧게 멈춤 + 충격 떨림
    const t = (p - 0.4) / 0.1;
    strike = 1;
    shake = Math.sin(t * Math.PI * 2) * (1 - t);
  } else {                              // 제자리로 돌아옴 (다음 휘두르기와 끊김 없이 이어짐)
    strike = 1 - smooth((p - 0.5) / 0.5);
  }
  return { lift, strike, shake };
}

export class ViewModel {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.01, 10);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#5a4632', 1.2);
    this.key = new THREE.DirectionalLight('#fff2dc', 2.0);
    this.key.position.set(1, 2, 1.5);
    this.fire = new THREE.PointLight('#ffa040', 0, 1.5, 1.5);
    this.fire.position.set(0.3, -0.1, -0.5);
    this.scene.add(this.hemi, this.key, this.fire);

    this.root = new THREE.Group();
    this.root.position.set(0.3, -0.27, -0.5);
    this.root.scale.setScalar(0.6);
    this.scene.add(this.root);
    this.mats = [];
    this.items = {};
    this.cur = null;
    this.key_ = '';
    this.swing = 0;
    this.swinging = 0;
    this.bobT = 0;
    this.switchT = 1;
    this.placeT = 1;
    this.spin = 0;
    this.time = 0;
  }

  mat(o) {
    const m = new THREE.MeshStandardMaterial(o);
    this.mats.push(m);
    return m;
  }

  // ---------- 모델 ----------
  makePick(t) {
    const g = new THREE.Group();
    const headMat = this.mat({ color: t.head, metalness: t.metal, roughness: t.rough,
      ...(t.glow ? { emissive: t.glow, emissiveIntensity: 0.55 } : {}) });
    // 초승달 모양 곡괭이 머리 (모서리를 둥글게 깎아 낸다)
    const s = new THREE.Shape();
    s.moveTo(-0.36, -0.12);
    s.quadraticCurveTo(-0.22, 0.05, 0, 0.07);
    s.quadraticCurveTo(0.22, 0.05, 0.36, -0.12);
    s.quadraticCurveTo(0.2, -0.02, 0, -0.04);
    s.quadraticCurveTo(-0.2, -0.02, -0.36, -0.12);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 4, curveSegments: 24 });
    geo.translate(0, 0, -0.018);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, headMat));
    if (t.edge) {
      // 날 끝 광택 띠
      const e = new THREE.Shape();
      e.moveTo(-0.36, -0.12); e.quadraticCurveTo(-0.3, -0.06, -0.24, -0.04); e.quadraticCurveTo(-0.29, -0.085, -0.36, -0.12);
      const eg = new THREE.ExtrudeGeometry(e, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2 });
      eg.translate(0, 0, -0.025);
      const em = this.mat({ color: t.edge, metalness: 1, roughness: 0.05, emissive: '#6ab8ff', emissiveIntensity: 0.25 });
      g.add(new THREE.Mesh(eg, em));
      const er = new THREE.Mesh(eg, em); er.scale.x = -1; g.add(er);
    }
    const collarMat = this.mat({ color: t.collar, metalness: 0.9, roughness: 0.35 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 20), collarMat);
    collar.position.y = 0.005;
    g.add(collar);
    for (const y of [-0.05, 0.06]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.006, 8, 24), collarMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = y;
      g.add(ring);
    }
    const woodMat = this.mat({ map: woodTexture(t.wood), roughness: 0.7 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, 0.66, 18), woodMat);
    handle.position.y = -0.33;
    g.add(handle);
    // 손잡이 감개
    if (t.grip === 'rope') {
      const rope = this.mat({ color: '#b39a6c', roughness: 1 });
      for (let i = 0; i < 9; i++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 18), rope);
        r.rotation.x = Math.PI / 2 + 0.25; r.position.y = -0.46 - i * 0.017;
        g.add(r);
      }
    } else {
      const lt = leatherTexture();
      lt.repeat.set(1, 1.5);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.028, 0.17, 18), this.mat({ map: lt, roughness: 0.6 }));
      grip.position.y = -0.53;
      g.add(grip);
    }
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.029, 16, 10), collarMat);
    pommel.scale.y = 0.6; pommel.position.y = -0.66;
    g.add(pommel);
    // 손이 잡는 지점(-0.5)이 원점에 오게
    // 보석 곡괭이: 머리 주변에 반짝이는 별빛
    const sparks = [];
    if (t.gem) {
      this.sparkTex = this.sparkTex || sparkTexture();
      for (let i = 0; i < (t.rainbow ? 7 : 4); i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, color: new THREE.Color(t.glow).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.userData = { a: Math.random() * 6.28, r: 0.12 + Math.random() * 0.22, sp: 0.6 + Math.random() * 1.2, y: -0.06 + Math.random() * 0.12 };
        g.add(sp);
        sparks.push(sp);
      }
    }
    const pivot = new THREE.Group();
    g.position.y = 0.5;
    pivot.add(g);
    pivot.userData = { base: { rx: -0.35, ry: -0.35, rz: 0.32 }, swingAxis: 'pick', sparks, headMat, rainbow: !!t.rainbow };
    return pivot;
  }

  // 낚싯대: 손잡이 + 릴 + 휘어지는 낚싯대 (tip 이 낚싯줄 시작점)
  makeRod(r) {
    const g = new THREE.Group();
    const rodMat = this.mat({ color: r.color, metalness: 0.4, roughness: 0.35 });
    const dark = this.mat({ color: '#1e1e22', metalness: 0.6, roughness: 0.4 });
    const cork = this.mat({ color: '#b08a5a', roughness: 0.9 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.22, 14), cork);
    handle.position.y = -0.05;
    g.add(handle);
    const reel = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 20), this.mat({ color: '#c8ccd2', metalness: 1, roughness: 0.25 }));
    drum.rotation.z = Math.PI / 2;
    reel.add(drum);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.06, 0.008), dark);
    crank.position.set(0.025, 0.02, 0);
    reel.add(crank);
    reel.position.set(0.035, 0.05, 0.03);
    g.add(reel);
    // 휘어지는 대: 여러 마디를 이어 붙여 끝이 휜다
    const segs = [];
    let parent = g, len = 0.16;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0.07 : len;
      const rad = 0.014 - i * 0.002;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.85, rad, len, 10), rodMat);
      m.position.y = len / 2;
      seg.add(m);
      parent.add(seg);
      segs.push(seg);
      parent = seg;
    }
    const tip = new THREE.Object3D();
    tip.position.y = len;
    parent.add(tip);
    const pivot = new THREE.Group();
    pivot.add(g);
    pivot.userData = { base: { rx: -0.55, ry: -0.25, rz: 0.12 }, swingAxis: 'rod', segs, tip, reel: crank };
    return pivot;
  }

  makeLadder() {
    const g = new THREE.Group();
    const w = this.mat({ map: woodTexture('#9a6a38'), roughness: 0.8 });
    for (const x of [-0.09, 0.09]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.5, 0.028), w);
      r.position.x = x;
      g.add(r);
    }
    for (let i = 0; i < 4; i++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 10), w);
      rung.rotation.z = Math.PI / 2; rung.position.y = -0.18 + i * 0.12;
      g.add(rung);
    }
    const pivot = new THREE.Group();
    g.position.y = 0.12;
    pivot.add(g);
    pivot.userData = { base: { rx: -0.25, ry: -0.6, rz: 0.15 }, swingAxis: 'place' };
    return pivot;
  }

  makeTorch() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.32, 12), this.mat({ map: woodTexture('#6b4523'), roughness: 0.8 })));
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.06, 12), this.mat({ color: '#2a1d14', emissive: '#7a2a08', emissiveIntensity: 1.2 }));
    head.position.y = 0.18;
    g.add(head);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb54a').multiplyScalar(3) }));
    flame.position.y = 0.25;
    g.add(flame);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(3) }));
    inner.position.y = 0.235;
    g.add(inner);
    const pivot = new THREE.Group();
    g.position.y = 0.05;
    pivot.add(g);
    pivot.userData = { base: { rx: -0.2, ry: 0, rz: 0.2 }, swingAxis: 'place', flame };
    return pivot;
  }

  makeOre(color) {
    const m = this.mat({ color, metalness: 0.4, roughness: 0.35, flatShading: true, emissive: color, emissiveIntensity: 0.15 });
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), m);
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), m);
    b.position.set(0.04, 0.03, 0.01);
    g.add(a, b);
    const pivot = new THREE.Group();
    pivot.add(g);
    pivot.userData = { base: { rx: 0.3, ry: 0.5, rz: 0 }, swingAxis: 'place' };
    return pivot;
  }

  // ---------- 바꾸기 ----------
  // item: { type: 'tool', tier } | { type: 'ladder' } | { type: 'torch' } | { type: 'ore', color } | null
  set(item) {
    const key = item ? `${item.type}:${item.tier ?? item.color ?? ''}` : '';
    if (key === this.key_) return;
    this.key_ = key;
    if (this.cur) this.root.remove(this.cur);
    this.cur = null;
    if (!item) return;
    if (!this.items[key]) {
      if (item.type === 'tool') this.items[key] = this.makePick(PICKS[Math.min(item.tier, PICKS.length - 1)].look);
      else if (item.type === 'rod') this.items[key] = this.makeRod(RODS[Math.min(item.tier, RODS.length - 1)]);
      else if (item.type === 'ladder') this.items[key] = this.makeLadder();
      else if (item.type === 'torch') this.items[key] = this.makeTorch();
      else this.items[key] = this.makeOre(item.color);
    }
    this.cur = this.items[key];
    this.root.add(this.cur);
    this.switchT = 0;
  }

  placed() { this.placeT = 0; }

  // 낚싯대 끝의 화면 좌표(NDC). 메인 카메라로 되돌려 낚싯줄 시작점을 구한다.
  rodTipNDC(out) {
    const c = this.cur;
    if (!c || !c.userData.tip) return null;
    this.scene.updateMatrixWorld();
    c.userData.tip.getWorldPosition(out);
    return out.project(this.camera);
  }

  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  // light: 0(어두움)~1(지상), warm: 지하일수록 따뜻한 램프 빛
  update(dt, { mining, speed = 1, moving, light, rod }) {
    this.time += dt;
    const c = this.cur;
    this.hemi.intensity = THREE.MathUtils.lerp(0.35, 1.2, light);
    this.key.intensity = THREE.MathUtils.lerp(1.3, 2.0, light);
    this.key.color.setRGB(1, THREE.MathUtils.lerp(0.82, 0.95, light), THREE.MathUtils.lerp(0.6, 0.86, light));
    for (const m of this.mats) m.envMapIntensity = THREE.MathUtils.lerp(0.35, 1, light);
    this.fire.intensity = 0;
    if (!c) return;
    const u = c.userData, b = u.base;

    // 걷기 흔들림
    if (moving) this.bobT += dt * 9;
    const bobX = Math.sin(this.bobT) * 0.012 * (moving ? 1 : 0);
    const bobY = Math.abs(Math.cos(this.bobT)) * 0.014 * (moving ? 1 : 0) + Math.sin(this.time * 1.6) * 0.004;
    // 꺼내기 애니메이션
    this.switchT = Math.min(1, this.switchT + dt * 4);
    const sw = 1 - Math.pow(1 - this.switchT, 3);
    this.placeT = Math.min(1, this.placeT + dt * 5);
    const pl = Math.sin(this.placeT * Math.PI) * (this.placeT < 1 ? 1 : 0);

    let rx = b.rx, ry = b.ry, rz = b.rz, px = bobX, py = bobY - (1 - sw) * 0.35, pz = 0;
    if (mining) this.swinging = Math.min(1, this.swinging + dt * 8); else this.swinging = Math.max(0, this.swinging - dt * 5);

    let chop = 0; // 곡괭이 날의 평면(로컬 Z축) 회전: +면 날 끝이 조준점 쪽으로 내려찍힘
    if (u.swingAxis === 'pick') {
      // 한 번 휘두르기 = 들어올리기 → 빠르게 내려찍기 → 박힌 채 잠깐 멈춤 → 제자리로
      if (mining || this.swing > 0) this.swing += dt * 3.3 * Math.min(2.2, speed);
      if (this.swing >= 1) this.swing = mining ? this.swing % 1 : 0;
      const k = this.swinging;
      const { lift, strike, shake } = pickCurve(this.swing);
      chop = (strike * 0.3 - lift * 0.4) * k;
      rx += (lift * 0.3 - strike * 0.1) * k;     // 들 때 젖히고, 찍을 때 앞으로
      px += (lift * 0.02 - strike * 0.12) * k;   // 찍을 때 날 끝이 조준점으로
      py += (lift * 0.1 + strike * 0.24) * k + shake * 0.012 * k;
      pz += (lift * 0.03 - strike * 0.18) * k;
      // 보석 곡괭이 반짝임, 별의 곡괭이는 무지개빛
      for (const sp of u.sparks) {
        const d = sp.userData;
        d.a += dt * d.sp;
        sp.position.set(Math.cos(d.a) * d.r, 0.02 + d.y + Math.sin(d.a * 1.7) * 0.04, Math.sin(d.a) * 0.05);
        const tw = 0.5 + 0.5 * Math.sin(this.time * 5 + d.a * 3);
        sp.scale.setScalar(0.02 + tw * 0.05);
        if (u.rainbow) sp.material.color.setHSL((this.time * 0.3 + d.a * 0.1) % 1, 1, 0.75);
      }
      if (u.rainbow) u.headMat.emissive.setHSL((this.time * 0.15) % 1, 1, 0.5);
    } else if (u.swingAxis === 'rod') {
      // rod: { charge 0~1 당기기, cast 0~1 던지는 중, bend 0~1 휘어짐, reeling }
      const r = rod || {};
      const charge = r.charge || 0, bend = r.bend || 0;
      rx += charge * 0.95;                       // 힘 모으면 뒤로 젖힘
      if (r.cast > 0) rx -= Math.sin(Math.min(1, r.cast) * Math.PI) * 1.1; // 휙 던짐
      rx -= bend * 0.25;
      py += charge * 0.04;
      if (bend > 0.05) { px += (Math.random() - 0.5) * 0.01 * bend; py += (Math.random() - 0.5) * 0.01 * bend; }
      u.segs.forEach((sg, i) => { sg.rotation.x = -bend * (0.05 + i * 0.07) - charge * 0.02 * i; });
      if (r.reeling) u.reel.parent.rotation.x += dt * 18;
    } else {
      rx -= pl * 0.6;
      pz -= pl * 0.1;
      if (u.flame) {
        const f = 0.85 + Math.sin(this.time * 13) * 0.1 + Math.sin(this.time * 7.7) * 0.08;
        u.flame.scale.set(1, f * 1.2, 1);
        this.fire.intensity = 1.6 * f;
      }
    }
    c.rotation.set(rx, ry, rz);
    if (chop) c.rotateZ(chop);
    c.position.set(px, py, pz);
  }
}
