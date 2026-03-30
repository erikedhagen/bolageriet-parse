(() => {
  const CLIENT_ID = '8cdafdb4-c60e-4691-94be-7d5df9673af0';
  const API_BASE = `https://app.bolageriet.se/api/clients/${CLIENT_ID}`;
  const RECEIPT_API = `${API_BASE}/receipts/listbystatus`;
  const INVOICE_API = `${API_BASE}/invoices2`;
  const RECEIPT_PARAMS = 'pageSize=5500&pageNumber=1&search=&min=&max=&startDate=2025-01-01&endDate=2026-12-31';
  const INVOICE_PARAMS = 'pageSize=5500&pageNumber=1&search=&min=&max=&startDate=&endDate=&dateFilterIndex=0';

  const RECEIPTS_URL = `${RECEIPT_API}/2?${RECEIPT_PARAMS}&status=nofilter`;

  const RECEIPT_STATUSES = [
    { key: 10, label: 'Matchade' },
    { key: 8, label: 'Saknade' },
    { key: 4, label: 'Utkast' },
  ];

  const INVOICE_STATUSES = [
    { key: 'overdue', label: 'Förfallna' },
    { key: 'draft', label: 'Utkast' },
    { key: 'unpaid', label: 'Obetalda' },
  ];

  // --- Helpers ---

  function formatKr(amount) {
    return Math.round(amount).toLocaleString('sv-SE') + ' kr';
  }

  function currentPage() {
    const path = window.location.pathname;
    if (path.includes('/receipts')) return 'receipts';
    if (path.includes('/invoices')) return 'invoices';
    return null;
  }

  // --- Scorecards ---

  async function fetchReceiptStats() {
    const results = await Promise.all(
      RECEIPT_STATUSES.map(async ({ key, label }) => {
        const res = await fetch(`${RECEIPT_API}/${key}?${RECEIPT_PARAMS}&status=nofilter`, { credentials: 'include' });
        if (!res.ok) throw new Error(`HTTP ${res.status} for receipt status ${key}`);
        const data = await res.json();
        const rows = Array.isArray(data) ? data : data.data ?? [];
        const count = rows.length;
        const sum = rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
        return { label, count, sum };
      })
    );
    return results;
  }

  async function fetchInvoiceStats() {
    const results = await Promise.all(
      INVOICE_STATUSES.map(async ({ key, label }) => {
        const res = await fetch(`${INVOICE_API}?${INVOICE_PARAMS}&status=${key}`, { credentials: 'include' });
        if (!res.ok) throw new Error(`HTTP ${res.status} for invoice status ${key}`);
        const data = await res.json();
        const rows = Array.isArray(data) ? data : data.data ?? [];
        const count = rows.length;
        const sum = rows.reduce((acc, r) => acc + (Number(r.grossAmount) || 0), 0);
        return { label, count, sum };
      })
    );
    return results;
  }

  function renderScorecards(stats) {
    let container = document.getElementById('bolageriet-scorecards');
    if (!container) {
      container = document.createElement('div');
      container.id = 'bolageriet-scorecards';
      const target = document.querySelector('.page .stack-wrapper-inner');
      if (!target) return;
      target.insertBefore(container, target.firstChild);
    }

    container.innerHTML = stats
      .map(
        ({ label, count, sum }) => `
        <div class="bolageriet-scorecard">
          <div class="bolageriet-scorecard-label">${label}</div>
          <div class="bolageriet-scorecard-numbers">
            <span class="bolageriet-scorecard-sum">${formatKr(sum)}</span>
            <span class="bolageriet-scorecard-count">${count} st</span>
          </div>
        </div>`
      )
      .join('');
  }

  function initScorecards() {
    const target = document.querySelector('.page .stack-wrapper-inner');
    if (!target || document.getElementById('bolageriet-scorecards')) return;

    const page = currentPage();
    if (!page) return;

    const fetcher = page === 'receipts' ? fetchReceiptStats : fetchInvoiceStats;
    fetcher()
      .then(renderScorecards)
      .catch((err) => console.error('Scorecards failed:', err));
  }

  // Remove scorecards on navigation so they re-render for the new page
  let lastPage = currentPage();

  const observer = new MutationObserver(() => {
    const page = currentPage();
    if (page !== lastPage) {
      const existing = document.getElementById('bolageriet-scorecards');
      if (existing) existing.remove();
      lastPage = page;
    }
    if (document.querySelector('.page .stack-wrapper-inner')) {
      initScorecards();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  if (document.readyState === 'complete') {
    initScorecards();
  } else {
    window.addEventListener('load', initScorecards);
  }

  // Floating button
  const btn = document.createElement('button');
  btn.id = 'bolageriet-export-btn';
  btn.textContent = '\u2B07';
  btn.title = 'Bolageriet Export';
  document.body.appendChild(btn);

  // Menu
  const menu = document.createElement('div');
  menu.id = 'bolageriet-export-menu';
  menu.innerHTML = '<button id="bolageriet-download-csv">\u{1F4E5} Download receipts (CSV)</button>';
  document.body.appendChild(menu);

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.classList.toggle('open');
  });

  document.addEventListener('click', () => menu.classList.remove('open'));

  document.getElementById('bolageriet-download-csv').addEventListener('click', async (e) => {
    const downloadBtn = e.currentTarget;
    downloadBtn.disabled = true;
    downloadBtn.textContent = 'Fetching...';

    try {
      const res = await fetch(RECEIPTS_URL, { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rows = Array.isArray(data) ? data : data.data ?? data;

      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [
        'id,date,amount,purpose,bankStatementText,status',
        ...rows.map((r) =>
          [
            r.id,
            r.receiptDate?.slice(0, 10) ?? '',
            r.amount,
            esc(r.purpose?.trim()),
            esc(r.bankStatementText?.trim()),
            r.status,
          ].join(',')
        ),
      ].join('\n');

      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), {
        href: url,
        download: `bolageriet-receipts-${new Date().toISOString().slice(0, 10)}.csv`,
      });
      a.click();
      URL.revokeObjectURL(url);
      console.log(`Exported ${rows.length} receipts`);
    } catch (err) {
      alert('Export failed: ' + err.message);
      console.error(err);
    } finally {
      downloadBtn.disabled = false;
      downloadBtn.textContent = '\u{1F4E5} Download receipts (CSV)';
      menu.classList.remove('open');
    }
  });
})();
