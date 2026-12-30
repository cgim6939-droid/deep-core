// Vercel 배포용 저장소: Neon Postgres
import { neon } from '@neondatabase/serverless';

let sql = null, ready = null;
function db() {
  if (!sql) sql = neon(process.env.DATABASE_URL);
  // 처음 한 번 표를 만든다
  if (!ready) ready = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS dc_users (name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, created BIGINT NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS dc_sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, created BIGINT NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS dc_saves (name TEXT PRIMARY KEY, data JSONB NOT NULL, updated BIGINT NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS dc_attempts (key TEXT NOT NULL, at BIGINT NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS dc_feed (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, ore TEXT NOT NULL, t BIGINT NOT NULL)`;
  })().catch(e => { ready = null; throw e; });
  return ready.then(() => sql);
}

export const pgStore = {
  async getUser(name) {
    const s = await db();
    const r = await s`SELECT salt, hash FROM dc_users WHERE name = ${name}`;
    return r[0] || null;
  },
  async createUser(name, { salt, hash, created }) {
    const s = await db();
    const r = await s`INSERT INTO dc_users (name, salt, hash, created) VALUES (${name}, ${salt}, ${hash}, ${created}) ON CONFLICT (name) DO NOTHING RETURNING name`;
    return r.length > 0;
  },
  async getSession(token) {
    const s = await db();
    const r = await s`SELECT name FROM dc_sessions WHERE token = ${token}`;
    return r[0] ? r[0].name : null;
  },
  async setSession(token, name) {
    const s = await db();
    await s`INSERT INTO dc_sessions (token, name, created) VALUES (${token}, ${name}, ${Date.now()})`;
  },
  async delSession(token) {
    const s = await db();
    await s`DELETE FROM dc_sessions WHERE token = ${token}`;
  },
  async getSave(name) {
    const s = await db();
    const r = await s`SELECT data FROM dc_saves WHERE name = ${name}`;
    return r[0] ? r[0].data : null;
  },
  async putSave(name, save) {
    const s = await db();
    await s`INSERT INTO dc_saves (name, data, updated) VALUES (${name}, ${JSON.stringify(save)}::jsonb, ${Date.now()})
      ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated = EXCLUDED.updated`;
  },
  async delSave(name) {
    const s = await db();
    await s`DELETE FROM dc_saves WHERE name = ${name}`;
  },
  async addFeed(name, ore, t) {
    const s = await db();
    await s`INSERT INTO dc_feed (name, ore, t) VALUES (${name}, ${ore}, ${t})`;
    await s`DELETE FROM dc_feed WHERE t < ${t - 86400000}`;
  },
  async feed(n) {
    const s = await db();
    const rows = await s`SELECT id, name, ore, t FROM dc_feed WHERE t > ${Date.now() - 600000} ORDER BY id DESC LIMIT ${n}`;
    return rows.map(r => ({ id: Number(r.id), user: r.name, ore: r.ore, t: Number(r.t) }));
  },
  async leaderboard(n) {
    const s = await db();
    const gold = await s`SELECT name AS uname, COALESCE(FLOOR((data->>'gold')::numeric), 0) AS value FROM dc_saves ORDER BY value DESC, updated ASC LIMIT ${n}`;
    const depth = await s`SELECT name AS uname, COALESCE(FLOOR((data->>'maxDepth')::numeric), 0) AS value FROM dc_saves ORDER BY value DESC, updated ASC LIMIT ${n}`;
    const fix = rows => rows.map(r => ({ user: r.uname, value: Number(r.value) }));
    return { gold: fix(gold), depth: fix(depth) };
  },
  async hit(key) {
    const s = await db();
    const now = Date.now();
    await s`DELETE FROM dc_attempts WHERE at < ${now - 60000}`;
    await s`INSERT INTO dc_attempts (key, at) VALUES (${key}, ${now})`;
    const r = await s`SELECT count(*)::int AS n FROM dc_attempts WHERE key = ${key}`;
    return r[0].n;
  },
};
