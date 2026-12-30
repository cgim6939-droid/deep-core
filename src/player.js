// 1인칭 플레이어: 이동, 충돌, 사다리
import * as THREE from 'three';
import { B, isSolid } from './blocks.js';

const GRAVITY = 25;
const JUMP = 8.2;
const SPEED = 5;
const CLIMB = 3.4;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.hw = 0.3;   // 몸 절반 폭
    this.h = 1.7;
    this.eye = 1.55;
    this.onGround = false;
    this.onLadder = false;
  }

  spawn(x, y, z, yaw = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.15;
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * 0.0022));
  }

  eyePos(out) { return out.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }

  forEachCell(px, py, pz, fn) {
    const e = 1e-4;
    for (let y = Math.floor(py); y <= Math.floor(py + this.h - e); y++)
      for (let z = Math.floor(pz - this.hw); z <= Math.floor(pz + this.hw - e); z++)
        for (let x = Math.floor(px - this.hw); x <= Math.floor(px + this.hw - e); x++)
          if (fn(x, y, z)) return true;
    return false;
  }

  collides(px = this.pos.x, py = this.pos.y, pz = this.pos.z) {
    return this.forEachCell(px, py, pz, (x, y, z) => isSolid(this.world.get(x, y, z)));
  }

  touchingLadder() {
    return this.forEachCell(this.pos.x, this.pos.y + 0.05, this.pos.z, (x, y, z) => this.world.get(x, y, z) === B.LADDER);
  }

  // 블록 하나가 플레이어 몸과 겹치는지 (사다리·블록 설치 판정용)
  overlapsCell(bx, by, bz) {
    return this.forEachCell(this.pos.x, this.pos.y, this.pos.z, (x, y, z) => x === bx && y === by && z === bz);
  }

  // 반환값: 착지했을 때의 낙하 속도 (없으면 0)
  update(dt, input) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let fx = 0, fz = 0;
    const f = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const r = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    fx = -sin * f + cos * r;
    fz = -cos * f - sin * r;
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx = fx / len * SPEED; fz = fz / len * SPEED; }

    const k = 1 - Math.exp(-dt * (this.onGround || this.onLadder ? 14 : 3));
    this.vel.x += (fx - this.vel.x) * k;
    this.vel.z += (fz - this.vel.z) * k;

    const wasLadder = this.onLadder;
    this.onLadder = this.touchingLadder();
    if (this.onLadder) {
      if (input.jump) this.vel.y = CLIMB;
      else if (input.down) this.vel.y = -CLIMB;
      else this.vel.y = 0;
    } else {
      if (wasLadder && input.jump) this.vel.y = Math.max(this.vel.y, 5.5); // 사다리 꼭대기에서 올라서기
      this.vel.y -= GRAVITY * dt;
      if (input.jump && this.onGround) this.vel.y = JUMP;
    }
    this.vel.y = Math.max(this.vel.y, -40);

    let landed = 0;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt / 0.35));
    const sdt = dt / steps;
    this.onGround = false;
    for (let s = 0; s < steps; s++) {
      const hitX = this.moveAxis('x', this.vel.x * sdt);
      const hitZ = this.moveAxis('z', this.vel.z * sdt);
      const vy = this.vel.y;
      if (this.moveAxis('y', vy * sdt) && vy < 0) { this.onGround = true; landed = Math.max(landed, -vy); }
      // 자동 점프: 걷다가 1칸 턱에 막히면 올라선다
      if ((hitX || hitZ) && this.onGroundCheck() && !this.onLadder && len > 0) {
        const tx = this.pos.x + Math.sign(fx) * 0.35 * (hitX ? 1 : 0);
        const tz = this.pos.z + Math.sign(fz) * 0.35 * (hitZ ? 1 : 0);
        if (!this.collides(tx, this.pos.y + 1.05, tz) && !this.collides(this.pos.x, this.pos.y + 1.05, this.pos.z)) this.vel.y = 7;
      }
    }
    if (!this.onGround) this.onGround = this.onGroundCheck();
    return this.onLadder ? 0 : landed;
  }

  onGroundCheck() { return this.collides(this.pos.x, this.pos.y - 0.05, this.pos.z); }

  moveAxis(axis, d) {
    if (d === 0) return false;
    this.pos[axis] += d;
    if (!this.collides()) return false;
    const e = 1e-3;
    if (axis === 'y') {
      if (d < 0) this.pos.y = Math.floor(this.pos.y) + 1;
      else this.pos.y = Math.floor(this.pos.y + this.h) - this.h - e;
    } else {
      const p = this.pos[axis];
      if (d > 0) this.pos[axis] = Math.floor(p + this.hw) - this.hw - e;
      else this.pos[axis] = Math.floor(p - this.hw) + 1 + this.hw + e;
    }
    this.vel[axis] = 0;
    return true;
  }
}
