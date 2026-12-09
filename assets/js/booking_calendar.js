// Kalender Booking Servis Bulanan (Aftersales / Bengkel)
// Sumber Data: Google Sheet Booking (1b60d-JO50LU4KyywuULokmDIU7z3Ts_1, GID: 1751906512)
(function () {
  const MOUNT_ID = 'booking-calendar-mount';
  const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1b60d-JO50LU4KyywuULokmDIU7z3Ts_1/edit?gid=1751906512#gid=1751906512';
  const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  let allBookings = [];
  let loaded = false;
  let loading = false;

  const today = new Date();
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth(); // 0-indexed (11 = Desember)
  let filterTipe = 'all';
  let searchQuery = '';

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTipeColor(tipe, cancel) {
    if ((cancel || '').toUpperCase().includes('CANCEL')) {
      return { bg: '#fef2f2', border: '#ef4444', text: '#b91c1c', badge: 'CANCEL' };
    }
    const t = (tipe || '').toUpperCase();
    if (t.includes('M-TOYOTA') || t.includes('MTOYOTA')) {
      return { bg: '#f5f3ff', border: '#7c3aed', text: '#5b21b6', badge: 'M-TOYOTA' };
    }
    if (t.includes('BOC')) {
      return { bg: '#eff6ff', border: '#2563eb', text: '#1d4ed8', badge: 'BOC' };
    }
    if (t.includes('INC')) {
      return { bg: '#ecfdf5', border: '#10b981', text: '#047857', badge: 'Inc. Call' };
    }
    if (t === 'SA') {
      return { bg: '#fffbeb', border: '#f59e0b', text: '#b45309', badge: 'SA' };
    }
    if (t.includes('SALES')) {
      return { bg: '#ecfeff', border: '#06b6d4', text: '#0e7490', badge: 'Sales' };
    }
    return { bg: '#f8fafc', border: '#64748b', text: '#334155', badge: tipe || 'Booking' };
  }

  function sortJam(a, b) {
    const parseMins = (j) => {
      const m = String(j || '').match(/(\d{1,2})[:.](\d{2})/);
      if (!m) return 9999;
      return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    };
    return parseMins(a.jam) - parseMins(b.jam);
  }

  function ensureModal() {
    let modal = document.getElementById('booking-cal-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'booking-cal-modal';
    modal.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:99999; align-items:center; justify-content:center; padding:16px;';
    modal.innerHTML = `
      <div style="background:#ffffff; border-radius:14px; width:100%; max-width:860px; max-height:88vh; display:flex; flex-direction:column; box-shadow:0 20px 50px rgba(0,0,0,0.25); overflow:hidden;">
        <div style="padding:16px 20px; background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%); color:#ffffff; display:flex; align-items:center; justify-content:space-between; gap:12px;">
          <div>
            <h3 id="booking-cal-modal-title" style="margin:0; font-size:16px; font-weight:800; color:#ffffff;">Detail Booking Servis</h3>
            <p id="booking-cal-modal-sub" style="margin:3px 0 0; font-size:12px; color:#cbd5e1;"></p>
          </div>
          <button type="button" id="booking-cal-modal-close" style="background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.25); color:#ffffff; width:32px; height:32px; border-radius:8px; font-size:18px; cursor:pointer; display:flex; align-items:center; justify-content:center;">&times;</button>
        </div>
        <div id="booking-cal-modal-body" style="padding:16px 20px; overflow-y:auto; flex:1;"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'booking-cal-modal-close') {
        modal.style.display = 'none';
      }
    });
    return modal;
  }

  function openDayModal(dateKey, list) {
    const modal = ensureModal();
    const parts = dateKey.split('-');
    const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const dayLabel = `${DAY_NAMES[dObj.getDay()]}, ${parseInt(parts[2], 10)} ${MONTH_NAMES[dObj.getMonth()]} ${parts[0]}`;

    document.getElementById('booking-cal-modal-title').textContent = `Daftar Booking Servis — ${dayLabel}`;
    document.getElementById('booking-cal-modal-sub').textContent = `Total ${list.length} kendaraan terjadwal pada tanggal ini`;

    const body = document.getElementById('booking-cal-modal-body');
    if (list.length === 0) {
      body.innerHTML = `<div style="text-align:center; padding:36px; color:#64748b; font-size:13px;">Tidak ada jadwal booking servis pada tanggal ini.</div>`;
    } else {
      const sorted = [...list].sort(sortJam);
      body.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
            <thead>
              <tr style="background:#f8fafc; border-bottom:2px solid #e2e8f0; color:#475569; font-size:11px; text-transform:uppercase;">
                <th style="padding:9px 10px;">Jam</th>
                <th style="padding:9px 10px;">No Polisi</th>
                <th style="padding:9px 10px;">Pelanggan &amp; WA</th>
                <th style="padding:9px 10px;">Kendaraan</th>
                <th style="padding:9px 10px;">Pekerjaan / Keluhan</th>
                <th style="padding:9px 10px;">Saluran / PIC</th>
                <th style="padding:9px 10px;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map(item => {
                const c = getTipeColor(item.tipe, item.cancel);
                const waClean = (item.wa || '').replace(/[^0-9]/g, '');
                const waHref = waClean ? `https://wa.me/${waClean.startsWith('0') ? '62' + waClean.slice(1) : waClean}` : '';
                const isCancel = (item.cancel || '').toUpperCase().includes('CANCEL');
                return `
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:9px 10px; font-weight:800; color:#0f172a; white-space:nowrap;">${esc(item.jam || '-')}</td>
                    <td style="padding:9px 10px; font-weight:800; color:#1d4ed8; white-space:nowrap;">${esc(item.nopol)}</td>
                    <td style="padding:9px 10px;">
                      <div style="font-weight:700; color:#0f172a; ${isCancel ? 'text-decoration:line-through; color:#94a3b8;' : ''}">${esc(item.nama)}</div>
                      ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" style="font-size:11px; color:#059669; font-weight:600; text-decoration:none;">WA: ${esc(item.wa)}</a>` : ''}
                    </td>
                    <td style="padding:9px 10px; font-weight:600; color:#334155;">${esc(item.model || '-')}</td>
                    <td style="padding:9px 10px; color:#475569;">
                      <div style="font-weight:600;">${esc(item.perbaikan || '-')}</div>
                      ${item.keluhan ? `<div style="font-size:10.5px; color:#64748b;">${esc(item.keluhan)}</div>` : ''}
                    </td>
                    <td style="padding:9px 10px;">
                      <span style="display:inline-block; background:${c.bg}; color:${c.text}; border:1px solid ${c.border}; padding:2px 7px; border-radius:5px; font-size:10.5px; font-weight:700;">${esc(item.tipe || '-')}</span>
                      <div style="font-size:10.5px; color:#64748b; margin-top:2px;">${esc(item.from || item.pic || '-')}</div>
                    </td>
                    <td style="padding:9px 10px; font-size:11px; font-weight:700; color:${isCancel ? '#dc2626' : '#0f172a'};">${esc(item.cancel || item.status || 'Terjadwal')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    modal.style.display = 'flex';
  }

  function renderCalendar() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;

    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    const filtered = allBookings.filter(r => {
      if (!r.date || !r.date.startsWith(monthPrefix)) return false;
      if (filterTipe !== 'all') {
        const t = (r.tipe || '').toUpperCase();
        if (filterTipe === 'M-TOYOTA' && !t.includes('M-TOYOTA') && !t.includes('MTOYOTA')) return false;
        if (filterTipe === 'BOC' && !t.includes('BOC')) return false;
        if (filterTipe === 'INC' && !t.includes('INC')) return false;
        if (filterTipe === 'SA' && t !== 'SA') return false;
        if (filterTipe === 'SALES' && !t.includes('SALES')) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hit = (r.nopol || '').toLowerCase().includes(q) ||
                    (r.nama || '').toLowerCase().includes(q) ||
                    (r.model || '').toLowerCase().includes(q) ||
                    (r.from || '').toLowerCase().includes(q) ||
                    (r.pic || '').toLowerCase().includes(q) ||
                    (r.perbaikan || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const byDate = {};
    filtered.forEach(r => {
      if (!byDate[r.date]) byDate[r.date] = [];
      byDate[r.date].push(r);
    });
    Object.values(byDate).forEach(arr => arr.sort(sortJam));

    const firstDayIdx = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const cellsHtml = [];
    for (let i = 0; i < firstDayIdx; i++) {
      cellsHtml.push(`<div style="background:#f8fafc; border-right:1px solid #e2e8f0; border-bottom:1px solid #e2e8f0; min-height:118px; padding:6px;"></div>`);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${monthPrefix}${String(d).padStart(2, '0')}`;
      const list = byDate[dateKey] || [];
      const isToday = dateKey === todayKey;
      const isWeekend = (new Date(viewYear, viewMonth, d).getDay() === 0);

      const maxShow = 4;
      const visibleItems = list.slice(0, maxShow);
      const extraCount = list.length - visibleItems.length;

      const itemsHtml = visibleItems.map(item => {
        const c = getTipeColor(item.tipe, item.cancel);
        const isCancel = (item.cancel || '').toUpperCase().includes('CANCEL');
        const shortName = (item.nama || '').split(' ').slice(0, 2).join(' ');
        const jamStr = item.jam ? `${esc(item.jam)} ` : '';
        return `
          <div style="background:${c.bg}; border-left:3px solid ${c.border}; color:${c.text}; padding:2px 5px; border-radius:4px; font-size:10px; line-height:1.25; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:700; ${isCancel ? 'text-decoration:line-through; opacity:0.65;' : ''}"
            title="${esc((item.jam || '') + ' | ' + item.nopol + ' | ' + item.nama + ' (' + (item.model || '-') + ') - ' + (item.perbaikan || '-'))}">
            <span style="opacity:0.85;">${jamStr}</span>${esc(item.nopol)} &bull; ${esc(shortName)}
          </div>
        `;
      }).join('');

      const moreHtml = extraCount > 0
        ? `<div style="font-size:10px; font-weight:800; color:#2563eb; padding:1px 4px; cursor:pointer;">+${extraCount} booking lainnya...</div>`
        : '';

      cellsHtml.push(`
        <div class="booking-cal-day" data-date="${dateKey}"
          style="background:${isToday ? '#eff6ff' : (isWeekend ? '#fffafb' : '#ffffff')}; border-right:1px solid #e2e8f0; border-bottom:1px solid #e2e8f0; ${isToday ? 'box-shadow:inset 0 0 0 2px #2563eb;' : ''} min-height:118px; padding:6px; display:flex; flex-direction:column; gap:4px; cursor:${list.length > 0 ? 'pointer' : 'default'}; transition:background 0.12s;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:2px;">
            <span style="font-size:12px; font-weight:800; ${isToday ? 'background:#2563eb; color:#ffffff; padding:1px 7px; border-radius:999px;' : (isWeekend ? 'color:#dc2626;' : 'color:#1e293b;')}">${d}</span>
            ${list.length > 0 ? `<span style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-size:10px; font-weight:800; padding:1px 6px; border-radius:999px;">${list.length}</span>` : ''}
          </div>
          <div style="display:flex; flex-direction:column; gap:3px; overflow:hidden;">
            ${itemsHtml}
            ${moreHtml}
          </div>
        </div>
      `);
    }

    const totalCells = firstDayIdx + daysInMonth;
    const rem = totalCells % 7;
    if (rem !== 0) {
      for (let i = 0; i < (7 - rem); i++) {
        cellsHtml.push(`<div style="background:#f8fafc; border-right:1px solid #e2e8f0; border-bottom:1px solid #e2e8f0; min-height:118px; padding:6px;"></div>`);
      }
    }

    mount.innerHTML = `
      <div class="funnel-card" style="margin-top:24px;">
        <div class="card-header-styled flex-between" style="flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <h3 style="margin:0;">Kalender Jadwal Booking Servis — ${MONTH_NAMES[viewMonth]} ${viewYear}</h3>
              <span class="tag-badge blue" style="font-weight:800;">${filtered.length.toLocaleString('id-ID')} Booking</span>
              ${loading ? `<span style="font-size:11px; color:#64748b;">Memuat data live...</span>` : ''}
            </div>
            <p style="margin:4px 0 0;">Klik tanggal untuk melihat detail seluruh daftar kendaraan booking pada hari tersebut (Sumber: Sheet Menu Booking)</p>
          </div>

          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <div style="display:inline-flex; align-items:center; border:1px solid #cbd5e1; border-radius:8px; overflow:hidden; background:#ffffff;">
              <button type="button" id="bcal-prev" style="padding:6px 10px; border:none; background:#ffffff; cursor:pointer; font-size:12px; font-weight:700; color:#334155;" title="Bulan Sebelumnya">&lsaquo;</button>
              <button type="button" id="bcal-today" style="padding:6px 12px; border:none; border-left:1px solid #e2e8f0; border-right:1px solid #e2e8f0; background:#f8fafc; cursor:pointer; font-size:11.5px; font-weight:700; color:#0f172a;">Bulan Ini</button>
              <button type="button" id="bcal-next" style="padding:6px 10px; border:none; background:#ffffff; cursor:pointer; font-size:12px; font-weight:700; color:#334155;" title="Bulan Berikutnya">&rsaquo;</button>
            </div>
            <button type="button" id="bcal-sync" style="padding:6px 12px; border:1px solid #cbd5e1; border-radius:8px; background:#ffffff; color:#0f172a; font-size:11.5px; font-weight:700; cursor:pointer;">Sinkronkan</button>
            <a href="${SHEET_URL}" target="_blank" rel="noopener noreferrer" class="btn-sheet-link" title="Buka Raw Data Sheet Booking di Google Sheets">
              <span>Buka Sheet Booking</span>
            </a>
          </div>
        </div>

        <!-- Filter Bar -->
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex:1;">
            <input type="text" id="bcal-search" value="${esc(searchQuery)}" placeholder="Cari No Polisi, Nama Pelanggan, Model, PIC..."
              style="padding:6px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:6px; min-width:210px; flex:1; max-width:340px; background:#ffffff;">
            <select id="bcal-filter-tipe" style="padding:6px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:6px; background:#ffffff;">
              <option value="all" ${filterTipe === 'all' ? 'selected' : ''}>Semua Saluran Booking</option>
              <option value="M-TOYOTA" ${filterTipe === 'M-TOYOTA' ? 'selected' : ''}>M-TOYOTA</option>
              <option value="BOC" ${filterTipe === 'BOC' ? 'selected' : ''}>BOC (Booking on Call)</option>
              <option value="INC" ${filterTipe === 'INC' ? 'selected' : ''}>Inc. Call (Incoming)</option>
              <option value="SA" ${filterTipe === 'SA' ? 'selected' : ''}>SA (Service Advisor)</option>
              <option value="SALES" ${filterTipe === 'SALES' ? 'selected' : ''}>Sales Referral</option>
            </select>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:10.5px; font-weight:700;">
            <span style="background:#f5f3ff; color:#5b21b6; border-left:3px solid #7c3aed; padding:2px 6px; border-radius:3px;">M-TOYOTA</span>
            <span style="background:#eff6ff; color:#1d4ed8; border-left:3px solid #2563eb; padding:2px 6px; border-radius:3px;">BOC</span>
            <span style="background:#ecfdf5; color:#047857; border-left:3px solid #10b981; padding:2px 6px; border-radius:3px;">Inc. Call</span>
            <span style="background:#fffbeb; color:#b45309; border-left:3px solid #f59e0b; padding:2px 6px; border-radius:3px;">SA</span>
            <span style="background:#ecfeff; color:#0e7490; border-left:3px solid #06b6d4; padding:2px 6px; border-radius:3px;">Sales</span>
          </div>
        </div>

        <!-- Calendar Grid -->
        <div style="border-top:1px solid #cbd5e1; border-left:1px solid #cbd5e1; border-radius:10px; overflow:hidden; overflow-x:auto;">
          <div style="min-width:780px;">
            <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); background:#0f172a; color:#ffffff;">
              ${DAY_NAMES.map((dn, idx) => `<div style="padding:8px 6px; text-align:center; font-size:11.5px; font-weight:800; letter-spacing:0.4px; ${idx === 0 ? 'color:#fca5a5;' : ''}">${dn}</div>`).join('')}
            </div>
            <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr));">
              ${cellsHtml.join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind events
    document.getElementById('bcal-prev')?.addEventListener('click', () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      renderCalendar();
    });
    document.getElementById('bcal-next')?.addEventListener('click', () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendar();
    });
    document.getElementById('bcal-today')?.addEventListener('click', () => {
      viewYear = today.getFullYear();
      viewMonth = today.getMonth();
      renderCalendar();
    });
    document.getElementById('bcal-sync')?.addEventListener('click', () => loadBookingCalendar(true));
    document.getElementById('bcal-filter-tipe')?.addEventListener('change', (e) => {
      filterTipe = e.target.value;
      renderCalendar();
    });
    const searchEl = document.getElementById('bcal-search');
    if (searchEl) {
      let timer;
      searchEl.addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          searchQuery = e.target.value.trim();
          renderCalendar();
          const el = document.getElementById('bcal-search');
          if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
        }, 180);
      });
    }

    mount.querySelectorAll('.booking-cal-day').forEach(cell => {
      cell.addEventListener('click', () => {
        const dk = cell.getAttribute('data-date');
        const list = byDate[dk] || [];
        if (list.length > 0) openDayModal(dk, list);
      });
    });
  }

  async function loadBookingCalendar(forceRefresh = false) {
    if (loading) return;
    loading = true;
    renderCalendar();
    try {
      const url = '/api/ar-data?type=booking-calendar&refresh=1&_t=' + Date.now();
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.records)) {
          allBookings = json.records;
          loaded = true;
        }
      }
    } catch (e) {
      console.warn('Gagal memuat kalender booking:', e.message);
    } finally {
      loading = false;
      renderCalendar();
    }
  }

  function init() {
    if (!document.getElementById(MOUNT_ID)) return;
    renderCalendar();
    loadBookingCalendar(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
