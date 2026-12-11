const db = require('../lib/db');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const key = (req.query && req.query.key ? String(req.query.key) : '').trim();
  if (!key || !/^[a-z0-9_-]{2,64}$/i.test(key)) {
    return res.status(400).json({ error: 'Invalid or missing snapshot key' });
  }

  if (req.method === 'GET') {
    const snap = await db.getSnapshot(key);
    if (!snap) return res.status(404).json({ error: 'Snapshot not found' });
    res.setHeader('X-Cache', 'DB-HIT');
    return res.status(200).json(snap.payload);
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { body = null; }
    }
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    const ok = await db.saveSnapshot(key, body, 'bengkel_live_sync');
    return res.status(ok ? 200 : 500).json({ ok, key });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
