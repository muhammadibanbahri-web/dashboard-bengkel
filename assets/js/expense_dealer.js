(function () {
  'use strict';

  let expenseData = null;
  let trendChart = null;
  let catChart = null;
  let selectedYear = '2026';
  let selectedCat = 'ALL';

  function fmtRp(val) {
    if (val === null || val === undefined || isNaN(val)) return '-';
    const abs = Math.abs(Math.round(val));
    const sign = val < 0 ? '-' : '';
    return sign + 'Rp ' + abs.toLocaleString('id-ID');
  }

  function fmtShort(val) {
    if (val === null || val === undefined || isNaN(val)) return '-';
    const abs = Math.abs(val);
    if (abs >= 1e9) return (val / 1e9).toFixed(2).replace('.', ',') + ' M';
    const jt = val / 1e6;
    return (Math.abs(jt) >= 100 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')) + ' Jt';
  }

  async function loadExpenseData() {
    if (expenseData) return expenseData;
    const paths = ['data/expense_dealer_data.json', './data/expense_dealer_data.json', '../data/expense_dealer_data.json'];
    for (const p of paths) {
      try {
        const res = await fetch(p + '?v=' + Date.now());
        if (res.ok) {
          expenseData = await res.json();
          return expenseData;
        }
      } catch (_) {}
    }
    return null;
  }

  function getSeries(yearStr, catName) {
    if (!expenseData || !expenseData.years || !expenseData.years[yearStr]) {
      return { actual: new Array(12).fill(null), budget: new Array(12).fill(null) };
    }
    const yObj = expenseData.years[yearStr];
    if (catName === 'ALL') {
      return { actual: yObj.totalActual || [], budget: yObj.totalBudget || [] };
    }
    const found = (yObj.categories || []).find(c => c.name === catName);
    return found ? { actual: found.actual || [], budget: found.budget || [] } : { actual: [], budget: [] };
  }

  function sumValid(arr) {
    return (arr || []).reduce((acc, v) => acc + (typeof v === 'number' && !isNaN(v) ? v : 0), 0);
  }

  function countValid(arr) {
    return (arr || []).filter(v => typeof v === 'number' && !isNaN(v) && v !== 0).length;
  }

  function renderExpenseKpis() {
    const { actual, budget } = getSeries(selectedYear, selectedCat);
    const months = (expenseData && expenseData.meta && expenseData.meta.months) || [];
    const activeMonths = actual.map((v, i) => ({ v, b: budget[i], m: months[i] || `Bln ${i + 1}` })).filter(x => typeof x.v === 'number' && x.v !== 0);

    const totAct = sumValid(actual);
    const totBud = activeMonths.reduce((s, x) => s + (typeof x.b === 'number' ? x.b : 0), 0);
    const diff = totAct - totBud;
    const diffPct = totBud > 0 ? ((diff / totBud) * 100).toFixed(1) : '0.0';
    const avg = activeMonths.length > 0 ? totAct / activeMonths.length : 0;

    let peak = { m: '-', v: 0 };
    activeMonths.forEach(x => {
      if (x.v > peak.v) peak = { m: x.m, v: x.v };
    });

    const elAct = document.getElementById('exp-kpi-actual');
    const elActSub = document.getElementById('exp-kpi-actual-sub');
    const elBud = document.getElementById('exp-kpi-budget');
    const elBudSub = document.getElementById('exp-kpi-budget-sub');
    const elVar = document.getElementById('exp-kpi-var');
    const elVarSub = document.getElementById('exp-kpi-var-sub');
    const elAvg = document.getElementById('exp-kpi-avg');
    const elAvgSub = document.getElementById('exp-kpi-avg-sub');

    if (elAct) elAct.textContent = fmtRp(totAct);
    if (elActSub) elActSub.textContent = `${activeMonths.length} bulan aktif (${selectedYear}) • ${selectedCat === 'ALL' ? 'Semua Pos Expense' : selectedCat}`;
    if (elBud) elBud.textContent = fmtRp(totBud);
    if (elBudSub) elBudSub.textContent = `Budget periode aktif (${selectedYear})`;
    if (elVar) {
      elVar.textContent = (diff > 0 ? '+' : '') + fmtRp(diff);
      elVar.style.color = diff <= 0 ? '#15803d' : '#dc2626';
    }
    if (elVarSub) elVarSub.textContent = `${diff > 0 ? 'Over' : 'Under'} budget ${Math.abs(parseFloat(diffPct))}% vs Budget`;
    if (elAvg) elAvg.textContent = fmtRp(avg);
    if (elAvgSub) elAvgSub.textContent = `Puncak: ${peak.m} (${fmtShort(peak.v)})`;
  }

  function renderExpenseTrendChart() {
    const ctx = document.getElementById('chart-expense-yearly-trend');
    if (!ctx || !expenseData) return;

    const months = expenseData.meta.months || ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const s24 = getSeries('2024', selectedCat).actual;
    const s25 = getSeries('2025', selectedCat).actual;
    const s26 = getSeries('2026', selectedCat).actual;

    const badge = document.getElementById('exp-trend-badge');
    if (badge) badge.textContent = selectedCat === 'ALL' ? 'Total Semua Expense' : selectedCat;

    if (trendChart) trendChart.destroy();
    trendChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: months,
        datasets: [
          {
            label: 'Aktual 2024',
            data: s24,
            borderColor: '#64748b',
            backgroundColor: 'rgba(100,116,139,0.1)',
            borderWidth: 2,
            borderDash: [4, 3],
            pointRadius: 3.5,
            tension: 0.25,
            spanGaps: false
          },
          {
            label: 'Aktual 2025',
            data: s25,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2,132,199,0.1)',
            borderWidth: 2.5,
            pointRadius: 4,
            tension: 0.25,
            spanGaps: false
          },
          {
            label: 'Aktual 2026',
            data: s26,
            borderColor: '#dc2626',
            backgroundColor: 'rgba(220,38,38,0.12)',
            borderWidth: 3,
            pointRadius: 4.5,
            tension: 0.25,
            spanGaps: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom' },
          universalDataLabels: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => `${c.dataset.label}: ${fmtRp(c.parsed.y)}`
            }
          },
          datalabels: {
            display: (c) => {
              const targetIdx = selectedYear === '2024' ? 0 : (selectedYear === '2025' ? 1 : 2);
              return c.datasetIndex === targetIdx && typeof c.dataset.data[c.dataIndex] === 'number' && c.dataset.data[c.dataIndex] !== 0;
            },
            align: 'top',
            offset: 4,
            font: { size: 10, weight: '700' },
            color: (c) => c.dataset.borderColor,
            formatter: (v) => v ? fmtShort(v) : ''
          }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            grace: '14%',
            ticks: {
              callback: (v) => fmtShort(v)
            }
          }
        }
      }
    });
  }

  function renderExpenseCategoryChart() {
    const ctx = document.getElementById('chart-expense-categories');
    if (!ctx || !expenseData) return;

    const yObj = expenseData.years[selectedYear];
    if (!yObj) return;

    const items = (yObj.categories || []).map(c => ({
      name: c.name.replace(/^Total\s+/i, ''),
      actual: sumValid(c.actual),
      budget: c.actual.reduce((s, v, idx) => s + (typeof v === 'number' && v !== 0 && typeof c.budget[idx] === 'number' ? c.budget[idx] : 0), 0)
    })).sort((a, b) => b.actual - a.actual);

    const badge = document.getElementById('exp-cat-badge');
    if (badge) badge.textContent = `Tahun ${selectedYear} (16 Pos)`;

    if (catChart) catChart.destroy();
    catChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => i.name),
        datasets: [
          {
            label: `Aktual ${selectedYear}`,
            data: items.map(i => i.actual),
            backgroundColor: '#2563eb',
            borderRadius: 4,
            barThickness: 12
          },
          {
            label: `Budget ${selectedYear}`,
            data: items.map(i => i.budget),
            backgroundColor: '#cbd5e1',
            borderRadius: 4,
            barThickness: 12
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom' },
          universalDataLabels: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => `${c.dataset.label}: ${fmtRp(c.parsed.x)}`
            }
          },
          datalabels: {
            display: (c) => c.datasetIndex === 0 && c.dataset.data[c.dataIndex] > 0,
            anchor: 'end',
            align: 'right',
            offset: 4,
            color: '#1e293b',
            font: { size: 10, weight: '700' },
            formatter: (v) => fmtShort(v)
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grace: '16%',
            ticks: { callback: (v) => fmtShort(v) }
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 10.5, weight: '600' } }
          }
        }
      }
    });
  }

  function renderExpenseTable() {
    const tbody = document.getElementById('expense-dealer-tbody');
    const tfoot = document.getElementById('expense-dealer-tfoot');
    if (!tbody || !expenseData) return;

    const yObj = expenseData.years[selectedYear];
    if (!yObj) return;

    tbody.innerHTML = (yObj.categories || []).map((c, idx) => {
      const rowTot = sumValid(c.actual);
      const isSelected = selectedCat === c.name;
      const monthCells = c.actual.map(v => {
        if (typeof v !== 'number' || v === 0) return '<td style="text-align:right;padding:7px 8px;color:#cbd5e1;">-</td>';
        return `<td style="text-align:right;padding:7px 8px;color:#334155;font-variant-numeric:tabular-nums;">${fmtShort(v)}</td>`;
      }).join('');

      return `
        <tr style="border-bottom:1px solid #f1f5f9;font-size:11.5px;${isSelected ? 'background:#eff6ff;' : ''}">
          <td style="padding:7px 10px;text-align:center;color:#64748b;">${idx + 1}</td>
          <td style="padding:7px 10px;font-weight:700;color:#0f172a;white-space:nowrap;">${c.name}</td>
          ${monthCells}
          <td style="text-align:right;padding:7px 10px;font-weight:800;color:#1d4ed8;background:#f8fafc;white-space:nowrap;">${fmtRp(rowTot)}</td>
        </tr>
      `;
    }).join('');

    if (tfoot) {
      const totYear = sumValid(yObj.totalActual);
      const totCells = (yObj.totalActual || []).map(v => {
        if (typeof v !== 'number' || v === 0) return '<td style="text-align:right;padding:8px;color:#94a3b8;">-</td>';
        return `<td style="text-align:right;padding:8px;font-weight:800;color:#0f172a;">${fmtShort(v)}</td>`;
      }).join('');
      tfoot.innerHTML = `
        <tr style="background:#eff6ff;border-top:2px solid #bfdbfe;font-size:12px;">
          <td colspan="2" style="padding:9px 10px;font-weight:800;color:#1e3a8a;">TOTAL EXPENSE (${selectedYear})</td>
          ${totCells}
          <td style="text-align:right;padding:9px 10px;font-weight:900;color:#1e3a8a;white-space:nowrap;">${fmtRp(totYear)}</td>
        </tr>
      `;
    }
  }

  function renderAllExpense() {
    renderExpenseKpis();
    renderExpenseTrendChart();
    renderExpenseCategoryChart();
    renderExpenseTable();
  }

  async function initExpenseDealerModule() {
    const pane = document.getElementById('pane-expense-dealer');
    if (!pane) return;

    await loadExpenseData();
    if (!expenseData) return;

    const yearSel = document.getElementById('exp-filter-year');
    const catSel = document.getElementById('exp-filter-category');

    if (catSel && catSel.options.length <= 1 && expenseData.meta && Array.isArray(expenseData.meta.categories)) {
      expenseData.meta.categories.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        catSel.appendChild(opt);
      });
    }

    if (yearSel && !yearSel.dataset.bound) {
      yearSel.dataset.bound = '1';
      yearSel.addEventListener('change', (e) => {
        selectedYear = e.target.value;
        renderAllExpense();
      });
    }
    if (catSel && !catSel.dataset.bound) {
      catSel.dataset.bound = '1';
      catSel.addEventListener('change', (e) => {
        selectedCat = e.target.value;
        renderAllExpense();
      });
    }

    renderAllExpense();
  }

  window.initExpenseDealerModule = initExpenseDealerModule;

  document.addEventListener('DOMContentLoaded', () => {
    const tabBtn = document.querySelector('.tab-nav-link[data-target="pane-expense-dealer"]');
    if (tabBtn) {
      tabBtn.addEventListener('click', () => {
        setTimeout(() => initExpenseDealerModule(), 50);
      });
    }
    if (window.location.hash === '#pane-expense-dealer') {
      setTimeout(() => initExpenseDealerModule(), 100);
    }
  });
})();
