(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  let activeInspectId = null;
  let activeView = 'deliveries'; // 'menu' | 'deliveries' | 'inspect' | 'archive'
  let lastNonMenuView = 'deliveries';
  let activeArchiveId = null;
  let activePrintTab = 'iar'; // 'iar' | 'po' | 'fm'

  const openMenuBtn = document.getElementById('openMenuBtn');
  const whHeaderEyebrow = document.getElementById('whHeaderEyebrow');
  const whViewTitle = document.getElementById('whViewTitle');
  const whHeaderSub = document.getElementById('whHeaderSub');
  const whBanner = document.getElementById('whBanner');

  const whMenuSection = document.getElementById('whMenuSection');
  const deliveriesSection = document.getElementById('deliveriesSection');
  const deliveryInspectionCard = document.getElementById('deliveryInspectionCard');
  const archiveSection = document.getElementById('archiveSection');

  // View 1: Incoming Deliveries
  const incomingSearch = document.getElementById('incomingSearch');
  const incomingPoBody = document.getElementById('incomingPoBody');

  // View 2: Log Deliveries
  const inspectPoSelect = document.getElementById('inspectPoSelect');
  const closeInspectBtn = document.getElementById('closeInspectBtn');
  const inspectEmptyNote = document.getElementById('inspectEmptyNote');
  const inspectFormWrap = document.getElementById('inspectFormWrap');
  const inspectMetaStrip = document.getElementById('inspectMetaStrip');
  const inspectionItemsBody = document.getElementById('inspectionItemsBody');
  const deliveryRemarks = document.getElementById('deliveryRemarks');
  const completeDeliveryBtn = document.getElementById('completeDeliveryBtn');

  // View 3: Completed & Archive
  const archiveListSubView = document.getElementById('archiveListSubView');
  const archiveDetailSubView = document.getElementById('archiveDetailSubView');
  const archiveSearch = document.getElementById('archiveSearch');
  const archiveDeptFilter = document.getElementById('archiveDeptFilter');
  const archiveTableBody = document.getElementById('archiveTableBody');
  const archiveDetailTitle = document.getElementById('archiveDetailTitle');
  const archiveTimelineList = document.getElementById('archiveTimelineList');
  const archivePrintStage = document.getElementById('archivePrintStage');
  const backToArchiveListBtn = document.getElementById('backToArchiveListBtn');
  const printArchiveFormBtn = document.getElementById('printArchiveFormBtn');

  const WH_META = {
    menu: {
      eyebrow: 'Phase 6 • Warehouse & Records',
      title: 'Warehouse Menu',
      sub: 'Select one workspace panel below.',
    },
    deliveries: {
      eyebrow: 'Phase 6 • Incoming PO Deliveries',
      title: 'Incoming PO Deliveries',
      sub: 'Issued Purchase Orders awaiting physical delivery inspection and logging at the Warehouse.',
    },
    inspect: {
      eyebrow: 'Phase 6 • Log Deliveries',
      title: 'Log Deliveries — PO Verification Checklist',
      sub: 'Verify received quantities against the official Purchase Order and mark requisitions Completed.',
    },
    archive: {
      eyebrow: 'Phase 6 • Completed & Archive',
      title: 'Completed Requisitions Archive',
      sub: 'Search completed requisitions by Control No., PO No., or Department and inspect/print complete dossier forms.',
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

  function showBanner(msg, isError = false) {
    if (!whBanner) return;
    whBanner.textContent = msg;
    whBanner.classList.remove('hidden', 'error');
    if (isError) whBanner.classList.add('error');
  }

  function clearBanner() {
    whBanner?.classList.add('hidden');
  }

  function getIncomingOrders() {
    return Store.getPurchaseOrders().filter(
      (p) => (p.status === 'PO Issued' || p.status === 'Partially Delivered') && Boolean(p.poNo)
    );
  }

  function updateBadges() {
    const incoming = getIncomingOrders();
    const archive = Store.getArchiveRecords();
    const incEl = document.getElementById('incomingBadge');
    const logEl = document.getElementById('logDeliveryBadge');
    const arcEl = document.getElementById('archiveBadge');

    if (incEl) incEl.textContent = String(incoming.length);
    if (logEl) logEl.textContent = String(incoming.length);
    if (arcEl) arcEl.textContent = String(archive.length);
  }

  function switchView(viewName, options = {}) {
    activeView = viewName && viewName !== 'menu' ? viewName : lastNonMenuView || 'deliveries';
    lastNonMenuView = activeView;

    const meta = WH_META[activeView] || WH_META.deliveries;
    if (whHeaderEyebrow) whHeaderEyebrow.textContent = meta.eyebrow;
    if (whViewTitle) whViewTitle.textContent = meta.title;
    if (whHeaderSub) whHeaderSub.textContent = meta.sub;

    deliveriesSection?.classList.toggle('hidden', activeView !== 'deliveries');
    deliveryInspectionCard?.classList.toggle('hidden', activeView !== 'inspect');
    archiveSection?.classList.toggle('hidden', activeView !== 'archive');

    document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === activeView);
    });

    if (options.poId) {
      activeInspectId = Number(options.poId);
    }

    if (activeView === 'archive' && !options.keepDetail) {
      activeArchiveId = null;
      archiveListSubView?.classList.remove('hidden');
      archiveDetailSubView?.classList.add('hidden');
    }

    renderAll();
  }

  /* --------------------------------------------------------------------------
   * VIEW 1: Incoming PO Deliveries
   * ----------------------------------------------------------------------- */
  function renderIncomingTable() {
    if (!incomingPoBody) return;
    const q = (incomingSearch?.value || '').trim().toLowerCase();
    const list = getIncomingOrders().filter((po) => {
      if (!q) return true;
      return (
        (po.poNo || '').toLowerCase().includes(q) ||
        (po.reqNo || '').toLowerCase().includes(q) ||
        (po.supplier || '').toLowerCase().includes(q) ||
        (po.department || '').toLowerCase().includes(q)
      );
    });

    if (!list.length) {
      incomingPoBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No open Purchase Orders awaiting delivery. Issue a PO from Procurement Hub to see it here.</td></tr>`;
      return;
    }

    incomingPoBody.innerHTML = list
      .map(
        (po) => `
          <tr>
            <td>
              <strong>${escapeHtml(po.poNo)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">Ref: ${escapeHtml(po.reqNo)}</div>
            </td>
            <td>
              <strong>${escapeHtml(po.supplier)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(po.terms || '')}</div>
            </td>
            <td>${escapeHtml(po.department)}</td>
            <td>${(po.items || []).length} item(s)</td>
            <td>
              <span class="status-pill ${po.status === 'Partially Delivered' ? 'warn' : ''}">${
                po.status === 'Partially Delivered' ? 'Partially Delivered (Backorder)' : 'Awaiting Delivery'
              }</span>
            </td>
            <td>
              <button type="button" class="primary-3d-btn" onclick="openInspection(${po.id})">${
                po.status === 'Partially Delivered' ? 'Update Backorder' : 'Log Delivery'
              }</button>
            </td>
          </tr>`
      )
      .join('');
  }

  window.openInspection = function (id) {
    clearBanner();
    switchView('inspect', { poId: id });
  };

  /* --------------------------------------------------------------------------
   * VIEW 2: Log Deliveries Verification Checklist
   * ----------------------------------------------------------------------- */
  function renderInspectView() {
    const incoming = getIncomingOrders();
    const hasOpen = incoming.length > 0;

    inspectEmptyNote?.classList.toggle('hidden', hasOpen);
    inspectFormWrap?.classList.toggle('hidden', !hasOpen);
    if (inspectPoSelect) inspectPoSelect.classList.toggle('hidden', !hasOpen);

    if (!hasOpen) {
      document.getElementById('inspectPoTitle').textContent = 'Log Delivery Checklist';
      return;
    }

    if (inspectPoSelect) {
      inspectPoSelect.innerHTML = incoming
        .map(
          (po) =>
            `<option value="${po.id}">${escapeHtml(po.poNo)} (${escapeHtml(po.reqNo)}) — ${escapeHtml(
              po.supplier
            )}</option>`
        )
        .join('');

      if (activeInspectId && incoming.some((p) => Number(p.id) === Number(activeInspectId))) {
        inspectPoSelect.value = String(activeInspectId);
      } else {
        activeInspectId = Number(incoming[0].id);
        inspectPoSelect.value = String(activeInspectId);
      }
    }

    const po = incoming.find((o) => Number(o.id) === Number(activeInspectId)) || incoming[0];
    if (!po) return;

    document.getElementById('inspectPoTitle').textContent = `${po.poNo} (${po.reqNo}) — ${po.supplier}`;
    if (deliveryRemarks) deliveryRemarks.value = '';

    if (inspectMetaStrip) {
      const prevNotesHtml = po.receivingRemarks
        ? `<div style="width:100%;margin-top:0.4rem;padding-top:0.35rem;border-top:1px dashed var(--border);font-size:0.76rem;color:var(--text-muted);"><strong>Partial Delivery Log:</strong> ${escapeHtml(po.receivingRemarks)}</div>`
        : '';
      inspectMetaStrip.innerHTML = `
        <div style="flex:1;">
          <strong>Supplier:</strong> ${escapeHtml(po.supplier)} &bull; <strong>Dept:</strong> ${escapeHtml(po.department)}
          <div style="font-size:0.77rem;color:var(--text-muted);">${escapeHtml(po.purpose || '')}</div>
          ${prevNotesHtml}
        </div>
        <span class="status-pill ${po.status === 'Partially Delivered' ? 'warn' : ''}">${
          po.status === 'Partially Delivered' ? 'Partially Delivered (Backorder Open)' : 'Awaiting Receiving Verification'
        }</span>
      `;
    }

    function computeVarianceBadge(ordered, received) {
      if (received <= 0) {
        return `<span class="status-pill warn">Pending (0 / ${ordered})</span>`;
      }
      if (received < ordered) {
        const rem = Math.max(0, Number((ordered - received).toFixed(2)));
        return `<span class="status-pill warn">Backorder: ${rem} left</span>`;
      }
      return `<span class="status-pill completed">Complete (${received} / ${ordered})</span>`;
    }

    if (inspectionItemsBody) {
      inspectionItemsBody.innerHTML = (po.items || [])
        .map((it, i) => {
          const ordered = Number(it.qty || it.orderedQty || 0);
          const savedRec = po.receivedItems?.[i];
          const initReceived =
            po.status === 'Partially Delivered' && savedRec !== undefined
              ? Number(savedRec.receivedQty ?? 0)
              : ordered;
          const initChecked = initReceived >= ordered;
          return `
            <tr>
              <td>${escapeHtml(it.desc || it.description)}</td>
              <td><strong>${ordered}</strong> ${escapeHtml(it.unit)}</td>
              <td>
                <input type="number" class="recv-qty-input" data-ordered="${ordered}" data-row-idx="${i}" id="recvQty-${i}" min="0" step="any" value="${initReceived}" />
              </td>
              <td id="recvVariance-${i}">${computeVarianceBadge(ordered, initReceived)}</td>
              <td>
                <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer;">
                  <input type="checkbox" class="recv-check" id="recvCheck-${i}" ${initChecked ? 'checked' : ''} /> Verified vs PO
                </label>
              </td>
            </tr>`;
        })
        .join('');
    }
  }

  inspectionItemsBody?.addEventListener('input', (e) => {
    const inp = e.target.closest('.recv-qty-input');
    if (!inp) return;
    const idx = Number(inp.dataset.rowIdx);
    const ordered = Number(inp.dataset.ordered || 0);
    const rec = Math.max(0, Number(inp.value || 0));
    const varCell = document.getElementById(`recvVariance-${idx}`);
    const chk = document.getElementById(`recvCheck-${idx}`);
    if (varCell) {
      if (rec <= 0) {
        varCell.innerHTML = `<span class="status-pill warn">Pending (0 / ${ordered})</span>`;
      } else if (rec < ordered) {
        const rem = Math.max(0, Number((ordered - rec).toFixed(2)));
        varCell.innerHTML = `<span class="status-pill warn">Backorder: ${rem} left</span>`;
      } else {
        varCell.innerHTML = `<span class="status-pill completed">Complete (${rec} / ${ordered})</span>`;
      }
    }
    if (chk) {
      chk.checked = rec >= ordered;
    }
  });

  inspectPoSelect?.addEventListener('change', () => {
    activeInspectId = Number(inspectPoSelect.value);
    renderInspectView();
  });

  closeInspectBtn?.addEventListener('click', () => {
    activeInspectId = null;
    switchView('deliveries');
  });

  const partialDeliveryBtn = document.getElementById('partialDeliveryBtn');

  function collectInspectionItems(po) {
    return (po.items || []).map((it, i) => {
      const orderedQty = Number(it.qty || it.orderedQty || 0);
      const receivedQty = Math.max(
        0,
        Number(document.getElementById(`recvQty-${i}`)?.value ?? orderedQty)
      );
      return {
        desc: it.desc || it.description,
        orderedQty,
        receivedQty,
        remainingQty: Math.max(0, Number((orderedQty - receivedQty).toFixed(2))),
        verified: Boolean(document.getElementById(`recvCheck-${i}`)?.checked),
        unit: it.unit,
        unitPrice: Number(it.unitPrice || 0),
      };
    });
  }

  function resolveReceiverName() {
    let receiverName = document.body.dataset.userName || 'Ramonito Villanueva';
    try {
      const u = JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
      if (u?.full_name && (u.role || '').toLowerCase().includes('warehouse')) {
        receiverName = u.full_name;
      }
    } catch (e) {
      // ignore
    }
    return receiverName;
  }

  partialDeliveryBtn?.addEventListener('click', () => {
    const incoming = getIncomingOrders();
    const po = incoming.find((o) => Number(o.id) === Number(activeInspectId));
    if (!po) return;

    const receivedItems = collectInspectionItems(po);
    const hasAnyReceived = receivedItems.some((item) => item.receivedQty > 0);
    const hasShortage = receivedItems.some((item) => item.receivedQty < item.orderedQty);

    if (!hasAnyReceived) {
      showBanner('Enter a Received Qty greater than 0 for at least one delivered item to log a partial receipt.', true);
      return;
    }

    if (!hasShortage) {
      showBanner('All items already match or exceed Ordered Qty — click "Mark Completed & Move to Archive" to close this PO.', true);
      return;
    }

    const remarks = (deliveryRemarks?.value || '').trim() || 'Partial delivery logged; balance pending on backorder.';
    const updatedPo = Store.logPartialDelivery({
      poId: po.id,
      receivedItems,
      remarks,
      receivedBy: resolveReceiverName(),
    });

    if (updatedPo) {
      const shortCount = receivedItems.filter((it) => it.receivedQty < it.orderedQty).length;
      showBanner(
        `${updatedPo.poNo} (${updatedPo.reqNo}): Partial delivery recorded! ${shortCount} item(s) remain open on backorder.`
      );
      renderAll();
    }
  });

  completeDeliveryBtn?.addEventListener('click', () => {
    const incoming = getIncomingOrders();
    const po = incoming.find((o) => Number(o.id) === Number(activeInspectId));
    if (!po) return;

    const receivedItems = collectInspectionItems(po);

    if (receivedItems.some((item) => item.receivedQty < item.orderedQty)) {
      showBanner(
        'One or more items have Received Qty below Ordered Qty. Use "Log Partial Delivery (Backorder)" to keep the remaining balance open, or enter full quantities before completing.',
        true
      );
      return;
    }

    if (receivedItems.some((item) => !item.verified)) {
      showBanner('Please check "Verified vs PO" for all delivered items before completing.', true);
      return;
    }

    const receiverName = resolveReceiverName();

    const remarks = deliveryRemarks?.value || '';
    const record = Store.completeDeliveryAndArchive({
      poId: po.id,
      receivedItems,
      remarks,
      receivedBy: receiverName,
    });

    activeInspectId = null;
    if (record) {
      showBanner(`${record.poNo} (${record.reqNo}) verified complete and moved to Completed Archive.`);
      switchView('archive', { keepDetail: true });
      openArchiveDetail(record.id);
    } else {
      switchView('archive');
    }
  });

  /* --------------------------------------------------------------------------
   * VIEW 3: Completed & Archive View + End-to-End History + Printable Forms
   * ----------------------------------------------------------------------- */
  function renderArchiveTable() {
    if (!archiveTableBody) return;
    const archivedOrders = Store.getArchiveRecords();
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
      archiveTableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No archived records match your search criteria.</td></tr>`;
      return;
    }

    archiveTableBody.innerHTML = rows
      .map(
        (rec) => `
          <tr>
            <td><strong>${escapeHtml(rec.reqNo)}</strong></td>
            <td><strong>${escapeHtml(rec.poNo)}</strong></td>
            <td>${escapeHtml(rec.department)}</td>
            <td>
              <strong>${escapeHtml(rec.supplier)}</strong>
              ${rec.remarks ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(rec.remarks)}</div>` : ''}
            </td>
            <td>${escapeHtml(rec.completedDate)}</td>
            <td><span class="status-pill completed">${escapeHtml(rec.status)}</span></td>
            <td>
              <button type="button" class="ghost-3d-btn" onclick="openArchiveDetail(${rec.id})">History &amp; Print</button>
            </td>
          </tr>`
      )
      .join('');
  }

  function buildPrintablePoMarkup(rec, matchedPo) {
    const items = rec.receivedItems || matchedPo?.items || [];
    const totalVal = items.reduce(
      (sum, it) => sum + Number(it.orderedQty ?? it.qty ?? 1) * Number(it.unitPrice ?? 0),
      0
    );
    const prepName = matchedPo?.preparedByName || Store.getProfile('Purchaser')?.fullName || 'Lorna Mercado';
    const prepSig = matchedPo?.preparedBySignature || Store.getProfile('Purchaser')?.specimenSignature || '';
    const appName = matchedPo?.approvedByName || Store.getProfile('General Manager')?.fullName || 'Dir. Arturo Villanueva';
    const appSig = matchedPo?.approvedBySignature || Store.getProfile('General Manager')?.specimenSignature || '';

    return `
      <div class="wh-print-paper">
        <div class="wh-paper-header">
          <div>
            <h3>LEYTE III ELECTRIC COOPERATIVE, INC. (LEYECO III)</h3>
            <p>Tunga, Leyte &bull; Procurement &amp; Logistics Department</p>
          </div>
          <div class="wh-paper-box">
            <span>PURCHASE ORDER</span>
            <strong>${escapeHtml(rec.poNo)}</strong>
            <small>Ref: ${escapeHtml(rec.reqNo)}</small>
          </div>
        </div>

        <div class="wh-paper-meta">
          <div class="wh-meta-cell">
            <small>SUPPLIER:</small>
            <strong>${escapeHtml(rec.supplier)}</strong>
            <div>${escapeHtml(rec.supplierContact || matchedPo?.supplierContact || 'Verified LEYECO Vendor')}</div>
            <div>Terms: ${escapeHtml(rec.terms || matchedPo?.terms || 'Net 30')}</div>
          </div>
          <div class="wh-meta-cell">
            <small>DEPARTMENT &amp; DELIVERY DESTINATION:</small>
            <strong>${escapeHtml(rec.department)} Department</strong>
            <div>${escapeHtml(rec.purpose || matchedPo?.purpose || 'Completed procurement requisition')}</div>
            <div>Completed: ${escapeHtml(rec.completedDate)}</div>
          </div>
        </div>

        <table class="wh-paper-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item Description</th>
              <th>Unit</th>
              <th>Qty</th>
              <th>Unit Price</th>
              <th>Total Amount</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((it, idx) => {
                const q = Number(it.orderedQty ?? it.qty ?? 1);
                const p = Number(it.unitPrice ?? 0);
                return `
                  <tr>
                    <td>${idx + 1}</td>
                    <td>${escapeHtml(it.desc || it.description)}</td>
                    <td>${escapeHtml(it.unit || 'unit')}</td>
                    <td>${q}</td>
                    <td>${formatPeso(p)}</td>
                    <td>${formatPeso(q * p)}</td>
                  </tr>`;
              })
              .join('')}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="5" style="text-align:right;"><strong>GRAND TOTAL:</strong></td>
              <td><strong>${formatPeso(totalVal || rec.amount)}</strong></td>
            </tr>
          </tfoot>
        </table>

        <div class="wh-paper-sigs">
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${prepSig ? `<img src="${prepSig}" alt="Procurement signature" />` : ''}
            </div>
            <strong class="wh-sig-name">${escapeHtml(prepName)}</strong>
            <small>Procurement Officer (Prepared By)</small>
          </div>
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${appSig ? `<img src="${appSig}" alt="GM signature" />` : ''}
            </div>
            <strong class="wh-sig-name">${escapeHtml(appName)}</strong>
            <small>General Manager (Approved By)</small>
          </div>
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${rec.warehouseBySignature ? `<img src="${rec.warehouseBySignature}" alt="Warehouse signature" />` : ''}
            </div>
            <strong class="wh-sig-name">${escapeHtml(rec.warehouseByName || 'Ramonito Villanueva')}</strong>
            <small>Warehouse Head (Received &amp; Filed)</small>
          </div>
        </div>
      </div>`;
  }

  function buildPrintableIarMarkup(rec) {
    const items = rec.receivedItems || [];
    return `
      <div class="wh-print-paper">
        <div class="wh-paper-header">
          <div>
            <h3>LEYTE III ELECTRIC COOPERATIVE, INC. (LEYECO III)</h3>
            <p>Tunga, Leyte &bull; Central Warehouse Receiving Section</p>
            <strong style="font-size:0.88rem;color:#1d4ed8;">INSPECTION &amp; ACCEPTANCE REPORT (LOG DELIVERIES RECORD)</strong>
          </div>
          <div class="wh-paper-box">
            <span>ARCHIVE CONTROL</span>
            <strong>${escapeHtml(rec.reqNo)}</strong>
            <small>${escapeHtml(rec.poNo)}</small>
          </div>
        </div>

        <div class="wh-paper-meta">
          <div class="wh-meta-cell">
            <small>SUPPLIER:</small>
            <strong>${escapeHtml(rec.supplier)}</strong>
            <div>${escapeHtml(rec.supplierContact || 'Verified LEYECO Vendor')}</div>
          </div>
          <div class="wh-meta-cell">
            <small>DEPARTMENT &amp; COMPLETION DATE:</small>
            <strong>${escapeHtml(rec.department)}</strong>
            <div>Completed: ${escapeHtml(rec.completedDate)}</div>
          </div>
        </div>

        <table class="wh-paper-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item Description</th>
              <th>Unit</th>
              <th>PO Ordered Qty</th>
              <th>Actual Received Qty</th>
              <th>Verification</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (it, idx) => `
                  <tr>
                    <td>${idx + 1}</td>
                    <td>${escapeHtml(it.desc || it.description)}</td>
                    <td>${escapeHtml(it.unit || 'unit')}</td>
                    <td>${Number(it.orderedQty ?? it.qty ?? 1)}</td>
                    <td><strong>${Number(it.receivedQty ?? it.orderedQty ?? it.qty ?? 1)}</strong></td>
                    <td>${it.verified === false ? 'With Variance' : 'Verified Complete'}</td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>

        <div class="wh-meta-cell" style="margin-bottom:1.25rem;">
          <small>WAREHOUSE RECEIVING REMARKS:</small>
          <strong>${escapeHtml(rec.remarks || 'Delivered complete and verified against PO.')}</strong>
        </div>

        <div class="wh-paper-sigs">
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${rec.warehouseBySignature ? `<img src="${rec.warehouseBySignature}" alt="Warehouse Head signature" />` : ''}
            </div>
            <strong class="wh-sig-name">${escapeHtml(rec.warehouseByName || 'Ramonito Villanueva')}</strong>
            <small>Warehouse Head (Inspected &amp; Logged By)</small>
          </div>
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${
                Store.getProfile('Purchaser')?.specimenSignature
                  ? `<img src="${Store.getProfile('Purchaser').specimenSignature}" alt="Purchaser signature" />`
                  : ''
              }
            </div>
            <strong class="wh-sig-name">${escapeHtml(Store.getProfile('Purchaser')?.fullName || 'Lorna Mercado')}</strong>
            <small>Procurement Representative</small>
          </div>
          <div class="wh-sig-block">
            <div class="wh-sig-img-wrap">
              ${
                Store.getProfile('Auditor')?.specimenSignature
                  ? `<img src="${Store.getProfile('Auditor').specimenSignature}" alt="Auditor signature" />`
                  : ''
              }
            </div>
            <strong class="wh-sig-name">${escapeHtml(Store.getProfile('Auditor')?.fullName || 'Atty. Marco Navarro')}</strong>
            <small>Internal Auditor Verification</small>
          </div>
        </div>
      </div>`;
  }

  function synthesizeFallbackReqForArchive(rec) {
    const profiles = Store.getProfiles();
    return {
      rf_control_no: rec.reqNo,
      date: rec.completedDate,
      department: rec.department,
      requestor: rec.requestor || 'Department Requestor',
      purpose: rec.purpose || `Completed procurement under ${rec.poNo}`,
      status: 'Completed',
      current_stage: 'Completed & Archived',
      items: (rec.receivedItems || []).map((it) => ({
        qty: it.orderedQty || it.receivedQty || 1,
        unit: it.unit || 'unit',
        description: it.desc || it.description || 'Awarded item',
        est_unit_cost: it.unitPrice || 0,
        warehouse_inventory: '0',
        balance_for_purchase: String(it.orderedQty || it.receivedQty || 1),
        remarks: rec.remarks || 'Completed',
      })),
      signatories: {
        requested_by: {
          name: rec.requestor || 'Department Requestor',
          role_label: 'Name & Signature',
          signature_data_url: profiles['Department Head']?.specimenSignature || null,
          signed_at: rec.completedDate,
          status: 'signed',
        },
        recommending_approval: {
          name: profiles['Department Head']?.fullName || 'Engr. Roberto Mendoza',
          role_label: 'Section Head/ Div. Head/Department Head',
          signature_data_url: profiles['Department Head']?.specimenSignature || null,
          signed_at: rec.completedDate,
          status: 'signed',
        },
        inventory_checked: {
          name: profiles['Warehouse Section Head']?.fullName || 'Ramonito Villanueva',
          role_label: 'Warehouse Section Head',
          signature_data_url: profiles['Warehouse Section Head']?.specimenSignature || rec.warehouseBySignature,
          signed_at: rec.completedDate,
          status: 'signed',
        },
        budget_approved: {
          name: profiles['Budget Officer']?.fullName || 'Elena Bautista',
          role_label: 'Acctg. Div. Supervisor/Budget Officer',
          signature_data_url: profiles['Budget Officer']?.specimenSignature || null,
          signed_at: rec.completedDate,
          status: 'signed',
        },
        checked_by: {
          name: profiles['Auditor']?.fullName || 'Atty. Marco Navarro',
          role_label: 'Internal Auditor',
          signature_data_url: profiles['Auditor']?.specimenSignature || null,
          signed_at: rec.completedDate,
          status: 'signed',
        },
        approved_by: {
          name: profiles['General Manager']?.fullName || 'Dir. Arturo Villanueva',
          role_label: 'General Manager',
          signature_data_url: profiles['General Manager']?.specimenSignature || null,
          signed_at: rec.completedDate,
          status: 'signed',
        },
      },
    };
  }

  function renderArchiveDetail() {
    const rec = Store.getArchiveRecords().find((r) => Number(r.id) === Number(activeArchiveId));
    if (!rec) return;

    const req = Store.getRequisitions().find((r) => r.rf_control_no === rec.reqNo) || synthesizeFallbackReqForArchive(rec);
    const aoc = Store.getAocs().find((a) => a.reqNo === rec.reqNo);
    const matchedPo = Store.getPurchaseOrders().find((p) => p.poNo === rec.poNo || p.reqNo === rec.reqNo);

    if (archiveDetailTitle) {
      archiveDetailTitle.textContent = `${rec.reqNo} / ${rec.poNo} — ${rec.department}`;
    }

    const steps = [];
    if ((req.approval_history || []).length) {
      req.approval_history.forEach((h) => {
        steps.push({
          title: `${h.role}: ${h.action}`,
          sub: `${h.approverName}${h.remarks ? ` — ${h.remarks}` : ''}`,
          time: h.timestamp,
        });
      });
    } else {
      steps.push({
        title: 'FM-PUR-05 Internal Approvals',
        sub: `Requested by ${req.requestor} and signed by all 5 approvers`,
        time: rec.completedDate,
      });
    }

    if (aoc) {
      steps.push({
        title: `BAC AOC: ${aoc.status}`,
        sub: `${(aoc.signatures || []).length}/${aoc.requiredSignatures || 4} committee signatures`,
        time: aoc.updatedAt || rec.completedDate,
      });
    } else {
      steps.push({
        title: 'BAC AOC & Supplier Award',
        sub: `Awarded to ${rec.supplier}`,
        time: rec.completedDate,
      });
    }

    steps.push({
      title: `Procurement PO Issued (${rec.poNo})`,
      sub: `${rec.supplier} • ${formatPeso(rec.amount)}`,
      time: matchedPo?.issuedAt || rec.completedDate,
    });

    steps.push({
      title: 'Warehouse Delivery Completed',
      sub: `Verified by ${rec.warehouseByName || 'Warehouse Head'} — ${rec.remarks || 'Complete'}`,
      time: rec.completedDate,
    });

    if (archiveTimelineList) {
      archiveTimelineList.innerHTML = steps
        .map(
          (st) => `
            <div class="timeline-step">
              <strong>${escapeHtml(st.title)}</strong>
              <span>${escapeHtml(st.sub)}</span>
              <small>${escapeHtml(st.time)}</small>
            </div>`
        )
        .join('');
    }

    document.querySelectorAll('.tab-pill-btn[data-form-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.formTab === activePrintTab);
    });

    if (!archivePrintStage) return;
    if (activePrintTab === 'fm' && typeof window.renderFmPur05Form === 'function') {
      archivePrintStage.innerHTML = '';
      window.renderFmPur05Form(archivePrintStage, req, { mode: 'readonly' });
    } else if (activePrintTab === 'po') {
      archivePrintStage.innerHTML = buildPrintablePoMarkup(rec, matchedPo);
    } else {
      archivePrintStage.innerHTML = buildPrintableIarMarkup(rec);
    }
  }

  window.openArchiveDetail = function (archiveId) {
    activeArchiveId = Number(archiveId);
    activePrintTab = 'iar';
    archiveListSubView?.classList.add('hidden');
    archiveDetailSubView?.classList.remove('hidden');
    renderArchiveDetail();
  };

  backToArchiveListBtn?.addEventListener('click', () => {
    activeArchiveId = null;
    archiveDetailSubView?.classList.add('hidden');
    archiveListSubView?.classList.remove('hidden');
  });

  printArchiveFormBtn?.addEventListener('click', () => {
    window.print();
  });

  document.querySelectorAll('.tab-pill-btn[data-form-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activePrintTab = btn.dataset.formTab || 'iar';
      renderArchiveDetail();
    });
  });

  function renderAll() {
    updateBadges();
    if (activeView === 'deliveries') renderIncomingTable();
    if (activeView === 'inspect') renderInspectView();
    if (activeView === 'archive') {
      renderArchiveTable();
      if (activeArchiveId && !archiveDetailSubView?.classList.contains('hidden')) {
        renderArchiveDetail();
      }
    }
  }

  document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearBanner();
      switchView(btn.dataset.view);
    });
  });

  incomingSearch?.addEventListener('input', renderIncomingTable);
  archiveSearch?.addEventListener('input', renderArchiveTable);
  archiveDeptFilter?.addEventListener('change', renderArchiveTable);

  function applyNotificationRoute(route) {
    if (!route || !route.view) return;
    clearBanner();
    const ref = (route.ref || '').trim();
    if (route.view === 'inspect') {
      const openOrders = getIncomingOrders();
      const hitPo = ref
        ? openOrders.find((p) => (p.poNo || '').toLowerCase() === ref.toLowerCase() || (p.reqNo || '').toLowerCase() === ref.toLowerCase())
        : openOrders[0];
      switchView('inspect', hitPo ? { poId: hitPo.id } : {});
      if (hitPo) {
        showBanner(`Opened Log Deliveries for ${hitPo.poNo} (${hitPo.reqNo}).`);
      }
      return;
    }
    if (route.view === 'archive') {
      const arch = Store.getArchiveRecords();
      const hitArch = ref
        ? arch.find((a) => (a.poNo || '').toLowerCase() === ref.toLowerCase() || (a.reqNo || '').toLowerCase() === ref.toLowerCase())
        : null;
      if (hitArch) {
        switchView('archive', { keepDetail: true });
        openArchiveDetail(hitArch.id);
      } else {
        switchView('archive');
      }
      return;
    }
    switchView(route.view);
  }

  window.addEventListener('leyeco:navigate', (e) => applyNotificationRoute(e.detail));

  Store.subscribeToStorage(() => {
    renderAll();
  });

  switchView('deliveries');
  const pendingNav = window.LeyecoUserPopover?.consumePendingNavigation?.();
  if (pendingNav) applyNotificationRoute(pendingNav);
})();
