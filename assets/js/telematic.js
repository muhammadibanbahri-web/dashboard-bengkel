(function () {
  'use strict';

  const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/1LLqrZSxaOJG1VmwCSz6vxZmjQxQrmupld648gM5a8Ns/gviz/tq?tqx=out:csv&sheet=Rekap';
  const donutCharts = {};

  function getJsonUrl() {
    const isSub = /\/(bengkel|cr|finance|oc|ryan)\//.test(window.location.pathname);
    return (isSub ? '../data/' : 'data/') + 'telematic_rekap.json?v=20261222';
  }

  function getSnapshotApiUrl() {
    const isSub = /\/(bengkel|cr|finance|oc|ryan)\//.test(window.location.pathname);
    return (isSub ? '../api/snapshot?key=telematic_rekap' : 'api/snapshot?key=telematic_rekap');
  }

  function parseCsvLine(line) {
    const out = []; let cur = ''; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === ',' && !inQ) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  const num = (v) => {
    const n = Number(String(v || '').replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  function parseRekapCsv(csv) {
    const rows = csv.split(/\r?\n/).filter(Boolean).map(parseCsvLine);
    const cell = (r, c) => (rows[r - 1] && rows[r - 1][c] ? rows[r - 1][c].trim() : '');
    return {
      meta: {
        title: 'Telematic After Sales Kiara Condong',
        sheet: 'Rekap',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1LLqrZSxaOJG1VmwCSz6vxZmjQxQrmupld648gM5a8Ns/edit?gid=483377857#gid=483377857',
        updatedAt: new Date().toISOString()
      },
      telematic: [
        { stage: 'POTENCY', count: num(cell(24, 12)), pct: 100 },
        { stage: 'CUST. FU', count: num(cell(25, 12)), pct: num(cell(25, 14)) },
        { stage: 'CONNECTED', count: num(cell(26, 12)), pct: num(cell(26, 14)) },
        { stage: 'CONTACTED', count: num(cell(27, 12)), pct: num(cell(27, 14)) },
        { stage: 'CAI', count: num(cell(28, 12)), pct: num(cell(28, 14)) }
      ],
      nonTelematic: [
        { stage: 'POTENCY', count: num(cell(24, 17)), pct: 100 },
        { stage: 'CUST. FU', count: num(cell(25, 17)), pct: num(cell(25, 19)) },
        { stage: 'CONNECTED', count: num(cell(26, 17)), pct: num(cell(26, 19)) },
        { stage: 'CONTACTED', count: num(cell(27, 17)), pct: num(cell(27, 19)) },
        { stage: 'CAI', count: num(cell(28, 17)), pct: num(cell(28, 19)) }
      ],
      composition: {
        potensi: { passive: num(cell(37, 1)), inaktif: num(cell(38, 1)), revenuePassive: cell(37, 9), revenueInaktif: cell(38, 9) },
        cai: { passive: num(cell(37, 3)), inaktif: num(cell(38, 3)) },
        notCai: { passive: num(cell(37, 5)), inaktif: num(cell(38, 5)) }
      },
      mra: [
        {
          name: 'MRA - Ranih',
          belumFu: num(cell(7, 4)),
          stages: [
            { stage: 'POTENCY', count: num(cell(24, 2)), pct: 100 },
            { stage: 'CUST. FU', count: num(cell(25, 2)), pct: num(cell(25, 4)) },
            { stage: 'CONNECTED', count: num(cell(26, 2)), pct: num(cell(26, 4)) },
            { stage: 'CONTACTED', count: num(cell(27, 2)), pct: num(cell(27, 4)) },
            { stage: 'CAI', count: num(cell(28, 2)), pct: num(cell(28, 4)) }
          ]
        },
        {
          name: 'MRA - Nuri',
          belumFu: num(cell(7, 11)),
          stages: [
            { stage: 'POTENCY', count: num(cell(24, 7)), pct: 100 },
            { stage: 'CUST. FU', count: num(cell(25, 7)), pct: num(cell(25, 9)) },
            { stage: 'CONNECTED', count: num(cell(26, 7)), pct: num(cell(26, 9)) },
            { stage: 'CONTACTED', count: num(cell(27, 7)), pct: num(cell(27, 9)) },
            { stage: 'CAI', count: num(cell(28, 7)), pct: num(cell(28, 9)) }
          ]
        }
      ],
      reasonsNotCai: [
        'Booking', 'Nomer Tidak Dapat Dihubungi', 'Early', 'Tidak Diangkat',
        'Service Di Tempat Lain', 'Akan Menghubungi Bengkel', 'Kendaraan Operasional',
        'Bukan User', 'Late', 'Lokasi', 'Kendaraan Dijual', 'Lain-lain'
      ].map((reason, idx) => ({
        reason,
        ranih: num(cell(33, idx + 1)),
        nuri: num(cell(34, idx + 1))
      })).filter(r => r.ranih > 0 || r.nuri > 0)
    };
  }

  function renderFunnelBars(stages, barColor) {
    const maxVal = Math.max(...stages.map(s => s.count), 1);
    return stages.map((s, idx) => {
      const w = Math.max(8, Math.round((s.count / maxVal) * 100));
      const pctTxt = idx === 0 ? '' : `<span style="font-size:11.5px;font-weight:800;color:#475569;min-width:42px;text-align:right;">${s.pct}%</span>`;
      return `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          <div style="width:94px;font-size:11.5px;font-weight:800;color:#0f172a;">${s.stage}</div>
          <div style="flex:1;background:#f1f5f9;border-radius:8px;height:24px;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;">
            <div style="width:${w}%;height:100%;background:${barColor};border-radius:8px;display:flex;align-items:center;justify-content:flex-end;padding-right:10px;color:#fff;font-size:12px;font-weight:800;transition:width .35s ease;">
              ${s.count.toLocaleString('id-ID')}
            </div>
          </div>
          ${pctTxt || '<span style="min-width:42px;"></span>'}
        </div>
      `;
    }).join('');
  }

  function drawDonut(canvasId, passive, inaktif) {
    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === 'undefined') return;
    if (donutCharts[canvasId]) donutCharts[canvasId].destroy();
    const total = (passive + inaktif) || 1;
    donutCharts[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: [
          `PASSIVE (${passive} • ${((passive / total) * 100).toFixed(1)}%)`,
          `INAKTIF (${inaktif} • ${((inaktif / total) * 100).toFixed(1)}%)`
        ],
        datasets: [{
          data: [passive, inaktif],
          backgroundColor: ['#3b82f6', '#ef4444'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11, weight: '700' } } }
        }
      }
    });
  }

  function renderTelematic(data) {
    const container = document.getElementById('pane-telematic-body');
    if (!container || !data) return;

    const telPot = data.telematic[0]?.count || 0;
    const telFu = data.telematic[1]?.count || 0;
    const telFuPct = data.telematic[1]?.pct || 0;
    const telCai = data.telematic[4]?.count || 0;
    const telCaiPct = data.telematic[4]?.pct || 0;

    const nonPot = data.nonTelematic[0]?.count || 0;
    const nonCai = data.nonTelematic[4]?.count || 0;
    const nonCaiPct = data.nonTelematic[4]?.pct || 0;

    const comp = data.composition || {};
    const mraList = data.mra || [];
    const reasons = data.reasonsNotCai || [];

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
        <div>
          <h2 style="margin:0;font-size:18px;font-weight:800;color:#0f172a;">Telematic After Sales Kiara Condong (Rekap)</h2>
          <p style="margin:2px 0 0;font-size:12px;color:#64748b;">Perbandingan Attacklist Telematic vs Non-Telematic, Komposisi Potensi/CAI, serta Performa MRA (Ranih &amp; Nuri)</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btnSyncTelematicLive" style="padding:7px 14px;border-radius:8px;border:1px solid #93c5fd;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700;cursor:pointer;">
            <i class="fa-solid fa-rotate"></i> Sinkronkan Live (Sheet)
          </button>
          <a href="${data.meta?.spreadsheetUrl || '#'}" target="_blank" rel="noopener noreferrer" style="padding:7px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:700;text-decoration:none;">
            <i class="fa-solid fa-table"></i> Buka Sheet Rekap
          </a>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-bottom:20px;">
        <div class="kpi-card" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">Potency Telematic</div>
          <div style="font-size:26px;font-weight:900;color:#0f172a;margin:4px 0;">${telPot.toLocaleString('id-ID')}</div>
          <div style="font-size:11.5px;color:#16a34a;font-weight:700;">Cust. FU: ${telFu} (${telFuPct}%)</div>
        </div>
        <div class="kpi-card" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">CAI Telematic</div>
          <div style="font-size:26px;font-weight:900;color:#dc2626;margin:4px 0;">${telCai.toLocaleString('id-ID')} <span style="font-size:14px;font-weight:800;">(${telCaiPct}%)</span></div>
          <div style="font-size:11.5px;color:#475569;font-weight:600;">Passive: ${comp.cai?.passive || 0} | Inaktif: ${comp.cai?.inaktif || 0}</div>
        </div>
        <div class="kpi-card" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">Non-Telematic CAI</div>
          <div style="font-size:26px;font-weight:900;color:#d97706;margin:4px 0;">${nonCai.toLocaleString('id-ID')} <span style="font-size:14px;font-weight:800;">(${nonCaiPct}%)</span></div>
          <div style="font-size:11.5px;color:#475569;font-weight:600;">Dari Potency: ${nonPot.toLocaleString('id-ID')} unit</div>
        </div>
        <div class="kpi-card" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">Revenue Telematic</div>
          <div style="font-size:18px;font-weight:900;color:#1d4ed8;margin:4px 0;">${comp.potensi?.revenuePassive || '-'}</div>
          <div style="font-size:11.5px;color:#475569;font-weight:600;">Passive | Inaktif: ${comp.potensi?.revenueInaktif || '-'}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px;margin-bottom:20px;">
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:16px 18px;">
          <div style="display:inline-block;background:#f59e0b;color:#fff;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:6px;margin-bottom:12px;">Attacklist Telematic</div>
          ${renderFunnelBars(data.telematic, '#ef4444')}
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:16px 18px;">
          <div style="display:inline-block;background:#eab308;color:#0f172a;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:6px;margin-bottom:12px;">Attacklist NON Telematic</div>
          ${renderFunnelBars(data.nonTelematic, '#f59e0b')}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;margin-bottom:20px;">
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:14px 16px;">
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:8px;">POTENSI (${(comp.potensi?.passive || 0) + (comp.potensi?.inaktif || 0)})</div>
          <div style="height:210px;position:relative;"><canvas id="chart-tel-potensi"></canvas></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:14px 16px;">
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:8px;">CAI COMPOSITION (${(comp.cai?.passive || 0) + (comp.cai?.inaktif || 0)})</div>
          <div style="height:210px;position:relative;"><canvas id="chart-tel-cai"></canvas></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:14px 16px;">
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:8px;">NOT CAI COMPOSITION (${(comp.notCai?.passive || 0) + (comp.notCai?.inaktif || 0)})</div>
          <div style="height:210px;position:relative;"><canvas id="chart-tel-notcai"></canvas></div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px;margin-bottom:20px;">
        ${mraList.map(m => `
          <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:16px 18px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <span style="font-size:14px;font-weight:800;color:#0f172a;">${m.name}</span>
              <span style="font-size:11px;font-weight:700;background:#fee2e2;color:#991b1b;padding:3px 9px;border-radius:999px;">Total Belum FU: ${m.belumFu}</span>
            </div>
            ${renderFunnelBars(m.stages, '#ef4444')}
          </div>
        `).join('')}
      </div>

      ${reasons.length ? `
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:16px 18px;">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:800;color:#0f172a;">Reason Not CAI (Telematic)</h4>
          <div style="overflow-x:auto;">
            <table class="corporate-data-table" style="width:100%;border-collapse:collapse;font-size:12.5px;">
              <thead>
                <tr style="background:#f8fafc;border-bottom:2px solid #cbd5e1;">
                  <th style="padding:8px 12px;text-align:left;">Alasan</th>
                  <th style="padding:8px 12px;text-align:right;">MRA Ranih</th>
                  <th style="padding:8px 12px;text-align:right;">MRA Nuri</th>
                  <th style="padding:8px 12px;text-align:right;">Total</th>
                </tr>
              </thead>
              <tbody>
                ${reasons.map(r => `
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:7px 12px;font-weight:600;color:#1e293b;">${r.reason}</td>
                    <td style="padding:7px 12px;text-align:right;">${r.ranih}</td>
                    <td style="padding:7px 12px;text-align:right;">${r.nuri}</td>
                    <td style="padding:7px 12px;text-align:right;font-weight:800;color:#0f172a;">${r.ranih + r.nuri}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>` : ''}
    `;

    drawDonut('chart-tel-potensi', comp.potensi?.passive || 0, comp.potensi?.inaktif || 0);
    drawDonut('chart-tel-cai', comp.cai?.passive || 0, comp.cai?.inaktif || 0);
    drawDonut('chart-tel-notcai', comp.notCai?.passive || 0, comp.notCai?.inaktif || 0);

    const syncBtn = document.getElementById('btnSyncTelematicLive');
    if (syncBtn) {
      syncBtn.onclick = async () => {
        syncBtn.disabled = true;
        syncBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyinkronkan ke MySQL...';
        try {
          const res = await fetch(SHEET_CSV_URL + '&_t=' + Date.now());
          if (res.ok) {
            const csv = await res.text();
            const parsed = parseRekapCsv(csv);
            // Simpan ke MySQL via /api/snapshot?key=telematic_rekap (jika berjalan di Hostinger)
            try {
              await fetch(getSnapshotApiUrl(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ payload: parsed, source: 'telematic_live_sync' })
              });
            } catch (dbErr) {
              console.warn('[Telematic] DB save skipped:', dbErr && dbErr.message ? dbErr.message : dbErr);
            }
            renderTelematic(parsed);
          }
        } catch (err) {
          console.warn('[Telematic] Live sync gagal:', err && err.message ? err.message : err);
        } finally {
          syncBtn.disabled = false;
        }
      };
    }
  }

  async function initTelematic() {
    if (!document.getElementById('pane-telematic-body')) return;
    try {
      let data = null;
      try {
        const snapRes = await fetch(getSnapshotApiUrl() + '&_t=' + Date.now());
        if (snapRes.ok) data = await snapRes.json();
      } catch (_) {}
      if (!data || !data.telematic) {
        const res = await fetch(getJsonUrl());
        if (res.ok) data = await res.json();
      }
      if (data) renderTelematic(data);
    } catch (err) {
      console.warn('[Telematic] Gagal memuat telematic_rekap:', err && err.message ? err.message : err);
    }
  }

  document.addEventListener('DOMContentLoaded', initTelematic);
  window.initTelematic = initTelematic;
})();
