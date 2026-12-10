(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  let activeInspectId = null;
  let activeScreen = 'deliveries'; // 'menu' | 'deliveries' | 'inspect' | 'archive'
  let lastNonMenuView = 'deliveries';

  const incomingPoBody = document.getElementById('incomingPoBody');
  const archiveTableBody = document.getElementById('archiveTableBody');
  const deliveriesSection = document.getElementById('deliveriesSection');
  const deliveryInspectionCard = document.getElementById('deliveryInspectionCard');
  const archiveSection = document.getElementById('archiveSection');
  const whMenuSection = document.getElementById('whMenuSection');
  const inspectionItemsBody = document.getElementById('inspectionItemsBody');
  const completeDeliveryBtn = document.getElementById('completeDeliveryBtn');
  const closeInspectBtn = document.getElementById('closeInspectBtn');
  const archiveSearch = document.getElementById('archiveSearch');
  const archiveDeptFilter = document.getElementById('archiveDeptFilter');
  const whBanner = document.getElementById('whBanner');
  const whHeaderEyebrow = document.getElementById('whHeaderEyebrow');
  const whViewTitle = document.getElementById('whViewTitle');
  const whHeaderSub = document.getElementById('whHeaderSub');
  const openMenuBtn = document.getElementById('openMenuBtn');

  const WH_META = {
    menu: {
      eyebrow: 'Phase 6 • Warehouse & Records',
      title: 'Warehouse Menu',
      sub: 'Choose a warehouse workspace view below.',
    },
    deliveries: {
      eyebrow: 'Phase 6 • Receiving & Archive',
      title: 'Warehouse Receiving — Log Deliveries',
      sub: 'Verify incoming deliveries against Purchase Orders and mark completed requisitions.',
    },
    inspect: {
      eyebrow: 'Phase 6 • PO Verification Checklist',
      title: 'Log & Verify Delivery Items',
      sub: 'Check received quantities against the official Purchase Order before completing.',
    },
    archive: {
      eyebrow: 'Phase 6 • Completed Records',
      title: 'Completed Requisitions Archive',
      sub: 'Search completed requisitions and Purchase Orders by Control Number or Department.',
    },
  };

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function showBanner(msg, isError = false) {
    if (!whBanner) return;
    whBanner.textContent = msg;
    whBanner.classList.remove('hidden', 'error');
    if (isError) whBanner.classList.add('error');
  }

  function getIncomingOrders() {
    return Store.getPurchaseOrders().filter((p) => p.status === 'PO Issued' && Boolean(p.poNo));
  }

  function updateBadges() {
    const incoming = getIncomingOrders();
    const archive = Store.getArchiveRecords();
    const incEl = document.getElementById('incomingBadge');
    const arcEl = document.getElementById('archiveBadge');
    if (incEl) incEl.textContent = String(incoming.length);
    if (arcEl) arcEl.textContent = String(archive.length);
  }

  function setWhScreen(screen) {
    activeScreen = screen || 'deliveries';
    if (activeScreen === 'deliveries' || activeScreen === 'archive') {
      lastNonMenuView = activeScreen;
    }

    const meta = WH_META[activeScreen] || WH_META.deliveries;
    if (whHeaderEyebrow) whHeaderEyebrow.textContent = meta.eyebrow;
    if (whViewTitle) whViewTitle.textContent = meta.title;
    if (whHeaderSub) whHeaderSub.textContent = meta.sub;

    const isMenu = activeScreen === 'menu';
    whMenuSection?.classList.toggle('hidden', !isMenu);
    deliveriesSection?.classList.toggle('hidden', activeScreen !== 'deliveries');
    deliveryInspectionCard?.classList.toggle('hidden', activeScreen !== 'inspect');
    archiveSection?.classList.toggle('hidden', activeScreen !== 'archive');

    if (openMenuBtn) {
      openMenuBtn.classList.remove('hidden');
      openMenuBtn.classList.toggle('active', isMenu);
      openMenuBtn.setAttribute('aria-expanded', isMenu ? 'true' : 'false');
    }

    const highlightTarget = isMenu ? lastNonMenuView : activeScreen === 'inspect' ? 'deliveries' : activeScreen;
    document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === highlightTarget);
    });

    updateBadges();
    renderIncomingTable();
    renderArchiveTable();
  }

  function renderIncomingTable() {
    const incomingOrders = getIncomingOrders();
    if (!incomingPoBody) return;

    if (!incomingOrders.length) {
      incomingPoBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No open Purchase Orders awaiting delivery. Issue a PO from Procurement Hub to see it here.</td></tr>`;
      return;
    }

    incomingPoBody.innerHTML = incomingOrders
      .map(
        (po) => `
          <tr>
            <td>
              <strong>${escapeHtml(po.poNo)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">Ref: ${escapeHtml(po.reqNo)}</div>
            </td>
            <td>${escapeHtml(po.supplier)}</td>
            <td>${escapeHtml(po.department)}</td>
            <td>${(po.items || []).length} item(s)</td>
            <td><span class="status-pill">Awaiting Delivery</span></td>
            <td>
              <button type="button" class="ghost-3d-btn" onclick="openInspection(${po.id})">Log Delivery</button>
            </td>
          </tr>`
      )
      .join('');
  }

  function renderArchiveTable() {
    const archivedOrders = Store.getArchiveRecords();
    if (!archiveTableBody) return;

    const q = (archiveSearch?.value || '').trim().toLowerCase();
    const dept = (archiveDeptFilter?.value || '').trim().toLowerCase();

    const rows = archivedOrders.filter((rec) => {
      const matchesDept = !dept || (rec.department || '').toLowerCase() === dept;
      const matchesQuery =
        !q ||
        (rec.reqNo || '').toLowerCase().includes(q) ||
        (rec.poNo || '').toLowerCase().includes(q) ||
        (rec.department || '').toLowerCase().includes(q) ||
        (rec.supplier || '').toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });

    if (!rows.length) {
      archiveTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No archived records match your search criteria.</td></tr>`;
      return;
    }

    archiveTableBody.innerHTML = rows
      .map(
        (rec) => `
          <tr>
            <td><strong>${escapeHtml(rec.reqNo)}</strong></td>
            <td>${escapeHtml(rec.poNo)}</td>
            <td>${escapeHtml(rec.department)}</td>
            <td>
              <div>${escapeHtml(rec.supplier)}</div>
              ${rec.remarks ? `<small style="color:var(--text-muted);">${escapeHtml(rec.remarks)}</small>` : ''}
            </td>
            <td>${escapeHtml(rec.completedDate)}</td>
            <td><span class="status-pill completed">${escapeHtml(rec.status)}</span></td>
          </tr>`
      )
      .join('');
  }

  window.openInspection = function (id) {
    const po = getIncomingOrders().find((o) => Number(o.id) === Number(id));
    if (!po) return;

    activeInspectId = po.id;
    document.getElementById('inspectPoTitle').textContent = `${po.poNo} (${po.reqNo}) — ${po.supplier}`;
    document.getElementById('deliveryRemarks').value = '';

    inspectionItemsBody.innerHTML = (po.items || [])
      .map(
        (it, i) => `
          <tr>
            <td>${escapeHtml(it.desc || it.description)}</td>
            <td><strong>${it.qty || it.orderedQty}</strong> ${escapeHtml(it.unit)}</td>
            <td>
              <input type="number" class="recv-qty-input" id="recvQty-${i}" min="0" value="${it.qty || it.orderedQty
          }" />
            </td>
            <td>
              <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer;">
                <input type="checkbox" class="recv-check" id="recvCheck-${i}" checked /> Verified vs PO
              </label>
            </td>
          </tr>`
      )
      .join('');

    setWhScreen('inspect');
  };

  closeInspectBtn?.addEventListener('click', () => {
    activeInspectId = null;
    setWhScreen('deliveries');
  });

  completeDeliveryBtn?.addEventListener('click', () => {
    if (!activeInspectId) return;
    const po = getIncomingOrders().find((o) => Number(o.id) === Number(activeInspectId));
    if (!po) return;

    const receivedItems = (po.items || []).map((it, i) => ({
      desc: it.desc || it.description,
      orderedQty: it.qty || it.orderedQty,
      receivedQty: Number(document.getElementById(`recvQty-${i}`)?.value ?? (it.qty || it.orderedQty)),
      verified: Boolean(document.getElementById(`recvCheck-${i}`)?.checked),
      unit: it.unit,
    }));

    const unverified = receivedItems.some((item) => !item.verified);
    if (unverified) {
      showBanner('Please check Verified vs PO for all delivered items before completing.', true);
      return;
    }

    const remarks = document.getElementById('deliveryRemarks')?.value || '';
    const record = Store.completeDeliveryAndArchive({
      poId: po.id,
      receivedItems,
      remarks,
    });

    activeInspectId = null;
    setWhScreen('archive');
    if (record) {
      showBanner(`${record.poNo} (${record.reqNo}) verified complete and moved to Completed Archive.`);
    }
  });

  openMenuBtn?.addEventListener('click', () => {
    if (activeScreen === 'menu') {
      setWhScreen(lastNonMenuView || 'deliveries');
    } else {
      setWhScreen('menu');
    }
  });

  document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => setWhScreen(btn.dataset.view));
  });

  archiveSearch?.addEventListener('input', renderArchiveTable);
  archiveDeptFilter?.addEventListener('change', renderArchiveTable);

  Store.subscribeToStorage(() => {
    updateBadges();
    renderIncomingTable();
    renderArchiveTable();
  });

  setWhScreen('deliveries');
})();
