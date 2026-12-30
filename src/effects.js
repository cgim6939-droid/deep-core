// 손맛 연출: 조준 테두리, 금 가는 텍스처, 파편, 화면 흔들림
import * as THREE from 'three';

const MAX_PARTICLES = 300;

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
    this.shake = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
  }

  target(hit) {
    if (!hit) { this.outline.visible = false; return; }
    this.outline.visible = true;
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

    if (this.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * this.shake;
      camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.6);
    }
  }
}
