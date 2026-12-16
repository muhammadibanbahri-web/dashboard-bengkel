const https = require('https');
const fs = require('fs');
const path = require('path');

const SHEET_ID = '12MTilr_UnNUIS-mt7qMA_NAgUBInz2HT';
const GID_REKAP = '868811077';

let memoryCache = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000;

function fetchUrl(url, maxRedirects = 5, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) return reject(new Error('Too many redirects'));
    const req = https.get(url, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        return resolve(fetchUrl(res.headers.location, maxRedirects - 1, timeoutMs));
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

function parseCSVLine(text) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (c === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  const n = parseFloat(String(v).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function parseCarexRekapCsv(csvText) {
  const rows = csvText.split(/\r?\n/).map(parseCSVLine);
  const r0 = rows[0] || [];
  const r1 = rows[1] || [];

  const programs = [
    { key: 'carex', label: 'Care-X', headerMatch: /care-?x/i, fallbackStart: 1 },
    { key: 'winback', label: 'Win Back', headerMatch: /win\s*back/i, fallbackStart: 21 },
    { key: 'tcarextra', label: 'T-Care Xtra', headerMatch: /t-?care\s*xtra/i, fallbackStart: 41 },
    { key: 'leadsolx', label: 'Leads OLX', headerMatch: /leads\s*olx/i, fallbackStart: 61 }
  ];

  // Locate each program block start column dynamically from row 0 (where "Care-X", "Win Back", etc. sit)
  programs.forEach(p => {
    const idx = r0.findIndex(c => p.headerMatch.test(c || ''));
    p.startCol = idx >= 0 ? idx : p.fallbackStart;
    // Detect months for this block from row 1
    p.months = [];
    for (let c = p.startCol + 1; c < p.startCol + 20 && c < r1.length; c += 3) {
      const mName = (r1[c] || '').trim();
      if (mName && !/^kec/i.test(mName)) {
        p.months.push({ name: mName, col: c });
      }
    }
    if (p.months.length === 0) {
      ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'].forEach((m, i) => {
        p.months.push({ name: m, col: p.startCol + 1 + i * 3 });
      });
    }
  });

  const data = {};
  programs.forEach(p => {
    const districtRows = [];
    let foaTotalRow = null;

    for (let r = 3; r < rows.length; r++) {
      const row = rows[r] || [];
      const noRaw = (row[0] || '').trim();
      const kec = (row[p.startCol] || '').trim();
      if (!kec) continue;
      if (/^Fokus 8/i.test(kec) || /^by QTY/i.test(kec) || /^By Rasio/i.test(kec) || /^(Care-X|Win Back|T-Care Xtra|Kec\.)$/i.test(kec)) {
        break;
      }

      const isTotalFoa = /TOTAL\s*8\s*TARGET\s*FOA/i.test(kec);
      const monthsObj = {};
      let totPotensi = 0;
      let totCai = 0;

      p.months.forEach(m => {
        const pot = toNum(row[m.col]);
        const cai = toNum(row[m.col + 1]);
        const pct = pot > 0 ? Math.round((cai / pot) * 100) : 0;
        monthsObj[m.name] = { potensi: pot, cai, pct };
        totPotensi += pot;
        totCai += cai;
      });

      const entry = {
        no: isTotalFoa ? null : (toNum(noRaw) || districtRows.length + 1),
        kecamatan: kec,
        isFoa: !isTotalFoa && (toNum(noRaw) >= 1 && toNum(noRaw) <= 8),
        isTotalFoa,
        months: monthsObj,
        totalPotensi: totPotensi,
        totalCai: totCai,
        totalPct: totPotensi > 0 ? Math.round((totCai / totPotensi) * 100) : 0
      };

      if (isTotalFoa) foaTotalRow = entry;
      else districtRows.push(entry);
    }

    // Compute overall total across all 30 districts
    const grandMonths = {};
    let grandPot = 0;
    let grandCai = 0;
    p.months.forEach(m => {
      const mPot = districtRows.reduce((s, d) => s + (d.months[m.name]?.potensi || 0), 0);
      const mCai = districtRows.reduce((s, d) => s + (d.months[m.name]?.cai || 0), 0);
      grandMonths[m.name] = {
        potensi: mPot,
        cai: mCai,
        pct: mPot > 0 ? Math.round((mCai / mPot) * 100) : 0
      };
      grandPot += mPot;
      grandCai += mCai;
    });

    data[p.key] = {
      key: p.key,
      label: p.label,
      valueLabel: p.key === 'leadsolx' ? 'Leads' : 'Potensi',
      months: p.months.map(m => m.name),
      foaTotalRow,
      grandTotalRow: {
        kecamatan: 'TOTAL KESELURUHAN (30 KECAMATAN)',
        months: grandMonths,
        totalPotensi: grandPot,
        totalCai: grandCai,
        totalPct: grandPot > 0 ? Math.round((grandCai / grandPot) * 100) : 0
      },
      rows: districtRows
    };
  });

  return {
    source: 'Google Spreadsheet Live (REKAP Care-X / Win Back / T-Care Xtra)',
    sheet_id: SHEET_ID,
    gid: GID_REKAP,
    updated_at: new Date().toISOString(),
    programs: data
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const isForce = req.query && (req.query.refresh === '1' || req.query.refresh === 'true' || req.query.sync === 'true');
  const now = Date.now();

  if (!isForce && memoryCache && (now - lastCacheTime < CACHE_TTL_MS)) {
    res.setHeader('X-Cache', 'HIT');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=120');
    return res.status(200).json(memoryCache);
  }

  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GID_REKAP}`;
    const csvData = await fetchUrl(csvUrl, 5, 10000);
    if (csvData && csvData.length > 100) {
      const payload = parseCarexRekapCsv(csvData);
      memoryCache = payload;
      lastCacheTime = now;
      try {
        const localPath = path.join(process.cwd(), 'data', 'carex_rekap.json');
        fs.writeFileSync(localPath, JSON.stringify(payload, null, 2), 'utf8');
      } catch (eFs) {}
      res.setHeader('X-Cache', 'LIVE');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=120');
      return res.status(200).json(payload);
    }
  } catch (err) {
    console.warn('Live Care-X REKAP fetch failed:', err.message);
  }

  try {
    const localPath = path.join(process.cwd(), 'data', 'carex_rekap.json');
    if (fs.existsSync(localPath)) {
      const cached = JSON.parse(fs.readFileSync(localPath, 'utf8'));
      res.setHeader('X-Cache', 'FALLBACK');
      return res.status(200).json(cached);
    }
  } catch (e) {}

  return res.status(500).json({ error: 'Gagal memuat data REKAP Care-X' });
};
