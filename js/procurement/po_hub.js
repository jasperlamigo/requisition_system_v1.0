(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  let activeFilter = 'pending';
  let lastListFilter = 'pending';
  let activeScreen = 'queue'; // 'menu' | 'queue' | 'preview'

  const poQueueBody = document.getElementById('poQueueBody');
  const poSearch = document.getElementById('poSearch');
  const poBanner = document.getElementById('poBanner');
  const poMenuSection = document.getElementById('poMenuSection');
  const poQueueSection = document.getElementById('poQueueSection');
  const poDocumentSection = document.getElementById('poDocumentSection');
  const poHeaderEyebrow = document.getElementById('poHeaderEyebrow');
  const poViewTitle = document.getElementById('poViewTitle');
  const poHeaderSub = document.getElementById('poHeaderSub');
  const poQueueTitle = document.getElementById('poQueueTitle');
  const openMenuBtn = document.getElementById('openMenuBtn');
  const printPoBtn = document.getElementById('printPoBtn');
  const emailSupplierBtn = document.getElementById('emailSupplierBtn');
  const closePoPreviewBtn = document.getElementById('closePoPreviewBtn');

  const PO_VIEW_META = {
    menu: {
      eyebrow: 'Phase 5 • Procurement Workspace',
      title: 'Procurement Hub Menu',
      sub: 'Choose a Purchase Order view below.',
    },
    pending: {
      eyebrow: 'Phase 5 • Generate Purchase Orders',
      title: 'For PO Generation',
      sub: 'Generate official Purchase Orders per winning supplier from finalized AOCs.',
      queueTitle: 'Finalized AOC Awards Awaiting PO',
    },
    generated: {
      eyebrow: 'Phase 5 • Released Purchase Orders',
      title: 'Issued Purchase Orders',
      sub: 'Inspect, print, or email issued Purchase Orders before warehouse delivery.',
      queueTitle: 'Issued Purchase Orders Directory',
    },
    all: {
      eyebrow: 'Phase 5 • Procurement Registry',
      title: 'All Finalized AOCs & POs',
      sub: 'Complete list of supplier awards and issued Purchase Orders.',
      queueTitle: 'Finalized AOC & Supplier Awards',
    },
    preview: {
      eyebrow: 'Phase 5 • Official Document Preview',
      title: 'Purchase Order Printable View',
      sub: 'Inspect and print the official Purchase Order per winning supplier.',
    },
  };

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function formatPeso(amount) {
    return `₱${Number(amount || 0).toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function awardTotal(items) {
    return (items || []).reduce((sum, it) => sum + Number(it.qty || 0) * Number(it.unitPrice || 0), 0);
  }

  function showBanner(msg, isError = false) {
    if (!poBanner) return;
    poBanner.textContent = msg;
    poBanner.classList.remove('hidden', 'error');
    if (isError) poBanner.classList.add('error');
  }

  function updateCounts(pos) {
    const readyCount = pos.filter((p) => !p.poNo).length;
    const issuedCount = pos.filter((p) => Boolean(p.poNo)).length;

    const pendingEl = document.getElementById('menuPendingPoCount');
    const issuedEl = document.getElementById('menuIssuedPoCount');
    const allEl = document.getElementById('readyPoCount');

    if (pendingEl) pendingEl.textContent = String(readyCount);
    if (issuedEl) issuedEl.textContent = String(issuedCount);
    if (allEl) allEl.textContent = String(pos.length);
  }

  function setScreen(screen, filter = activeFilter) {
    activeScreen = screen;
    if (screen === 'queue') {
      activeFilter = filter || 'pending';
      lastListFilter = activeFilter;
    }

    const metaKey = screen === 'menu' ? 'menu' : screen === 'preview' ? 'preview' : activeFilter;
    const meta = PO_VIEW_META[metaKey] || PO_VIEW_META.all;

    if (poHeaderEyebrow) poHeaderEyebrow.textContent = meta.eyebrow;
    if (poViewTitle) poViewTitle.textContent = meta.title;
    if (poHeaderSub) poHeaderSub.textContent = meta.sub;
    if (poQueueTitle && meta.queueTitle) poQueueTitle.textContent = meta.queueTitle;

    const isMenu = screen === 'menu';
    poMenuSection?.classList.toggle('hidden', !isMenu);
    poQueueSection?.classList.toggle('hidden', screen !== 'queue');
    poDocumentSection?.classList.toggle('hidden', screen !== 'preview');

    if (openMenuBtn) {
      openMenuBtn.classList.remove('hidden');
      openMenuBtn.classList.toggle('active', isMenu);
      openMenuBtn.setAttribute('aria-expanded', isMenu ? 'true' : 'false');
    }

    document.querySelectorAll('.menu-option-card[data-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === (isMenu ? lastListFilter : activeFilter));
    });

    renderPoTable();
  }

  function renderPoTable() {
    const poAwards = Store.getPurchaseOrders();
    updateCounts(poAwards);
    if (!poQueueBody) return;

    const q = (poSearch?.value || '').trim().toLowerCase();
    const filtered = poAwards.filter((p) => {
      const isIssued = Boolean(p.poNo);
      const matchesTab =
        activeFilter === 'all' ||
        (activeFilter === 'generated' && isIssued) ||
        (activeFilter === 'pending' && !isIssued);

      const matchesText =
        !q ||
        (p.reqNo || '').toLowerCase().includes(q) ||
        (p.poNo || '').toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q);

      return matchesTab && matchesText;
    });

    if (!filtered.length) {
      poQueueBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No Purchase Order records match the current view or filter.</td></tr>`;
      return;
    }

    poQueueBody.innerHTML = filtered
      .map((p) => {
        const isIssued = Boolean(p.poNo);
        const isCompleted = p.status === 'Completed & Archived';
        return `
          <tr>
            <td>
              <strong>${escapeHtml(isIssued ? p.poNo : p.reqNo)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">${
                isIssued ? `Ref: ${escapeHtml(p.reqNo)}` : 'AOC Finalized'
              }</div>
            </td>
            <td>
              <strong>${escapeHtml(p.supplier)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(p.terms)}</div>
            </td>
            <td>
              <div>${escapeHtml(p.purpose)}</div>
              <small style="color:var(--text-muted);">${escapeHtml(p.department)}</small>
            </td>
            <td><strong>${formatPeso(awardTotal(p.items))}</strong></td>
            <td>
              <span class="status-pill ${isIssued ? 'issued' : ''}">${escapeHtml(p.status)}</span>
            </td>
            <td>
              <div class="decision-actions">
                ${
                  !isIssued && !isCompleted
                    ? `<button type="button" class="primary-3d-btn" onclick="generatePo(${p.id})">Generate PO</button>`
                    : `<button type="button" class="ghost-3d-btn" onclick="previewPo(${p.id})">View / Print PO</button>`
                }
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  window.generatePo = function (id) {
    const item = Store.generatePurchaseOrder(id);
    if (!item) return;
    window.previewPo(id);
    showBanner(`Generated ${item.poNo} for ${item.supplier} (${item.reqNo}) — forwarded to Warehouse Receiving.`);
  };

  window.previewPo = function (id) {
    const poAwards = Store.getPurchaseOrders();
    const item = poAwards.find((p) => Number(p.id) === Number(id));
    if (!item) return;

    document.getElementById('poPreviewHeading').textContent = `${item.poNo || 'Draft PO'} — ${item.supplier}`;
    document.getElementById('docPoNumber').textContent = item.poNo || 'DRAFT-PO';
    document.getElementById('docPoDate').textContent = `Date: ${item.issuedAt || item.createdAt || Store.formatDateOnly()}`;
    document.getElementById('docSupplierName').textContent = item.supplier;
    document.getElementById('docSupplierTerms').textContent = item.terms;
    document.getElementById('docReqControl').textContent = item.reqNo;
    document.getElementById('docReqDept').textContent = `${item.department} • ${item.purpose}`;

    let preparedName = document.body.dataset.userName || 'Lorna Mercado';
    try {
      const u = JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
      if (u?.full_name) preparedName = u.full_name;
    } catch (e) {
      // ignore
    }
    const prepEl = document.getElementById('docPreparedBy');
    if (prepEl) prepEl.textContent = preparedName;

    document.getElementById('docItemsBody').innerHTML = (item.items || [])
      .map((it, idx) => {
        const sub = Number(it.qty) * Number(it.unitPrice);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(it.desc)}</td>
            <td>${escapeHtml(it.unit)}</td>
            <td>${it.qty}</td>
            <td>${formatPeso(it.unitPrice)}</td>
            <td>${formatPeso(sub)}</td>
          </tr>`;
      })
      .join('');

    document.getElementById('docGrandTotal').textContent = formatPeso(awardTotal(item.items));
    setScreen('preview');
  };

  printPoBtn?.addEventListener('click', () => {
    window.print();
  });

  emailSupplierBtn?.addEventListener('click', () => {
    const poNo = document.getElementById('docPoNumber')?.textContent || 'PO';
    const supplier = document.getElementById('docSupplierName')?.textContent || 'Supplier';
    showBanner(`Purchase Order ${poNo} queued for email dispatch to ${supplier}.`);
  });

  closePoPreviewBtn?.addEventListener('click', () => {
    setScreen('queue', lastListFilter);
  });

  openMenuBtn?.addEventListener('click', () => {
    if (activeScreen === 'menu') {
      setScreen('queue', lastListFilter);
    } else {
      setScreen('menu');
    }
  });

  document.querySelectorAll('.menu-option-card[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => setScreen('queue', btn.dataset.filter || 'pending'));
  });

  poSearch?.addEventListener('input', renderPoTable);

  Store.subscribeToStorage(() => {
    renderPoTable();
  });

  setScreen('queue', 'pending');
})();
