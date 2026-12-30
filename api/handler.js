// Vercel 함수: /api/* 요청을 모두 받아 lib/core.js 로 넘긴다 (vercel.json 의 rewrite)
import { handle } from '../lib/core.js';
import { pgStore } from '../lib/pgstore.js';

export default async function handler(req, res) {
  const route = String(req.query.route || '').replace(/^\/+|\/+$/g, '');
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const r = await handle(pgStore, { method: req.method, route, headers: req.headers, body });
  res.setHeader('Cache-Control', 'no-store');
  res.status(r.status).json(r.body);
}
