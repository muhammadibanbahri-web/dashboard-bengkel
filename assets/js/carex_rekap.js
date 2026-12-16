/**
 * carex_rekap.js — Monitoring Care-X, Win Back, T-Care Xtra & Leads OLX (Sheet REKAP)
 * Source: Google Spreadsheet 12MTilr_UnNUIS-mt7qMA_NAgUBInz2HT (gid=868811077)
 */
(function () {
  'use strict';

  let rekapData = null;
  let activeProgram = 'carex'; // 'carex' | 'winback' | 'tcarextra' | 'leadsolx'
  let activeFoaFilter = 'all'; // 'all' | 'foa8' | 'other22'
  let searchQuery = '';

  async function fetchCarexRekap(forceRefresh = false) {
    const statusEl = document.getElementById('carex-sync-status');
    if (statusEl) statusEl.textContent = 'Menyinkronkan sheet REKAP...';

    const urls = [
      '/api/carex-rekap' + (forceRefresh ? '?refresh=1&t=' + Date.now() : '?t=' + Date.now()),
      'data/carex_rekap.json?v=' + Date.now(),
      '../data/carex_rekap.json?v=' + Date.now()
    ];

    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json && json.programs) {
            rekapData = json;
            if (statusEl) {
              const t = json.updated_at ? new Date(json.updated_at).toLocaleTimeString('id-ID') : 'Live';
              statusEl.textContent = `● Live Sync (${t})`;
            }
            renderCarexPane();
            return;
          }
        }
      } catch (e) {}
    }

    if (statusEl) statusEl.textContent = 'Gagal memuat data REKAP';
  }

  function pctStyle(pct) {
    if (pct >= 50) return 'background:#dcfce7; color:#15803d; font-weight:800;';
    if (pct >= 25) return 'background:#fef3c7; color:#b45309; font-weight:800;';
    return 'background:#fee2e2; color:#b91c1c; font-weight:700;';
  }

  function renderCarexPane() {
    if (!rekapData || !rekapData.programs) return;
    const prog = rekapData.programs[activeProgram] || rekapData.programs.carex;
    if (!prog) return;

    // Update program pills
    document.querySelectorAll('.carex-prog-btn').forEach(btn => {
      const isAct = btn.dataset.prog === activeProgram;
      btn.classList.toggle('active', isAct);
      btn.style.background = isAct ? '#0f172a' : '#f1f5f9';
      btn.style.color = isAct ? '#ffffff' : '#334155';
    });

    // KPI Cards
    const grand = prog.grandTotalRow || { totalPotensi: 0, totalCai: 0, totalPct: 0 };
    const foa = prog.foaTotalRow || { totalPotensi: 0, totalCai: 0, totalPct: 0 };
    const otherPot = Math.max(0, (grand.totalPotensi || 0) - (foa.totalPotensi || 0));
    const otherCai = Math.max(0, (grand.totalCai || 0) - (foa.totalCai || 0));
    const otherPct = otherPot > 0 ? Math.round((otherCai / otherPot) * 100) : 0;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('carex-kpi-pot-label', `Total ${prog.valueLabel} (30 Kec)`);
    setTxt('carex-kpi-pot-val', (grand.totalPotensi || 0).toLocaleString('id-ID'));
    setTxt('carex-kpi-cai-val', (grand.totalCai || 0).toLocaleString('id-ID'));
    setTxt('carex-kpi-cai-pct', `${grand.totalPct || 0}% Conversion`);
    setTxt('carex-kpi-foa-val', `${foa.totalCai || 0} / ${foa.totalPotensi || 0}`);
    setTxt('carex-kpi-foa-pct', `${foa.totalPct || 0}% CAI vs ${prog.valueLabel}`);
    setTxt('carex-kpi-other-val', `${otherCai} / ${otherPot}`);
    setTxt('carex-kpi-other-pct', `${otherPct}% CAI vs ${prog.valueLabel}`);

    const titleEl = document.getElementById('carex-table-title');
    if (titleEl) titleEl.textContent = `REKAP ${prog.label.toUpperCase()} — KECAMATAN KOTA BANDUNG (JULI – DESEMBER)`;

    // Build Table Header
    const thead = document.getElementById('carex-rekap-thead');
    const tbody = document.getElementById('carex-rekap-tbody');
    const tfoot = document.getElementById('carex-rekap-tfoot');
    if (!thead || !tbody || !tfoot) return;

    const months = prog.months || [];
    thead.innerHTML = `
      <tr>
        <th rowspan="2" style="width:42px; text-align:center;">No</th>
        <th rowspan="2" style="min-width:155px; position:sticky; left:0; background:#f8fafc; z-index:2;">Kec Bandung</th>
        ${months.map(m => `<th colspan="3" style="text-align:center; background:#fef3c7; color:#92400e; border-left:2px solid #e2e8f0;">${m}</th>`).join('')}
        <th colspan="3" style="text-align:center; background:#dbeafe; color:#1e3a8a; border-left:2px solid #cbd5e1;">Total (Jul–Des)</th>
      </tr>
      <tr>
        ${months.map(() => `
          <th class="numeric" style="font-size:10.5px; border-left:2px solid #e2e8f0;">${prog.valueLabel}</th>
          <th class="numeric" style="font-size:10.5px;">CAI</th>
          <th class="numeric" style="font-size:10.5px;">%</th>
        `).join('')}
        <th class="numeric" style="font-size:10.5px; background:#eff6ff; border-left:2px solid #cbd5e1;">${prog.valueLabel}</th>
        <th class="numeric" style="font-size:10.5px; background:#eff6ff;">CAI</th>
        <th class="numeric" style="font-size:10.5px; background:#eff6ff;">%</th>
      </tr>
    `;

    // Filter rows
    const q = searchQuery.trim().toLowerCase();
    const filtered = (prog.rows || []).filter(r => {
      if (activeFoaFilter === 'foa8' && !r.isFoa) return false;
      if (activeFoaFilter === 'other22' && r.isFoa) return false;
      if (q && !r.kecamatan.toLowerCase().includes(q)) return false;
      return true;
    });

    const foaRows = filtered.filter(r => r.isFoa);
    const otherRows = filtered.filter(r => !r.isFoa);

    function buildDistrictRow(r) {
      const rowBg = r.isFoa ? 'background:#fff1f2;' : '';
      const kecBg = r.isFoa ? 'background:#dc2626; color:#ffffff; font-weight:800;' : 'background:#ffffff; color:#0f172a; font-weight:700;';
      return `
        <tr style="${rowBg}">
          <td style="text-align:center; font-weight:700; color:#64748b;">${r.no || '-'}</td>
          <td style="position:sticky; left:0; z-index:1; ${kecBg}">${r.isFoa ? '★ ' : ''}${r.kecamatan}</td>
          ${months.map(m => {
            const cell = r.months[m] || { potensi: 0, cai: 0, pct: 0 };
            return `
              <td class="numeric" style="border-left:2px solid #e2e8f0;">${cell.potensi}</td>
              <td class="numeric" style="font-weight:700;">${cell.cai}</td>
              <td class="numeric" style="${pctStyle(cell.pct)}">${cell.pct}%</td>
            `;
          }).join('')}
          <td class="numeric" style="font-weight:800; background:#eff6ff; border-left:2px solid #cbd5e1;">${r.totalPotensi}</td>
          <td class="numeric" style="font-weight:800; background:#eff6ff; color:#1d4ed8;">${r.totalCai}</td>
          <td class="numeric" style="${pctStyle(r.totalPct)}">${r.totalPct}%</td>
        </tr>
      `;
    }

    let html = foaRows.map(buildDistrictRow).join('');
    if (prog.foaTotalRow && activeFoaFilter !== 'other22' && !q) {
      const f = prog.foaTotalRow;
      html += `
        <tr style="background:#fed7aa; font-weight:800; color:#7c2d12; border-top:2px solid #fb923c; border-bottom:2px solid #fb923c;">
          <td style="text-align:center;">★</td>
          <td style="position:sticky; left:0; background:#fed7aa; z-index:1; font-weight:900;">TOTAL 8 TARGET FOA</td>
          ${months.map(m => {
            const cell = f.months[m] || { potensi: 0, cai: 0, pct: 0 };
            return `
              <td class="numeric" style="border-left:2px solid #fdba74;">${cell.potensi}</td>
              <td class="numeric">${cell.cai}</td>
              <td class="numeric">${cell.pct}%</td>
            `;
          }).join('')}
          <td class="numeric" style="border-left:2px solid #fb923c;">${f.totalPotensi}</td>
          <td class="numeric">${f.totalCai}</td>
          <td class="numeric">${f.totalPct}%</td>
        </tr>
      `;
    }
    html += otherRows.map(buildDistrictRow).join('');
    tbody.innerHTML = html || `<tr><td colspan="${2 + months.length * 3 + 3}" style="text-align:center; padding:24px; color:#94a3b8;">Tidak ada kecamatan yang cocok.</td></tr>`;

    tfoot.innerHTML = `
      <tr style="background:#0f172a; color:#ffffff; font-weight:800;">
        <td colspan="2" style="position:sticky; left:0; background:#0f172a; z-index:1; padding:10px 12px;">TOTAL KESELURUHAN (30 KECAMATAN)</td>
        ${months.map(m => {
          const cell = (grand.months && grand.months[m]) || { potensi: 0, cai: 0, pct: 0 };
          return `
            <td class="numeric" style="border-left:2px solid #334155;">${cell.potensi}</td>
            <td class="numeric" style="color:#60a5fa;">${cell.cai}</td>
            <td class="numeric" style="color:#4ade80;">${cell.pct}%</td>
          `;
        }).join('')}
        <td class="numeric" style="border-left:2px solid #475569;">${grand.totalPotensi}</td>
        <td class="numeric" style="color:#60a5fa;">${grand.totalCai}</td>
        <td class="numeric" style="color:#4ade80;">${grand.totalPct}%</td>
      </tr>
    `;
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.carex-prog-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeProgram = btn.dataset.prog || 'carex';
        renderCarexPane();
      });
    });

    const foaSel = document.getElementById('carex-foa-filter');
    if (foaSel) {
      foaSel.addEventListener('change', (e) => {
        activeFoaFilter = e.target.value || 'all';
        renderCarexPane();
      });
    }

    const searchInp = document.getElementById('carex-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        searchQuery = e.target.value || '';
        renderCarexPane();
      });
    }

    const syncBtn = document.getElementById('btn-sync-carex');
    if (syncBtn) {
      syncBtn.addEventListener('click', () => fetchCarexRekap(true));
    }

    // Load immediately & also when Care-X tab is clicked
    fetchCarexRekap(false);
    document.querySelectorAll('.tab-nav-link[data-target="pane-carex"]').forEach(tab => {
      tab.addEventListener('click', () => {
        if (!rekapData) fetchCarexRekap(false);
      });
    });
  });
})();
