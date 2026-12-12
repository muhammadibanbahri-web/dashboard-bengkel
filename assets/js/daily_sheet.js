/**
 * DAILY MONITORING SPREADSHEET MODULE (Sheet "biweekly", GID: 891349423)
 * Mirrors AO Report live iframe embed controls
 */
(function () {
  'use strict';

  const SHEET_ID = '1-x2tUD2B736V21nHjuQjS0AoZW41lAiXcfWGUf2wzeA';
  const GID = '891349423';

  function getUrl(mode) {
    if (mode === 'minimal') {
      return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?rm=minimal&gid=${GID}#gid=${GID}`;
    }
    if (mode === 'htmlembed') {
      return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlembed?gid=${GID}&widget=true&headers=false`;
    }
    return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=${GID}#gid=${GID}`;
  }

  function initDailySheet() {
    const frame = document.getElementById('daily-google-sheet-frame');
    const loading = document.getElementById('daily-iframe-loading');
    const modeSel = document.getElementById('daily-sheet-mode-select');
    const btnRefresh = document.getElementById('daily-btn-refresh-sheet');
    const btnFullscreen = document.getElementById('daily-btn-fullscreen');
    const wrapper = document.getElementById('daily-iframe-wrapper');
    const lastUpdateEl = document.getElementById('daily-last-update-tag');

    if (!frame || frame.dataset.bound) return;
    frame.dataset.bound = '1';

    const updateTimestamp = () => {
      if (lastUpdateEl) {
        const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        lastUpdateEl.textContent = `Terakhir: ${now}`;
      }
    };

    frame.addEventListener('load', () => {
      if (loading) loading.style.display = 'none';
      updateTimestamp();
    });

    if (modeSel) {
      modeSel.addEventListener('change', () => {
        if (loading) loading.style.display = 'flex';
        frame.src = getUrl(modeSel.value);
      });
    }

    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => {
        if (loading) loading.style.display = 'flex';
        const base = getUrl(modeSel ? modeSel.value : 'edit');
        frame.src = base + (base.includes('?') ? '&' : '?') + '_t=' + Date.now();
      });
    }

    if (btnFullscreen && wrapper) {
      btnFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          wrapper.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      });
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-nav-link');
    if (btn && btn.getAttribute('data-target') === 'pane-daily') {
      initDailySheet();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    if (window.location.hash === '#pane-daily') {
      initDailySheet();
    }
  });
})();
