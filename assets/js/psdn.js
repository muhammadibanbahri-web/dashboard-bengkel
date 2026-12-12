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

  const SECTION_STYLES = {
    'UNIT ENTRY': { bg: '#0f766e', border: '#115e59' },
    'PART SALES': { bg: '#15803d', border: '#166534' },
    'PURCHASE PART': { bg: '#1e293b', border: '#0f172a' },
    'ORDER COMPOSITION': { bg: '#b45309', border: '#92400e' },
    'INVENTORY': { bg: '#475569', border: '#334155' },
    'SERVICE': { bg: '#7e22ce', border: '#6b21a8' },
    'TMO': { bg: '#0369a1', border: '#075985' },
    'CROSS SELLING TIRE AND TGB': { bg: '#334155', border: '#1e293b' }
  };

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

  function getRowYtdAndLatest(row) {
    if (!row || !Array.isArray(row.values)) return { ytd: null, latestVal: null, latestMonth: '-' };
    // In Excel PSDN GR-okt, some rows without Nov/Dec formulas store their YTD summary in col L (index 10) while col N (summary) is null
    const isColLSummary = row.summary === null && row.values[10] !== null && row.values[11] === null;
    const activeSlice = isColLSummary ? row.values.slice(0, 10) : row.values;
    const ytd = row.summary !== null ? row.summary : (isColLSummary ? row.values[10] : null);
    let latestIdx = -1;
    for (let i = activeSlice.length - 1; i >= 0; i--) {
      if (activeSlice[i] !== null && activeSlice[i] !== undefined && activeSlice[i] !== 0) {
        latestIdx = i;
        break;
      }
    }
    return {
      ytd,
      latestVal: latestIdx >= 0 ? activeSlice[latestIdx] : null,
      latestMonth: latestIdx >= 0 ? MONTHS_12[latestIdx] : '-'
    };
  }

  function renderSummaryCards() {
    const mount = document.getElementById('psdn-kpi-cards');
    if (!mount || !psdnData) return;

    const cards = [
      { label: 'PSDN % (YTD)', row: findRowByLabel('psdn %'), color: '#dc2626', bg: 'linear-gradient(135deg, #fff5f5 0%, #ffffff 100%)', target: 1.0, sub: 'Purchase Part vs Target' },
      { label: 'GP Ratio (Part+TMO)', row: findRowByLabel('gross profit ratio (part+tmo)'), color: '#2563eb', bg: 'linear-gradient(135deg, #eff6ff 0%, #ffffff 100%)', target: null, sub: 'Profitability Part+TMO' },
      { label: 'Service Rate (%)', row: findRowByLabel('service rate (%)'), color: '#059669', bg: 'linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%)', target: 0.99, sub: 'Order vs Supply Item' },
      { label: 'Fill Rate (%)', row: findRowByLabel('fill rate (%)'), color: '#7c3aed', bg: 'linear-gradient(135deg, #f5f3ff 0%, #ffffff 100%)', target: 0.99, sub: 'WO Order vs Supply' },
      { label: 'TMO % (YTD)', row: findRowByLabel('tmo %'), color: '#d97706', bg: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)', target: 1.0, sub: 'Jual TMO vs Target' }
    ];

    mount.innerHTML = cards.map(c => {
      const { ytd, latestVal, latestMonth } = getRowYtdAndLatest(c.row);
      const valTxt = ytd !== null ? formatCell(ytd, true, c.row?.label) : '-';
      const latTxt = latestVal !== null ? formatCell(latestVal, true, c.row?.label) : '-';
      let statusBadge = '';
      if (c.target !== null && ytd !== null) {
        const ok = ytd >= c.target;
        statusBadge = `<span style="font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 999px; background: ${ok ? '#dcfce7' : '#fee2e2'}; color: ${ok ? '#15803d' : '#b91c1c'};">${ok ? 'ON TARGET' : 'BELOW TGT'}</span>`;
      }
      return `
        <div style="background: ${c.bg}; border: 1px solid #e2e8f0; border-top: 3.5px solid ${c.color}; border-radius: 12px; padding: 13px 15px; box-shadow: 0 2px 6px rgba(15,23,42,0.04); transition: transform .15s ease;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span style="font-size: 10.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px;">${escapeHtml(c.label)}</span>
            ${statusBadge}
          </div>
          <div style="font-size: 24px; font-weight: 800; color: ${c.color}; margin: 6px 0 4px 0; letter-spacing: -0.5px;">${valTxt}</div>
          <div style="font-size: 11px; color: #475569; display:flex; justify-content:space-between; align-items:center;">
            <span>${latestMonth}: <strong style="color:#0f172a;">${latTxt}</strong></span>
            <span style="color:#94a3b8; font-size:10.5px;">${c.sub}</span>
          </div>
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

    let zebra = 0;
    tbody.innerHTML = filtered.map(r => {
      if (r.isSection) {
        zebra = 0;
        const st = SECTION_STYLES[r.label.toUpperCase()] || { bg: '#1e293b', border: '#0f172a' };
        return `
          <tr style="background: ${st.bg}; color: #ffffff;">
            <td colspan="14" style="padding: 8px 14px; font-weight: 800; font-size: 11.5px; letter-spacing: 0.5px; text-transform: uppercase; border-top: 1px solid ${st.border}; border-bottom: 1px solid ${st.border};">
              ${escapeHtml(r.label)}
            </td>
          </tr>
        `;
      }

      zebra++;
      const evenBg = zebra % 2 === 0 ? '#f8fafc' : '#ffffff';
      const rowBg = r.isRed ? 'background: #fff1f2;' : `background: ${evenBg};`;
      const stickyBg = r.isRed ? 'background: #ffe4e6;' : `background: ${evenBg};`;
      const labelColor = r.isRed ? 'color: #be123c; font-weight: 800;' : 'color: #0f172a; font-weight: 600;';
      const leftAccent = r.isRed ? 'border-left: 3.5px solid #dc2626;' : '';
      const redBadge = r.isRed
        ? `<span style="display:inline-block; margin-left:7px; font-size:9px; padding:1px 6px; border-radius:999px; background:#dc2626; color:#ffffff; font-weight:800; letter-spacing:0.2px;">KPI GRAFIK</span>`
        : '';

      const monthCells = (r.values || []).slice(0, 12).map((v, idx) => {
        const displayZeroAsDash = r.isRed && v === 0 && idx >= 10;
        const txt = displayZeroAsDash ? '-' : formatCell(v, r.isPercent, r.label);
        const dim = (v === null || displayZeroAsDash) ? 'color: #cbd5e1;' : (r.isRed ? 'color: #9f1239; font-weight: 700;' : 'color: #334155;');
        return `<td style="text-align: right; padding: 7px 10px; font-variant-numeric: tabular-nums; font-size: 11.5px; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #f1f5f9; ${dim}">${txt}</td>`;
      }).join('');

      const sumTxt = formatCell(r.summary, r.isPercent, r.label);
      return `
        <tr style="${rowBg}">
          <td style="position: sticky; left: 0; z-index: 1; padding: 7px 12px; font-size: 11.5px; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #cbd5e1; white-space: nowrap; ${stickyBg} ${labelColor} ${leftAccent}">
            ${escapeHtml(r.label)}${redBadge}
          </td>
          ${monthCells}
          <td style="text-align: right; padding: 7px 12px; font-variant-numeric: tabular-nums; font-size: 11.5px; font-weight: 800; border-bottom: 1px solid #e2e8f0; border-left: 1px solid #cbd5e1; background: ${r.isRed ? '#fecdd3' : '#f1f5f9'}; color: ${r.isRed ? '#9f1239' : '#0f172a'};">
            ${sumTxt}
          </td>
        </tr>
      `;
    }).join('');
  }

  function toPctSeries(row) {
    if (!row || !Array.isArray(row.values)) return new Array(12).fill(null);
    const isColLSummary = row.summary === null && row.values[10] !== null && row.values[11] === null;
    return MONTHS_12.map((_, i) => {
      if (isColLSummary && i >= 10) return null;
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

    const commonTooltip = {
      backgroundColor: '#0f172a',
      padding: 10,
      cornerRadius: 8,
      callbacks: {
        label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y !== null ? ctx.parsed.y.toFixed(1) + '%' : '-'}`
      }
    };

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
              backgroundColor: psdnPct.map(v => (v !== null && v >= 100 ? 'rgba(22, 163, 74, 0.88)' : 'rgba(220, 38, 38, 0.88)')),
              borderRadius: 6,
              maxBarThickness: 32,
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
            tooltip: commonTooltip,
            datalabels: {
              display: ctx => ctx.datasetIndex === 0 && ctx.dataset.data[ctx.dataIndex] !== null,
              anchor: 'end',
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            x: { grid: { display: false } },
            y: { beginAtZero: true, suggestedMax: 128, ticks: { callback: v => v + '%' }, grid: { color: '#f1f5f9' } }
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
              borderWidth: 2.6,
              tension: 0.25,
              pointRadius: 4.5,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#059669',
              pointBorderWidth: 2
            },
            {
              label: 'Fill Rate (%)',
              data: frPct,
              borderColor: '#7c3aed',
              backgroundColor: 'rgba(124, 58, 237, 0.1)',
              borderWidth: 2.6,
              tension: 0.25,
              pointRadius: 4.5,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#7c3aed',
              pointBorderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            tooltip: commonTooltip,
            datalabels: { display: false }
          },
          scales: {
            x: { grid: { display: false } },
            y: { suggestedMin: 97, suggestedMax: 100.5, ticks: { callback: v => v + '%' }, grid: { color: '#f1f5f9' } }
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
              pointRadius: 4.5,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#2563eb',
              pointBorderWidth: 2.2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' },
            tooltip: commonTooltip,
            datalabels: {
              display: ctx => ctx.dataset.data[ctx.dataIndex] !== null,
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            x: { grid: { display: false } },
            y: { suggestedMin: 18, suggestedMax: 30, ticks: { callback: v => v + '%' }, grid: { color: '#f1f5f9' } }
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
              backgroundColor: tmoPct.map(v => (v !== null && v >= 100 ? 'rgba(2, 132, 199, 0.88)' : 'rgba(217, 119, 6, 0.88)')),
              borderRadius: 6,
              maxBarThickness: 32,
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
            tooltip: commonTooltip,
            datalabels: {
              display: ctx => ctx.datasetIndex === 0 && ctx.dataset.data[ctx.dataIndex] !== null,
              anchor: 'end',
              align: 'top',
              formatter: v => v !== null ? v.toFixed(1) + '%' : '',
              font: { size: 9.5, weight: 'bold' }
            }
          },
          scales: {
            x: { grid: { display: false } },
            y: { beginAtZero: true, suggestedMax: 135, ticks: { callback: v => v + '%' }, grid: { color: '#f1f5f9' } }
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
