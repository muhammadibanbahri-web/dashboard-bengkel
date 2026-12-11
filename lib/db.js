const https = require('https');

let _neonClient = null;
let _schemaReady = false;

function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

function getSqlRunner() {
  const connStr = getDatabaseUrl();
  if (!connStr) return null;

  if (!_neonClient) {
    try {
      const { neon } = require('@neondatabase/serverless');
      _neonClient = neon(connStr);
    } catch (e) {
      // Fallback: Neon HTTP SQL endpoint using built-in https (works without node_modules)
      _neonClient = async (queryText, params = []) => {
        const parsed = new URL(connStr);
        const body = JSON.stringify({ query: queryText, params });
        return new Promise((resolve, reject) => {
          const req = https.request({
            hostname: parsed.hostname,
            port: 443,
            path: '/sql',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Neon-Connection-String': connStr,
              'Content-Length': Buffer.byteLength(body)
            }
          }, (res) => {
            let raw = '';
            res.on('data', chunk => raw += chunk);
            res.on('end', () => {
              if (res.statusCode < 200 || res.statusCode >= 300) {
                return reject(new Error(`Neon SQL HTTP ${res.statusCode}: ${raw}`));
              }
              try {
                const json = JSON.parse(raw);
                resolve(json.rows || []);
              } catch (err) {
                reject(err);
              }
            });
          });
          req.on('error', reject);
          req.write(body);
          req.end();
        });
      };
    }
  }
  return _neonClient;
}

async function execQuery(queryText, params = []) {
  const runner = getSqlRunner();
  if (!runner) return null;
  if (typeof runner.query === 'function') {
    return runner.query(queryText, params);
  }
  return runner(queryText, params);
}

async function ensureSchema() {
  if (_schemaReady) return true;
  if (!getDatabaseUrl()) return false;
  await execQuery(`
    CREATE TABLE IF NOT EXISTS dashboard_snapshots (
      key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      source TEXT DEFAULT 'google_sheets',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  _schemaReady = true;
  return true;
}

async function getSnapshot(key) {
  if (!getDatabaseUrl()) return null;
  try {
    await ensureSchema();
    const rows = await execQuery(
      'SELECT payload, source, updated_at FROM dashboard_snapshots WHERE key = $1 LIMIT 1',
      [key]
    );
    if (rows && rows.length > 0 && rows[0].payload) {
      return {
        payload: rows[0].payload,
        source: rows[0].source,
        updated_at: rows[0].updated_at
      };
    }
  } catch (err) {
    console.warn(`[DB] getSnapshot(${key}) warning:`, err.message);
  }
  return null;
}

async function saveSnapshot(key, payload, source = 'google_sheets') {
  if (!getDatabaseUrl()) return false;
  try {
    await ensureSchema();
    await execQuery(
      `INSERT INTO dashboard_snapshots (key, payload, source, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (key) DO UPDATE SET
         payload = EXCLUDED.payload,
         source = EXCLUDED.source,
         updated_at = NOW()`,
      [key, JSON.stringify(payload), source]
    );
    return true;
  } catch (err) {
    console.warn(`[DB] saveSnapshot(${key}) warning:`, err.message);
    return false;
  }
}

module.exports = {
  hasDatabase: () => Boolean(getDatabaseUrl()),
  ensureSchema,
  getSnapshot,
  saveSnapshot
};
