// 딥 코어 로컬 서버: 정적 파일 + 계정/저장 API
// 계정과 저장 데이터는 data/ 폴더에 JSON 으로 남는다 (git 에는 올리지 않음).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { handle } from './lib/core.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5173;
const DATA = path.join(root, 'data');
const SAVES = path.join(DATA, 'saves');
fs.mkdirSync(SAVES, { recursive: true });

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

// ---------- 작은 JSON 저장소 ----------
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeJson = (file, data) => {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
};
const USERS = path.join(DATA, 'users.json');
const SESSIONS = path.join(DATA, 'sessions.json');
const users = readJson(USERS, {});       // 아이디 → { salt, hash, created }
const sessions = readJson(SESSIONS, {});
const feedList = []; let feedId = 0; // 희귀 광석 소식 (메모리에만) // 토큰 → { user, created }

const saveFile = user => path.join(SAVES, `${Buffer.from(user).toString('hex')}.json`);

// 로컬용 저장소: data/ 폴더의 JSON 파일 (Vercel 에서는 lib/pgstore.js 를 쓴다)
const attempts = new Map();
const fileStore = {
  async getUser(name) { return users[name] || null; },
  async createUser(name, rec) {
    if (users[name]) return false;
    users[name] = rec;
    writeJson(USERS, users);
    return true;
  },
  async getSession(token) { const s = sessions[token]; return s && users[s.user] ? s.user : null; },
  async setSession(token, user) { sessions[token] = { user, created: Date.now() }; writeJson(SESSIONS, sessions); },
  async delSession(token) { delete sessions[token]; writeJson(SESSIONS, sessions); },
  async getSave(name) { return readJson(saveFile(name), null); },
  async putSave(name, save) { writeJson(saveFile(name), save); },
  async delSave(name) { fs.rmSync(saveFile(name), { force: true }); },
  async addFeed(name, ore, t) {
    feedList.push({ id: ++feedId, user: name, ore, t });
    while (feedList.length > 100) feedList.shift();
  },
  async feed(n) {
    const since = Date.now() - 600000;
    return feedList.filter(e => e.t > since).slice(-n).reverse();
  },
  async leaderboard(n) {
    const rows = [];
    for (const f of fs.existsSync(SAVES) ? fs.readdirSync(SAVES) : []) {
      if (!f.endsWith('.json')) continue;
      const save = readJson(path.join(SAVES, f), null);
      if (!save) continue;
      rows.push({ user: Buffer.from(f.slice(0, -5), 'hex').toString(), gold: Number(save.gold) || 0, depth: Number(save.maxDepth) || 0 });
    }
    const top = key => [...rows].sort((a, b) => b[key] - a[key]).slice(0, n).map(r => ({ user: r.user, value: r[key] }));
    return { gold: top('gold'), depth: top('depth') };
  },
  async hit(key) {
    const now = Date.now();
    const list = (attempts.get(key) || []).filter(t => now - t < 60000);
    list.push(now);
    attempts.set(key, list);
    return list.length;
  },
};

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('too big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

const send = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};

async function handleApi(req, res, p) {
  let body = null;
  if (req.method === 'POST' || req.method === 'PUT') {
    try { body = await readBody(req); }
    catch (e) { return send(res, 400, { error: e.message === 'too big' ? '저장 데이터가 너무 커요' : '잘못된 요청이에요' }); }
  }
  const r = await handle(fileStore, { method: req.method, route: p.slice('/api/'.length), headers: req.headers, body });
  send(res, r.status, r.body);
}

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); res.end(); return; }
  if (p.startsWith('/api/')) { handleApi(req, res, p); return; }
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  // 데이터 폴더와 숨김 파일은 내보내지 않는다
  if (!file.startsWith(root + path.sep) || file.startsWith(DATA) || /^\/(lib|api|node_modules)\//.test(p) || p.split('/').some(s => s.startsWith('.'))) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
});

// 포트가 이미 쓰이고 있으면 다음 포트로 (예: 다른 게임 서버가 5173 을 쓰는 중)
let tryPort = port;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && tryPort < port + 10) {
    console.log(`포트 ${tryPort} 은(는) 이미 쓰이는 중이라 ${tryPort + 1} 로 바꿔요`);
    server.listen(++tryPort);
  } else throw e;
});
server.on('listening', () => {
  const url = `http://localhost:${tryPort}`;
  console.log(`딥 코어 실행 중: ${url}`);
  if (tryPort !== 5173) console.log('참고: 예전 게스트 저장은 5173 포트 주소에만 있어요. 옮기려면 5173 을 쓰는 다른 서버를 끄고 다시 실행하세요.');
  if (process.env.OPEN_BROWSER === '1') {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
});
server.listen(tryPort);
