/**
 * AR FINANCE CABANG MODULE (Showroom & Bengkel)
 * Tunas Toyota Kiaracondong #146
 * Source: Google Spreadsheet Master (AR Showroom & AR Bengkel)
 */

(function () {
  'use strict';

  let rawArData = null;
  let currentArTab = 'showroom'; // 'showroom' or 'bengkel'

  // Showroom State
  let showroomRecords = [];
  let filteredShowroom = [];
  let srPage = 1;
  let srPageSize = 25;
  let srSearch = '';
  let srSpv = 'all';
  let srLeasing = 'all';

  // Bengkel State
  let bengkelRecords = [];
  let filteredBengkel = [];
  let bkPage = 1;
  let bkPageSize = 25;
  let bkSearch = '';
  let bkAging = 'all';

  function formatRp(num) {
    if (!num) return 'Rp 0';
    return 'Rp ' + Math.round(num).toLocaleString('id-ID');
  }

  function parseClientCsv(text) {
    const lines = text.split(/\r?\n/);
    const result = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      const row = [];
      let inside = false;
      let entry = '';
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          if (inside && line[i+1] === '"') { entry += '"'; i++; }
          else { inside = !inside; }
        } else if (c === ',' && !inside) {
          row.push(entry.trim());
          entry = '';
        } else {
          entry += c;
        }
      }
      row.push(entry.trim());
      result.push(row);
    }
    return result;
  }

  async function fetchLiveGoogleSheetsAr() {
    try {
      const [resSr, resBk] = await Promise.all([
        fetch('https://docs.google.com/spreadsheets/d/1t9wzKG6-Fia6I61FiV_dAtkUw2_vTc_rMPzCWe7yZ7g/export?format=csv&gid=266801233'),
        fetch('https://docs.google.com/spreadsheets/d/1t9wzKG6-Fia6I61FiV_dAtkUw2_vTc_rMPzCWe7yZ7g/export?format=csv&gid=1356142208')
      ]);

      if (!resSr.ok || !resBk.ok) return null;
      const [csvSr, csvBk] = await Promise.all([resSr.text(), resBk.text()]);
      const rowsSr = parseClientCsv(csvSr);
      const rowsBk = parseClientCsv(csvBk);

      // Parse Showroom (start row 2)
      const showroom = [];
      for (let i = 2; i < rowsSr.length; i++) {
        const r = rowsSr[i];
        if (!r[0] && !r[1]) continue;
        const parseNum = v => parseFloat((v || '').replace(/[^0-9.-]/g, '')) || 0;
        let spv = (r[7] || '').toUpperCase().trim();
        if (spv.includes('FERYANTO') || spv.includes('RYAN')) spv = 'FERYANTO';
        else if (spv.includes('ALVIN')) spv = 'ALVIN';
        else if (spv.includes('RIVA') || spv.includes('CAISARIVA')) spv = 'RIVA';
        showroom.push({
          inv_no: r[0] || '',
          tgl_transaksi: r[1] || '',
          jatuh_tempo: r[2] || '',
          do_no: r[3] || '',
          customer: r[4] || '',
          sales_person: r[5] || '',
          sales_name: r[6] || '',
          spv: spv,
          leasing: r[8] || '',
          inv_amount: parseNum(r[9]),
          leasing_balance: parseNum(r[10]),
          balance: parseNum(r[11]),
          keterangan: r[12] || ''
        });
      }

      // Parse Bengkel (gid=1356142208)
      let bkStart = rowsBk.findIndex(r => (r[2] && r[2].includes('Inv')) || r[0] === 'BU');
      if (bkStart < 0) bkStart = 1;
      const bengkel = [];
      for (let i = bkStart + 1; i < rowsBk.length; i++) {
        const r = rowsBk[i];
        if (!r[2] || String(r[2]).toLowerCase().includes('inv')) continue;
        const parseNum = v => parseFloat((v || '').replace(/[^0-9.-]/g, '')) || 0;
        bengkel.push({
          inv_no: r[2] || '',
          tgl_transaksi: r[3] || '',
          jatuh_tempo: r[4] || '',
          no_polisi: r[5] || '',
          customer: r[7] || '',
          inv_amount: parseNum(r[8]),
          balance: parseNum(r[10]),
          aging_category: r[13] || 'Not Overdue',
          remark: r[11] || ''
        });
      }

      const srTotalInv = showroom.reduce((s, r) => s + r.inv_amount, 0);
      const srTotalLeasing = showroom.reduce((s, r) => s + r.leasing_balance, 0);
      const srTotalBal = showroom.reduce((s, r) => s + r.balance, 0);

      const bySpv = {
        FERYANTO: { count: 0, inv_amount: 0, leasing_balance: 0 },
        ALVIN: { count: 0, inv_amount: 0, leasing_balance: 0 },
        RIVA: { count: 0, inv_amount: 0, leasing_balance: 0 }
      };
      showroom.forEach(r => {
        if (bySpv[r.spv]) {
          bySpv[r.spv].count++;
          bySpv[r.spv].inv_amount += r.inv_amount;
          bySpv[r.spv].leasing_balance += r.leasing_balance;
        }
      });

      const bkTotalInv = bengkel.reduce((s, r) => s + r.inv_amount, 0);
      const bkTotalBal = bengkel.reduce((s, r) => s + r.balance, 0);
      const bkAging = {};
      bengkel.forEach(r => {
        const cat = r.aging_category || 'Not Overdue';
        if (!bkAging[cat]) bkAging[cat] = { count: 0, balance: 0 };
        bkAging[cat].count++;
        bkAging[cat].balance += r.balance;
      });

      return {
        meta: { source: 'Google Spreadsheet Master Live Direct Client', last_updated: new Date().toISOString() },
        showroom: { summary: { count: showroom.length, inv_amount: srTotalInv, leasing_balance: srTotalLeasing, balance: srTotalBal }, by_spv: bySpv, records: showroom },
        bengkel: { summary: { count: bengkel.length, inv_amount: bkTotalInv, balance: bkTotalBal }, by_aging: bkAging, records: bengkel }
      };
    } catch (e) {
      console.warn('Direct Google Sheets fetch failed (CORS or network):', e.message);
      return null;
    }
  }

  async function loadArData(forceRefresh = false) {
    if (rawArData && !forceRefresh) return rawArData;

    // 1. If forceRefresh requested, try direct live Google Sheets first or /api/ar-data
    if (forceRefresh) {
      try {
        const liveGsheets = await fetchLiveGoogleSheetsAr();
        if (liveGsheets) { rawArData = liveGsheets; return rawArData; }
      } catch (eg) {}
    }

    // 2. Try serverless endpoint
    try {
      const url = '/api/ar-data' + (forceRefresh ? '?t=' + Date.now() : '');
      const res = await fetch(url);
      if (res.ok) {
        rawArData = await res.json();
        return rawArData;
      }
    } catch (e) {
      console.warn('API /api/ar-data tidak tersedia, menggunakan fallback lokal:', e.message);
    }

    // 3. Try multiple local paths for static JSON
    const pathsToTry = [
      '../data/ar_data.json',
      '/data/ar_data.json',
      'data/ar_data.json',
      './data/ar_data.json',
      '../finance/data/ar_data.json',
      '/finance/data/ar_data.json',
      'finance/data/ar_data.json'
    ];

    for (const p of pathsToTry) {
      try {
        const resLocal = await fetch(p + '?v=' + Date.now());
        if (resLocal.ok) {
          rawArData = await resLocal.json();
          return rawArData;
        }
      } catch (e2) {}
    }

    // 4. Fallback to direct Google Sheets
    try {
      const liveGsheets = await fetchLiveGoogleSheetsAr();
      if (liveGsheets) { rawArData = liveGsheets; return rawArData; }
    } catch (eg) {}

    return null;
  }

  // 1. RENDER SHOWROOM
  function renderShowroomKpis() {
    if (!rawArData || !rawArData.showroom) return;
    const s = rawArData.showroom.summary;
    const bySpv = rawArData.showroom.by_spv;

    const elTotalInv = document.getElementById('ar-sr-kpi-inv');
    const elTotalLeasing = document.getElementById('ar-sr-kpi-leasing');
    const elTotalBal = document.getElementById('ar-sr-kpi-bal');
    const elTotalCount = document.getElementById('ar-sr-kpi-count');

    if (elTotalInv) elTotalInv.textContent = formatRp(s.inv_amount);
    if (elTotalLeasing) elTotalLeasing.textContent = formatRp(s.leasing_balance);
    if (elTotalBal) elTotalBal.textContent = formatRp(s.balance);
    if (elTotalCount) elTotalCount.textContent = s.count + ' Unit';

    // SPV Mini Cards
    const elSpvRyan = document.getElementById('ar-sr-spv-ryan');
    const elSpvAlvin = document.getElementById('ar-sr-spv-alvin');
    const elSpvRiva = document.getElementById('ar-sr-spv-riva');

    if (elSpvRyan && bySpv.FERYANTO) {
      elSpvRyan.innerHTML = '<strong>' + bySpv.FERYANTO.count + ' Unit</strong> (' + formatRp(bySpv.FERYANTO.leasing_balance) + ')';
    }
    if (elSpvAlvin && bySpv.ALVIN) {
      elSpvAlvin.innerHTML = '<strong>' + bySpv.ALVIN.count + ' Unit</strong> (' + formatRp(bySpv.ALVIN.leasing_balance) + ')';
    }
    if (elSpvRiva && bySpv.RIVA) {
      elSpvRiva.innerHTML = '<strong>' + bySpv.RIVA.count + ' Unit</strong> (' + formatRp(bySpv.RIVA.leasing_balance) + ')';
    }
  }

  function applyShowroomFilters() {
    filteredShowroom = showroomRecords.filter(r => {
      if (srSpv !== 'all' && r.spv !== srSpv) return false;
      if (srLeasing !== 'all' && (r.leasing || '').trim() !== srLeasing) return false;
      if (srSearch) {
        const q = srSearch.toLowerCase();
        const m = (r.inv_no || '').toLowerCase().includes(q) ||
                  (r.customer || '').toLowerCase().includes(q) ||
                  (r.sales_person || '').toLowerCase().includes(q) ||
                  (r.do_no || '').toLowerCase().includes(q) ||
                  (r.leasing || '').toLowerCase().includes(q) ||
                  (r.keterangan || '').toLowerCase().includes(q);
        if (!m) return false;
      }
      return true;
    });

    renderShowroomTable();
    renderShowroomPagination();
  }

  function renderShowroomTable() {
    const tbody = document.getElementById('ar-sr-table-tbody');
    if (!tbody) return;

    if (filteredShowroom.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="11" style="text-align: center; padding: 40px; color: #64748b; font-size: 13px;">
            <i class="fa-solid fa-folder-open" style="font-size: 32px; color: #cbd5e1; margin-bottom: 10px; display: block;"></i>
            Tidak ada data piutang showroom yang sesuai filter.
          </td>
        </tr>
      `;
      return;
    }

    const startIdx = (srPage - 1) * srPageSize;
    const endIdx = srPageSize === 'all' ? filteredShowroom.length : Math.min(startIdx + srPageSize, filteredShowroom.length);
    const pageRecords = srPageSize === 'all' ? filteredShowroom : filteredShowroom.slice(startIdx, endIdx);

    let html = '';
    pageRecords.forEach((r, idx) => {
      const rowNum = startIdx + idx + 1;
      const spvBadgeColor = r.spv === 'FERYANTO' ? '#166534; background: #f0fdf4; border: 1px solid #bbf7d0;' :
                            r.spv === 'ALVIN' ? '#1e40af; background: #eff6ff; border: 1px solid #bfdbfe;' :
                            '#854d0e; background: #fefce8; border: 1px solid #fef08a;';

      html += `
        <tr style="border-bottom: 1px solid #f1f5f9; font-size: 12px; transition: background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
          <td style="padding: 10px 14px; color: #64748b; font-weight: 600;">${rowNum}</td>
          <td style="padding: 10px 14px; font-weight: 700; color: #1e293b;">${r.inv_no || '-'}</td>
          <td style="padding: 10px 14px; color: #475569;">${r.tgl_transaksi || '-'}</td>
          <td style="padding: 10px 14px; color: #dc2626; font-weight: 600;">${r.jatuh_tempo || '-'}</td>
          <td style="padding: 10px 14px; color: #475569;">${r.do_no || '-'}</td>
          <td style="padding: 10px 14px; font-weight: 600; color: #0f172a;">${r.customer || '-'}</td>
          <td style="padding: 10px 14px;">
            <div style="font-weight: 600; color: #1e293b;">${r.sales_name || r.sales_person || '-'}</div>
            <span style="display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; color: ${spvBadgeColor}">${r.spv || 'CABANG'}</span>
          </td>
          <td style="padding: 10px 14px; font-weight: 600; color: #2563eb;">${r.leasing || '-'}</td>
          <td style="padding: 10px 14px; text-align: right; font-weight: 600; color: #1e293b;">${formatRp(r.inv_amount)}</td>
          <td style="padding: 10px 14px; text-align: right; font-weight: 700; color: #ea580c;">${formatRp(r.leasing_balance)}</td>
          <td style="padding: 10px 14px; color: #64748b; max-width: 200px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${r.keterangan}">${r.keterangan || '-'}</td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  function renderShowroomPagination() {
    const elInfo = document.getElementById('ar-sr-pagination-info');
    const elPrev = document.getElementById('ar-sr-btn-prev');
    const elNext = document.getElementById('ar-sr-btn-next');

    const total = filteredShowroom.length;
    const totalPages = srPageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / srPageSize));

    if (elInfo) {
      const start = total === 0 ? 0 : (srPage - 1) * srPageSize + 1;
      const end = srPageSize === 'all' ? total : Math.min(start + srPageSize - 1, total);
      elInfo.textContent = `Menampilkan ${start} - ${end} dari total ${total} data`;
    }

    if (elPrev) elPrev.disabled = srPage <= 1;
    if (elNext) elNext.disabled = srPage >= totalPages;
  }

  // 2. RENDER BENGKEL
  function renderBengkelKpis() {
    if (!rawArData || !rawArData.bengkel) return;
    const b = rawArData.bengkel.summary;
    const aging = rawArData.bengkel.by_aging;

    const elTotalBal = document.getElementById('ar-bk-kpi-bal');
    const elTotalInv = document.getElementById('ar-bk-kpi-inv');
    const elTotalCount = document.getElementById('ar-bk-kpi-count');
    const elOverdueCount = document.getElementById('ar-bk-kpi-overdue-count');

    if (elTotalBal) elTotalBal.textContent = formatRp(b.balance);
    if (elTotalInv) elTotalInv.textContent = formatRp(b.inv_amount);
    if (elTotalCount) elTotalCount.textContent = b.count + ' Faktur';

    // Count overdue
    let overdueCount = 0;
    let overdueBal = 0;
    for (const [k, stats] of Object.entries(aging)) {
      if (k !== 'Not Overdue') {
        overdueCount += stats.count;
        overdueBal += stats.balance;
      }
    }
    if (elOverdueCount) elOverdueCount.textContent = `${overdueCount} Faktur (${formatRp(overdueBal)})`;
  }

  function applyBengkelFilters() {
    filteredBengkel = bengkelRecords.filter(r => {
      const cat = r.aging_category || r.kategori_aging || 'Not Overdue';
      if (bkAging !== 'all') {
        if (bkAging === 'not_overdue' && cat !== 'Not Overdue') return false;
        if (bkAging === 'overdue' && cat === 'Not Overdue') return false;
        if (bkAging === 'gt30') {
          if (!['31-45', '46-90', '91-180'].includes(cat) && !(r.aging_overdue > 30)) return false;
        } else if (bkAging !== 'not_overdue' && bkAging !== 'overdue' && cat !== bkAging) {
          return false;
        }
      }
      if (bkSearch) {
        const q = bkSearch.toLowerCase();
        const plate = r.no_polisi || r.plate_no || '';
        const m = (r.inv_no || '').toLowerCase().includes(q) ||
                  plate.toLowerCase().includes(q) ||
                  (r.customer || '').toLowerCase().includes(q) ||
                  (r.remark || '').toLowerCase().includes(q);
        if (!m) return false;
      }
      return true;
    });

    renderBengkelTable();
    renderBengkelPagination();
  }

  function renderBengkelTable() {
    const tbody = document.getElementById('ar-bk-table-tbody');
    if (!tbody) return;

    if (filteredBengkel.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align: center; padding: 40px; color: #64748b; font-size: 13px;">
            <i class="fa-solid fa-folder-open" style="font-size: 32px; color: #cbd5e1; margin-bottom: 10px; display: block;"></i>
            Tidak ada data piutang bengkel yang sesuai filter.
          </td>
        </tr>
      `;
      return;
    }

    const startIdx = (bkPage - 1) * bkPageSize;
    const endIdx = bkPageSize === 'all' ? filteredBengkel.length : Math.min(startIdx + bkPageSize, filteredBengkel.length);
    const pageRecords = bkPageSize === 'all' ? filteredBengkel : filteredBengkel.slice(startIdx, endIdx);

    let html = '';
    pageRecords.forEach((r, idx) => {
      const rowNum = startIdx + idx + 1;
      const cat = r.aging_category || r.kategori_aging || 'Not Overdue';
      const isOverdue = cat !== 'Not Overdue';
      const overdueText = cat.toLowerCase().includes('overdue') ? cat : `Overdue ${cat} Hari`;
      const agingBadge = isOverdue
        ? `<span style="background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 5px; font-weight: 700; font-size: 11px;">${overdueText}</span>`
        : `<span style="background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; padding: 2px 7px; border-radius: 5px; font-weight: 700; font-size: 11px;">Not Overdue</span>`;

      const tglTrans = r.tgl_transaksi || r.trans_date || '-';
      const jatuhTempo = r.jatuh_tempo || r.due_date || '-';
      const noPol = r.no_polisi || r.plate_no || '-';

      html += `
        <tr style="border-bottom: 1px solid #f1f5f9; font-size: 12px; transition: background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
          <td style="padding: 10px 14px; color: #64748b; font-weight: 600;">${rowNum}</td>
          <td style="padding: 10px 14px; font-weight: 700; color: #1e293b;">${r.inv_no || '-'}</td>
          <td style="padding: 10px 14px; color: #475569;">${tglTrans}</td>
          <td style="padding: 10px 14px; color: #dc2626; font-weight: 600;">${jatuhTempo}</td>
          <td style="padding: 10px 14px; font-weight: 700; color: #2563eb;">${noPol}</td>
          <td style="padding: 10px 14px; font-weight: 600; color: #0f172a;">${r.customer || '-'}</td>
          <td style="padding: 10px 14px; text-align: right; font-weight: 600; color: #1e293b;">${formatRp(r.inv_amount)}</td>
          <td style="padding: 10px 14px; text-align: right; font-weight: 700; color: #dc2626;">${formatRp(r.balance)}</td>
          <td style="padding: 10px 14px;">${agingBadge}</td>
          <td style="padding: 10px 14px; color: #64748b; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${r.remark}">${r.remark || '-'}</td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  function renderBengkelPagination() {
    const elInfo = document.getElementById('ar-bk-pagination-info');
    const elPrev = document.getElementById('ar-bk-btn-prev');
    const elNext = document.getElementById('ar-bk-btn-next');

    const total = filteredBengkel.length;
    const totalPages = bkPageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / bkPageSize));

    if (elInfo) {
      const start = total === 0 ? 0 : (bkPage - 1) * bkPageSize + 1;
      const end = bkPageSize === 'all' ? total : Math.min(start + bkPageSize - 1, total);
      elInfo.textContent = `Menampilkan ${start} - ${end} dari total ${total} faktur`;
    }

    if (elPrev) elPrev.disabled = bkPage <= 1;
    if (elNext) elNext.disabled = bkPage >= totalPages;
  }

  // Event Listeners (Separated & Robust)
  function initArEventListeners() {
    // Showroom Listeners
    const elSrSearch = document.getElementById('ar-sr-filter-search');
    if (elSrSearch && !elSrSearch._hasListener) {
      elSrSearch._hasListener = true;
      elSrSearch.addEventListener('input', (e) => {
        srSearch = e.target.value.trim();
        srPage = 1;
        applyShowroomFilters();
      });
    }

    const elSrSpv = document.getElementById('ar-sr-filter-spv');
    if (elSrSpv && !elSrSpv._hasListener) {
      elSrSpv._hasListener = true;
      elSrSpv.addEventListener('change', (e) => {
        srSpv = e.target.value;
        srPage = 1;
        applyShowroomFilters();
      });
    }

    const elSrLeasing = document.getElementById('ar-sr-filter-leasing');
    if (elSrLeasing && !elSrLeasing._hasListener) {
      elSrLeasing._hasListener = true;
      elSrLeasing.addEventListener('change', (e) => {
        srLeasing = e.target.value;
        srPage = 1;
        applyShowroomFilters();
      });
    }

    const elSrPageSize = document.getElementById('ar-sr-page-size');
    if (elSrPageSize && !elSrPageSize._hasListener) {
      elSrPageSize._hasListener = true;
      elSrPageSize.addEventListener('change', (e) => {
        srPageSize = e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10);
        srPage = 1;
        renderShowroomTable();
        renderShowroomPagination();
      });
    }

    const elSrPrev = document.getElementById('ar-sr-btn-prev');
    if (elSrPrev && !elSrPrev._hasListener) {
      elSrPrev._hasListener = true;
      elSrPrev.addEventListener('click', () => {
        if (srPage > 1) {
          srPage--;
          renderShowroomTable();
          renderShowroomPagination();
        }
      });
    }

    const elSrNext = document.getElementById('ar-sr-btn-next');
    if (elSrNext && !elSrNext._hasListener) {
      elSrNext._hasListener = true;
      elSrNext.addEventListener('click', () => {
        const total = filteredShowroom.length;
        const totalPages = srPageSize === 'all' ? 1 : Math.ceil(total / srPageSize);
        if (srPage < totalPages) {
          srPage++;
          renderShowroomTable();
          renderShowroomPagination();
        }
      });
    }

    // Bengkel Listeners
    const elBkSearch = document.getElementById('ar-bk-filter-search');
    if (elBkSearch && !elBkSearch._hasListener) {
      elBkSearch._hasListener = true;
      elBkSearch.addEventListener('input', (e) => {
        bkSearch = e.target.value.trim();
        bkPage = 1;
        applyBengkelFilters();
      });
    }

    const elBkAging = document.getElementById('ar-bk-filter-aging');
    if (elBkAging && !elBkAging._hasListener) {
      elBkAging._hasListener = true;
      elBkAging.addEventListener('change', (e) => {
        bkAging = e.target.value;
        bkPage = 1;
        applyBengkelFilters();
      });
    }

    const elBkPageSize = document.getElementById('ar-bk-page-size');
    if (elBkPageSize && !elBkPageSize._hasListener) {
      elBkPageSize._hasListener = true;
      elBkPageSize.addEventListener('change', (e) => {
        bkPageSize = e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10);
        bkPage = 1;
        renderBengkelTable();
        renderBengkelPagination();
      });
    }

    const elBkPrev = document.getElementById('ar-bk-btn-prev');
    if (elBkPrev && !elBkPrev._hasListener) {
      elBkPrev._hasListener = true;
      elBkPrev.addEventListener('click', () => {
        if (bkPage > 1) {
          bkPage--;
          renderBengkelTable();
          renderBengkelPagination();
        }
      });
    }

    const elBkNext = document.getElementById('ar-bk-btn-next');
    if (elBkNext && !elBkNext._hasListener) {
      elBkNext._hasListener = true;
      elBkNext.addEventListener('click', () => {
        const total = filteredBengkel.length;
        const totalPages = bkPageSize === 'all' ? 1 : Math.ceil(total / bkPageSize);
        if (bkPage < totalPages) {
          bkPage++;
          renderBengkelTable();
          renderBengkelPagination();
        }
      });
    }

    // Global Sync Button
    const elBtnSync = document.getElementById('ar-btn-sync-all');
    if (elBtnSync && !elBtnSync._hasListener) {
      elBtnSync._hasListener = true;
      elBtnSync.addEventListener('click', async () => {
        elBtnSync.disabled = true;
        elBtnSync.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyinkronkan...';
        await initArFinanceModule(true);
        elBtnSync.innerHTML = '<i class="fa-solid fa-check"></i> Data AR Tersinkron!';
        setTimeout(() => {
          elBtnSync.disabled = false;
          elBtnSync.innerHTML = '<i class="fa-solid fa-rotate"></i> Sinkronkan AR dari Google Sheets';
        }, 1500);
      });
    }
  }

  async function initArFinanceModule(forceRefresh = false) {
    initArEventListeners();
    await loadArData(forceRefresh);
    if (!rawArData) {
      console.warn('Data AR tidak dapat dimuat');
      return;
    }

    showroomRecords = rawArData.showroom?.records || [];
    filteredShowroom = [...showroomRecords];

    bengkelRecords = rawArData.bengkel?.records || [];
    filteredBengkel = [...bengkelRecords];

    // Populate Showroom Leasing filter
    const elSrLeasing = document.getElementById('ar-sr-filter-leasing');
    if (elSrLeasing && elSrLeasing.options.length <= 1) {
      const leasingSet = new Set();
      showroomRecords.forEach(r => { if (r.leasing) leasingSet.add(r.leasing.trim()); });
      leasingSet.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l;
        opt.textContent = l;
        elSrLeasing.appendChild(opt);
      });
    }

    renderShowroomKpis();
    renderShowroomTable();
    renderShowroomPagination();

    renderBengkelKpis();
    renderBengkelTable();
    renderBengkelPagination();
  }

  window.initArFinanceModule = initArFinanceModule;
  window.initArEventListeners = initArEventListeners;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initArFinanceModule(false));
  } else {
    initArFinanceModule(false);
  }
})();
