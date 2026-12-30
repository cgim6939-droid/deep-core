// 딥 코어 로컬 서버: 정적 파일 + 계정/저장 API
// 계정과 저장 데이터는 data/ 폴더에 JSON 으로 남는다 (git 에는 올리지 않음).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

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
const sessions = readJson(SESSIONS, {}); // 토큰 → { user, created }

const NAME_RE = /^[A-Za-z0-9가-힣_]{2,16}$/;
const saveFile = user => path.join(SAVES, `${Buffer.from(user).toString('hex')}.json`);
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');

function newSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions[token] = { user, created: Date.now() };
  writeJson(SESSIONS, sessions);
  return token;
}

function authUser(req) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '');
  const s = m && sessions[m[1]];
  return s && users[s.user] ? { user: s.user, token: m[1] } : null;
}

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

// 로그인 시도 제한 (아이디별, 1분에 10번)
const attempts = new Map();
function tooMany(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter(t => now - t < 60000);
  list.push(now);
  attempts.set(key, list);
  return list.length > 10;
}

async function handleApi(req, res, p) {
  try {
    if (p === '/api/health') return send(res, 200, { ok: true, game: 'deep-core' });
    if (p === '/api/register' && req.method === 'POST') {
      const { user, password } = await readBody(req);
      if (typeof user !== 'string' || !NAME_RE.test(user)) return send(res, 400, { error: '아이디는 2~16자의 한글, 영문, 숫자, _ 만 쓸 수 있어요' });
      if (typeof password !== 'string' || password.length < 4 || password.length > 100) return send(res, 400, { error: '비밀번호는 4자 이상이어야 해요' });
      if (users[user]) return send(res, 409, { error: '이미 있는 아이디예요' });
      const salt = crypto.randomBytes(16).toString('hex');
      users[user] = { salt, hash: hashPw(password, salt), created: Date.now() };
      writeJson(USERS, users);
      return send(res, 200, { user, token: newSession(user) });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const { user, password } = await readBody(req);
      if (typeof user !== 'string' || typeof password !== 'string') return send(res, 400, { error: '아이디와 비밀번호를 입력해 주세요' });
      if (tooMany(user)) return send(res, 429, { error: '시도가 너무 많아요. 잠시 후 다시 해 주세요' });
      const u = users[user];
      const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(password, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
      if (!ok) return send(res, 401, { error: '아이디 또는 비밀번호가 틀렸어요' });
      return send(res, 200, { user, token: newSession(user) });
    }

    const a = authUser(req);
    if (!a) return send(res, 401, { error: '다시 로그인해 주세요' });

    if (p === '/api/me' && req.method === 'GET') return send(res, 200, { user: a.user });
    if (p === '/api/logout' && req.method === 'POST') {
      delete sessions[a.token];
      writeJson(SESSIONS, sessions);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/save') {
      const file = saveFile(a.user);
      if (req.method === 'GET') return send(res, 200, { save: readJson(file, null) });
      if (req.method === 'PUT') {
        const { save } = await readBody(req);
        if (!save || typeof save !== 'object') return send(res, 400, { error: '저장 데이터가 없어요' });
        writeJson(file, save);
        return send(res, 200, { ok: true });
      }
      if (req.method === 'DELETE') { fs.rmSync(file, { force: true }); return send(res, 200, { ok: true }); }
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    return send(res, 400, { error: e.message === 'too big' ? '저장 데이터가 너무 커요' : '잘못된 요청이에요' });
  }
}

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); res.end(); return; }
  if (p.startsWith('/api/')) { handleApi(req, res, p); return; }
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  // 데이터 폴더와 숨김 파일은 내보내지 않는다
  if (!file.startsWith(root + path.sep) || file.startsWith(DATA) || p.split('/').some(s => s.startsWith('.'))) { res.writeHead(403); res.end(); return; }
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
