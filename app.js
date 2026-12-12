// =============================================
// UI Controller — Dashboard Application
// Enhanced: Login, Add/Delete, Charts, Payment History
// =============================================

(function () {
  'use strict';

  // --- State ---
  let allAccounts = [];
  let filteredAccounts = [];
  let currentPage = 1;
  let perPage = 25;
  let sortColumn = 'riskScore';
  let sortDirection = 'desc';
  let searchQuery = '';
  let activeDropdown = null;
  let detailPanelAccount = null;
  let selectedIds = new Set();
  let collectionQueue = [];
  let deleteTarget = null; // account ID pending deletion
  let detailChart = null;  // Chart.js instance for detail panel

  // Chart instances
  let chartDonut = null;
  let chartDPD = null;
  let chartStatus = null;
  let chartTrend = null;

  let weights = { ...ScoringEngine.DEFAULT_WEIGHTS };

  let filters = {
    riskLevel: 'all',
    minDPD: 0,
    maxDPD: Infinity,
    minLoanBalance: 0,
    maxLoanBalance: Infinity,
    status: 'all'
  };

  const MONTHS = ['M-6', 'M-5', 'M-4', 'M-3', 'M-2', 'M-1'];

  // --- Valid users ---
  const USERS = {
    'admin': 'admin123',
    'agent1': 'pass123',
    'manager': 'pass123'
  };

  // ========== LOGIN ==========
  function initLogin() {
    const loginScreen = document.getElementById('login-screen');
    const dashboard = document.getElementById('dashboard-wrapper');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const logoutBtn = document.getElementById('btn-logout');

    // Check if already logged in
    const savedUser = sessionStorage.getItem('idpp_user');
    if (savedUser) {
      loginScreen.classList.add('hidden');
      dashboard.classList.remove('hidden');
      document.getElementById('logged-in-user').textContent = savedUser;
      initDashboard();
      return;
    }

    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;

      if (USERS[username] && USERS[username] === password) {
        sessionStorage.setItem('idpp_user', username);
        loginScreen.classList.add('hidden');
        dashboard.classList.remove('hidden');
        document.getElementById('logged-in-user').textContent = username;
        loginError.classList.add('hidden');
        initDashboard();
      } else {
        loginError.classList.remove('hidden');
        document.getElementById('login-password').value = '';
        document.getElementById('login-password').focus();
      }
    });

    logoutBtn.addEventListener('click', () => {
      sessionStorage.removeItem('idpp_user');
      location.reload();
    });
  }

  // ========== DASHBOARD INIT ==========
  function initDashboard() {
    allAccounts = DataModule.generateAccounts(200);
    ScoringEngine.scoreAllAccounts(allAccounts, weights);
    applyFilters();
    bindEvents();
    initTabs();
    initSelection();
    initQueue();
    initExport();
    initAddAccount();
    initDeleteAccount();
    render();
    updateClock();
    setInterval(updateClock, 60000);
  }

  function updateClock() {
    const el = document.getElementById('header-time');
    if (el) {
      const now = new Date();
      el.textContent = now.toLocaleString('en-US', {
        month: 'short', day: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
    }
  }

  // --- Filtering ---
  function applyFilters() {
    filteredAccounts = allAccounts.filter(a => {
      if (filters.riskLevel !== 'all' && a.riskTier !== filters.riskLevel.toUpperCase()) return false;
      if (a.currentDPD < filters.minDPD) return false;
      if (a.currentDPD > filters.maxDPD) return false;
      if (a.loanAmount < filters.minLoanBalance) return false;
      if (a.loanAmount > filters.maxLoanBalance) return false;
      if (filters.status !== 'all' && a.status !== filters.status) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!a.id.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    applySorting();
    currentPage = 1;
  }

  // --- Sorting ---
  function applySorting() {
    filteredAccounts.sort((a, b) => {
      let valA, valB;
      switch (sortColumn) {
        case 'id': valA = a.id; valB = b.id; break;
        case 'name': valA = a.name; valB = b.name; break;
        case 'loanAmount': valA = a.loanAmount; valB = b.loanAmount; break;
        case 'currentDPD': valA = a.currentDPD; valB = b.currentDPD; break;
        case 'paymentMethodChanges': valA = a.paymentMethodChanges; valB = b.paymentMethodChanges; break;
        case 'riskScore': valA = a.riskScore; valB = b.riskScore; break;
        case 'riskTier': valA = a.riskTier; valB = b.riskTier; break;
        case 'status': valA = a.status; valB = b.status; break;
        default: valA = a.riskScore; valB = b.riskScore;
      }

      if (typeof valA === 'string') {
        const cmp = valA.localeCompare(valB);
        return sortDirection === 'asc' ? cmp : -cmp;
      }
      return sortDirection === 'asc' ? valA - valB : valB - valA;
    });
  }

  // --- Rendering ---
  function render() {
    renderMetrics();
    renderRiskDistribution();
    renderTable();
    renderPagination();
    renderWeightValues();
  }

  function renderMetrics() {
    const metrics = ScoringEngine.computeMetrics(filteredAccounts);
    const allMetrics = ScoringEngine.computeMetrics(allAccounts);

    document.getElementById('metric-total').textContent = allMetrics.total.toLocaleString();
    document.getElementById('metric-high-risk').textContent = allMetrics.highRisk.toLocaleString();
    document.getElementById('metric-delinquency-rate').textContent = allMetrics.delinquentRate + '%';
    document.getElementById('metric-avg-risk').textContent = allMetrics.avgRisk + '%';
    document.getElementById('metric-exposure').textContent = '$' + (allMetrics.highRiskExposure / 1000).toFixed(0) + 'K';

    // Toolbar count
    document.getElementById('table-count').textContent =
      `${filteredAccounts.length} of ${allAccounts.length} accounts`;
  }

  function renderRiskDistribution() {
    const metrics = ScoringEngine.computeMetrics(allAccounts);
    const total = metrics.total || 1;
    const highPct = (metrics.highRisk / total * 100).toFixed(1);
    const medPct = (metrics.mediumRisk / total * 100).toFixed(1);
    const lowPct = (metrics.lowRisk / total * 100).toFixed(1);

    document.getElementById('risk-bar-high').style.width = highPct + '%';
    document.getElementById('risk-bar-medium').style.width = medPct + '%';
    document.getElementById('risk-bar-low').style.width = lowPct + '%';

    document.getElementById('risk-legend-high').textContent = metrics.highRisk;
    document.getElementById('risk-legend-medium').textContent = metrics.mediumRisk;
    document.getElementById('risk-legend-low').textContent = metrics.lowRisk;
  }

  function renderTable() {
    const start = (currentPage - 1) * perPage;
    const end = start + perPage;
    const pageData = filteredAccounts.slice(start, end);

    const tbody = document.getElementById('table-body');
    tbody.innerHTML = '';

    if (pageData.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="10" style="text-align:center;padding:40px;color:var(--text-muted);">No accounts match current filters</td>`;
      tbody.appendChild(tr);
      return;
    }

    pageData.forEach(account => {
      const tr = document.createElement('tr');
      tr.dataset.accountId = account.id;
      const tierClass = account.riskTier.toLowerCase();
      const riskClass = `risk-score--${tierClass}`;
      const badgeClass = `risk-badge--${tierClass}`;
      let statusClass = '';
      if (account.status === 'Contacted') statusClass = 'status-badge--contacted';
      else if (account.status === 'Escalated') statusClass = 'status-badge--escalated';
      else if (account.status === 'Resolved') statusClass = 'status-badge--resolved';
      const maxDelay = Math.max(...account.paymentDelays, 1);
      const trendBarsHTML = account.paymentDelays.map((d, i) => {
        const h = Math.max(1, (d / Math.max(maxDelay, 30)) * 20);
        let barClass = 'trend-bar--ok';
        if (d > 15) barClass = 'trend-bar--danger';
        else if (d > 5) barClass = 'trend-bar--warn';
        return `<div class="trend-bar ${barClass}" style="height:${h}px" title="M-${6 - i}: ${d}d late"></div>`;
      }).join('');
      const checked = selectedIds.has(account.id) ? 'checked' : '';
      tr.innerHTML = `
        <td class="col-check"><input type="checkbox" class="row-check" data-id="${account.id}" ${checked}></td>
        <td class="col-id"><a href="#" class="account-link" data-id="${account.id}" style="color:var(--accent-blue);text-decoration:none;">${account.id}</a></td>
        <td class="col-name" style="font-family:var(--font-sans)">${account.name}</td>
        <td class="col-loan text-right">$${account.loanAmount.toLocaleString()}</td>
        <td class="col-dpd text-right" style="font-weight:600;${account.currentDPD > 30 ? 'color:var(--risk-high)' : account.currentDPD > 10 ? 'color:var(--risk-medium)' : ''}">${account.currentDPD}</td>
        <td class="col-pmc text-center">${account.paymentMethodChanges}</td>
        <td class="col-trend"><div class="trend-bars">${trendBarsHTML}</div></td>
        <td class="col-risk text-right"><span class="risk-score ${riskClass}">${account.riskScore.toFixed(1)}%</span></td>
        <td class="col-tier text-center"><span class="risk-badge ${badgeClass}">${account.riskTier}</span></td>
        <td class="col-status"><span class="status-badge ${statusClass}" data-account-id="${account.id}">${account.status}</span></td>
      `;

      tbody.appendChild(tr);
    });

    // Update sort indicators
    document.querySelectorAll('.data-table th').forEach(th => {
      th.classList.remove('sorted-asc', 'sorted-desc');
      if (th.dataset.sort === sortColumn) {
        th.classList.add(sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc');
      }
    });
  }

  function renderPagination() {
    const totalPages = Math.max(1, Math.ceil(filteredAccounts.length / perPage));
    const start = (currentPage - 1) * perPage + 1;
    const end = Math.min(currentPage * perPage, filteredAccounts.length);

    document.getElementById('pagination-info').textContent =
      filteredAccounts.length > 0
        ? `Showing ${start}–${end} of ${filteredAccounts.length}`
        : 'No results';

    const controls = document.getElementById('pagination-controls');
    controls.innerHTML = '';

    const prevBtn = createPaginationBtn('‹', currentPage > 1, () => {
      currentPage--;
      renderTable();
      renderPagination();
    });
    controls.appendChild(prevBtn);

    const pages = getPaginationRange(currentPage, totalPages);
    pages.forEach(p => {
      if (p === '...') {
        const dots = document.createElement('span');
        dots.textContent = '…';
        dots.style.cssText = 'padding:0 4px;color:var(--text-muted);font-size:11px;';
        controls.appendChild(dots);
      } else {
        const btn = createPaginationBtn(p, true, () => {
          currentPage = p;
          renderTable();
          renderPagination();
        });
        if (p === currentPage) btn.classList.add('pagination__btn--active');
        controls.appendChild(btn);
      }
    });

    const nextBtn = createPaginationBtn('›', currentPage < totalPages, () => {
      currentPage++;
      renderTable();
      renderPagination();
    });
    controls.appendChild(nextBtn);
  }

  function createPaginationBtn(label, enabled, onClick) {
    const btn = document.createElement('button');
    btn.className = 'pagination__btn';
    btn.textContent = label;
    btn.disabled = !enabled;
    if (enabled) btn.addEventListener('click', onClick);
    return btn;
  }

  function getPaginationRange(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [];
    if (current <= 4) {
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push('...', total);
    } else if (current >= total - 3) {
      pages.push(1, '...');
      for (let i = total - 4; i <= total; i++) pages.push(i);
    } else {
      pages.push(1, '...', current - 1, current, current + 1, '...', total);
    }
    return pages;
  }

  function renderWeightValues() {
    document.getElementById('weight-dpd-val').textContent = (weights.cumulativeDPD * 100).toFixed(0) + '%';
    document.getElementById('weight-roc-val').textContent = (weights.rateOfChange * 100).toFixed(0) + '%';
    document.getElementById('weight-pmc-val').textContent = (weights.paymentMethodChanges * 100).toFixed(0) + '%';
  }

  // ========== DETAIL PANEL (Enhanced with Payment History) ==========
  function openDetailPanel(accountId) {
    const account = allAccounts.find(a => a.id === accountId);
    if (!account) return;
    detailPanelAccount = account;

    const panel = document.getElementById('detail-panel');
    const body = document.getElementById('detail-panel-body');

    const tierClass = account.riskTier.toLowerCase();

    // Score breakdown
    const dpdMax = Math.max(...allAccounts.map(a => a.cumulativeDPD), 1);
    const rocMin = Math.min(...allAccounts.map(a => a.rateOfChange));
    const rocMax = Math.max(...allAccounts.map(a => a.rateOfChange), 1);
    const pmcMax = Math.max(...allAccounts.map(a => a.paymentMethodChanges), 1);

    const f1 = ScoringEngine.normalize(account.cumulativeDPD, 0, dpdMax);
    const f2 = ScoringEngine.normalize(account.rateOfChange, rocMin, rocMax);
    const f3 = ScoringEngine.normalize(account.paymentMethodChanges, 0, pmcMax);

    // Payment history summary
    const history = account.paymentHistory || [];
    const onTimeCount = history.filter(p => p.status === 'On-Time').length;
    const lateCount = history.filter(p => p.status === 'Late').length;
    const missedCount = history.filter(p => p.status === 'Missed').length;
    const totalPaid = history.reduce((s, p) => s + p.amountPaid, 0);
    const totalDue = history.reduce((s, p) => s + p.amountDue, 0);

    // Build payment timeline rows
    let timelineHTML = '';
    if (history.length > 0) {
      timelineHTML = `
        <div class="detail-section">
          <div class="detail-section__heading">Payment vs Due (12 Months)</div>
          <div class="detail-chart-container">
            <canvas id="detail-payment-chart"></canvas>
          </div>
        </div>
        <div class="detail-section">
          <div class="detail-section__heading">Payment History — ${onTimeCount} On-Time, ${lateCount} Late, ${missedCount} Missed</div>
          <table class="payment-timeline">
            <thead>
              <tr><th>Month</th><th>Due</th><th>Paid</th><th>Delay</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${history.map(p => {
                const statusClass = p.status === 'On-Time' ? 'on-time' : p.status === 'Late' ? 'late' : 'missed';
                const delayText = p.daysLate === null ? '—' : p.daysLate === 0 ? '0d' : `+${p.daysLate}d`;
                const paidColor = p.amountPaid < p.amountDue ? 'color:var(--risk-high)' : '';
                return `<tr>
                  <td>${p.month}</td>
                  <td>$${p.amountDue.toLocaleString()}</td>
                  <td style="${paidColor}">$${p.amountPaid.toLocaleString()}</td>
                  <td>${delayText}</td>
                  <td><span class="payment-status payment-status--${statusClass}">${p.status}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    // Calculate Next Month Risk Forecast
    const projectedDelay = Math.max(0, Math.round(account.currentDPD + account.rateOfChange));
    const nextDelays = [...account.paymentDelays.slice(1), projectedDelay];
    const nextCumulative = nextDelays.reduce((s, d) => s + d, 0);
    
    let nextRateOfChange = 0;
    if (nextDelays.length >= 2) {
      const n = nextDelays.length;
      const xMean = (n - 1) / 2;
      const yMean = nextDelays.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let j = 0; j < n; j++) {
        num += (j - xMean) * (nextDelays[j] - yMean);
        den += (j - xMean) * (j - xMean);
      }
      nextRateOfChange = den !== 0 ? num / den : 0;
    }
    
    const normBounds = {
      dpdMin: 0,
      dpdMax: dpdMax,
      rocMin: rocMin,
      rocMax: rocMax,
      pmcMin: 0,
      pmcMax: pmcMax
    };
    
    const nextScore = ScoringEngine.computeRiskScore({
      cumulativeDPD: nextCumulative,
      rateOfChange: nextRateOfChange,
      paymentMethodChanges: account.paymentMethodChanges
    }, weights, normBounds);
    const nextTier = ScoringEngine.getRiskTier(nextScore);
    const forecastTrendSymbol = nextScore > account.riskScore ? '📈 Up' : nextScore < account.riskScore ? '📉 Down' : '➔ Flat';
    const forecastTrendColor = nextScore > account.riskScore ? 'var(--risk-high)' : nextScore < account.riskScore ? 'var(--risk-low)' : 'var(--text-muted)';

    const emi = Math.round(account.loanAmount / 48);

    body.innerHTML = `
      <div class="detail-section">
        <div class="detail-section__heading">Account Information</div>
        <div class="detail-row"><span class="detail-row__label">Account ID</span><span class="detail-row__value">${account.id}</span></div>
        <div class="detail-row"><span class="detail-row__label">Customer</span><span class="detail-row__value" style="font-family:var(--font-sans)">${account.name}</span></div>
        <div class="detail-row"><span class="detail-row__label">Loan Amount</span><span class="detail-row__value">$${account.loanAmount.toLocaleString()}</span></div>
        <div class="detail-row"><span class="detail-row__label">Monthly EMI</span><span class="detail-row__value">$${emi.toLocaleString()}</span></div>
        <div class="detail-row"><span class="detail-row__label">Current DPD</span><span class="detail-row__value" style="color:var(--risk-${tierClass})">${account.currentDPD} days</span></div>
        <div class="detail-row"><span class="detail-row__label">Status</span><span class="detail-row__value">${account.status}</span></div>
        <div class="detail-row"><span class="detail-row__label">Total Paid (12mo)</span><span class="detail-row__value">$${totalPaid.toLocaleString()} / $${totalDue.toLocaleString()}</span></div>
      </div>

      <div class="detail-section">
        <div class="detail-section__heading">Risk Assessment & Forecast</div>
        <div class="detail-row"><span class="detail-row__label">Risk Score</span><span class="detail-row__value risk-score--${tierClass}">${account.riskScore.toFixed(1)}%</span></div>
        <div class="detail-row"><span class="detail-row__label">Risk Tier</span><span class="detail-row__value"><span class="risk-badge risk-badge--${tierClass}">${account.riskTier}</span></span></div>
        <div class="detail-row"><span class="detail-row__label">Cumulative DPD</span><span class="detail-row__value">${account.cumulativeDPD} days</span></div>
        <div class="detail-row"><span class="detail-row__label">Late Payments</span><span class="detail-row__value">${account.latePaymentCount}/6</span></div>
        <div class="detail-row"><span class="detail-row__label">Method Changes</span><span class="detail-row__value">${account.paymentMethodChanges}</span></div>
        <div class="detail-row"><span class="detail-row__label">Trend Slope</span><span class="detail-row__value">${account.rateOfChange.toFixed(2)}</span></div>
        <div class="detail-row" style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed var(--border-primary);">
          <span class="detail-row__label" style="font-weight: 600;">Next Month Forecast</span>
          <span class="detail-row__value risk-score--${nextTier.toLowerCase()}">${nextScore.toFixed(1)}% (<span style="color:${forecastTrendColor}">${forecastTrendSymbol}</span>)</span>
        </div>
      </div>

      <div class="detail-section" style="background: var(--bg-tertiary); padding: 12px; border: 1px solid var(--border-primary); border-radius: 4px;">
        <div class="detail-section__heading" style="border-bottom: none; margin-bottom: 8px;">"What-If" Payment Simulator</div>
        <div class="filter-group" style="margin-bottom: 8px;">
          <label class="filter-group__label">Simulate Next Payment ($)</label>
          <div style="display:flex; gap:6px; align-items:center;">
            <input type="number" id="sim-payment-input" value="${emi}" min="0" max="${emi * 2}" style="flex:1;">
            <button class="header-btn" id="btn-run-simulation" style="height: 30px;">Simulate</button>
          </div>
        </div>
        <div class="detail-row"><span class="detail-row__label">Simulated Risk</span><span class="detail-row__value" id="sim-result-score">—</span></div>
        <div class="detail-row"><span class="detail-row__label">Simulated Tier</span><span class="detail-row__value" id="sim-result-tier">—</span></div>
        <div class="detail-row"><span class="detail-row__label">Risk Delta</span><span class="detail-row__value" id="sim-result-diff" style="font-weight: 600;">—</span></div>
      </div>

      <div class="detail-section">
        <div class="detail-section__heading">Score Breakdown</div>
        <div class="score-breakdown">
          <div class="score-component">
            <span class="score-component__label">DPD</span>
            <div class="score-component__bar-track"><div class="score-component__bar-fill" style="width:${f1 * 100}%;background:var(--risk-${f1 > 0.6 ? 'high' : f1 > 0.3 ? 'medium' : 'low'})"></div></div>
            <span class="score-component__val">${(f1 * 100).toFixed(0)}%</span>
          </div>
          <div class="score-component">
            <span class="score-component__label">Trend</span>
            <div class="score-component__bar-track"><div class="score-component__bar-fill" style="width:${f2 * 100}%;background:var(--risk-${f2 > 0.6 ? 'high' : f2 > 0.3 ? 'medium' : 'low'})"></div></div>
            <span class="score-component__val">${(f2 * 100).toFixed(0)}%</span>
          </div>
          <div class="score-component">
            <span class="score-component__label">PMC</span>
            <div class="score-component__bar-track"><div class="score-component__bar-fill" style="width:${f3 * 100}%;background:var(--risk-${f3 > 0.6 ? 'high' : f3 > 0.3 ? 'medium' : 'low'})"></div></div>
            <span class="score-component__val">${(f3 * 100).toFixed(0)}%</span>
          </div>
        </div>
      </div>

      ${timelineHTML}
    `;

    document.getElementById('detail-panel-title').textContent = account.id;
    panel.classList.add('detail-panel--open');

    // Attach What-If Simulator event listener
    const simBtn = document.getElementById('btn-run-simulation');
    if (simBtn) {
      simBtn.addEventListener('click', () => {
        const payInput = document.getElementById('sim-payment-input');
        const payVal = parseFloat(payInput.value);
        if (isNaN(payVal) || payVal < 0) {
          showToast('Please enter a valid payment amount', 'error');
          return;
        }

        // Calculate simulated delay for next month based on payment
        // If they pay >= EMI, delay is 0. If less, DPD increases up to 30 days
        let simDelay = 0;
        if (payVal < emi) {
          simDelay = Math.round((1 - (payVal / emi)) * 30);
        }

        const simDelays = [...account.paymentDelays.slice(1), simDelay];
        const simCumulative = simDelays.reduce((s, d) => s + d, 0);

        let simRateOfChange = 0;
        if (simDelays.length >= 2) {
          const n = simDelays.length;
          const xMean = (n - 1) / 2;
          const yMean = simDelays.reduce((a, b) => a + b, 0) / n;
          let num = 0, den = 0;
          for (let j = 0; j < n; j++) {
            num += (j - xMean) * (simDelays[j] - yMean);
            den += (j - xMean) * (j - xMean);
          }
          simRateOfChange = den !== 0 ? num / den : 0;
        }

        const simScore = ScoringEngine.computeRiskScore({
          cumulativeDPD: simCumulative,
          rateOfChange: simRateOfChange,
          paymentMethodChanges: account.paymentMethodChanges
        }, weights, normBounds);
        const simTier = ScoringEngine.getRiskTier(simScore);

        const scoreDiff = simScore - account.riskScore;
        const diffText = scoreDiff > 0 ? `+${scoreDiff.toFixed(1)}%` : `${scoreDiff.toFixed(1)}%`;
        const diffColor = scoreDiff > 0 ? 'var(--risk-high)' : scoreDiff < 0 ? 'var(--risk-low)' : 'var(--text-muted)';

        document.getElementById('sim-result-score').textContent = `${simScore.toFixed(1)}%`;
        document.getElementById('sim-result-score').className = `detail-row__value risk-score--${simTier.toLowerCase()}`;
        document.getElementById('sim-result-tier').innerHTML = `<span class="risk-badge risk-badge--${simTier.toLowerCase()}">${simTier}</span>`;
        document.getElementById('sim-result-diff').textContent = diffText;
        document.getElementById('sim-result-diff').style.color = diffColor;

        showToast(`Simulation calculated for $${payVal.toLocaleString()}`, 'info');
      });
    }

    // Render payment chart after DOM update
    setTimeout(() => renderDetailPaymentChart(account), 50);
  }


  function renderDetailPaymentChart(account) {
    const canvas = document.getElementById('detail-payment-chart');
    if (!canvas || !account.paymentHistory) return;

    if (detailChart) detailChart.destroy();

    const history = account.paymentHistory;
    detailChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: history.map(p => p.month),
        datasets: [
          {
            label: 'Amount Due',
            data: history.map(p => p.amountDue),
            borderColor: '#58a6ff',
            backgroundColor: 'rgba(88,166,255,0.1)',
            borderWidth: 2,
            pointRadius: 0,
            fill: true,
            tension: 0.3
          },
          {
            label: 'Amount Paid',
            data: history.map(p => p.amountPaid),
            borderColor: p => {
              // Can't do per-point with borderColor directly, use segment
              return '#3fb950';
            },
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: history.map(p =>
              p.status === 'Missed' ? '#f85149' : p.status === 'Late' ? '#d29922' : '#3fb950'
            ),
            fill: false,
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: true, position: 'top', labels: { color: '#8b949e', font: { size: 10 }, boxWidth: 12 } }
        },
        scales: {
          x: { ticks: { color: '#6e7681', font: { size: 9 } }, grid: { color: 'rgba(48,54,61,0.5)' } },
          y: { ticks: { color: '#6e7681', font: { size: 9 }, callback: v => '$' + v }, grid: { color: 'rgba(48,54,61,0.5)' } }
        }
      }
    });
  }

  function closeDetailPanel() {
    document.getElementById('detail-panel').classList.remove('detail-panel--open');
    detailPanelAccount = null;
    if (detailChart) { detailChart.destroy(); detailChart = null; }
  }

  // --- Status Dropdown ---
  function showStatusDropdown(badgeEl, accountId) {
    closeStatusDropdown();
    const account = allAccounts.find(a => a.id === accountId);
    if (!account) return;

    const dropdown = document.createElement('div');
    dropdown.className = 'status-dropdown';
    dropdown.id = 'active-status-dropdown';

    DataModule.STATUSES.forEach(status => {
      const btn = document.createElement('button');
      btn.className = 'status-dropdown__item';
      btn.textContent = status;
      if (status === account.status) btn.style.fontWeight = '600';
      btn.addEventListener('click', () => {
        account.status = status;
        closeStatusDropdown();
        renderTable();
      });
      dropdown.appendChild(btn);
    });

    const rect = badgeEl.getBoundingClientRect();
    dropdown.style.position = 'fixed';
    dropdown.style.top = (rect.bottom + 2) + 'px';
    dropdown.style.left = rect.left + 'px';
    document.body.appendChild(dropdown);
    activeDropdown = dropdown;
  }

  function closeStatusDropdown() {
    if (activeDropdown) {
      activeDropdown.remove();
      activeDropdown = null;
    }
  }

  // --- Event Binding ---
  function bindEvents() {
    // Sort columns
    document.querySelectorAll('.data-table th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (sortColumn === col) {
          sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
          sortColumn = col;
          sortDirection = 'desc';
        }
        applySorting();
        renderTable();
        renderPagination();
      });
    });

    // Search
    document.getElementById('search-input').addEventListener('input', debounce((e) => {
      searchQuery = e.target.value;
      applyFilters();
      render();
    }, 200));

    // Filter controls
    document.getElementById('filter-risk').addEventListener('change', (e) => {
      filters.riskLevel = e.target.value;
      applyFilters();
      render();
    });

    document.getElementById('filter-min-dpd').addEventListener('input', debounce((e) => {
      filters.minDPD = e.target.value ? parseInt(e.target.value) : 0;
      applyFilters();
      render();
    }, 300));

    document.getElementById('filter-max-dpd').addEventListener('input', debounce((e) => {
      filters.maxDPD = e.target.value ? parseInt(e.target.value) : Infinity;
      applyFilters();
      render();
    }, 300));

    document.getElementById('filter-min-loan').addEventListener('input', debounce((e) => {
      filters.minLoanBalance = e.target.value ? parseInt(e.target.value) : 0;
      applyFilters();
      render();
    }, 300));

    document.getElementById('filter-max-loan').addEventListener('input', debounce((e) => {
      filters.maxLoanBalance = e.target.value ? parseInt(e.target.value) : Infinity;
      applyFilters();
      render();
    }, 300));

    document.getElementById('filter-status').addEventListener('change', (e) => {
      filters.status = e.target.value;
      applyFilters();
      render();
    });

    // Weight sliders
    document.getElementById('weight-dpd').addEventListener('input', (e) => {
      weights.cumulativeDPD = parseInt(e.target.value) / 100;
      recalculateScores();
    });

    document.getElementById('weight-roc').addEventListener('input', (e) => {
      weights.rateOfChange = parseInt(e.target.value) / 100;
      recalculateScores();
    });

    document.getElementById('weight-pmc').addEventListener('input', (e) => {
      weights.paymentMethodChanges = parseInt(e.target.value) / 100;
      recalculateScores();
    });

    // Reset weights
    document.getElementById('btn-reset-weights').addEventListener('click', () => {
      weights = { ...ScoringEngine.DEFAULT_WEIGHTS };
      document.getElementById('weight-dpd').value = weights.cumulativeDPD * 100;
      document.getElementById('weight-roc').value = weights.rateOfChange * 100;
      document.getElementById('weight-pmc').value = weights.paymentMethodChanges * 100;
      recalculateScores();
    });

    // Reset filters
    document.getElementById('btn-reset-filters').addEventListener('click', () => {
      filters = { riskLevel: 'all', minDPD: 0, maxDPD: Infinity, minLoanBalance: 0, maxLoanBalance: Infinity, status: 'all' };
      document.getElementById('filter-risk').value = 'all';
      document.getElementById('filter-min-dpd').value = '';
      document.getElementById('filter-max-dpd').value = '';
      document.getElementById('filter-min-loan').value = '';
      document.getElementById('filter-max-loan').value = '';
      document.getElementById('filter-status').value = 'all';
      searchQuery = '';
      document.getElementById('search-input').value = '';
      applyFilters();
      render();
    });

    // Per-page selector
    document.getElementById('per-page-select').addEventListener('change', (e) => {
      perPage = parseInt(e.target.value);
      currentPage = 1;
      renderTable();
      renderPagination();
    });

    // Table clicks (delegated)
    document.getElementById('table-body').addEventListener('click', (e) => {
      const link = e.target.closest('.account-link');
      if (link) {
        e.preventDefault();
        openDetailPanel(link.dataset.id);
        return;
      }

      const badge = e.target.closest('.status-badge');
      if (badge) {
        e.stopPropagation();
        showStatusDropdown(badge, badge.dataset.accountId);
        return;
      }
    });

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      if (activeDropdown && !e.target.closest('.status-dropdown') && !e.target.closest('.status-badge')) {
        closeStatusDropdown();
      }
    });

    // Detail panel close
    document.getElementById('detail-panel-close').addEventListener('click', closeDetailPanel);

    // Keyboard
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDetailPanel();
        closeStatusDropdown();
        closeModal('modal-add-account');
        closeModal('modal-confirm-delete');
      }
    });

    // Sort select
    document.getElementById('sort-select').addEventListener('change', (e) => {
      const val = e.target.value;
      if (val) {
        const [col, dir] = val.split(':');
        sortColumn = col;
        sortDirection = dir;
        applySorting();
        renderTable();
        renderPagination();
      }
    });
  }

  // --- Score Recalculation ---
  function recalculateScores() {
    ScoringEngine.scoreAllAccounts(allAccounts, weights);
    applyFilters();
    render();
  }

  // --- Utility ---
  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function showToast(msg, type) {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const t = document.createElement('div');
    t.className = `toast toast--${type || 'info'}`;
    t.textContent = msg;
    c.appendChild(t);
    requestAnimationFrame(() => t.classList.add('toast--visible'));
    setTimeout(() => { t.classList.remove('toast--visible'); setTimeout(() => t.remove(), 300); }, 2500);
  }

  // --- Modal Helpers ---
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('hidden'); requestAnimationFrame(() => el.classList.add('modal-overlay--active')); }
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('modal-overlay--active'); setTimeout(() => el.classList.add('hidden'), 250); }
  }

  // ========== TAB NAVIGATION ==========
  function initTabs() {
    document.querySelectorAll('.app-header__tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.app-header__tab').forEach(t => t.classList.remove('app-header__tab--active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('tab-content--active'));
        tab.classList.add('app-header__tab--active');
        const target = tab.dataset.tab;
        const content = document.getElementById('content-' + target);
        if (content) content.classList.add('tab-content--active');
        if (target === 'analytics') renderAnalytics();
        if (target === 'collection-queue') renderQueue();
      });
    });
  }

  // ========== SELECTION & BATCH ==========
  function updateBatchUI() {
    const ba = document.getElementById('batch-actions');
    const bc = document.getElementById('batch-count');
    if (selectedIds.size > 0) {
      ba.classList.remove('hidden');
      bc.textContent = selectedIds.size + ' selected';
    } else {
      ba.classList.add('hidden');
    }
  }

  function initSelection() {
    document.getElementById('table-body').addEventListener('change', (e) => {
      if (e.target.classList.contains('row-check')) {
        const id = e.target.dataset.id;
        if (e.target.checked) selectedIds.add(id); else selectedIds.delete(id);
        updateBatchUI();
      }
    });
    const thCheck = document.getElementById('thead-check');
    if (thCheck) thCheck.addEventListener('change', (e) => {
      const start = (currentPage - 1) * perPage;
      const pageData = filteredAccounts.slice(start, start + perPage);
      pageData.forEach(a => { if (e.target.checked) selectedIds.add(a.id); else selectedIds.delete(a.id); });
      renderTable(); updateBatchUI();
    });
    document.getElementById('batch-queue').addEventListener('click', () => {
      let added = 0;
      selectedIds.forEach(id => {
        if (!collectionQueue.find(q => q.id === id)) {
          const a = allAccounts.find(x => x.id === id);
          if (a) { collectionQueue.push({ ...a, note: '' }); added++; }
        }
      });
      selectedIds.clear(); updateBatchUI(); renderTable();
      document.getElementById('queue-badge').textContent = collectionQueue.length;
      showToast(added + ' accounts added to queue', 'success');
    });
    document.getElementById('batch-escalate').addEventListener('click', () => {
      selectedIds.forEach(id => { const a = allAccounts.find(x => x.id === id); if (a) a.status = 'Escalated'; });
      selectedIds.clear(); updateBatchUI(); applyFilters(); render();
      showToast('Selected accounts escalated', 'warning');
    });
    document.getElementById('batch-contacted').addEventListener('click', () => {
      selectedIds.forEach(id => { const a = allAccounts.find(x => x.id === id); if (a) a.status = 'Contacted'; });
      selectedIds.clear(); updateBatchUI(); applyFilters(); render();
      showToast('Selected accounts marked contacted', 'info');
    });
    // Batch delete
    document.getElementById('batch-delete').addEventListener('click', () => {
      deleteTarget = [...selectedIds];
      document.getElementById('delete-confirm-text').textContent =
        `Are you sure you want to delete ${selectedIds.size} selected account(s)? This action cannot be undone.`;
      openModal('modal-confirm-delete');
    });
  }

  // ========== COLLECTION QUEUE ==========
  function renderQueue() {
    const body = document.getElementById('queue-body');
    const empty = document.getElementById('queue-empty');
    document.getElementById('queue-count-display').textContent = collectionQueue.length + ' accounts queued';
    document.getElementById('queue-badge').textContent = collectionQueue.length;
    if (collectionQueue.length === 0) { body.innerHTML = ''; body.appendChild(empty); empty.style.display = 'flex'; return; }
    if (empty) empty.style.display = 'none';
    let html = '';
    collectionQueue.forEach((item, i) => {
      const tc = item.riskTier === 'HIGH' ? 'var(--risk-high)' : item.riskTier === 'MEDIUM' ? 'var(--risk-medium)' : 'var(--risk-low)';
      html += `<div class="queue-item"><div class="queue-item__info"><span class="queue-item__id">${item.id}</span><span class="queue-item__name">${item.name}</span></div><div class="queue-item__meta"><span style="color:${tc}">${item.riskScore.toFixed(1)}%</span><input class="queue-item__note" placeholder="Add note…" value="${item.note || ''}" data-qi="${i}"><button class="queue-item__remove" data-qi="${i}">✕</button></div></div>`;
    });
    body.innerHTML = html;
    body.querySelectorAll('.queue-item__remove').forEach(btn => btn.addEventListener('click', () => {
      collectionQueue.splice(parseInt(btn.dataset.qi), 1); renderQueue();
    }));
    body.querySelectorAll('.queue-item__note').forEach(inp => inp.addEventListener('input', (e) => {
      collectionQueue[parseInt(inp.dataset.qi)].note = e.target.value;
    }));
  }

  function initQueue() {
    document.getElementById('btn-clear-queue').addEventListener('click', () => {
      collectionQueue = []; renderQueue(); showToast('Queue cleared', 'info');
    });
  }

  // ========== CSV EXPORT ==========
  function initExport() {
    document.getElementById('btn-export-csv').addEventListener('click', () => {
      const headers = ['Account ID', 'Customer Name', 'Loan Amount', 'DPD', 'PMC', 'Risk Score', 'Tier', 'Status'];
      const rows = filteredAccounts.map(a => [a.id, a.name, a.loanAmount, a.currentDPD, a.paymentMethodChanges, a.riskScore.toFixed(1), a.riskTier, a.status]);
      let csv = headers.join(',') + '\n' + rows.map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'idpp_export.csv'; a.click();
      URL.revokeObjectURL(url);
      showToast(filteredAccounts.length + ' accounts exported', 'success');
    });
    document.getElementById('btn-flag-all-high').addEventListener('click', () => {
      let count = 0;
      allAccounts.forEach(a => { if (a.riskTier === 'HIGH' && a.status === 'Pending Review') { a.status = 'Escalated'; count++; } });
      applyFilters(); render();
      showToast(count + ' high-risk accounts escalated', 'warning');
    });
  }

  // ========== ADD ACCOUNT ==========
  function initAddAccount() {
    document.getElementById('btn-add-account').addEventListener('click', () => {
      openModal('modal-add-account');
      document.getElementById('add-name').focus();
    });

    document.getElementById('modal-close-add').addEventListener('click', () => closeModal('modal-add-account'));
    document.getElementById('modal-cancel-add').addEventListener('click', () => closeModal('modal-add-account'));

    document.getElementById('form-add-account').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('add-name').value.trim();
      const loanAmount = document.getElementById('add-loan').value;

      if (!name || !loanAmount) return;

      const newAccount = DataModule.createAccount({ name, loanAmount });
      ScoringEngine.scoreAllAccounts([newAccount], weights);
      allAccounts.unshift(newAccount);
      applyFilters();
      render();

      // Reset form
      document.getElementById('form-add-account').reset();
      closeModal('modal-add-account');
      showToast(`Account ${newAccount.id} created for ${name}`, 'success');
    });
  }

  // ========== DELETE ACCOUNT ==========
  function initDeleteAccount() {
    // Detail panel delete button
    document.getElementById('detail-panel-delete').addEventListener('click', () => {
      if (!detailPanelAccount) return;
      deleteTarget = detailPanelAccount.id;
      document.getElementById('delete-confirm-text').textContent =
        `Are you sure you want to delete account ${detailPanelAccount.id} (${detailPanelAccount.name})? This action cannot be undone.`;
      openModal('modal-confirm-delete');
    });

    // Confirm delete
    document.getElementById('modal-confirm-delete-btn').addEventListener('click', () => {
      if (Array.isArray(deleteTarget)) {
        // Batch delete
        allAccounts = allAccounts.filter(a => !deleteTarget.includes(a.id));
        showToast(`${deleteTarget.length} accounts deleted`, 'error');
        selectedIds.clear();
        updateBatchUI();
      } else if (deleteTarget) {
        // Single delete
        allAccounts = allAccounts.filter(a => a.id !== deleteTarget);
        showToast(`Account ${deleteTarget} deleted`, 'error');
        closeDetailPanel();
      }
      deleteTarget = null;
      closeModal('modal-confirm-delete');
      applyFilters();
      render();
    });

    // Cancel delete
    document.getElementById('modal-close-delete').addEventListener('click', () => { deleteTarget = null; closeModal('modal-confirm-delete'); });
    document.getElementById('modal-cancel-delete').addEventListener('click', () => { deleteTarget = null; closeModal('modal-confirm-delete'); });
  }

  // ========== ANALYTICS (with Chart.js) ==========
  function renderAnalytics() {
    const m = ScoringEngine.computeMetrics(allAccounts);
    const totalLoan = allAccounts.reduce((s, a) => s + a.loanAmount, 0);
    const avgLoan = allAccounts.length > 0 ? totalLoan / allAccounts.length : 0;
    const resolved = allAccounts.filter(a => a.status === 'Resolved').length;
    const recoveryRate = allAccounts.length > 0 ? (resolved / allAccounts.length * 100).toFixed(1) : '0';
    document.getElementById('analytics-portfolio-value').textContent = '$' + (totalLoan / 1e6).toFixed(2) + 'M';
    document.getElementById('analytics-at-risk-value').textContent = '$' + (m.highRiskExposure / 1e3).toFixed(0) + 'K';
    document.getElementById('analytics-recovery-rate').textContent = recoveryRate + '%';
    document.getElementById('analytics-avg-loan').textContent = '$' + Math.round(avgLoan).toLocaleString();

    // --- Chart 1: Risk Distribution Donut ---
    const donutCanvas = document.getElementById('chart-risk-donut');
    if (donutCanvas) {
      if (chartDonut) chartDonut.destroy();
      chartDonut = new Chart(donutCanvas, {
        type: 'doughnut',
        data: {
          labels: ['High Risk', 'Medium Risk', 'Low Risk'],
          datasets: [{
            data: [m.highRisk, m.mediumRisk, m.lowRisk],
            backgroundColor: ['rgba(248,81,73,0.8)', 'rgba(210,153,34,0.8)', 'rgba(63,185,80,0.8)'],
            borderColor: ['rgba(248,81,73,1)', 'rgba(210,153,34,1)', 'rgba(63,185,80,1)'],
            borderWidth: 2,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          cutout: '65%',
          plugins: {
            legend: { position: 'bottom', labels: { color: '#8b949e', font: { size: 11 }, padding: 12, boxWidth: 12 } },
            tooltip: { backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#e6edf3', bodyColor: '#8b949e' }
          }
        }
      });
    }

    // --- Chart 2: DPD Distribution Bar ---
    const dpdCanvas = document.getElementById('chart-dpd-bar');
    if (dpdCanvas) {
      if (chartDPD) chartDPD.destroy();
      const buckets = [{ l: '0', lo: 0, hi: 0 }, { l: '1-10', lo: 1, hi: 10 }, { l: '11-20', lo: 11, hi: 20 }, { l: '21-30', lo: 21, hi: 30 }, { l: '31-45', lo: 31, hi: 45 }, { l: '46+', lo: 46, hi: 999 }];
      const counts = buckets.map(b => allAccounts.filter(a => a.currentDPD >= b.lo && a.currentDPD <= b.hi).length);
      const colors = ['rgba(63,185,80,0.7)', 'rgba(63,185,80,0.5)', 'rgba(210,153,34,0.5)', 'rgba(210,153,34,0.7)', 'rgba(248,81,73,0.6)', 'rgba(248,81,73,0.8)'];

      chartDPD = new Chart(dpdCanvas, {
        type: 'bar',
        data: {
          labels: buckets.map(b => b.l),
          datasets: [{
            label: 'Accounts',
            data: counts,
            backgroundColor: colors,
            borderColor: colors.map(c => c.replace(/[\d.]+\)$/, '1)')),
            borderWidth: 1,
            borderRadius: 2
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#e6edf3', bodyColor: '#8b949e' }
          },
          scales: {
            x: { ticks: { color: '#6e7681', font: { size: 10 } }, grid: { display: false } },
            y: { ticks: { color: '#6e7681', font: { size: 10 } }, grid: { color: 'rgba(48,54,61,0.5)' } }
          }
        }
      });
    }

    // --- Chart 3: Status Pipeline Bar ---
    const statusCanvas = document.getElementById('chart-status-bar');
    if (statusCanvas) {
      if (chartStatus) chartStatus.destroy();
      const statuses = ['Pending Review', 'Contacted', 'Escalated', 'Resolved'];
      const sCounts = statuses.map(s => allAccounts.filter(a => a.status === s).length);
      const sColors = ['rgba(210,153,34,0.7)', 'rgba(88,166,255,0.7)', 'rgba(248,81,73,0.7)', 'rgba(63,185,80,0.7)'];

      chartStatus = new Chart(statusCanvas, {
        type: 'bar',
        data: {
          labels: statuses,
          datasets: [{
            label: 'Accounts',
            data: sCounts,
            backgroundColor: sColors,
            borderColor: sColors.map(c => c.replace('0.7', '1')),
            borderWidth: 1,
            borderRadius: 2
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#e6edf3', bodyColor: '#8b949e' }
          },
          scales: {
            x: { ticks: { color: '#6e7681', font: { size: 10 } }, grid: { color: 'rgba(48,54,61,0.5)' } },
            y: { ticks: { color: '#8b949e', font: { size: 10 } }, grid: { display: false } }
          }
        }
      });
    }

    // --- Chart 4: 6-Month Risk Trend Line ---
    const trendCanvas = document.getElementById('chart-trend-line');
    if (trendCanvas) {
      if (chartTrend) chartTrend.destroy();
      // Compute average delays per month across all accounts
      const monthLabels = ['M-6', 'M-5', 'M-4', 'M-3', 'M-2', 'M-1'];
      const avgDelays = [0, 1, 2, 3, 4, 5].map(i => {
        const total = allAccounts.reduce((s, a) => s + (a.paymentDelays[i] || 0), 0);
        return Math.round(total / Math.max(allAccounts.length, 1) * 10) / 10;
      });

      // High risk count per month bucket
      const highRiskByMonth = [0, 1, 2, 3, 4, 5].map(i => {
        return allAccounts.filter(a => (a.paymentDelays[i] || 0) > 15).length;
      });

      chartTrend = new Chart(trendCanvas, {
        type: 'line',
        data: {
          labels: monthLabels,
          datasets: [
            {
              label: 'Avg Days Late',
              data: avgDelays,
              borderColor: '#58a6ff',
              backgroundColor: 'rgba(88,166,255,0.1)',
              borderWidth: 2,
              fill: true,
              tension: 0.4,
              pointRadius: 4,
              pointBackgroundColor: '#58a6ff'
            },
            {
              label: 'High-Risk Count (DPD>15)',
              data: highRiskByMonth,
              borderColor: '#f85149',
              backgroundColor: 'rgba(248,81,73,0.05)',
              borderWidth: 2,
              fill: true,
              tension: 0.4,
              pointRadius: 4,
              pointBackgroundColor: '#f85149',
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { color: '#8b949e', font: { size: 11 }, boxWidth: 12 } },
            tooltip: { backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#e6edf3', bodyColor: '#8b949e' }
          },
          scales: {
            x: { ticks: { color: '#6e7681', font: { size: 11 } }, grid: { color: 'rgba(48,54,61,0.5)' } },
            y: { position: 'left', ticks: { color: '#58a6ff', font: { size: 10 } }, grid: { color: 'rgba(48,54,61,0.5)' }, title: { display: true, text: 'Avg Days Late', color: '#58a6ff', font: { size: 10 } } },
            y1: { position: 'right', ticks: { color: '#f85149', font: { size: 10 } }, grid: { display: false }, title: { display: true, text: 'High-Risk Count', color: '#f85149', font: { size: 10 } } }
          }
        }
      });
    }

    // K-Means Clustering Cohorts rendering
    const cohorts = ScoringEngine.runKMeans(allAccounts, 3);
    const cohortsTbody = document.getElementById('analytics-cohorts');
    if (cohortsTbody && cohorts.length > 0) {
      // Sort cohort representations back to maintain a consistent output sequence: High Risk, Med Risk, Low Risk (reverse sorted by average risk for visual flow)
      const sortedCohorts = [...cohorts].sort((a, b) => b.avgRisk - a.avgRisk);
      cohortsTbody.innerHTML = sortedCohorts.map(c => {
        let priorityClass = '';
        let priorityLabel = '';
        if (c.name.includes('High')) {
          priorityClass = 'risk-badge--high';
          priorityLabel = 'IMMEDIATE ACTION';
        } else if (c.name.includes('Moderate')) {
          priorityClass = 'risk-badge--medium';
          priorityLabel = 'ACTIVE MONITORING';
        } else {
          priorityClass = 'risk-badge--low';
          priorityLabel = 'ROUTINE CHECK';
        }
        return `<tr>
          <td style="font-weight:600; font-family:var(--font-sans);">${c.name}</td>
          <td class="text-right">${c.accounts.length}</td>
          <td class="text-right">$${c.avgLoan.toLocaleString()}</td>
          <td class="text-right">${c.avgDPD} days</td>
          <td class="text-right" style="font-weight:600;">${c.avgRisk.toFixed(1)}%</td>
          <td class="text-center"><span class="risk-badge ${priorityClass}" style="width: 140px; text-align: center;">${priorityLabel}</span></td>
        </tr>`;
      }).join('');
    }

    // Top 10
    const top10 = [...allAccounts].sort((a, b) => b.riskScore - a.riskScore).slice(0, 10);
    document.getElementById('analytics-top10').innerHTML = top10.map((a, i) => {
      const tc = a.riskTier.toLowerCase();
      return `<tr><td>${i + 1}</td><td style="color:var(--accent-blue)">${a.id}</td><td style="font-family:var(--font-sans)">${a.name}</td><td class="text-right">$${a.loanAmount.toLocaleString()}</td><td class="text-right" style="color:var(--risk-${a.currentDPD > 30 ? 'high' : a.currentDPD > 10 ? 'medium' : 'low'})">${a.currentDPD}</td><td class="text-right"><span class="risk-score risk-score--${tc}">${a.riskScore.toFixed(1)}%</span></td><td class="text-center"><span class="risk-badge risk-badge--${tc}">${a.riskTier}</span></td><td>${a.status}</td></tr>`;
    }).join('');

    // Sensitivity
    const wKeys = [{ key: 'cumulativeDPD', label: 'DPD Weight' }, { key: 'rateOfChange', label: 'Trend Weight' }, { key: 'paymentMethodChanges', label: 'PMC Weight' }];
    document.getElementById('sensitivity-grid').innerHTML = wKeys.map(wk => {
      const scenarios = [{ label: '-20%', delta: -0.2 }, { label: 'Base', delta: 0 }, { label: '+20%', delta: 0.2 }];
      const rows = scenarios.map(sc => {
        const tw = { ...weights };
        tw[wk.key] = Math.max(0, tw[wk.key] * (1 + sc.delta));
        ScoringEngine.scoreAllAccounts(allAccounts, tw);
        const hr = allAccounts.filter(a => a.riskTier === 'HIGH').length;
        ScoringEngine.scoreAllAccounts(allAccounts, weights);
        const diff = hr - m.highRisk;
        const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'neutral';
        return `<div class="sensitivity-card__row"><span>${sc.label}</span><span class="sensitivity-card__change--${cls}">${hr} high-risk (${diff >= 0 ? '+' : ''}${diff})</span></div>`;
      }).join('');
      return `<div class="sensitivity-card"><div class="sensitivity-card__title">${wk.label}</div>${rows}</div>`;
    }).join('');
  }

  // ========== BOOT ==========
  document.addEventListener('DOMContentLoaded', initLogin);
})();
