(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  let activeView = 'pending'; // 'menu' | 'pending' | 'builder' | 'approvals' | 'approved'
  let lastNonMenuView = 'pending';
  let activePrintReqNo = null;

  // DOM References
  const openMenuBtn = document.getElementById('openMenuBtn');
  const bacHeaderEyebrow = document.getElementById('bacHeaderEyebrow');
  const bacViewTitle = document.getElementById('bacViewTitle');
  const bacHeaderSub = document.getElementById('bacHeaderSub');
  const bacBanner = document.getElementById('bacBanner');

  const bacMenuSection = document.getElementById('bacMenuSection');
  const bacPendingView = document.getElementById('bacPendingView');
  const bacBuilderView = document.getElementById('bacBuilderView');
  const bacApprovalsView = document.getElementById('bacApprovalsView');
  const bacApprovedView = document.getElementById('bacApprovedView');

  // View 1: Pending for Canvassing
  const pendingCanvassSearch = document.getElementById('pendingCanvassSearch');
  const pendingCanvassBody = document.getElementById('pendingCanvassBody');

  // View 2: Suppliers & AOC Builder
  const reqSelect = document.getElementById('reqSelect');
  const aocStatusPill = document.getElementById('aocStatusPill');
  const builderReqMetaStrip = document.getElementById('builderReqMetaStrip');
  const recanvassNotice = document.getElementById('recanvassNotice');
  const addSupplierForm = document.getElementById('addSupplierForm');
  const supNameInput = document.getElementById('supNameInput');
  const supContactInput = document.getElementById('supContactInput');
  const supTermsInput = document.getElementById('supTermsInput');
  const supplierCountHint = document.getElementById('supplierCountHint');
  const supplierPillsList = document.getElementById('supplierPillsList');
  const builderMatrixHead = document.getElementById('builderMatrixHead');
  const builderMatrixBody = document.getElementById('builderMatrixBody');
  const builderWinningTotal = document.getElementById('builderWinningTotal');
  const builderWinnerSummary = document.getElementById('builderWinnerSummary');
  const submitCommitteeBtn = document.getElementById('submitCommitteeBtn');

  // View 3: AOC Approvals
  const approvalReqSelect = document.getElementById('approvalReqSelect');
  const approvalStatusPill = document.getElementById('approvalStatusPill');
  const approvalEmptyState = document.getElementById('approvalEmptyState');
  const approvalActiveContent = document.getElementById('approvalActiveContent');
  const approvalReqSummary = document.getElementById('approvalReqSummary');
  const approvalMatrixHead = document.getElementById('approvalMatrixHead');
  const approvalMatrixBody = document.getElementById('approvalMatrixBody');
  const approvalWinningTotal = document.getElementById('approvalWinningTotal');
  const signCountText = document.getElementById('signCountText');
  const committeeRoleSelect = document.getElementById('committeeRoleSelect');
  const committeeSignatoryGrid = document.getElementById('committeeSignatoryGrid');
  const recanvassRemarksInput = document.getElementById('recanvassRemarksInput');
  const returnRecanvassBtn = document.getElementById('returnRecanvassBtn');
  const committeeApproveBtn = document.getElementById('committeeApproveBtn');

  // View 4: Approved AOC Archive & Print
  const approvedArchiveSubView = document.getElementById('approvedArchiveSubView');
  const aocPrintSubView = document.getElementById('aocPrintSubView');
  const approvedSearchInput = document.getElementById('approvedSearchInput');
  const approvedAocBody = document.getElementById('approvedAocBody');
  const closeAocPrintBtn = document.getElementById('closeAocPrintBtn');
  const printAocBtn = document.getElementById('printAocBtn');

  // FM-PUR-05 Modal
  const bacFmModal = document.getElementById('bacFmModal');
  const bacFmModalTitle = document.getElementById('bacFmModalTitle');
  const bacFmModalBody = document.getElementById('bacFmModalBody');
  const closeBacFmModalBtn = document.getElementById('closeBacFmModalBtn');

  const VIEW_META = {
    menu: {
      eyebrow: 'Phase 4 • Bids & Awards Committee',
      title: 'BAC Canvassing & AOC Menu',
      sub: 'Choose one workspace view below.',
    },
    pending: {
      eyebrow: 'Phase 4 • Pending for Canvassing',
      title: 'Pending for Canvassing',
      sub: 'General Manager-approved FM-PUR-05 requisitions ready for supplier quotation entry.',
    },
    builder: {
      eyebrow: 'Phase 4 • Suppliers & Comparison Matrix',
      title: 'Suppliers & Abstract of Canvass (AOC)',
      sub: 'Register participating suppliers, build the side-by-side matrix, select winning bids, and submit.',
    },
    approvals: {
      eyebrow: 'Phase 4 • Committee Review & E-Signatures',
      title: 'AOC Approvals (BAC Committee)',
      sub: 'Verify green-highlighted winning suppliers, affix committee specimen signatures, or return for recanvass.',
    },
    approved: {
      eyebrow: 'Phase 4 • Completed AOC Archive',
      title: 'Approved AOC / Ready for PO',
      sub: 'Review finalized Abstracts of Canvass ready for Procurement Purchase Order issuance and printing.',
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
    if (!bacBanner) return;
    bacBanner.textContent = msg;
    bacBanner.classList.remove('hidden', 'error');
    if (isError) bacBanner.classList.add('error');
  }

  function clearBanner() {
    bacBanner?.classList.add('hidden');
  }

  function isFinalizedAoc(aoc) {
    return (
      aoc?.status === 'Finalized / Ready for Procurement (PO)' ||
      aoc?.status === 'AOC Finalized (Ready for PO)'
    );
  }

  function getBacEligibleRequisitions() {
    const reqs = Store.getRequisitions();
    const eligibleReqs = reqs.filter(
      (r) =>
        r.status === 'Approved' ||
        r.status === 'Completed' ||
        r.current_stage === 'BAC Canvassing' ||
        r.current_stage === 'Procurement PO' ||
        r.current_stage === 'Warehouse Receiving' ||
        r.current_stage === 'Completed & Archived'
    );

    const aocs = Store.getAocs();
    const byReqNo = new Map();
    eligibleReqs.forEach((r) => byReqNo.set(r.rf_control_no, r));

    aocs.forEach((a) => {
      if (!byReqNo.has(a.reqNo)) {
        const itemsFromQuotes = [];
        const seenIdx = new Set();
        (a.quotations || []).forEach((q) => {
          if (!seenIdx.has(q.itemIndex)) {
            seenIdx.add(q.itemIndex);
            itemsFromQuotes.push({
              description: q.itemDesc,
              qty: q.qty,
              unit: q.unit,
              est_unit_cost: q.unitPrice,
            });
          }
        });
        byReqNo.set(a.reqNo, {
          id: a.reqId || 999,
          rf_control_no: a.reqNo,
          date: a.updatedAt || 'Dec 06, 2026',
          department: a.department,
          requestor: a.requestor,
          purpose: a.purpose,
          items: itemsFromQuotes,
        });
      }
    });

    return Array.from(byReqNo.values());
  }

  function getPendingCanvassList() {
    const all = getBacEligibleRequisitions();
    const aocMap = new Map(Store.getAocs().map((a) => [a.reqNo, a]));
    return all.filter((req) => {
      const aoc = aocMap.get(req.rf_control_no);
      return !aoc || !isFinalizedAoc(aoc);
    });
  }

  function getSubmittedAocList() {
    return Store.getAocs().filter(
      (a) => a.status === 'For Committee Approval' || a.status === 'Partial Committee Approval'
    );
  }

  function getApprovedAocList() {
    return Store.getAocs().filter((a) => isFinalizedAoc(a));
  }

  function updateMenuCounts() {
    const pendingList = getPendingCanvassList();
    const aocs = Store.getAocs();
    const submittedList = getSubmittedAocList();
    const approvedList = getApprovedAocList();

    const pEl = document.getElementById('menuPendingCount');
    const bEl = document.getElementById('menuBuilderCount');
    const aEl = document.getElementById('menuApprovalsCount');
    const doneEl = document.getElementById('menuApprovedCount');

    if (pEl) pEl.textContent = String(pendingList.length);
    if (bEl) bEl.textContent = String(aocs.length);
    if (aEl) aEl.textContent = String(submittedList.length);
    if (doneEl) doneEl.textContent = String(approvedList.length);
  }

  function getReqByNo(reqNo) {
    return getBacEligibleRequisitions().find((r) => r.rf_control_no === reqNo) || null;
  }

  function getStatusPillClass(status) {
    if (status === 'Returned for Recanvass') return 'returned';
    if (status === 'Finalized / Ready for Procurement (PO)' || status === 'AOC Finalized (Ready for PO)') {
      return 'finalized';
    }
    return '';
  }

  /* --------------------------------------------------------------------------
   * View Switcher (Strict Single-View Rendering + Persistent ☰ Menu Button)
   * ----------------------------------------------------------------------- */
  function switchView(viewName, options = {}) {
    activeView = viewName && viewName !== 'menu' ? viewName : lastNonMenuView || 'pending';
    lastNonMenuView = activeView;

    const meta = VIEW_META[activeView] || VIEW_META.pending;
    if (bacHeaderEyebrow) bacHeaderEyebrow.textContent = meta.eyebrow;
    if (bacViewTitle) bacViewTitle.textContent = meta.title;
    if (bacHeaderSub) bacHeaderSub.textContent = meta.sub;

    bacPendingView?.classList.toggle('hidden', activeView !== 'pending');
    bacBuilderView?.classList.toggle('hidden', activeView !== 'builder');
    bacApprovalsView?.classList.toggle('hidden', activeView !== 'approvals');
    bacApprovedView?.classList.toggle('hidden', activeView !== 'approved');

    document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === activeView);
    });

    if (options.reqNo && reqSelect) {
      populateBuilderReqSelector(false);
      reqSelect.value = options.reqNo;
    }
    if (options.reqNo && approvalReqSelect && activeView === 'approvals') {
      populateApprovalReqSelector(false);
      if (Array.from(approvalReqSelect.options).some((o) => o.value === options.reqNo)) {
        approvalReqSelect.value = options.reqNo;
      }
    }
    if (activeView === 'approved' && !options.keepPrintSubView) {
      activePrintReqNo = null;
      approvedArchiveSubView?.classList.remove('hidden');
      aocPrintSubView?.classList.add('hidden');
    }

    renderAllViews();
  }

  /* --------------------------------------------------------------------------
   * VIEW 1: Pending for Canvassing
   * ----------------------------------------------------------------------- */
  function renderPendingView() {
    if (!pendingCanvassBody) return;
    const q = (pendingCanvassSearch?.value || '').trim().toLowerCase();
    const aocMap = new Map(Store.getAocs().map((a) => [a.reqNo, a]));

    const rows = getPendingCanvassList().filter((req) => {
      if (!q) return true;
      return (
        (req.rf_control_no || '').toLowerCase().includes(q) ||
        (req.department || '').toLowerCase().includes(q) ||
        (req.requestor || '').toLowerCase().includes(q) ||
        (req.purpose || '').toLowerCase().includes(q)
      );
    });

    if (!rows.length) {
      pendingCanvassBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No GM-approved FM-PUR-05 requisitions awaiting canvassing right now.</td></tr>`;
      return;
    }

    pendingCanvassBody.innerHTML = rows
      .map((req) => {
        const aoc = aocMap.get(req.rf_control_no);
        const statusText = aoc?.status || 'Ready for Canvassing';
        const pillCls = getStatusPillClass(statusText);
        const supCount = (aoc?.suppliers || []).length;

        return `
          <tr>
            <td>
              <strong>${escapeHtml(req.rf_control_no)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(req.date || '')}</div>
            </td>
            <td>
              <strong>${escapeHtml(req.department)}</strong>
              <div style="font-size:0.75rem;color:var(--text-muted);">Req: ${escapeHtml(req.requestor)}</div>
            </td>
            <td>
              <div>${escapeHtml(req.purpose)}</div>
              <small style="color:var(--text-muted);">${(req.items || []).length} item(s) &bull; ${supCount} supplier(s)</small>
            </td>
            <td><span class="aoc-status-pill ${pillCls}">${escapeHtml(statusText)}</span></td>
            <td>
              <div class="decision-actions">
                <button type="button" class="ghost-3d-btn" onclick="openFmPur05Modal('${escapeHtml(
                  req.rf_control_no
                )}')">View FM-PUR-05</button>
                <button type="button" class="primary-3d-btn" onclick="openAocBuilderFor('${escapeHtml(
                  req.rf_control_no
                )}')">Canvass / Build AOC</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  window.openAocBuilderFor = function (reqNo) {
    clearBanner();
    switchView('builder', { reqNo });
  };

  window.openFmPur05Modal = function (reqNo) {
    const req = Store.getRequisitions().find((r) => r.rf_control_no === reqNo);
    if (!req || !bacFmModal) return;
    if (bacFmModalTitle) bacFmModalTitle.textContent = `FM-PUR-05 — ${req.rf_control_no}`;
    if (bacFmModalBody && typeof window.renderFmPur05Form === 'function') {
      window.renderFmPur05Form(bacFmModalBody, req, { mode: 'readonly' });
    }
    bacFmModal.classList.remove('hidden');
  };

  function closeBacFmModal() {
    bacFmModal?.classList.add('hidden');
  }

  /* --------------------------------------------------------------------------
   * Shared Matrix Builder Helper (Used in View 2 Builder, View 3 Approvals & View 4 Print)
   * ----------------------------------------------------------------------- */
  function computeAocWinningSummary(req, aoc) {
    const items = req?.items || [];
    const winners = [];
    let winningTotal = 0;

    items.forEach((it, itemIdx) => {
      const winnerQuote = (aoc?.quotations || []).find(
        (q) => Number(q.itemIndex) === itemIdx && q.isWinner && Number(q.unitPrice) > 0
      );
      if (winnerQuote) {
        const lineTotal = Number(it.qty || 1) * Number(winnerQuote.unitPrice || 0);
        winningTotal += lineTotal;
        winners.push({
          itemIndex: itemIdx,
          itemDesc: it.description || it.desc,
          qty: Number(it.qty || 1),
          unit: it.unit,
          supplier: winnerQuote.supplier,
          brand: winnerQuote.brand,
          unitPrice: Number(winnerQuote.unitPrice || 0),
          lineTotal,
        });
      }
    });

    return { winners, winningTotal, totalItems: items.length };
  }

  function renderReadOnlyComparisonMatrix(headEl, bodyEl, req, aoc) {
    if (!headEl || !bodyEl || !req || !aoc) return;
    const suppliers = aoc.suppliers || [];
    const items = req.items || [];

    headEl.innerHTML = `
      <tr>
        <th style="width:60px;">Qty</th>
        <th style="width:72px;">Unit</th>
        <th>Description / Specs</th>
        ${suppliers
          .map(
            (s) => `
            <th class="matrix-sup-head">
              <strong>${escapeHtml(s.name)}</strong>
              <small>${escapeHtml(s.contact || '')}</small>
              <small>${escapeHtml(s.terms || '')}</small>
            </th>`
          )
          .join('')}
      </tr>`;

    if (!items.length || !suppliers.length) {
      bodyEl.innerHTML = `<tr><td colspan="${Math.max(
        3,
        3 + suppliers.length
      )}" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No suppliers or items encoded for this AOC yet.</td></tr>`;
      return;
    }

    bodyEl.innerHTML = items
      .map((it, itemIdx) => {
        const supCells = suppliers
          .map((s) => {
            const q = (aoc.quotations || []).find(
              (entry) =>
                Number(entry.itemIndex) === itemIdx &&
                (entry.supplier || '').trim().toLowerCase() === s.name.trim().toLowerCase()
            );
            if (!q || Number(q.unitPrice) <= 0) {
              return `<td><span style="color:var(--text-muted);font-size:0.78rem;">No bid submitted</span></td>`;
            }
            const total = Number(it.qty || 1) * Number(q.unitPrice || 0);
            return `
              <td class="${q.isWinner ? 'winner-cell' : ''}">
                <div style="display:flex;flex-direction:column;gap:0.2rem;">
                  <div style="font-size:0.78rem;"><strong>Brand/Offer:</strong> ${escapeHtml(q.brand || '—')}</div>
                  <div style="font-size:0.78rem;"><strong>Unit Price:</strong> ${formatPeso(q.unitPrice)}</div>
                  <div style="font-size:0.8rem;"><strong>Total:</strong> ${formatPeso(total)}</div>
                  ${q.isWinner ? '<div style="margin-top:0.2rem;"><span class="winner-badge">Winning Supplier</span></div>' : ''}
                </div>
              </td>`;
          })
          .join('');

        return `
          <tr>
            <td><strong>${it.qty}</strong></td>
            <td>${escapeHtml(it.unit)}</td>
            <td>
              <strong>${escapeHtml(it.description || it.desc)}</strong>
              ${it.remarks ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(it.remarks)}</div>` : ''}
            </td>
            ${supCells}
          </tr>`;
      })
      .join('');
  }

  /* --------------------------------------------------------------------------
   * VIEW 2: Suppliers & Abstract of Canvass (AOC) Builder
   * ----------------------------------------------------------------------- */
  function populateBuilderReqSelector(preserve = true) {
    if (!reqSelect) return;
    const prev = preserve ? reqSelect.value : '';
    const list = getBacEligibleRequisitions();

    reqSelect.innerHTML = list
      .map(
        (r) =>
          `<option value="${escapeHtml(r.rf_control_no)}">${escapeHtml(r.rf_control_no)} — ${escapeHtml(
            r.department
          )}</option>`
      )
      .join('');

    if (prev && list.some((r) => r.rf_control_no === prev)) {
      reqSelect.value = prev;
    } else if (list.some((r) => r.rf_control_no === 'RF-2026-006')) {
      reqSelect.value = 'RF-2026-006';
    }
  }

  function renderBuilderView() {
    populateBuilderReqSelector(true);
    const reqNo = reqSelect?.value;
    const req = getReqByNo(reqNo);
    if (!req) return;

    const aoc = Store.ensureAocForReq(req.rf_control_no);
    const isLocked = isFinalizedAoc(aoc);
    const pillCls = getStatusPillClass(aoc.status);

    if (aocStatusPill) {
      aocStatusPill.textContent = aoc.status || 'Drafting AOC';
      aocStatusPill.className = `aoc-status-pill ${pillCls}`.trim();
    }

    if (builderReqMetaStrip) {
      builderReqMetaStrip.innerHTML = `
        <div>
          <strong>${escapeHtml(req.rf_control_no)}</strong> &bull; ${escapeHtml(req.department)}
          <div style="font-size:0.78rem;color:var(--text-muted);">Requested by ${escapeHtml(
            req.requestor
          )} &mdash; ${escapeHtml(req.purpose)}</div>
        </div>
        <button type="button" class="ghost-3d-btn" onclick="openFmPur05Modal('${escapeHtml(
          req.rf_control_no
        )}')">Inspect Signed FM-PUR-05</button>
      `;
    }

    if (recanvassNotice) {
      if (aoc.status === 'Returned for Recanvass' && aoc.returnRemarks) {
        recanvassNotice.textContent = `Returned for Recanvass by BAC Committee: ${aoc.returnRemarks}`;
        recanvassNotice.classList.remove('hidden');
      } else {
        recanvassNotice.classList.add('hidden');
      }
    }

    const suppliers = aoc.suppliers || [];
    if (supplierCountHint) {
      supplierCountHint.textContent = `${suppliers.length} Supplier${suppliers.length === 1 ? '' : 's'} Registered`;
    }

    if (supplierPillsList) {
      if (!suppliers.length) {
        supplierPillsList.innerHTML = `<span style="font-size:0.8rem;color:var(--text-muted);">No suppliers added yet. Use the form above to add at least 2–3 competing suppliers.</span>`;
      } else {
        supplierPillsList.innerHTML = suppliers
          .map(
            (s, supIdx) => `
              <div class="supplier-chip">
                <div>
                  <strong>${escapeHtml(s.name)}</strong>
                  <div><small>${escapeHtml(s.contact || '')} &bull; ${escapeHtml(s.terms || '')}</small></div>
                </div>
                ${
                  isLocked
                    ? ''
                    : `<button type="button" class="supplier-remove-btn" title="Remove supplier" onclick="removeBuilderSupplier(${supIdx})">&times;</button>`
                }
              </div>`
          )
          .join('');
      }
    }

    renderBuilderMatrix(req, aoc, isLocked);
  }

  function updateBuilderWinningSummaryUI(req, aoc) {
    const summary = computeAocWinningSummary(req, aoc);
    if (builderWinningTotal) {
      builderWinningTotal.textContent = `Winning Total: ${formatPeso(summary.winningTotal)}`;
    }
    if (builderWinnerSummary) {
      builderWinnerSummary.textContent =
        summary.winners.length > 0
          ? `${summary.winners.length} of ${summary.totalItems} item(s) have a winning supplier selected (${formatPeso(
              summary.winningTotal
            )}).`
          : 'Select a winning supplier for each requisition item before submitting.';
    }
  }

  function renderBuilderMatrix(req, aoc, isLocked) {
    if (!builderMatrixHead || !builderMatrixBody) return;
    const suppliers = aoc.suppliers || [];
    const items = req.items || [];

    builderMatrixHead.innerHTML = `
      <tr>
        <th style="width:58px;">Qty</th>
        <th style="width:68px;">Unit</th>
        <th>Description / Specs</th>
        ${suppliers
          .map(
            (s) => `
            <th class="matrix-sup-head">
              <strong>${escapeHtml(s.name)}</strong>
              <small>${escapeHtml(s.contact || '')}</small>
              <small>${escapeHtml(s.terms || '')}</small>
            </th>`
          )
          .join('')}
      </tr>`;

    if (!suppliers.length) {
      builderMatrixBody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:1.35rem;">Add participating suppliers above to render comparison matrix columns for each item.</td></tr>`;
      updateBuilderWinningSummaryUI(req, aoc);
      if (submitCommitteeBtn) submitCommitteeBtn.disabled = true;
      return;
    }

    builderMatrixBody.innerHTML = items
      .map((it, itemIdx) => {
        const cellsHtml = suppliers
          .map((s, supIdx) => {
            const q = (aoc.quotations || []).find(
              (entry) =>
                Number(entry.itemIndex) === itemIdx &&
                (entry.supplier || '').trim().toLowerCase() === s.name.trim().toLowerCase()
            );
            const brandVal = q?.brand || '';
            const priceVal = q?.unitPrice ? Number(q.unitPrice) : '';
            const totalVal = Number(it.qty || 1) * Number(q?.unitPrice || 0);
            const isWin = Boolean(q?.isWinner);

            return `
              <td class="${isWin ? 'winner-cell' : ''}" data-cell-item="${itemIdx}" data-cell-sup-idx="${supIdx}">
                <div class="matrix-cell-box">
                  <div class="matrix-input-row">
                    <label>Brand / Offer</label>
                    <input
                      type="text"
                      class="matrix-input js-quote-brand"
                      data-item-idx="${itemIdx}"
                      data-sup-idx="${supIdx}"
                      value="${escapeHtml(brandVal)}"
                      placeholder="Brand / spec offer"
                      ${isLocked ? 'disabled' : ''}
                    />
                  </div>
                  <div class="matrix-input-row">
                    <label>Unit Price (₱)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      class="matrix-input js-quote-price"
                      data-item-idx="${itemIdx}"
                      data-sup-idx="${supIdx}"
                      value="${priceVal}"
                      placeholder="0.00"
                      ${isLocked ? 'disabled' : ''}
                    />
                  </div>
                  <div class="matrix-total-row">
                    <span>Total Price:</span>
                    <strong class="js-cell-total">${formatPeso(totalVal)}</strong>
                  </div>
                  <button
                    type="button"
                    class="select-winner-btn ${isWin ? 'active' : ''}"
                    ${isLocked ? 'disabled' : ''}
                    onclick="toggleMatrixWinner(${itemIdx}, ${supIdx})"
                  >
                    ${isWin ? '✓ Winning Supplier' : 'Select Winner'}
                  </button>
                </div>
              </td>`;
          })
          .join('');

        return `
          <tr>
            <td><strong>${it.qty}</strong></td>
            <td>${escapeHtml(it.unit)}</td>
            <td>
              <strong>${escapeHtml(it.description || it.desc)}</strong>
              ${it.remarks ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(it.remarks)}</div>` : ''}
            </td>
            ${cellsHtml}
          </tr>`;
      })
      .join('');

    updateBuilderWinningSummaryUI(req, aoc);
    if (submitCommitteeBtn) {
      submitCommitteeBtn.disabled = isLocked;
      submitCommitteeBtn.textContent = isLocked
        ? 'Finalized AOC (Locked)'
        : 'Submit for Committee Approval';
    }
  }

  builderMatrixBody?.addEventListener('input', (e) => {
    const target = e.target;
    if (!target.classList.contains('js-quote-brand') && !target.classList.contains('js-quote-price')) {
      return;
    }
    const reqNo = reqSelect?.value;
    const req = getReqByNo(reqNo);
    if (!req) return;

    const aoc = Store.ensureAocForReq(req.rf_control_no);
    const itemIdx = Number(target.dataset.itemIdx);
    const supIdx = Number(target.dataset.supIdx);
    const supObj = (aoc.suppliers || [])[supIdx];
    if (!supObj) return;

    const item = req.items?.[itemIdx];
    const td = target.closest('td');
    const brandVal = td?.querySelector('.js-quote-brand')?.value || '';
    const priceVal = parseFloat(td?.querySelector('.js-quote-price')?.value || 0);

    const updatedAoc = Store.upsertAocQuoteCell({
      reqNo: req.rf_control_no,
      itemIndex: itemIdx,
      itemDesc: item ? item.description || item.desc : 'Item',
      qty: item ? item.qty : 1,
      unit: item ? item.unit : 'unit',
      supplier: supObj.name,
      brand: brandVal,
      unitPrice: Number.isFinite(priceVal) ? priceVal : 0,
      terms: supObj.terms || '',
    });

    const totalCellEl = td?.querySelector('.js-cell-total');
    if (totalCellEl && item) {
      totalCellEl.textContent = formatPeso(Number(item.qty || 1) * (Number.isFinite(priceVal) ? priceVal : 0));
    }
    updateBuilderWinningSummaryUI(req, updatedAoc);
    updateMenuCounts();
  });

  window.toggleMatrixWinner = function (itemIndex, supIdx) {
    const reqNo = reqSelect?.value;
    const req = getReqByNo(reqNo);
    const aoc = Store.ensureAocForReq(reqNo);
    const supObj = (aoc.suppliers || [])[Number(supIdx)];
    if (!supObj) return;

    const item = req?.items?.[itemIndex];
    const td = builderMatrixBody?.querySelector(
      `td[data-cell-item="${itemIndex}"][data-cell-sup-idx="${supIdx}"]`
    );
    const brandVal = td?.querySelector('.js-quote-brand')?.value?.trim() || 'Standard Spec';
    const priceVal = parseFloat(td?.querySelector('.js-quote-price')?.value || 0);

    if (!Number.isFinite(priceVal) || priceVal <= 0) {
      showBanner(`Enter a valid Unit Price (> ₱0) for ${supObj.name} before marking as winner.`, true);
      return;
    }

    const updatedAoc = Store.upsertAocQuoteCell({
      reqNo,
      itemIndex,
      itemDesc: item ? item.description || item.desc : 'Item',
      qty: item ? item.qty : 1,
      unit: item ? item.unit : 'unit',
      supplier: supObj.name,
      brand: brandVal,
      unitPrice: priceVal,
      terms: supObj.terms || '',
    });

    const targetQuote = (updatedAoc.quotations || []).find(
      (q) =>
        Number(q.itemIndex) === Number(itemIndex) &&
        (q.supplier || '').trim().toLowerCase() === supObj.name.trim().toLowerCase()
    );

    if (targetQuote) {
      Store.selectAocWinner({ reqNo, quoteId: targetQuote.id, itemIndex });
      clearBanner();
      renderBuilderView();
      updateMenuCounts();
    }
  };

  window.removeBuilderSupplier = function (supIdx) {
    const reqNo = reqSelect?.value;
    const aoc = Store.ensureAocForReq(reqNo);
    const supObj = (aoc.suppliers || [])[Number(supIdx)];
    if (!supObj) return;
    Store.removeAocSupplier({ reqNo, supplierName: supObj.name });
    renderBuilderView();
    updateMenuCounts();
    showBanner(`Removed supplier column "${supObj.name}" from ${reqNo} matrix.`);
  };

  addSupplierForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const reqNo = reqSelect?.value;
    if (!reqNo) return;

    const name = supNameInput?.value.trim() || '';
    const contact = supContactInput?.value.trim() || '';
    const terms = supTermsInput?.value.trim() || '';
    if (!name) return;

    Store.addAocSupplier({ reqNo, name, contact, terms });
    addSupplierForm.reset();
    renderBuilderView();
    updateMenuCounts();
    showBanner(`Added supplier "${name}" column to ${reqNo} Comparison Matrix.`);
  });

  submitCommitteeBtn?.addEventListener('click', () => {
    const reqNo = reqSelect?.value;
    const req = getReqByNo(reqNo);
    if (!req) return;
    const aoc = Store.ensureAocForReq(reqNo);
    const summary = computeAocWinningSummary(req, aoc);

    if (!summary.winners.length) {
      showBanner('Please select at least one Winning Supplier with a valid unit price before submitting.', true);
      return;
    }

    Store.submitAocForApproval(reqNo);
    showBanner(`AOC for ${reqNo} submitted to BAC Committee for review and e-signatures.`);
    switchView('approvals', { reqNo });
  });

  /* --------------------------------------------------------------------------
   * VIEW 3: AOC Approvals (BAC Committee Review & Live Signatures)
   * ----------------------------------------------------------------------- */
  function populateApprovalReqSelector(preserve = true) {
    if (!approvalReqSelect) return;
    const prev = preserve ? approvalReqSelect.value : '';
    const list = getSubmittedAocList();

    approvalReqSelect.innerHTML = list
      .map(
        (a) =>
          `<option value="${escapeHtml(a.reqNo)}">${escapeHtml(a.reqNo)} — ${escapeHtml(a.department)} (${
            (a.signatures || []).length
          }/${a.requiredSignatures || 4} signed)</option>`
      )
      .join('');

    if (prev && list.some((a) => a.reqNo === prev)) {
      approvalReqSelect.value = prev;
    }
  }

  function populateCommitteeSignerSelect(aoc) {
    if (!committeeRoleSelect) return;
    const slots = Store.BAC_COMMITTEE_SLOTS || [];
    const signedKeys = new Set((aoc?.signatures || []).map((s) => s.roleKey));
    const prevVal = committeeRoleSelect.value;

    committeeRoleSelect.innerHTML = slots
      .map((slot, idx) => {
        const prof = Store.getProfile(slot.key);
        const signed = signedKeys.has(slot.key);
        return `<option value="${idx}" ${signed ? 'disabled' : ''}>${escapeHtml(
          prof?.fullName || slot.defaultName
        )} (${escapeHtml(slot.label)})${signed ? ' — Signed' : ''}</option>`;
      })
      .join('');

    const firstUnsignedIdx = slots.findIndex((s) => !signedKeys.has(s.key));
    if (prevVal && !committeeRoleSelect.options[Number(prevVal)]?.disabled) {
      committeeRoleSelect.value = prevVal;
    } else if (firstUnsignedIdx !== -1) {
      committeeRoleSelect.value = String(firstUnsignedIdx);
    }
  }

  function renderCommitteeSignatoriesGrid(gridEl, aoc, paperMode = false) {
    if (!gridEl) return;
    const slots = Store.BAC_COMMITTEE_SLOTS || [];
    const sigMap = new Map((aoc?.signatures || []).map((s) => [s.roleKey, s]));

    gridEl.innerHTML = slots
      .map((slot) => {
        const sig = sigMap.get(slot.key);
        const prof = Store.getProfile(slot.key);
        const displayName = sig?.signerName || prof?.fullName || slot.defaultName;

        if (paperMode) {
          return `
            <div class="aoc-paper-sig-slot">
              <div class="aoc-paper-sig-img">
                ${
                  sig?.signatureDataUrl
                    ? `<img src="${sig.signatureDataUrl}" alt="${escapeHtml(displayName)} signature" />`
                    : `<span style="font-size:0.68rem;color:#64748b;font-style:italic;">Pending</span>`
                }
              </div>
              <strong>${escapeHtml(displayName)}</strong>
              <small>${escapeHtml(slot.label)}</small>
            </div>`;
        }

        return `
          <div class="aoc-sig-box ${sig ? 'signed' : ''}">
            <div class="aoc-sig-img-wrap">
              ${
                sig?.signatureDataUrl
                  ? `<img src="${sig.signatureDataUrl}" alt="${escapeHtml(displayName)} specimen signature" />`
                  : `<span class="aoc-sig-placeholder">Awaiting Committee E-Signature</span>`
              }
            </div>
            <div>
              <span class="aoc-sig-name">${escapeHtml(displayName)}</span>
              <span class="aoc-sig-role">${escapeHtml(slot.label)}</span>
              ${
                sig?.signedAt
                  ? `<span class="aoc-sig-date">Signed: ${escapeHtml(sig.signedAt)}</span>`
                  : ''
              }
            </div>
          </div>`;
      })
      .join('');
  }

  function renderApprovalsView() {
    populateApprovalReqSelector(true);
    const list = getSubmittedAocList();
    const hasSubmitted = list.length > 0;

    approvalEmptyState?.classList.toggle('hidden', hasSubmitted);
    approvalActiveContent?.classList.toggle('hidden', !hasSubmitted);

    if (!hasSubmitted) {
      if (approvalStatusPill) {
        approvalStatusPill.textContent = 'No Pending AOCs';
        approvalStatusPill.className = 'aoc-status-pill';
      }
      return;
    }

    const reqNo = approvalReqSelect?.value || list[0].reqNo;
    const aoc = list.find((a) => a.reqNo === reqNo) || list[0];
    const req = getReqByNo(aoc.reqNo);
    const summary = computeAocWinningSummary(req, aoc);
    const sigCount = (aoc.signatures || []).length;
    const totalSig = Number(aoc.requiredSignatures || 4);

    if (approvalStatusPill) {
      approvalStatusPill.textContent = aoc.status || 'For Committee Approval';
      approvalStatusPill.className = `aoc-status-pill ${getStatusPillClass(aoc.status)}`.trim();
    }

    if (approvalReqSummary) {
      approvalReqSummary.innerHTML = `
        <div>
          <strong>${escapeHtml(aoc.reqNo)}</strong> &bull; ${escapeHtml(aoc.department)}
          <div style="font-size:0.78rem;color:var(--text-muted);">Requested by ${escapeHtml(
            aoc.requestor
          )} &mdash; ${escapeHtml(aoc.purpose)}</div>
        </div>
        <button type="button" class="ghost-3d-btn" onclick="openFmPur05Modal('${escapeHtml(
          aoc.reqNo
        )}')">View FM-PUR-05</button>
      `;
    }

    if (approvalWinningTotal) {
      approvalWinningTotal.textContent = `Awarded Total: ${formatPeso(summary.winningTotal)}`;
    }
    if (signCountText) {
      signCountText.textContent = `${sigCount} of ${totalSig} Committee Signatures Completed`;
    }

    renderReadOnlyComparisonMatrix(approvalMatrixHead, approvalMatrixBody, req, aoc);
    renderCommitteeSignatoriesGrid(committeeSignatoryGrid, aoc, false);
    populateCommitteeSignerSelect(aoc);

    const remainingSlots = (Store.BAC_COMMITTEE_SLOTS || []).filter(
      (slot) => !(aoc.signatures || []).some((s) => s.roleKey === slot.key)
    );
    if (committeeApproveBtn) {
      committeeApproveBtn.disabled = remainingSlots.length === 0;
    }
  }

  committeeApproveBtn?.addEventListener('click', () => {
    const reqNo = approvalReqSelect?.value;
    if (!reqNo) return;

    const slotIdx = committeeRoleSelect ? Number(committeeRoleSelect.value) : null;
    const slotDef = (Store.BAC_COMMITTEE_SLOTS || [])[slotIdx];
    const prof = slotDef ? Store.getProfile(slotDef.key) : null;

    const updated = Store.signAocCommittee({
      reqNo,
      slotIndex: Number.isFinite(slotIdx) ? slotIdx : null,
      signerName: prof?.fullName || slotDef?.defaultName,
      signerRole: slotDef?.key || 'BAC Member',
      signatureDataUrl: prof?.specimenSignature || null,
    });

    if (!updated) return;
    if (isFinalizedAoc(updated)) {
      showBanner(
        `All BAC Committee members and BAC Chairperson have signed ${reqNo}. Marked as Finalized / Ready for Procurement (PO).`
      );
      switchView('approved');
      openApprovedAocPrint(reqNo);
    } else {
      renderApprovalsView();
      updateMenuCounts();
      showBanner(
        `Committee specimen e-signature recorded (${updated.signatures.length}/${updated.requiredSignatures}) on ${reqNo}.`
      );
    }
  });

  returnRecanvassBtn?.addEventListener('click', () => {
    const reqNo = approvalReqSelect?.value;
    if (!reqNo) return;
    const remarks = recanvassRemarksInput?.value.trim() || '';
    if (!remarks) {
      showBanner('Please enter remarks explaining why the AOC is being returned for recanvass.', true);
      recanvassRemarksInput?.focus();
      return;
    }

    const slotIdx = committeeRoleSelect ? Number(committeeRoleSelect.value) : 0;
    const slotDef = (Store.BAC_COMMITTEE_SLOTS || [])[slotIdx] || { key: 'BAC Committee', defaultName: 'BAC Member' };
    const prof = Store.getProfile(slotDef.key);

    Store.returnAocForRecanvass({
      reqNo,
      signerName: prof?.fullName || slotDef.defaultName,
      roleKey: slotDef.key,
      remarks,
    });

    if (recanvassRemarksInput) recanvassRemarksInput.value = '';
    showBanner(`${reqNo} returned for recanvass with committee remarks.`);
    switchView('builder', { reqNo });
  });

  /* --------------------------------------------------------------------------
   * VIEW 4: Approved AOC / Ready for PO (Archive & Print)
   * ----------------------------------------------------------------------- */
  function renderApprovedView() {
    if (!approvedAocBody) return;
    const q = (approvedSearchInput?.value || '').trim().toLowerCase();

    const rows = getApprovedAocList().filter((aoc) => {
      if (!q) return true;
      const winNames = (aoc.quotations || [])
        .filter((x) => x.isWinner)
        .map((x) => x.supplier || '')
        .join(' ')
        .toLowerCase();
      return (
        (aoc.reqNo || '').toLowerCase().includes(q) ||
        (aoc.department || '').toLowerCase().includes(q) ||
        (aoc.purpose || '').toLowerCase().includes(q) ||
        winNames.includes(q)
      );
    });

    if (!rows.length) {
      approvedAocBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No finalized AOCs match your search.</td></tr>`;
      return;
    }

    approvedAocBody.innerHTML = rows
      .map((aoc) => {
        const req = getReqByNo(aoc.reqNo);
        const summary = computeAocWinningSummary(req, aoc);
        const uniqueWinners = Array.from(new Set(summary.winners.map((w) => w.supplier)));
        return `
          <tr>
            <td><strong>${escapeHtml(aoc.reqNo)}</strong></td>
            <td>
              <strong>${escapeHtml(aoc.department)}</strong>
              <div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(aoc.purpose)}</div>
            </td>
            <td>${escapeHtml(uniqueWinners.join(', ') || 'Awarded Supplier')}</td>
            <td><strong>${formatPeso(summary.winningTotal)}</strong></td>
            <td><span class="aoc-status-pill finalized">${escapeHtml(aoc.status)}</span></td>
            <td>
              <button type="button" class="primary-3d-btn" onclick="openApprovedAocPrint('${escapeHtml(
                aoc.reqNo
              )}')">Inspect / Print AOC</button>
            </td>
          </tr>`;
      })
      .join('');

    if (activePrintReqNo && !aocPrintSubView?.classList.contains('hidden')) {
      renderOfficialPrintDoc(activePrintReqNo);
    }
  }

  function renderOfficialPrintDoc(reqNo) {
    const aoc = Store.getAocs().find((a) => a.reqNo === reqNo);
    const req = getReqByNo(reqNo);
    if (!aoc || !req) return;

    const summary = computeAocWinningSummary(req, aoc);
    const winnerSuppliers = Array.from(new Set(summary.winners.map((w) => w.supplier)));

    document.getElementById('printAocHeading').textContent = `Official AOC — ${aoc.reqNo}`;
    document.getElementById('printDocControlNo').textContent = aoc.reqNo;
    document.getElementById('printDocDate').textContent = `Updated: ${aoc.updatedAt || Store.formatDateOnly()}`;
    document.getElementById('printDocDept').textContent = aoc.department || '—';
    document.getElementById('printDocRequestor').textContent = aoc.requestor || '—';
    document.getElementById('printDocStatus').textContent = aoc.status || 'Finalized / Ready for Procurement (PO)';
    document.getElementById('printDocPurpose').textContent = aoc.purpose || '—';
    document.getElementById('printWinnerSummary').textContent = winnerSuppliers.join(', ') || '—';
    document.getElementById('printAwardGrandTotal').textContent = formatPeso(summary.winningTotal);

    renderReadOnlyComparisonMatrix(
      document.getElementById('printMatrixHead'),
      document.getElementById('printMatrixBody'),
      req,
      aoc
    );
    renderCommitteeSignatoriesGrid(document.getElementById('printSignatoriesGrid'), aoc, true);
  }

  window.openApprovedAocPrint = function (reqNo) {
    activePrintReqNo = reqNo;
    approvedArchiveSubView?.classList.add('hidden');
    aocPrintSubView?.classList.remove('hidden');
    renderOfficialPrintDoc(reqNo);
  };

  closeAocPrintBtn?.addEventListener('click', () => {
    activePrintReqNo = null;
    aocPrintSubView?.classList.add('hidden');
    approvedArchiveSubView?.classList.remove('hidden');
  });

  printAocBtn?.addEventListener('click', () => {
    window.print();
  });

  /* --------------------------------------------------------------------------
   * Event Listeners & Live Cross-Tab Sync
   * ----------------------------------------------------------------------- */
  function renderAllViews() {
    updateMenuCounts();
    if (activeView === 'pending') renderPendingView();
    if (activeView === 'builder') renderBuilderView();
    if (activeView === 'approvals') renderApprovalsView();
    if (activeView === 'approved') renderApprovedView();
  }

  document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearBanner();
      switchView(btn.dataset.view);
    });
  });

  pendingCanvassSearch?.addEventListener('input', renderPendingView);
  approvedSearchInput?.addEventListener('input', renderApprovedView);

  reqSelect?.addEventListener('change', () => {
    clearBanner();
    renderBuilderView();
  });

  approvalReqSelect?.addEventListener('change', () => {
    clearBanner();
    renderApprovalsView();
  });

  closeBacFmModalBtn?.addEventListener('click', closeBacFmModal);
  bacFmModal?.addEventListener('click', (e) => {
    if (e.target === bacFmModal) closeBacFmModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bacFmModal && !bacFmModal.classList.contains('hidden')) {
      closeBacFmModal();
    }
  });

  function applyNotificationRoute(route) {
    if (!route || !route.view) return;
    clearBanner();
    const ref = (route.ref || '').trim();
    if (route.view === 'approved' && ref) {
      const approvedHit = getApprovedAocList().find((a) => a.reqNo === ref);
      switchView('approved');
      if (approvedHit) openApprovedAocPrint(ref);
      return;
    }
    switchView(route.view, ref ? { reqNo: ref } : {});
  }

  window.addEventListener('leyeco:navigate', (e) => applyNotificationRoute(e.detail));

  Store.subscribeToStorage(() => {
    renderAllViews();
  });

  switchView('pending');
  const pendingNav = window.LeyecoUserPopover?.consumePendingNavigation?.();
  if (pendingNav) applyNotificationRoute(pendingNav);
})();
