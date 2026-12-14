(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  let activeView = 'ready'; // 'menu' | 'ready' | 'generator' | 'history' | 'preview'
  let lastNonMenuView = 'ready';
  let previewReturnView = 'history';
  let activePreviewPoId = null;

  const openMenuBtn = document.getElementById('openMenuBtn');
  const poHeaderEyebrow = document.getElementById('poHeaderEyebrow');
  const poViewTitle = document.getElementById('poViewTitle');
  const poHeaderSub = document.getElementById('poHeaderSub');
  const poBanner = document.getElementById('poBanner');

  const poMenuSection = document.getElementById('poMenuSection');
  const poReadyView = document.getElementById('poReadyView');
  const poGeneratorView = document.getElementById('poGeneratorView');
  const poHistoryView = document.getElementById('poHistoryView');
  const poDocumentSection = document.getElementById('poDocumentSection');

  // View 1: Ready for PO Queue
  const poReadySearch = document.getElementById('poReadySearch');
  const poReadyBody = document.getElementById('poReadyBody');

  // View 2: PO Generator
  const poGenSelect = document.getElementById('poGenSelect');
  const poGenEmptyState = document.getElementById('poGenEmptyState');
  const poGeneratorForm = document.getElementById('poGeneratorForm');
  const poGenMetaStrip = document.getElementById('poGenMetaStrip');
  const poGenSupplierName = document.getElementById('poGenSupplierName');
  const poGenSupplierContact = document.getElementById('poGenSupplierContact');
  const poGenTerms = document.getElementById('poGenTerms');
  const poGenDeliveryPlace = document.getElementById('poGenDeliveryPlace');
  const poGenItemsBody = document.getElementById('poGenItemsBody');
  const poGenTotal = document.getElementById('poGenTotal');

  // View 3: Issued PO History
  const poHistorySearch = document.getElementById('poHistorySearch');
  const poHistoryBody = document.getElementById('poHistoryBody');

  // View 4: Document Preview & Print
  const emailSupplierBtn = document.getElementById('emailSupplierBtn');
  const closePoPreviewBtn = document.getElementById('closePoPreviewBtn');
  const printPoBtn = document.getElementById('printPoBtn');

  const VIEW_META = {
    menu: {
      eyebrow: 'Phase 5 • Procurement Hub',
      title: 'Procurement Hub Menu',
      sub: 'Select one workspace panel below.',
    },
    ready: {
      eyebrow: 'Phase 5 • Finalized AOC Queue',
      title: 'Ready for PO Queue',
      sub: 'Requisitions with finalized and committee-signed BAC AOCs awaiting Purchase Order generation.',
    },
    generator: {
      eyebrow: 'Phase 5 • Create Purchase Order',
      title: 'Generate Purchase Order (PO)',
      sub: 'Review supplier award details and generate official signed Purchase Orders.',
    },
    history: {
      eyebrow: 'Phase 5 • Issued Purchase Orders',
      title: 'Issued PO History',
      sub: 'Track generated Purchase Orders forwarded to Warehouse Receiving and reprint official forms.',
    },
    preview: {
      eyebrow: 'Phase 5 • Official Document Preview',
      title: 'Official Purchase Order (PO)',
      sub: 'Inspect live e-signatures and print directly onto paper without intermediate print dialogs.',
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

  function clearBanner() {
    poBanner?.classList.add('hidden');
  }

  function getReadyAwards() {
    return Store.getPurchaseOrders().filter((p) => !p.poNo);
  }

  function getIssuedPos() {
    return Store.getPurchaseOrders().filter((p) => Boolean(p.poNo));
  }

  function updateCounts() {
    const ready = getReadyAwards();
    const issued = getIssuedPos();

    const pEl = document.getElementById('menuPendingPoCount');
    const gEl = document.getElementById('menuGenPoCount');
    const iEl = document.getElementById('menuIssuedPoCount');

    if (pEl) pEl.textContent = String(ready.length);
    if (gEl) gEl.textContent = String(ready.length);
    if (iEl) iEl.textContent = String(issued.length);
  }

  function switchView(viewName, options = {}) {
    activeView = viewName && viewName !== 'menu' ? viewName : lastNonMenuView || 'ready';
    if (activeView !== 'preview') {
      lastNonMenuView = activeView;
    }

    const meta = VIEW_META[activeView] || VIEW_META.ready;
    if (poHeaderEyebrow) poHeaderEyebrow.textContent = meta.eyebrow;
    if (poViewTitle) poViewTitle.textContent = meta.title;
    if (poHeaderSub) poHeaderSub.textContent = meta.sub;

    poReadyView?.classList.toggle('hidden', activeView !== 'ready');
    poGeneratorView?.classList.toggle('hidden', activeView !== 'generator');
    poHistoryView?.classList.toggle('hidden', activeView !== 'history');
    poDocumentSection?.classList.toggle('hidden', activeView !== 'preview');

    const highlightTarget = activeView === 'preview' ? lastNonMenuView : activeView;
    document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === highlightTarget);
    });

    if (options.poId && poGenSelect && activeView === 'generator') {
      populatePoGeneratorSelector(false);
      poGenSelect.value = String(options.poId);
    }

    renderAll();
  }

  function renderReadyQueue() {
    if (!poReadyBody) return;
    const q = (poReadySearch?.value || '').trim().toLowerCase();
    const list = getReadyAwards().filter((p) => {
      if (!q) return true;
      return (
        (p.reqNo || '').toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q) ||
        (p.purpose || '').toLowerCase().includes(q)
      );
    });

    if (!list.length) {
      poReadyBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">All finalized AOC awards already have generated Purchase Orders.</td></tr>`;
      return;
    }

    poReadyBody.innerHTML = list
      .map(
        (p) => `
          <tr>
            <td>
              <strong>${escapeHtml(p.reqNo)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">AOC Finalized</div>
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
            <td><span class="status-pill">Ready for PO</span></td>
            <td>
              <button type="button" class="primary-3d-btn" onclick="openPoGenerator(${p.id})">Generate PO</button>
            </td>
          </tr>`
      )
      .join('');
  }

  window.openPoGenerator = function (poAwardId) {
    clearBanner();
    switchView('generator', { poId: poAwardId });
  };

  function populatePoGeneratorSelector(preserve = true) {
    if (!poGenSelect) return [];
    const prev = preserve ? poGenSelect.value : '';
    const ready = getReadyAwards();

    poGenSelect.innerHTML = ready
      .map(
        (p) =>
          `<option value="${p.id}">${escapeHtml(p.reqNo)} — ${escapeHtml(p.supplier)} (${formatPeso(
            awardTotal(p.items)
          )})</option>`
      )
      .join('');

    if (prev && ready.some((p) => String(p.id) === String(prev))) {
      poGenSelect.value = prev;
    }
    return ready;
  }

  function renderGeneratorView() {
    const ready = populatePoGeneratorSelector(true);
    const hasReady = ready.length > 0;

    poGenEmptyState?.classList.toggle('hidden', hasReady);
    poGeneratorForm?.classList.toggle('hidden', !hasReady);

    if (!hasReady) return;
    const selectedId = Number(poGenSelect.value);
    const award = ready.find((p) => Number(p.id) === selectedId) || ready[0];
    if (!award) return;

    if (poGenMetaStrip) {
      poGenMetaStrip.innerHTML = `
        <div>
          <strong>Reference Control No.: ${escapeHtml(award.reqNo)}</strong> &bull; ${escapeHtml(award.department)}
          <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(award.purpose)}</div>
        </div>
        <span class="status-pill">Awarded via Finalized AOC</span>
      `;
    }

    if (poGenSupplierName) poGenSupplierName.value = award.supplier || '';
    if (poGenSupplierContact) poGenSupplierContact.value = award.supplierContact || 'Verified LEYECO Vendor on file';
    if (poGenTerms) poGenTerms.value = award.terms || '15 days delivery • Net 30';
    if (poGenDeliveryPlace) {
      poGenDeliveryPlace.value = award.deliveryPlace || 'LEYECO III Central Warehouse, Tunga, Leyte';
    }

    if (poGenItemsBody) {
      poGenItemsBody.innerHTML = (award.items || [])
        .map((it, idx) => {
          const lineTotal = Number(it.qty || 0) * Number(it.unitPrice || 0);
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(it.desc)}</strong></td>
              <td>${escapeHtml(it.unit)}</td>
              <td>${it.qty}</td>
              <td>${formatPeso(it.unitPrice)}</td>
              <td><strong>${formatPeso(lineTotal)}</strong></td>
            </tr>`;
        })
        .join('');
    }
    if (poGenTotal) {
      poGenTotal.textContent = formatPeso(awardTotal(award.items));
    }
  }

  poGeneratorForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = Number(poGenSelect?.value);
    if (!id) return;

    let currentName = '';
    try {
      const u = JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
      if (u?.full_name && (u.role || '').toLowerCase() === 'purchaser') {
        currentName = u.full_name;
      }
    } catch (err) {
      // ignore
    }

    const issued = Store.generatePurchaseOrder(id, {
      supplierContact: poGenSupplierContact?.value,
      terms: poGenTerms?.value,
      deliveryPlace: poGenDeliveryPlace?.value,
      preparedByName: currentName || undefined,
    });

    if (!issued) return;
    showBanner(`Issued official Purchase Order ${issued.poNo} to ${issued.supplier} (${issued.reqNo}) — forwarded to Warehouse.`);
    previewReturnView = 'history';
    previewPo(issued.id);
  });

  function renderHistoryView() {
    if (!poHistoryBody) return;
    const q = (poHistorySearch?.value || '').trim().toLowerCase();
    const list = getIssuedPos().filter((p) => {
      if (!q) return true;
      return (
        (p.poNo || '').toLowerCase().includes(q) ||
        (p.reqNo || '').toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q)
      );
    });

    if (!list.length) {
      poHistoryBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No issued Purchase Orders match your search.</td></tr>`;
      return;
    }

    poHistoryBody.innerHTML = list
      .map(
        (p) => `
          <tr>
            <td>
              <strong>${escapeHtml(p.poNo)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">Ref: ${escapeHtml(p.reqNo)}</div>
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
              <span class="status-pill issued">${escapeHtml(p.status)}</span>
              <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.2rem;">${escapeHtml(
                p.issuedAt || p.createdAt || ''
              )}</div>
            </td>
            <td>
              <button type="button" class="ghost-3d-btn" onclick="previewPo(${p.id})">View / Print PO</button>
            </td>
          </tr>`
      )
      .join('');
  }

  window.previewPo = function (id) {
    const item = Store.getPurchaseOrders().find((p) => Number(p.id) === Number(id));
    if (!item) return;

    activePreviewPoId = item.id;

    document.getElementById('poPreviewHeading').textContent = `${item.poNo || 'Draft PO'} — ${item.supplier}`;
    document.getElementById('docPoNumber').textContent = item.poNo || 'DRAFT-PO';
    document.getElementById('docPoDate').textContent = `Date: ${item.issuedAt || item.createdAt || Store.formatDateOnly()}`;
    document.getElementById('docSupplierName').textContent = item.supplier;
    document.getElementById('docSupplierContact').textContent = item.supplierContact || 'Verified LEYECO Vendor on file';
    document.getElementById('docSupplierTerms').textContent = `Terms: ${item.terms}`;
    document.getElementById('docReqControl').textContent = item.reqNo;
    document.getElementById('docReqDept').textContent = `${item.department} • ${item.purpose}`;
    document.getElementById('docDeliveryPlace').textContent = `Deliver to: ${
      item.deliveryPlace || 'LEYECO III Central Warehouse, Tunga, Leyte'
    }`;

    const prepName = item.preparedByName || Store.getProfile('Purchaser')?.fullName || 'Lorna Mercado';
    const prepSig = item.preparedBySignature || Store.getProfile('Purchaser')?.specimenSignature || null;
    const appName = item.approvedByName || Store.getProfile('General Manager')?.fullName || 'Dir. Arturo Villanueva';
    const appSig = item.approvedBySignature || Store.getProfile('General Manager')?.specimenSignature || null;

    document.getElementById('docPreparedBy').textContent = prepName.toUpperCase();
    document.getElementById('docPreparedSigWrap').innerHTML = prepSig
      ? `<img src="${prepSig}" alt="${escapeHtml(prepName)} e-signature" />`
      : `<span class="po-sig-blank">E-Signature on file</span>`;

    document.getElementById('docApprovedBy').textContent = appName.toUpperCase();
    document.getElementById('docApprovedSigWrap').innerHTML = appSig
      ? `<img src="${appSig}" alt="${escapeHtml(appName)} e-signature" />`
      : `<span class="po-sig-blank">Pending Approval</span>`;

    document.getElementById('docSupplierSigLabel').textContent = (item.supplier || 'SUPPLIER REPRESENTATIVE').toUpperCase();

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
    previewReturnView = activeView === 'preview' ? previewReturnView : lastNonMenuView;
    switchView('preview');
  };

  function renderAll() {
    updateCounts();
    if (activeView === 'ready') renderReadyQueue();
    if (activeView === 'generator') renderGeneratorView();
    if (activeView === 'history') renderHistoryView();
  }

  document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearBanner();
      switchView(btn.dataset.view);
    });
  });

  poGenSelect?.addEventListener('change', renderGeneratorView);
  poReadySearch?.addEventListener('input', renderReadyQueue);
  poHistorySearch?.addEventListener('input', renderHistoryView);

  printPoBtn?.addEventListener('click', () => {
    window.print();
  });

  emailSupplierBtn?.addEventListener('click', async () => {
    const poNo = document.getElementById('docPoNumber')?.textContent || 'PO';
    const supplier = document.getElementById('docSupplierName')?.textContent || 'Supplier';

    if (emailSupplierBtn) {
      emailSupplierBtn.disabled = true;
      emailSupplierBtn.textContent = 'Dispatching...';
    }

    try {
      const res = activePreviewPoId && Store.dispatchPurchaseOrderEmail
        ? await Store.dispatchPurchaseOrderEmail(activePreviewPoId)
        : null;
      if (res && res.success) {
        showBanner(res.message || `Official Purchase Order ${poNo} dispatched and logged for ${supplier}.`);
      } else {
        showBanner(`Purchase Order ${poNo} queued for supplier dispatch to ${supplier}.`);
      }
    } finally {
      if (emailSupplierBtn) {
        emailSupplierBtn.disabled = false;
        emailSupplierBtn.textContent = 'Email to Supplier';
      }
    }
  });

  closePoPreviewBtn?.addEventListener('click', () => {
    switchView(previewReturnView || 'history');
  });

  function applyNotificationRoute(route) {
    if (!route || !route.view) return;
    clearBanner();
    const ref = (route.ref || '').trim().toLowerCase();
    if (route.view === 'ready' || route.view === 'generator') {
      const ready = getReadyAwards();
      const hit = ref
        ? ready.find((p) => (p.reqNo || '').toLowerCase() === ref)
        : ready[0];
      if (hit && route.view === 'generator') {
        switchView('generator', { poId: hit.id });
      } else {
        switchView('ready');
      }
      return;
    }
    if (route.view === 'history' && ref) {
      const issued = getIssuedPos();
      const hitPo = issued.find(
        (p) => (p.poNo || '').toLowerCase() === ref || (p.reqNo || '').toLowerCase() === ref
      );
      if (hitPo) {
        previewPo(hitPo.id);
        return;
      }
    }
    switchView(route.view);
  }

  window.addEventListener('leyeco:navigate', (e) => applyNotificationRoute(e.detail));

  Store.subscribeToStorage(() => {
    renderAll();
  });

  switchView('ready');
  const pendingNav = window.LeyecoUserPopover?.consumePendingNavigation?.();
  if (pendingNav) applyNotificationRoute(pendingNav);
})();
