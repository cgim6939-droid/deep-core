// Vercel 함수: /api/* 요청을 모두 받아 lib/core.js 로 넘긴다 (vercel.json 의 rewrite)
import { handle } from '../lib/core.js';
import { pgStore } from '../lib/pgstore.js';

export default async function handler(req, res) {
  // 로컬(start.bat 등)에서 연 게임도 이 계정 서버를 쓴다. 쿠키 없이 Bearer 토큰만 쓰므로 모든 출처 허용.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  const route = String(req.query.route || '').replace(/^\/+|\/+$/g, '');
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const r = await handle(pgStore, { method: req.method, route, headers: req.headers, body });
  res.setHeader('Cache-Control', 'no-store');
  res.status(r.status).json(r.body);
}
