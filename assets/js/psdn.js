/**
 * PSDN (REPORT KPI PART - 2026) MODULE
 * Excel-identical table + Excel (.xlsx) Importer + 12-Month Charts from Red-highlighted KPIs
 */
(function () {
  'use strict';

  const MONTHS_12 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  const LS_KEY = 'bengkel_custom_psdn_data';
  const SNAPSHOT_ENDPOINT = window.location.pathname.startsWith('/bengkel')
    ? '/bengkel/api/snapshot?key=psdn_data'
    : '/api/snapshot?key=psdn_data';

  const DEFAULT_RED_LABELS = [
    'gross profit ratio (part+tmo)',
    'psdn %',
    'service rate (%)',
    'fill rate (%)',
    'tmo %'
  ];

  let psdnData = null;
  let searchQuery = '';
  let onlyRedRows = false;
  const charts = {
    psdnPct: null,
    serviceFill: null,
    gpRatio: null,
    tmoPct: null
  };

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCell(val, isPercent, label) {
    if (val === null || val === undefined || isNaN(val)) return '-';
    if (isPercent) {
      return (Number(val) * 100).toFixed(1).replace('.', ',') + '%';
    }
    const lbl = String(label || '').toLowerCase();
    if (lbl.includes('hari kerja') || lbl.includes('stock month') || lbl.includes('stock day')) {
      return Number(val).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
    }
    if (Math.abs(val) >= 1000 || Number.isInteger(val)) {
      return Number(val).toLocaleString('id-ID', { maximumFractionDigits: 0 });
    }
    return Number(val).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  }

  async function fetchDbSnapshot() {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
      const res = await fetch(SNAPSHOT_ENDPOINT + '&v=' + Date.now(), {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      return (json && Array.isArray(json.rows)) ? json : null;
    } catch (e) {
      return null;
    }
  }

  function saveDbSnapshot(payload) {
    try {
      fetch(SNAPSHOT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (e) {}
  }

  async function loadPsdnData() {
    const [dbSnap, staticData] = await Promise.all([
      fetchDbSnapshot(),
      fetch('data/psdn_data.json?v=' + Date.now(), { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
    ]);

    let localData = null;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) localData = JSON.parse(raw);
    } catch (e) {}

    const getTime = (obj) => (obj?.meta?.updated_at ? new Date(obj.meta.updated_at).getTime() : 0);
    const candidates = [dbSnap, localData, staticData].filter(d => d && Array.isArray(d.rows) && d.rows.length > 0);
    candidates.sort((a, b) => getTime(b) - getTime(a));
    psdnData = candidates[0] || null;
    return psdnData;
  }

  function parsePsdnWorkbook(arrayBuffer, fileName) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Library SheetJS (XLSX) belum termuat.');
    }
    const wb = XLSX.read(arrayBuffer, { type: 'array', cellStyles: true });
    const sheetName = wb.SheetNames.includes('KC') ? 'KC' : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    if (!ws || !ws['!ref']) {
      throw new Error('Sheet Excel PSDN kosong.');
    }

    const range = XLSX.utils.decode_range(ws['!ref']);
    const merges = ws['!merges'] || [];
    const sectionRows = new Set(
      merges.filter(m => m.s.c === 0 && m.e.c >= 13 && m.s.r === m.e.r).map(m => m.s.r + 1)
    );

    const titleCell = ws['B1']?.v || 'REPORT KPI PART - 2026';
    const branchCell = ws['A1']?.v || 'KIARA CONDONG';
    const codeCell = ws['A2']?.v || '140400 - 146';

    const rows = [];
    for (let r = 2; r <= range.e.r; r++) {
      const rNum = r + 1;
      const cellA = ws[XLSX.utils.encode_cell({ r, c: 0 })];
      const label = cellA && cellA.v !== undefined && cellA.v !== null ? String(cellA.v).trim() : '';
      if (!label) continue;

      const values = [];
      let hasPctFmt = false;
      let hasAnyValue = false;
      for (let c = 1; c <= 12; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell && cell.z && String(cell.z).includes('%')) hasPctFmt = true;
        if (!cell || cell.v === undefined || cell.v === null || cell.v === '' || cell.t === 'e' || String(cell.v).startsWith('#')) {
          values.push(null);
        } else {
          const n = Number(cell.v);
          if (Number.isFinite(n)) {
            values.push(n);
            hasAnyValue = true;
          } else {
            values.push(null);
          }
        }
      }

      const cellN = ws[XLSX.utils.encode_cell({ r, c: 13 })];
      let summary = null;
      if (cellN && cellN.v !== undefined && cellN.v !== null && cellN.t !== 'e' && !String(cellN.v).startsWith('#')) {
        const sn = Number(cellN.v);
        if (Number.isFinite(sn)) {
          summary = sn;
          hasAnyValue = true;
        }
      }

      const isSection = sectionRows.has(rNum) || (!hasAnyValue && label === label.toUpperCase());
      const fillRgb = cellA?.s?.fgColor?.rgb || cellA?.s?.bgColor?.rgb || '';
      const isRedFill = String(fillRgb).toUpperCase().endsWith('FF0000');
      const isRed = isRedFill || DEFAULT_RED_LABELS.includes(label.toLowerCase());
      const isPercent = hasPctFmt || /(%|Achv|Ratio|Composition|5%|15%|80%)/i.test(label);

      rows.push({ rowNum: rNum, label, isSection, isRed, isPercent, values, summary });
    }

    return {
      meta: {
        title: String(titleCell).trim(),
        branch: String(branchCell).trim(),
        code: String(codeCell).trim(),
        source_file: fileName || 'PSDN.xlsx',
        updated_at: new Date().toISOString()
      },
      months: MONTHS_12,
      rows
    };
  }

  function findRowByLabel(sub) {
    if (!psdnData || !Array.isArray(psdnData.rows)) return null;
    const q = sub.toLowerCase();
    return psdnData.rows.find(r => !r.isSection && r.label.toLowerCase() === q) ||
      psdnData.rows.find(r => !r.isSection && r.label.toLowerCase().includes(q));
  }

  function renderSummaryCards() {
    const mount = document.getElementById('psdn-kpi-cards');
    if (!mount || !psdnData) return;

    const cards = [
      { label: 'PSDN % (YTD)', row: findRowByLabel('psdn %'), color: '#dc2626', bg: '#fef2f2', target: 'Target: ≥ 100%' },
      { label: 'GP Ratio (Part+TMO)', row: findRowByLabel('gross profit ratio (part+tmo)'), color: '#2563eb', bg: '#eff6ff', target: 'Profitability Part+TMO' },
      { label: 'Service Rate (%)', row: findRowByLabel('service rate (%)'), color: '#059669', bg: '#ecfdf5', target: 'Order vs Supply Item' },
      { label: 'Fill Rate (%)', row: findRowByLabel('fill rate (%)'), color: '#7c3aed', bg: '#f5f3ff', target: 'WO Order vs Supply' },
      { label: 'TMO % (YTD)', row: findRowByLabel('tmo %'), color: '#d97706', bg: '#fffbeb', target: 'Target: ≥ 100%' }
    ];

    mount.innerHTML = cards.map(c => {
      const val = c.row ? formatCell(c.row.summary, true, c.row.label) : '-';
      const latestIdx = c.row ? c.row.values.reduce((last, v, i) => (v !== null ? i : last), -1) : -1;
      const latestVal = (c.row && latestIdx >= 0) ? formatCell(c.row.values[latestIdx], true, c.row.label) : '-';
      const latestMonth = latestIdx >= 0 ? MONTHS_12[latestIdx] : '-';
      return `
        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-top: 3px solid ${c.color}; border-radius: 10px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">${escapeHtml(c.label)}</div>
          <div style="font-size: 22px; font-weight: 800; color: ${c.color}; margin: 4px 0;">${val}</div>
          <div style="font-size: 11px; color: #475569;">${latestMonth}: <strong>${latestVal}</strong> &bull; <span style="color:#64748b;">${c.target}</span></div>
        </div>
      `;
    }).join('');
  }

  function renderTable() {
    const tbody = document.getElementById('psdn-table-body');
    const titleEl = document.getElementById('psdn-sheet-title');
    const metaBadge = document.getElementById('psdn-file-badge');
    if (!tbody || !psdnData) return;

    if (titleEl && psdnData.meta) {
      titleEl.textContent = `${psdnData.meta.branch || 'KIARA CONDONG'} (${psdnData.meta.code || '140400 - 146'}) — ${psdnData.meta.title || 'REPORT KPI PART - 2026'}`;
    }
    if (metaBadge && psdnData.meta) {
      const dt = psdnData.meta.updated_at ? new Date(psdnData.meta.updated_at).toLocaleString('id-ID') : '-';
      metaBadge.textContent = `File: ${psdnData.meta.source_file || 'PSDN GR-okt.xlsx'} (${dt})`;
    }

    const filtered = (psdnData.rows || []).filter(r => {
      if (onlyRedRows && !r.isRed && !r.isSection) return false;
      if (searchQuery && !r.isSection && !r.label.toLowerCase().includes(searchQuery)) return false;
      return true;
    });

    tbody.innerHTML = filtered.map(r => {
      if (r.isSection) {
        return `
          <tr style="background: #1e293b; color: #ffffff;">
            <td colspan="14" style="padding: 8px 12px; font-weight: 800; font-size: 11.5px; letter-spacing: 0.4px; text-transform: uppercase;">
              ${escapeHtml(r.label)}
            </td>
          </tr>
        `;
      }

      const rowBg = r.isRed ? 'background: #fef2f2;' : '';
      const stickyBg = r.isRed ? 'background: #fee2e2;' : 'background: #ffffff;';
      const labelColor = r.isRed ? 'color: #b91c1c; font-weight: 800;' : 'color: #0f172a; font-weight: 600;';
      const redBadge = r.isRed
        ? `<span style="display:inline-block; margin-left:6px; font-size:9px; padding:1px 5px; border-radius:4px; background:#dc2626; color:#ffffff; font-weight:700;">GRAFIK</span>`
        : '';

      const monthCells = (r.values || []).slice(0, 12).map(v => {
        const txt = formatCell(v, r.isPercent, r.label);
        const dim = v === null ? 'color: #cbd5e1;' : (r.isRed ? 'color: #991b1b; font-weight: 700;' : 'color: #334155;');
        return `<td style="text-align: right; padding: 6px 10px; font-variant-numeric: tabular-nums; font-size: 11.5px; border-bottom: 1px solid #e2e8f0; ${dim}">${txt}</td>`;
      }).join('');

      const sumTxt = formatCell(r.summary, r.isPercent, r.label);
      return `
        <tr style="${rowBg}">
          <td style="position: sticky; left: 0; z-index: 1; padding: 6px 12px; font-size: 11.5px; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #cbd5e1; white-space: nowrap; ${stickyBg} ${labelColor}">
            ${escapeHtml(r.label)}${redBadge}
          </td>
          ${monthCells}
          <td style="text-align: right; padding: 6px 10px; font-variant-numeric: tabular-nums; font-size: 11.5px; font-weight: 800; border-bottom: 1px solid #e2e8f0; border-left: 1px solid #cbd5e1; background: ${r.isRed ? '#fecaca' : '#f8fafc'}; color: ${r.isRed ? '#991b1b' : '#0f172a'};">
            ${sumTxt}
          </td>
        </tr>
      `;
    }).join('');
  }

  function toPctSeries(row) {
    if (!row || !Array.isArray(row.values)) return new Array(12).fill(null);
    return MONTHS_12.map((_, i) => {
      const v = row.values[i];
      if (v === null || v === undefined || v === 0) return null;
      return Number((v * 100).toFixed(2));
    });
  }

  function renderCharts() {
    if (typeof Chart === 'undefined' || !psdnData) return;

    const psdnRow = findRowByLabel('psdn %');
    const gpRow = findRowByLabel('gross profit ratio (part+tmo)');
    const srRow = findRowByLabel('service rate (%)');
    const frRow = findRowByLabel('fill rate (%)');
    const tmoRow = findRowByLabel('tmo %');

    const psdnPct = toPctSeries(psdnRow);
    const gpPct = toPctSeries(gpRow);
    const srPct = toPctSeries(srRow);
    const frPct = toPctSeries(frRow);
    const tmoPct = toPctSeries(tmoRow);

    // 1. PSDN % vs Target 100%
    const c1 = document.getElementById('chart-psdn-pct');
    if (c1) {
      if (charts.psdnPct) charts.psdnPct.destroy();
      charts.psdnPct = new Chart(c1, {
        type: 'bar',
        data: {
          labels: MONTHS_12,
          datasets: [
            {
              label: 'PSDN % Aktual',
              data: psdnPct,
              backgroundColor: psdnPct.map(v => (v !== null && v >= 100 ? '#16a34a' : '#dc2626')),
              borderRadius: 4,
              order: 2
            },
            {
              type: 'line',
              label: 'Target (100%)',
              data: MONTHS_12.map(() => 100),
              borderColor: '#0f172a',
              borderWidth: 2,
              borderDash: [5, 4],
              pointRadius: 0,
              fill: false,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            datalabels: {
              display: ctx => ctx.datasetIndex === 0 && ctx.dataset.data[ctx.dataIndex] !== null,
              anchor: 'end',
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            y: { beginAtZero: true, suggestedMax: 125, ticks: { callback: v => v + '%' } }
          }
        }
      });
    }

    // 2. Service Rate (%) & Fill Rate (%)
    const c2 = document.getElementById('chart-psdn-service-fill');
    if (c2) {
      if (charts.serviceFill) charts.serviceFill.destroy();
      charts.serviceFill = new Chart(c2, {
        type: 'line',
        data: {
          labels: MONTHS_12,
          datasets: [
            {
              label: 'Service Rate (%)',
              data: srPct,
              borderColor: '#059669',
              backgroundColor: 'rgba(5, 150, 105, 0.1)',
              borderWidth: 2.5,
              tension: 0.25,
              pointRadius: 4
            },
            {
              label: 'Fill Rate (%)',
              data: frPct,
              borderColor: '#7c3aed',
              backgroundColor: 'rgba(124, 58, 237, 0.1)',
              borderWidth: 2.5,
              tension: 0.25,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            datalabels: { display: false }
          },
          scales: {
            y: { suggestedMin: 95, suggestedMax: 100.5, ticks: { callback: v => v + '%' } }
          }
        }
      });
    }

    // 3. Gross Profit Ratio (Part+TMO) %
    const c3 = document.getElementById('chart-psdn-gp-ratio');
    if (c3) {
      if (charts.gpRatio) charts.gpRatio.destroy();
      charts.gpRatio = new Chart(c3, {
        type: 'line',
        data: {
          labels: MONTHS_12,
          datasets: [
            {
              label: 'Gross Profit Ratio (Part+TMO) %',
              data: gpPct,
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.12)',
              borderWidth: 2.8,
              fill: true,
              tension: 0.3,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            datalabels: {
              display: ctx => ctx.dataset.data[ctx.dataIndex] !== null,
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            y: { suggestedMin: 15, suggestedMax: 32, ticks: { callback: v => v + '%' } }
          }
        }
      });
    }

    // 4. TMO % vs Target 100%
    const c4 = document.getElementById('chart-psdn-tmo-pct');
    if (c4) {
      if (charts.tmoPct) charts.tmoPct.destroy();
      charts.tmoPct = new Chart(c4, {
        type: 'bar',
        data: {
          labels: MONTHS_12,
          datasets: [
            {
              label: 'TMO % Aktual',
              data: tmoPct,
              backgroundColor: tmoPct.map(v => (v !== null && v >= 100 ? '#0284c7' : '#d97706')),
              borderRadius: 4,
              order: 2
            },
            {
              type: 'line',
              label: 'Target (100%)',
              data: MONTHS_12.map(() => 100),
              borderColor: '#dc2626',
              borderWidth: 2,
              borderDash: [5, 4],
              pointRadius: 0,
              fill: false,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            datalabels: {
              display: ctx => ctx.datasetIndex === 0 && ctx.dataset.data[ctx.dataIndex] !== null,
              anchor: 'end',
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            y: { beginAtZero: true, suggestedMax: 135, ticks: { callback: v => v + '%' } }
          }
        }
      });
    }
  }

  function renderAllPsdn() {
    if (!psdnData) return;
    renderSummaryCards();
    renderTable();
    renderCharts();
  }

  function bindEvents() {
    const btnImport = document.getElementById('btn-import-psdn');
    const fileInput = document.getElementById('psdn-excel-input');
    const searchInput = document.getElementById('psdn-search-input');
    const redToggle = document.getElementById('psdn-only-red-toggle');

    if (btnImport && fileInput && !btnImport.dataset.bound) {
      btnImport.dataset.bound = '1';
      btnImport.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const buf = await file.arrayBuffer();
          const parsed = parsePsdnWorkbook(buf, file.name);
          psdnData = parsed;
          try {
            localStorage.setItem(LS_KEY, JSON.stringify(parsed));
          } catch (err) {}
          saveDbSnapshot(parsed);
          renderAllPsdn();
          if (typeof window.showGSheetToast === 'function') {
            window.showGSheetToast(`<strong>Berhasil Impor Excel PSDN!</strong><div style="font-size:11px;color:#cbd5e1;">${escapeHtml(file.name)} (${parsed.rows.length} baris) aktif &amp; tersimpan.</div>`, 4500);
          } else {
            alert(`Berhasil mengimpor ${file.name} (${parsed.rows.length} baris).`);
          }
        } catch (err) {
          alert('Gagal mengimpor Excel PSDN: ' + err.message);
        } finally {
          fileInput.value = '';
        }
      });
    }

    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = '1';
      searchInput.addEventListener('input', (e) => {
        searchQuery = String(e.target.value || '').trim().toLowerCase();
        renderTable();
      });
    }

    if (redToggle && !redToggle.dataset.bound) {
      redToggle.dataset.bound = '1';
      redToggle.addEventListener('change', (e) => {
        onlyRedRows = !!e.target.checked;
        renderTable();
      });
    }
  }

  async function initPsdn() {
    bindEvents();
    if (!psdnData) {
      await loadPsdnData();
    }
    renderAllPsdn();
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-nav-link');
    if (btn && btn.getAttribute('data-target') === 'pane-psdn') {
      initPsdn();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    if (window.location.hash === '#pane-psdn') {
      initPsdn();
    }
  });

  window.PsdnModule = { init: initPsdn, render: renderAllPsdn };
})();
