// 계정/저장 API 로직. 저장소(store)만 바꿔 끼우면 로컬 서버(파일)와 Vercel(Postgres)에서 똑같이 동작한다.
//
// store 인터페이스 (모두 async):
//   getUser(name) → { salt, hash } | null
//   createUser(name, rec) → true (새로 만듦) | false (이미 있음)
//   getSession(token) → name | null
//   setSession(token, name), delSession(token)
//   getSave(name) → object | null, putSave(name, save), delSave(name)
//   hit(key) → 최근 1분 동안의 시도 횟수 (이번 시도 포함)
//   leaderboard(n) → { gold: [{ user, value }], depth: [{ user, value }] }
import crypto from 'node:crypto';

const NAME_RE = /^[A-Za-z0-9가-힣_]{2,16}$/;
const hashPw = (pw, salt) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, 64, (e, k) => (e ? rej(e) : res(k.toString('hex')))));

const ok = body => ({ status: 200, body });
const err = (status, error) => ({ status, body: { error } });

async function authUser(store, headers) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(headers.authorization || '');
  if (!m) return null;
  const user = await store.getSession(m[1]);
  return user ? { user, token: m[1] } : null;
}

// route: 'register' | 'login' | 'me' | 'logout' | 'save' | 'health'
export async function handle(store, { method, route, headers, body }) {
  try {
    if (route === 'health') return ok({ ok: true, game: 'deep-core' });
    // 순위: 로그인 없이 누구나 볼 수 있다 (아이디, 골드, 최고 깊이만)
    if (route === 'leaderboard' && method === 'GET') return ok(await store.leaderboard(10));

    if (route === 'register' && method === 'POST') {
      const { user, password } = body || {};
      if (typeof user !== 'string' || !NAME_RE.test(user)) return err(400, '아이디는 2~16자의 한글, 영문, 숫자, _ 만 쓸 수 있어요');
      if (typeof password !== 'string' || password.length < 4 || password.length > 100) return err(400, '비밀번호는 4자 이상이어야 해요');
      const salt = crypto.randomBytes(16).toString('hex');
      const created = await store.createUser(user, { salt, hash: await hashPw(password, salt), created: Date.now() });
      if (!created) return err(409, '이미 있는 아이디예요');
      const token = crypto.randomBytes(32).toString('hex');
      await store.setSession(token, user);
      return ok({ user, token });
    }

    if (route === 'login' && method === 'POST') {
      const { user, password } = body || {};
      if (typeof user !== 'string' || typeof password !== 'string') return err(400, '아이디와 비밀번호를 입력해 주세요');
      if ((await store.hit(`login:${user}`)) > 10) return err(429, '시도가 너무 많아요. 잠시 후 다시 해 주세요');
      const u = await store.getUser(user);
      const good = u && crypto.timingSafeEqual(Buffer.from(await hashPw(password, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
      if (!good) return err(401, '아이디 또는 비밀번호가 틀렸어요');
      const token = crypto.randomBytes(32).toString('hex');
      await store.setSession(token, user);
      return ok({ user, token });
    }

    const a = await authUser(store, headers);
    if (!a) return err(401, '다시 로그인해 주세요');

    if (route === 'me' && method === 'GET') return ok({ user: a.user });
    if (route === 'logout' && method === 'POST') { await store.delSession(a.token); return ok({ ok: true }); }
    if (route === 'save') {
      if (method === 'GET') return ok({ save: await store.getSave(a.user) });
      if (method === 'PUT') {
        const save = body && body.save;
        if (!save || typeof save !== 'object') return err(400, '저장 데이터가 없어요');
        await store.putSave(a.user, save);
        return ok({ ok: true });
      }
      if (method === 'DELETE') { await store.delSave(a.user); return ok({ ok: true }); }
    }
    return err(404, '없는 요청이에요');
  } catch (e) {
    console.error(e);
    return err(500, '서버 오류가 났어요. 잠시 후 다시 해 주세요');
  }
}
