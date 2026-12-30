// 16x16 픽셀아트 텍스처를 캔버스로 직접 그린다 (외부 에셋 없음)
import * as THREE from 'three';
import { TILE } from './blocks.js';
import { makeRng } from './noise.js';

const T = 16;
export const ATLAS_COLS = 8, ATLAS_ROWS = 3;

const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (c, k = 1) => `rgb(${clamp(c[0] * k)},${clamp(c[1] * k)},${clamp(c[2] * k)})`;

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeAtlas(seed = 7) {
  const cv = document.createElement('canvas');
  cv.width = T * ATLAS_COLS;
  cv.height = T * ATLAS_ROWS;
  const ctx = cv.getContext('2d');
  const rng = makeRng(seed);
  const ri = n => Math.floor(rng() * n);

  const tile = (t, fn) => {
    const ox = (t % ATLAS_COLS) * T, oy = Math.floor(t / ATLAS_COLS) * T;
    const put = (x, y, c) => {
      if (x < 0 || y < 0 || x >= T || y >= T) return;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    };
    fn(put);
  };
  const fill = (put, base, amt) => {
    const b = hex(base);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) put(x, y, rgb(b, 1 - amt + rng() * amt * 2));
  };
  const specks = (put, color, n) => { for (let i = 0; i < n; i++) put(ri(T), ri(T), color); };
  const cracks = (put, color, n, len) => {
    for (let i = 0; i < n; i++) {
      let x = ri(T), y = ri(T);
      for (let k = 0; k < len; k++) { put(x, y, color); x += ri(3) - 1; y += ri(3) - 1; }
    }
  };
  const clusters = (put, cols, n) => {
    for (let i = 0; i < n; i++) {
      const cx = 2 + ri(12), cy = 2 + ri(12);
      const size = 4 + ri(4);
      const px = [];
      for (let k = 0; k < size; k++) px.push([cx + ri(3) - 1, cy + ri(3) - 1]);
      for (const [x, y] of px) put(x + 1, y + 1, 'rgba(0,0,0,0.45)'); // 아래 그림자 → 박힌 느낌
      for (const [x, y] of px) put(x, y, cols[ri(cols.length - 1)]);
      put(cx, cy, cols[cols.length - 1]); // 반짝이는 하이라이트
      put(cx - 1, cy - 1, cols[cols.length - 1]);
    }
  };

  const dirt = put => { fill(put, '#7a5232', 0.12); specks(put, '#5c3b20', 18); specks(put, '#94683f', 10); };
  const blotch = (put, color, n) => {
    for (let i = 0; i < n; i++) {
      const cx = ri(T), cy = ri(T);
      for (let y = -1; y <= 1; y++) for (let x = -2; x <= 1; x++) if (rng() < 0.7) put(cx + x, cy + y, color);
    }
  };
  const stone = put => { fill(put, '#80808a', 0.08); blotch(put, '#767680', 3); cracks(put, '#5e5e68', 4, 4); specks(put, '#9a9aa4', 8); };
  const deep = put => { fill(put, '#4b4c5c', 0.1); blotch(put, '#42434f', 3); cracks(put, '#34343f', 3, 5); specks(put, '#5d5f72', 8); };
  const crystalRock = put => { fill(put, '#3a2d52', 0.12); specks(put, '#5b4785', 10); specks(put, '#2a2040', 10); };
  const hotRock = put => {
    fill(put, '#3e1f1c', 0.14);
    for (let i = 0; i < 3; i++) {
      let x = ri(T), y = ri(T);
      for (let k = 0; k < 7; k++) { put(x, y, k % 3 === 0 ? '#ffb347' : '#ff6a1a'); x += ri(3) - 1; y += 1; }
    }
  };

  tile(TILE.DIRT, dirt);
  tile(TILE.GRASS_TOP, put => { fill(put, '#5aa33f', 0.12); specks(put, '#4a8c33', 20); specks(put, '#73bd52', 12); });
  tile(TILE.GRASS_SIDE, put => {
    dirt(put);
    for (let x = 0; x < T; x++) {
      const h = 3 + ri(3);
      for (let y = 0; y < h; y++) put(x, y, rgb(hex('#5aa33f'), 0.9 + rng() * 0.2));
      put(x, h, '#477f30');
    }
  });
  tile(TILE.STONE, stone);
  tile(TILE.DEEP, deep);
  tile(TILE.CRYSTAL_ROCK, crystalRock);
  tile(TILE.HOT_ROCK, hotRock);
  tile(TILE.BEDROCK, put => { fill(put, '#2a2a2e', 0.2); specks(put, '#151517', 20); specks(put, '#3d3d44', 14); });
  tile(TILE.PLANK, put => {
    fill(put, '#a8773f', 0.06);
    for (let y = 0; y < T; y += 4) for (let x = 0; x < T; x++) put(x, y, '#6e4a24');
    for (let r = 0; r < 4; r++) { const sx = (r * 5 + 3) % T; for (let y = r * 4 + 1; y < r * 4 + 4; y++) put(sx, y, '#7d5429'); }
    specks(put, '#8f6233', 10);
  });
  tile(TILE.COAL, put => { stone(put); clusters(put, ['#1a1a1a', '#2e2e2e', '#555'], 5); });
  tile(TILE.COPPER, put => { stone(put); clusters(put, ['#c76a32', '#e8925a', '#f6b98a'], 5); });
  tile(TILE.IRON, put => { stone(put); clusters(put, ['#a8826a', '#d9c2aa', '#f8eee2'], 5); });
  tile(TILE.SILVER, put => { deep(put); clusters(put, ['#9aa6b4', '#e4ecf4', '#ffffff'], 6); });
  tile(TILE.GOLD, put => { deep(put); clusters(put, ['#d9a520', '#ffd84d', '#fff6c0'], 5); });
  tile(TILE.DIAMOND, put => { fill(put, '#26262e', 0.12); clusters(put, ['#3fc6d8', '#8ff4ff', '#ffffff'], 6); });
  // 보석: 각진 원석 모양 + 하이라이트
  const gems = (put, cols, n, size = 2) => {
    for (let i = 0; i < n; i++) {
      const cx = 3 + ri(10), cy = 3 + ri(10);
      for (let y = -size; y <= size; y++) for (let x = -size; x <= size; x++) {
        if (Math.abs(x) + Math.abs(y) > size) continue;
        put(cx + x + 1, cy + y + 1, 'rgba(0,0,0,0.5)');
      }
      for (let y = -size; y <= size; y++) for (let x = -size; x <= size; x++) {
        if (Math.abs(x) + Math.abs(y) > size) continue;
        put(cx + x, cy + y, x + y < 0 ? cols[1] : cols[0]);
      }
      put(cx - 1, cy - 1, cols[2]); put(cx, cy - 1, cols[2]);
    }
  };
  tile(TILE.EMERALD, put => { crystalRock(put); gems(put, ['#109a5c', '#3cf0a0', '#e6fff4'], 4); });
  tile(TILE.RUBY, put => { hotRock(put); gems(put, ['#a8102c', '#ff3d5e', '#ffe0e6'], 4); });
  tile(TILE.STARCORE, put => {
    // 칠흑 같은 바탕에 별빛 결정과 무지개 반점
    fill(put, '#0c0a18', 0.2);
    specks(put, '#2a2050', 16);
    const rainbow = ['#ff5a7a', '#ffb02e', '#fff06a', '#5affb0', '#5ac8ff', '#b07cff'];
    for (let i = 0; i < 14; i++) put(ri(T), ri(T), rainbow[ri(rainbow.length)]);
    const star = (cx, cy, r) => {
      for (let k = -r; k <= r; k++) { put(cx + k, cy, '#fff6c8'); put(cx, cy + k, '#fff6c8'); }
      put(cx - 1, cy - 1, '#ffe08a'); put(cx + 1, cy + 1, '#ffe08a'); put(cx + 1, cy - 1, '#ffe08a'); put(cx - 1, cy + 1, '#ffe08a');
      put(cx, cy, '#ffffff');
    };
    star(8, 8, 4); star(3, 3, 1); star(13, 4, 2); star(4, 13, 2); star(12, 12, 1);
  });
  tile(TILE.CRYSTAL, put => {
    crystalRock(put);
    for (let i = 0; i < 4; i++) {
      const x0 = 2 + ri(11), y0 = 4 + ri(10), len = 3 + ri(4);
      for (let k = 0; k < len; k++) { put(x0 + k, y0 - k, '#b07cff'); put(x0 + k + 1, y0 - k, '#d9b8ff'); }
      put(x0 + len, y0 - len, '#ffffff');
    }
  });

  tile(TILE.COBBLE, put => {
    fill(put, '#57534f', 0.05); // 줄눈
    const stones = [[0, 0, 6, 5], [6, 0, 5, 4], [11, 0, 5, 6], [0, 5, 4, 5], [4, 5, 7, 5], [11, 6, 5, 4], [0, 10, 6, 6], [6, 10, 5, 6], [11, 10, 5, 6]];
    for (const [sx, sy, w, h] of stones) {
      const base = hex(['#9a948c', '#8d877f', '#a39d93', '#88837c'][ri(4)]);
      for (let y = sy + 1; y < sy + h; y++) for (let x = sx + 1; x < sx + w; x++) {
        let k = 0.92 + rng() * 0.16;
        if (y === sy + 1 || x === sx + 1) k += 0.12;
        if (y === sy + h - 1 || x === sx + w - 1) k -= 0.16;
        put(x, y, rgb(base, k));
      }
    }
  });

  // 보강된 갱도 벽: 짙은 석벽 + 굵은 나무 버팀목 + 쇠못 (캘 수 없음)
  tile(TILE.MINEWALL, put => {
    fill(put, '#3e3a36', 0.05);
    const bricks = [[0, 0, 8, 4], [8, 0, 8, 4], [4, 4, 8, 4], [0, 4, 4, 4], [12, 4, 4, 4], [0, 8, 8, 4], [8, 8, 8, 4], [4, 12, 8, 4], [0, 12, 4, 4], [12, 12, 4, 4]];
    for (const [sx, sy, w, h] of bricks) {
      const base = hex(['#6b655e', '#5f5a54', '#736c64'][ri(3)]);
      for (let y = sy + 1; y < sy + h; y++) for (let x = sx + 1; x < sx + w; x++) put(x, y, rgb(base, 0.9 + rng() * 0.15 - (y === sy + h - 1 ? 0.15 : 0)));
    }
    // 가로·세로 버팀목
    for (let x = 0; x < 16; x++) for (const y of [6, 7, 8, 9]) put(x, y, rgb(hex('#8a5f34'), (y === 6 ? 1.15 : y === 9 ? 0.7 : 1) * (0.92 + rng() * 0.12)));
    for (let y = 0; y < 16; y++) for (const x of [0, 1, 14, 15]) put(x, y, rgb(hex('#7a5230'), (x === 0 || x === 14 ? 1.12 : 0.75) * (0.92 + rng() * 0.12)));
    for (const [x, y] of [[1, 7], [14, 7], [1, 2], [14, 2], [1, 13], [14, 13]]) put(x, y, '#c9c4b8');
  });

  // 블록 가장자리 음영: 위·왼쪽은 밝게, 아래·오른쪽은 어둡게 → 블록 경계가 또렷해진다
  const bevel = (t, k) => {
    const ox = (t % ATLAS_COLS) * T, oy = Math.floor(t / ATLAS_COLS) * T;
    const img = ctx.getImageData(ox, oy, T, T);
    const d = img.data;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      let f = 1;
      if (y === 0 || x === 0) f = 1 + 0.14 * k;
      else if (y === T - 1 || x === T - 1) f = 1 - 0.3 * k;
      else if (y === 1 || x === 1) f = 1 + 0.05 * k;
      else if (y === T - 2 || x === T - 2) f = 1 - 0.1 * k;
      if (f === 1) continue;
      const i = (y * T + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = clamp(d[i + c] * f);
    }
    ctx.putImageData(img, ox, oy);
  };
  for (const t of [TILE.STONE, TILE.DEEP, TILE.CRYSTAL_ROCK, TILE.HOT_ROCK, TILE.BEDROCK, TILE.COAL, TILE.COPPER, TILE.IRON, TILE.GOLD, TILE.DIAMOND, TILE.CRYSTAL, TILE.SILVER, TILE.EMERALD, TILE.RUBY, TILE.MINEWALL]) bevel(t, 1);
  for (const t of [TILE.DIRT, TILE.PLANK, TILE.GRASS_TOP, TILE.GRASS_SIDE]) bevel(t, 0.45);

  return toTexture(cv);
}

