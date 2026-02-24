(() => {
  const RECEIPTS_URL =
    'https://app.bolageriet.se/api/clients/8cdafdb4-c60e-4691-94be-7d5df9673af0/receipts/listbystatus/2?pageSize=5500&pageNumber=1&status=nofilter&search=&min=&max=&startDate=2025-01-01&endDate=2026-12-31';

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
