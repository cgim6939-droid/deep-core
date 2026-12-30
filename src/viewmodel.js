// 1인칭 손에 든 도구. 별도 장면으로 그려서 벽에 파묻히지 않는다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

const TIERS = [
  { kind: 'pick', head: '#6f6258', rough: 0.75, metal: 0.6, wood: '#7a5530', collar: '#4a3f38', grip: 'rope' },
  { kind: 'pick', head: '#b9c1ca', rough: 0.32, metal: 0.95, wood: '#8a5a30', collar: '#3a3d42', grip: 'leather' },
  { kind: 'pick', head: '#cfe0f0', rough: 0.18, metal: 1, wood: '#5a3520', collar: '#d9a83a', grip: 'leather', edge: '#e8f6ff' },
  { kind: 'drill', body: '#e0a21a', bit: '#9aa3ad' },
  { kind: 'drill', body: '#3a2a2a', bit: '#d9b45a', trim: '#ffcf4a' },
  { kind: 'laser', body: '#e8ecf2', glow: '#4af0ff' },
];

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
    const headMat = this.mat({ color: t.head, metalness: t.metal, roughness: t.rough });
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
    const pivot = new THREE.Group();
    g.position.y = 0.5;
    pivot.add(g);
    pivot.userData = { base: { rx: -0.35, ry: -0.35, rz: 0.32 }, swingAxis: 'pick' };
    return pivot;
  }

  makeDrill(t) {
    const g = new THREE.Group();
    const body = this.mat({ color: t.body, metalness: 0.3, roughness: 0.4 });
    const dark = this.mat({ color: '#2a2c30', metalness: 0.6, roughness: 0.5 });
    const trim = this.mat({ color: t.trim || '#c8ccd2', metalness: 1, roughness: 0.25 });
    // 몸통 (앞쪽 -z)
    const casing = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.2, 8, 20), body);
    casing.rotation.x = Math.PI / 2;
    g.add(casing);
    for (const z of [-0.08, 0.0, 0.08]) {
      const vent = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.006, 8, 24), dark);
      vent.position.z = z;
      g.add(vent);
    }
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.06, 20), trim);
    nose.rotation.x = Math.PI / 2; nose.position.z = -0.17;
    g.add(nose);
    // 손잡이 + 방아쇠
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 6, 12), dark);
    grip.position.set(0, -0.12, 0.06); grip.rotation.x = 0.3;
    g.add(grip);
    const trig = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.04, 0.02), trim);
    trig.position.set(0, -0.06, 0.0);
    g.add(trig);
    // 회전하는 비트: 원뿔 + 나선 홈
    const bit = new THREE.Group();
    const bitMat = this.mat({ color: t.bit, metalness: 1, roughness: 0.2 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 24), bitMat);
    cone.rotation.x = -Math.PI / 2; cone.position.z = -0.11;
    bit.add(cone);
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const k = i / 80, a = k * Math.PI * 7, r = 0.042 * (1 - k) + 0.003;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -k * 0.22));
    }
    const flute = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.007, 6), bitMat);
    bit.add(flute);
    bit.position.z = -0.2;
    g.add(bit);
    g.userData.bit = bit;
    const pivot = new THREE.Group();
    g.position.set(-0.16, 0.3, 0.05);
    pivot.add(g);
    pivot.userData = { base: { rx: 0.05, ry: 0.12, rz: 0 }, swingAxis: 'drill', bit };
    return pivot;
  }

  makeLaser(t) {
    const g = new THREE.Group();
    const body = this.mat({ color: t.body, metalness: 0.5, roughness: 0.2 });
    const dark = this.mat({ color: '#20242c', metalness: 0.7, roughness: 0.3 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(t.glow).multiplyScalar(2.5) });
    const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 8, 24), body);
    shell.rotation.x = Math.PI / 2;
    g.add(shell);
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.16), dark);
      fin.position.set(s * 0.058, 0.02, 0.02); fin.rotation.z = s * 0.3;
      g.add(fin);
    }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.2), glow);
    stripe.position.set(0, 0.056, 0.0);
    g.add(stripe);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 10, 28), glow);
    ring.position.z = -0.19;
    g.add(ring);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10), glow);
    lens.position.z = -0.19;
    g.add(lens);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.12, 6, 12), dark);
    grip.position.set(0, -0.11, 0.07); grip.rotation.x = 0.35;
    g.add(grip);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 2, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(t.glow).multiplyScalar(3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.rotation.x = Math.PI / 2; beam.position.z = -1.2;
    beam.visible = false;
    g.add(beam);
    const pivot = new THREE.Group();
    g.position.set(-0.16, 0.3, 0.05);
    pivot.add(g);
    pivot.userData = { base: { rx: 0.04, ry: 0.1, rz: 0 }, swingAxis: 'laser', beam, lens, ring };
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
      if (item.type === 'tool') {
        const t = TIERS[Math.min(item.tier, TIERS.length - 1)];
        this.items[key] = t.kind === 'pick' ? this.makePick(t) : t.kind === 'drill' ? this.makeDrill(t) : this.makeLaser(t);
      } else if (item.type === 'ladder') this.items[key] = this.makeLadder();
      else if (item.type === 'torch') this.items[key] = this.makeTorch();
      else this.items[key] = this.makeOre(item.color);
    }
    this.cur = this.items[key];
    this.root.add(this.cur);
    this.switchT = 0;
  }

  placed() { this.placeT = 0; }

  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  // light: 0(어두움)~1(지상), warm: 지하일수록 따뜻한 램프 빛
  update(dt, { mining, speed = 1, moving, light }) {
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
    } else if (u.swingAxis === 'drill') {
      this.spin += dt * (mining ? 40 : 2);
      u.bit.rotation.z = this.spin;
      if (mining) { px += (Math.random() - 0.5) * 0.006; py += (Math.random() - 0.5) * 0.006; pz += 0.02; }
    } else if (u.swingAxis === 'laser') {
      u.beam.visible = mining;
      if (mining) {
        u.beam.scale.x = u.beam.scale.z = 0.8 + Math.random() * 0.5;
        px += (Math.random() - 0.5) * 0.002;
      }
      const pulse = 1 + Math.sin(this.time * 6) * 0.15 + (mining ? 0.5 : 0);
      u.lens.scale.setScalar(pulse);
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