export function makeLadderTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = T;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(2, 0, 2, T);
  ctx.fillRect(12, 0, 2, T);
  ctx.fillStyle = '#b07a42';
  for (let y = 1; y < T; y += 4) ctx.fillRect(2, y, 12, 2);
  ctx.fillStyle = '#5e3c1c';
  for (let y = 1; y < T; y += 4) ctx.fillRect(2, y + 1, 12, 1);
  return toTexture(cv);
}

export function makeCrackTextures(stages = 5) {
  const rng = makeRng(99);
  const cv = document.createElement('canvas');
  cv.width = cv.height = T;
  const ctx = cv.getContext('2d');
  const out = [];
  for (let s = 0; s < stages; s++) {
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    for (let i = 0; i < 2 + s; i++) {
      let x = 8 + Math.floor(rng() * 3) - 1, y = 8 + Math.floor(rng() * 3) - 1;
      const dx = Math.floor(rng() * 3) - 1 || 1, dy = Math.floor(rng() * 3) - 1;
      for (let k = 0; k < 3 + s * 2; k++) {
        ctx.fillRect(x, y, 1, 1);
        x += rng() < 0.6 ? dx : Math.floor(rng() * 3) - 1;
        y += rng() < 0.6 ? dy : Math.floor(rng() * 3) - 1;
      }
    }
    const copy = document.createElement('canvas');
    copy.width = copy.height = T;
    copy.getContext('2d').drawImage(cv, 0, 0);
    out.push(toTexture(copy));
  }
  return out;
}

// 흐르는 용암 (반복 타일)
export function makeLavaTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const ctx = cv.getContext('2d');
  const rng = makeRng(31);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const w = Math.sin(x * 0.4 + Math.sin(y * 0.3) * 2) + Math.sin(y * 0.35 + x * 0.1) + rng() * 0.6;
      const t = Math.max(0, Math.min(1, (w + 2) / 4));
      const r = 200 + t * 55, g = 40 + t * 170, b = 10 + t * 60;
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = toTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 넓은 땅에 반복해서 까는 풀 텍스처
export function makeGrassTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = T;
  const ctx = cv.getContext('2d');
  const rng = makeRng(5);
  const b = hex('#5aa33f');
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    ctx.fillStyle = rgb(b, 0.85 + rng() * 0.3);
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = toTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 연기·먼지용 부드러운 원
export function makeSoftDot() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSignTexture(text, bg = '#6e4a24', fg = '#fff3d6') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#3d2712';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
