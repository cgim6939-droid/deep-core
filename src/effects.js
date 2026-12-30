// 손맛 연출: 조준 테두리, 금 가는 텍스처, 파편, 화면 흔들림
import * as THREE from 'three';

const MAX_PARTICLES = 300;
const MAX_GLINTS = 220;

// 십자 반짝임 텍스처
function glintTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const l = c.createLinearGradient(0, 0, 64, 0);
  l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = l; c.fillRect(0, 30, 64, 4);
  const v = c.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(0.5, 'rgba(255,255,255,1)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = v; c.fillRect(30, 0, 4, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene, crackTextures) {
    this.crackTextures = crackTextures;

    this.outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
    );
    this.outline.visible = false;
    scene.add(this.outline);

    this.crack = new THREE.Mesh(
      new THREE.BoxGeometry(1.008, 1.008, 1.008),
      new THREE.MeshBasicMaterial({ map: crackTextures[0], transparent: true, depthWrite: false }),
    );
    this.crack.visible = false;
    scene.add(this.crack);

    this.parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), MAX_PARTICLES);
    this.parts.frustumCulled = false;
    this.p = [];
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    const c = new THREE.Color();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.parts.setMatrixAt(i, m);
      this.parts.setColorAt(i, c);
      this.p.push({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.1 });
    }
    scene.add(this.parts);
    this.next = 0;

    // 희귀 광석 반짝임
    this.gPos = new Float32Array(MAX_GLINTS * 3);
    this.gCol = new Float32Array(MAX_GLINTS * 3);
    this.gBase = new Float32Array(MAX_GLINTS * 3);
    this.gLife = new Float32Array(MAX_GLINTS);
    this.gMax = new Float32Array(MAX_GLINTS);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3));
    gg.setAttribute('color', new THREE.BufferAttribute(this.gCol, 3));
    this.glints = new THREE.Points(gg, new THREE.PointsMaterial({
      map: glintTexture(), size: 0.26, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.glints.frustumCulled = false;
    scene.add(this.glints);
    this.gNext = 0;
    for (let i = 0; i < MAX_GLINTS; i++) this.gPos[i * 3 + 1] = -1000;
    this.shake = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
  }

  // bad: 캘 수 없는 블록이면 빨간 테두리
  target(hit, bad = false) {
    if (!hit) { this.outline.visible = false; return; }
    this.outline.visible = true;
    this.outline.material.color.set(bad ? 0xff4a3a : 0xffffff);
    this.outline.material.opacity = bad ? 0.9 : 0.55;
    this.outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  progress(hit, t) {
    if (!hit || t <= 0) { this.crack.visible = false; return; }
    this.crack.visible = true;
    this.crack.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const n = this.crackTextures.length;
    this.crack.material.map = this.crackTextures[Math.min(n - 1, Math.floor(t * n))];
  }

  // (x, y, z)는 중심점, spread는 퍼지는 반경
  burst(x, y, z, color, count = 12, power = 3, spread = 0.45) {
    const c = new THREE.Color(color);
    const r = () => (Math.random() - 0.5) * 2 * spread;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % MAX_PARTICLES;
      const p = this.p[k];
      p.life = 0.5 + Math.random() * 0.4;
      p.size = 0.06 + Math.random() * 0.1;
      p.pos.set(x + r(), y + r(), z + r());
      p.vel.set((Math.random() - 0.5) * power, Math.random() * power, (Math.random() - 0.5) * power);
      this.parts.setColorAt(k, c);
    }
    this.parts.instanceColor.needsUpdate = true;
  }

  // 반짝임 하나 (bright: 1 보통, 2 이상이면 더 밝게)
  glint(x, y, z, color, bright = 1, life = 0.9) {
    const k = this.gNext;
    this.gNext = (this.gNext + 1) % MAX_GLINTS;
    const c = new THREE.Color(color).multiplyScalar(1.6 * bright);
    this.gPos.set([x, y, z], k * 3);
    this.gBase.set([c.r, c.g, c.b], k * 3);
    this.gLife[k] = this.gMax[k] = life * (0.7 + Math.random() * 0.6);
  }

  // 희귀 광석을 캤을 때: 빛 기둥처럼 솟는 반짝임
  celebrate(x, y, z, color, rarity) {
    const n = 10 + rarity * 10;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * (0.4 + rarity * 0.15);
      this.glint(x + Math.cos(a) * r, y - 0.3 + Math.random() * (1 + rarity * 0.5), z + Math.sin(a) * r, color, 1 + rarity * 0.3, 0.8 + rarity * 0.25);
    }
    this.burst(x, y, z, color, 20 + rarity * 8, 4 + rarity);
  }

  kick(amount) { this.shake = Math.max(this.shake, amount); }

  update(dt, camera) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.p[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.life > 0 ? p.size : 0;
      this._s.set(s, s, s);
      this._m.compose(p.pos, this._q, this._s);
      this.parts.setMatrixAt(i, this._m);
    }
    this.parts.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_GLINTS; i++) {
      if (this.gLife[i] <= 0) continue;
      this.gLife[i] -= dt;
      const k = Math.max(0, this.gLife[i] / this.gMax[i]);
      const tw = Math.sin(k * Math.PI);            // 서서히 켜졌다 꺼진다
      this.gPos[i * 3 + 1] += dt * 0.25;
      for (let c = 0; c < 3; c++) this.gCol[i * 3 + c] = this.gBase[i * 3 + c] * tw;
      if (this.gLife[i] <= 0) this.gPos[i * 3 + 1] = -1000;
    }
    this.glints.geometry.attributes.position.needsUpdate = true;
    this.glints.geometry.attributes.color.needsUpdate = true;

    if (this.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * this.shake;
      camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.6);
    }
  }
}
