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
  let monthlyChart = null;
  let foaChart = null;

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

  function pctBadgeHtml(pct) {
    let bg = '#fee2e2', fg = '#b91c1c';
    if (pct >= 50) { bg = '#dcfce7'; fg = '#15803d'; }
    else if (pct >= 25) { bg = '#fef3c7'; fg = '#b45309'; }
    return `<span style="display:inline-block; min-width:34px; text-align:center; padding:1px 5px; border-radius:6px; background:${bg}; color:${fg}; font-weight:800; font-size:10.5px;">${pct}%</span>`;
  }

  function renderCharts(prog) {
    if (typeof Chart === 'undefined') return;
    const months = prog.months || [];
    const grand = prog.grandTotalRow || { months: {} };

    // 1. Monthly Trend Chart (Potensi vs CAI + %)
    const ctxM = document.getElementById('chart-carex-monthly');
    if (ctxM) {
      if (monthlyChart) monthlyChart.destroy();
      const potArr = months.map(m => grand.months[m]?.potensi || 0);
      const caiArr = months.map(m => grand.months[m]?.cai || 0);
      const pctArr = months.map(m => grand.months[m]?.pct || 0);

      monthlyChart = new Chart(ctxM, {
        type: 'bar',
        data: {
          labels: months,
          datasets: [
            {
              label: prog.valueLabel || 'Potensi',
              data: potArr,
              backgroundColor: 'rgba(148, 163, 184, 0.45)',
              borderColor: '#64748b',
              borderWidth: 1,
              borderRadius: 6,
              order: 2
            },
            {
              label: 'CAI (Masuk)',
              data: caiArr,
              backgroundColor: '#2563eb',
              borderRadius: 6,
              order: 2
            },
            {
              label: 'Conversion (%)',
              data: pctArr,
              type: 'line',
              yAxisID: 'yPct',
              borderColor: '#10b981',
              backgroundColor: '#10b981',
              borderWidth: 2.5,
              tension: 0.3,
              pointRadius: 4,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11, weight: '700' } } }
          },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'Unit', font: { size: 10.5 } } },
            yPct: {
              position: 'right',
              beginAtZero: true,
              max: 100,
              grid: { drawOnChartArea: false },
              ticks: { callback: v => v + '%', font: { size: 10 } }
            }
          }
        }
      });
    }

    // 2. Top 8 FOA Horizontal Bar Chart
    const ctxF = document.getElementById('chart-carex-foa');
    if (ctxF) {
      if (foaChart) foaChart.destroy();
      const foaList = (prog.rows || []).filter(r => r.isFoa);
      foaChart = new Chart(ctxF, {
        type: 'bar',
        data: {
          labels: foaList.map(r => r.kecamatan),
          datasets: [
            {
              label: prog.valueLabel || 'Potensi',
              data: foaList.map(r => r.totalPotensi),
              backgroundColor: 'rgba(245, 158, 11, 0.35)',
              borderColor: '#d97706',
              borderWidth: 1,
              borderRadius: 5
            },
            {
              label: 'CAI',
              data: foaList.map(r => r.totalCai),
              backgroundColor: '#ea580c',
              borderRadius: 5
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11, weight: '700' } } }
          },
          scales: {
            x: { beginAtZero: true },
            y: { ticks: { font: { size: 10.5, weight: '700' } } }
          }
        }
      });
    }
  }

  function renderCarexPane() {
    if (!rekapData || !rekapData.programs) return;
    const prog = rekapData.programs[activeProgram] || rekapData.programs.carex;
    if (!prog) return;

    // Update program pills with conversion summary badge
    document.querySelectorAll('.carex-prog-btn').forEach(btn => {
      const k = btn.dataset.prog;
      const pInfo = rekapData.programs[k];
      const isAct = k === activeProgram;
      btn.classList.toggle('active', isAct);
      btn.style.background = isAct ? 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)' : '#ffffff';
      btn.style.color = isAct ? '#ffffff' : '#334155';
      btn.style.borderColor = isAct ? '#1e3a8a' : '#cbd5e1';
      btn.style.boxShadow = isAct ? '0 4px 12px rgba(30, 58, 138, 0.25)' : 'none';
      if (pInfo && pInfo.grandTotalRow) {
        const g = pInfo.grandTotalRow;
        const pctSpan = btn.querySelector('.carex-pill-pct');
        if (pctSpan) pctSpan.textContent = `${g.totalCai}/${g.totalPotensi} (${g.totalPct}%)`;
      }
    });

    // KPI Cards + progress bars
    const grand = prog.grandTotalRow || { totalPotensi: 0, totalCai: 0, totalPct: 0 };
    const foa = prog.foaTotalRow || { totalPotensi: 0, totalCai: 0, totalPct: 0 };
    const otherPot = Math.max(0, (grand.totalPotensi || 0) - (foa.totalPotensi || 0));
    const otherCai = Math.max(0, (grand.totalCai || 0) - (foa.totalCai || 0));
    const otherPct = otherPot > 0 ? Math.round((otherCai / otherPot) * 100) : 0;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const setBar = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = `${Math.min(100, Math.max(0, pct))}%`; };

    setTxt('carex-kpi-pot-label', `Total ${prog.valueLabel} (30 Kec)`);
    setTxt('carex-kpi-pot-val', (grand.totalPotensi || 0).toLocaleString('id-ID'));
    setTxt('carex-kpi-cai-val', (grand.totalCai || 0).toLocaleString('id-ID'));
    setTxt('carex-kpi-cai-pct', `${grand.totalPct || 0}% Conversion`);
    setBar('carex-kpi-cai-bar', grand.totalPct || 0);

    setTxt('carex-kpi-foa-val', `${foa.totalCai || 0} / ${foa.totalPotensi || 0}`);
    setTxt('carex-kpi-foa-pct', `${foa.totalPct || 0}% CAI vs ${prog.valueLabel}`);
    setBar('carex-kpi-foa-bar', foa.totalPct || 0);

    setTxt('carex-kpi-other-val', `${otherCai} / ${otherPot}`);
    setTxt('carex-kpi-other-pct', `${otherPct}% CAI vs ${prog.valueLabel}`);
    setBar('carex-kpi-other-bar', otherPct);

    const titleEl = document.getElementById('carex-table-title');
    if (titleEl) titleEl.textContent = `REKAP ${prog.label.toUpperCase()} — KECAMATAN KOTA BANDUNG (JULI – DESEMBER)`;

    renderCharts(prog);

    // Build Compact Executive Table
    const thead = document.getElementById('carex-rekap-thead');
    const tbody = document.getElementById('carex-rekap-tbody');
    const tfoot = document.getElementById('carex-rekap-tfoot');
    if (!thead || !tbody || !tfoot) return;

    const months = prog.months || [];
    const thBase = 'padding:6px 5px; font-size:10px; white-space:nowrap;';
    thead.innerHTML = `
      <tr>
        <th rowspan="2" style="width:32px; text-align:center; padding:6px 4px;">No</th>
        <th rowspan="2" style="min-width:138px; position:sticky; left:0; background:#f8fafc; z-index:2; padding:6px 8px;">Kec Bandung</th>
        ${months.map(m => `<th colspan="3" style="text-align:center; background:#fffbeb; color:#92400e; border-left:2px solid #e2e8f0; padding:6px 4px; font-size:10.5px;">${m}</th>`).join('')}
        <th colspan="3" style="text-align:center; background:#dbeafe; color:#1e3a8a; border-left:2px solid #93c5fd; padding:6px 4px; font-size:10.5px;">Total (Jul–Des)</th>
      </tr>
      <tr>
        ${months.map(() => `
          <th class="numeric" style="${thBase} border-left:2px solid #e2e8f0;">${prog.valueLabel === 'Leads' ? 'Lds' : 'Pot'}</th>
          <th class="numeric" style="${thBase}">CAI</th>
          <th class="numeric" style="${thBase}">%</th>
        `).join('')}
        <th class="numeric" style="${thBase} background:#eff6ff; border-left:2px solid #93c5fd;">${prog.valueLabel === 'Leads' ? 'Lds' : 'Pot'}</th>
        <th class="numeric" style="${thBase} background:#eff6ff;">CAI</th>
        <th class="numeric" style="${thBase} background:#eff6ff;">%</th>
      </tr>
    `;

    const q = searchQuery.trim().toLowerCase();
    const filtered = (prog.rows || []).filter(r => {
      if (activeFoaFilter === 'foa8' && !r.isFoa) return false;
      if (activeFoaFilter === 'other22' && r.isFoa) return false;
      if (q && !r.kecamatan.toLowerCase().includes(q)) return false;
      return true;
    });

    const foaRows = filtered.filter(r => r.isFoa);
    const otherRows = filtered.filter(r => !r.isFoa);

    function buildDistrictRow(r, idx) {
      const tdBase = 'padding:5px 5px; font-size:11px; white-space:nowrap;';
      const rowBg = r.isFoa ? 'background:#fffaf0;' : (idx % 2 === 1 ? 'background:#f8fafc;' : 'background:#ffffff;');
      const kecBg = r.isFoa
        ? 'background:#fff7ed; color:#9a3412; font-weight:800; border-left:3px solid #ea580c;'
        : `background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}; color:#0f172a; font-weight:700;`;
      const kecBadge = r.isFoa
        ? `<span style="display:inline-flex; align-items:center; gap:4px;"><span style="background:#ea580c; color:#fff; font-size:9px; padding:1px 4px; border-radius:4px; font-weight:800;">FOA</span>${r.kecamatan}</span>`
        : r.kecamatan;

      return `
        <tr style="${rowBg}">
          <td style="text-align:center; font-weight:700; color:#64748b; padding:5px 4px; font-size:11px;">${r.no || '-'}</td>
          <td style="position:sticky; left:0; z-index:1; padding:5px 8px; font-size:11.5px; white-space:nowrap; ${kecBg}">${kecBadge}</td>
          ${months.map(m => {
            const cell = r.months[m] || { potensi: 0, cai: 0, pct: 0 };
            return `
              <td class="numeric" style="${tdBase} border-left:2px solid #e2e8f0; color:#475569;">${cell.potensi}</td>
              <td class="numeric" style="${tdBase} font-weight:700; color:#0f172a;">${cell.cai}</td>
              <td class="numeric" style="${tdBase}">${pctBadgeHtml(cell.pct)}</td>
            `;
          }).join('')}
          <td class="numeric" style="${tdBase} font-weight:800; background:#eff6ff; border-left:2px solid #93c5fd;">${r.totalPotensi}</td>
          <td class="numeric" style="${tdBase} font-weight:800; background:#eff6ff; color:#1d4ed8;">${r.totalCai}</td>
          <td class="numeric" style="${tdBase} background:#eff6ff;">${pctBadgeHtml(r.totalPct)}</td>
        </tr>
      `;
    }

    let html = foaRows.map((r, i) => buildDistrictRow(r, i)).join('');
    if (prog.foaTotalRow && activeFoaFilter !== 'other22' && !q) {
      const f = prog.foaTotalRow;
      const tdFoa = 'padding:6px 5px; font-size:11px; white-space:nowrap;';
      html += `
        <tr style="background:#fef3c7; font-weight:800; color:#78350f; border-top:2px solid #f59e0b; border-bottom:2px solid #f59e0b;">
          <td style="text-align:center; padding:6px 4px;">★</td>
          <td style="position:sticky; left:0; background:#fef3c7; z-index:1; font-weight:900; padding:6px 8px; font-size:11px; border-left:3px solid #d97706;">TOTAL 8 TARGET FOA</td>
          ${months.map(m => {
            const cell = f.months[m] || { potensi: 0, cai: 0, pct: 0 };
            return `
              <td class="numeric" style="${tdFoa} border-left:2px solid #fcd34d;">${cell.potensi}</td>
              <td class="numeric" style="${tdFoa}">${cell.cai}</td>
              <td class="numeric" style="${tdFoa}">${pctBadgeHtml(cell.pct)}</td>
            `;
          }).join('')}
          <td class="numeric" style="${tdFoa} border-left:2px solid #f59e0b;">${f.totalPotensi}</td>
          <td class="numeric" style="${tdFoa}">${f.totalCai}</td>
          <td class="numeric" style="${tdFoa}">${pctBadgeHtml(f.totalPct)}</td>
        </tr>
      `;
    }
    html += otherRows.map((r, i) => buildDistrictRow(r, i)).join('');
    tbody.innerHTML = html || `<tr><td colspan="${2 + months.length * 3 + 3}" style="text-align:center; padding:24px; color:#94a3b8;">Tidak ada kecamatan yang cocok.</td></tr>`;

    const tdFoot = 'padding:8px 5px; font-size:11px; white-space:nowrap; background:#0f172a !important; color:#ffffff !important;';
    tfoot.innerHTML = `
      <tr style="background:#0f172a !important; color:#ffffff !important; font-weight:800;">
        <td colspan="2" style="position:sticky; left:0; background:#0f172a !important; color:#ffffff !important; z-index:1; padding:8px; font-weight:900;">TOTAL 30 KECAMATAN</td>
        ${months.map(m => {
          const cell = (grand.months && grand.months[m]) || { potensi: 0, cai: 0, pct: 0 };
          return `
            <td class="numeric" style="${tdFoot} border-left:2px solid #334155;">${cell.potensi}</td>
            <td class="numeric" style="${tdFoot} color:#60a5fa !important;">${cell.cai}</td>
            <td class="numeric" style="${tdFoot} color:#4ade80 !important;">${cell.pct}%</td>
          `;
        }).join('')}
        <td class="numeric" style="${tdFoot} border-left:2px solid #475569;">${grand.totalPotensi}</td>
        <td class="numeric" style="${tdFoot} color:#60a5fa !important;">${grand.totalCai}</td>
        <td class="numeric" style="${tdFoot} color:#4ade80 !important;">${grand.totalPct}%</td>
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

    fetchCarexRekap(false);
    document.querySelectorAll('.tab-nav-link[data-target="pane-carex"]').forEach(tab => {
      tab.addEventListener('click', () => {
        if (!rekapData) fetchCarexRekap(false);
        else setTimeout(renderCarexPane, 40);
      });
    });
  });
})();
