// 계정과 저장소: 로그인하면 서버에, 게스트면 이 브라우저(localStorage)에 저장한다.
// 예전 버전의 저장(deepcore-save-v1)은 지우지 않고, 처음 로그인할 때 계정으로 옮긴다.

const LEGACY_KEY = 'deepcore-save-v1';   // 게스트 저장 (예전 버전과 같은 키)
const AUTH_KEY = 'deepcore-auth';
const MOVED_KEY = 'deepcore-legacy-moved';
const userKey = name => `deepcore-save-u-${name}`; // 계정 저장의 로컬 사본

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
};
const parse = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

// 계정 서버: 어디서 열든(배포 사이트, start.bat, Live Server …) 온라인 계정 서버를 함께 쓴다.
// 인터넷이 안 되면 같은 주소의 로컬 서버(start.bat)를 쓴다.
const ONLINE = 'https://deep-core-snowy.vercel.app';
let BASE = location.origin === ONLINE ? '' : ONLINE;

async function api(path, { method = 'GET', body, token } = {}) {
  path = BASE + path;
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('계정 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  }
  const data = await res.json().catch(() => null);
  // 응답이 JSON 이 아니면 딥 코어 서버가 아닌 곳(Live Server, 다른 게임 서버 등)에서 열린 것
  if (!data) throw new Error(NOT_GAME_SERVER);
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

const NOT_GAME_SERVER = '계정 서버 응답이 이상해요. 잠시 후 다시 해 주세요.';

async function healthy(base) {
  try {
    const r = await fetch(base + '/api/health', { cache: 'no-store' });
    const d = await r.json();
    return !!d && d.game === 'deep-core';
  } catch { return false; }
}

// 로그인 기능을 쓸 수 있는 계정 서버를 고른다 (온라인 우선, 안 되면 로컬)
export async function checkServer() {
  if (await healthy(ONLINE === location.origin ? '' : ONLINE)) { BASE = ONLINE === location.origin ? '' : ONLINE; return true; }
  if (await healthy('')) { BASE = ''; return true; }
  return false;
}

export const Storage = {
  user: null,     // 로그인한 아이디
  token: null,
  pushTimer: 0,
  pending: null,

  init() {
    const a = parse(ls.get(AUTH_KEY));
    if (a && a.user && a.token) { this.user = a.user; this.token = a.token; }
  },

  get isGuest() { return !this.user; },

  // 서버에 토큰이 아직 유효한지 확인
  async verify() {
    if (!this.token) return false;
    try { await api('/api/me', { token: this.token }); return true; } catch { this.forget(); return false; }
  },

  forget() { this.user = null; this.token = null; ls.del(AUTH_KEY); },

  async login(user, password, register = false) {
    const r = await api(register ? '/api/register' : '/api/login', { method: 'POST', body: { user, password } });
    this.user = r.user;
    this.token = r.token;
    ls.set(AUTH_KEY, JSON.stringify({ user: r.user, token: r.token }));
    return this.migrate();
  },

  async logout() {
    await this.flush();
    if (this.token) api('/api/logout', { method: 'POST', token: this.token }).catch(() => {});
    this.forget();
  },

  // 계정에 저장이 없으면 이 기기의 기존(게스트) 저장을 계정으로 옮긴다.
  // 서버 것과 로컬 사본 중 더 최근 것을 고른다.
  async migrate() {
    const remote = (await api('/api/save', { token: this.token })).save;
    const cache = parse(ls.get(userKey(this.user)));
    const legacy = parse(ls.get(LEGACY_KEY));
    let pick = remote, moved = false;
    if (cache && (!pick || (cache.savedAt || 0) > (pick.savedAt || 0))) pick = cache;
    // 기존 저장은 한 계정으로만 옮긴다 (원본은 지우지 않음)
    if (!pick && legacy && !ls.get(MOVED_KEY)) { pick = legacy; moved = true; ls.set(MOVED_KEY, this.user); }
    if (pick && pick !== remote) await api('/api/save', { method: 'PUT', token: this.token, body: { save: pick } });
    if (pick) ls.set(userKey(this.user), JSON.stringify(pick));
    return { moved, hasSave: !!pick };
  },

  // 현재 사용자(또는 게스트)의 저장 불러오기
  async load() {
    if (this.isGuest) return parse(ls.get(LEGACY_KEY));
    try {
      const remote = (await api('/api/save', { token: this.token })).save;
      const cache = parse(ls.get(userKey(this.user)));
      if (cache && (!remote || (cache.savedAt || 0) > (remote.savedAt || 0))) { this.queue(cache); return cache; }
      return remote;
    } catch {
      return parse(ls.get(userKey(this.user))); // 서버가 꺼져 있으면 로컬 사본
    }
  },

  async hasSave() {
    if (this.isGuest) return !!ls.get(LEGACY_KEY);
    return !!(await this.load());
  },

  hasLegacySave() { return !!ls.get(LEGACY_KEY); },

  save(data) {
    data.savedAt = Date.now();
    const json = JSON.stringify(data);
    if (this.isGuest) return ls.set(LEGACY_KEY, json);
    ls.set(userKey(this.user), json);
    this.queue(data);
    return true;
  },

  // 서버 전송은 몰아서 (2초 간격)
  queue(data) {
    this.pending = data;
    if (this.pushTimer) return;
    this.pushTimer = setTimeout(() => this.flush(), 2000);
  },

  async flush() {
    clearTimeout(this.pushTimer);
    this.pushTimer = 0;
    const data = this.pending;
    this.pending = null;
    if (!data || this.isGuest) return;
    try {
      await api('/api/save', { method: 'PUT', token: this.token, body: { save: data } });
      if (this.onSync) this.onSync(true);
    } catch {
      // 실패하면 잠시 뒤 다시 시도
      this.pending = this.pending || data;
      if (!this.pushTimer) this.pushTimer = setTimeout(() => this.flush(), 8000);
      if (this.onSync) this.onSync(false);
    }
  },

  // 희귀 광석 소식: 알리기 / 받아 오기
  announce(ore) {
    if (this.isGuest) return;
    api('/api/feed', { method: 'POST', token: this.token, body: { ore } }).catch(() => {});
  },
  async feed() {
    return api('/api/feed');
  },

  // 골드 / 최고 깊이 순위
  async leaderboard() {
    return api('/api/leaderboard');
  },

  clear() {
    if (this.isGuest) ls.del(LEGACY_KEY);
    else {
      ls.del(userKey(this.user));
      this.pending = null;
      api('/api/save', { method: 'DELETE', token: this.token }).catch(() => {});
    }
  },
};
