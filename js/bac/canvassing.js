(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  if (!Store) {
    console.error('LeyecoRequisitionStore not loaded.');
    return;
  }

  const reqSelect = document.getElementById('reqSelect');
  const targetItemSelect = document.getElementById('targetItemSelect');
  const quotationForm = document.getElementById('quotationForm');
  const matrixBody = document.getElementById('matrixBody');
  const bacBanner = document.getElementById('bacBanner');
  const aocStatusPill = document.getElementById('aocStatusPill');
  const approvalStatusPill = document.getElementById('approvalStatusPill');
  const signCountText = document.getElementById('signCountText');
  const submitCommitteeBtn = document.getElementById('submitCommitteeBtn');
  const committeeApproveBtn = document.getElementById('committeeApproveBtn');
  const canvassReqMeta = document.getElementById('canvassReqMeta');
  const canvassQuotesList = document.getElementById('canvassQuotesList');
  const matrixWinnerSummary = document.getElementById('matrixWinnerSummary');
  const approvalReqSummary = document.getElementById('approvalReqSummary');
  const winningSuppliersGrid = document.getElementById('winningSuppliersGrid');
  const committeeSignaturesList = document.getElementById('committeeSignaturesList');

  const bacMenuSection = document.getElementById('bacMenuSection');
  const bacCanvassFormSection = document.getElementById('bacCanvassFormSection');
  const bacMatrixSection = document.getElementById('bacMatrixSection');
  const bacApprovalsSection = document.getElementById('bacApprovalsSection');
  const bacHeaderEyebrow = document.getElementById('bacHeaderEyebrow');
  const bacViewTitle = document.getElementById('bacViewTitle');
  const bacHeaderSub = document.getElementById('bacHeaderSub');
  const openMenuBtn = document.getElementById('openMenuBtn');
  const goToMatrixBtn = document.getElementById('goToMatrixBtn');
  const goToApprovalsBtn = document.getElementById('goToApprovalsBtn');

  let activeSection = 'canvass';
  let lastNonMenuSection = 'canvass';

  const VIEW_META = {
    menu: {
      eyebrow: 'Phase 4 • Bids & Awards Committee',
      title: 'BAC Canvassing & AOC Menu',
      sub: 'Select one workspace panel below to encode quotes, compare AOC, or sign committee approvals.',
    },
    canvass: {
      eyebrow: 'Phase 4 • Supplier Canvassing',
      title: 'Canvassing — Add Supplier Quotations',
      sub: 'Gather supplier quotations for GM-approved requisitions and feed the Abstract of Canvass.',
    },
    matrix: {
      eyebrow: 'Phase 4 • Abstract of Canvass',
      title: 'AOC Matrix & Winner Selection',
      sub: 'Compare bids side-by-side, choose winning suppliers per item, and submit to the BAC Committee.',
    },
    approvals: {
      eyebrow: 'Phase 4 • BAC Committee Sign-Off',
      title: 'AOC Approvals',
      sub: 'Review highlighted winning suppliers and sign committee approvals before Purchase Order issuance.',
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

  function getBacReadyRequisitions() {
    const reqs = Store.getRequisitions();
    const readyReqs = reqs.filter(
      (r) =>
        r.status === 'Approved' ||
        r.status === 'Completed' ||
        r.current_stage === 'BAC Canvassing' ||
        r.current_stage === 'Procurement PO' ||
        r.current_stage === 'Warehouse Receiving'
    );

    const aocs = Store.getAocs();
    const byReqNo = new Map();
    readyReqs.forEach((r) => {
      byReqNo.set(r.rf_control_no, r);
    });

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
          department: a.department,
          requestor: a.requestor,
          purpose: a.purpose,
          items: itemsFromQuotes,
        });
      }
    });

    return Array.from(byReqNo.values());
  }

  function populateReqSelector(preserveValue = true) {
    const prev = preserveValue ? reqSelect?.value : '';
    const list = getBacReadyRequisitions();
    if (!reqSelect) return list;

    reqSelect.innerHTML = list
      .map(
        (r) =>
          `<option value="${escapeHtml(r.rf_control_no)}">${escapeHtml(r.rf_control_no)} (${escapeHtml(
            r.department
          )})</option>`
      )
      .join('');

    if (prev && list.some((r) => r.rf_control_no === prev)) {
      reqSelect.value = prev;
    }
    return list;
  }

  function getSelectedRequisition() {
    const reqNo = reqSelect?.value;
    const list = getBacReadyRequisitions();
    return list.find((r) => r.rf_control_no === reqNo) || list[0] || null;
  }

  function populateItemOptions() {
    const req = getSelectedRequisition();
    if (!targetItemSelect) return;

    if (!req || !(req.items || []).length) {
      targetItemSelect.innerHTML = `<option value="">No items found</option>`;
      return;
    }

    targetItemSelect.innerHTML = req.items
      .map(
        (it, idx) =>
          `<option value="${idx}">${escapeHtml(it.description || it.desc)} (${it.qty} ${escapeHtml(
            it.unit
          )})</option>`
      )
      .join('');
  }

  function updateBadges() {
    const readyList = getBacReadyRequisitions();
    const aocs = Store.getAocs();
    const activeReq = getSelectedRequisition();
    const activeAoc = activeReq ? Store.ensureAocForReq(activeReq.rf_control_no) : null;
    const pendingCommittee = aocs.filter((a) => (a.signatures || []).length < (a.requiredSignatures || 4)).length;

    const canvassBadge = document.getElementById('menuCanvassBadge');
    const matrixBadge = document.getElementById('menuMatrixBadge');
    const committeeBadge = document.getElementById('committeeBadge');

    if (canvassBadge) canvassBadge.textContent = String(readyList.length);
    if (matrixBadge) matrixBadge.textContent = String(activeAoc ? activeAoc.quotations.length : 0);
    if (committeeBadge) committeeBadge.textContent = String(pendingCommittee);
  }

  function renderCanvassQuotes(req, aoc) {
    if (canvassReqMeta) {
      canvassReqMeta.textContent = req
        ? `${req.rf_control_no} • ${req.department} — ${req.purpose}`
        : 'Select an approved requisition above';
    }

    if (!canvassQuotesList) return;
    const rows = aoc?.quotations || [];
    if (!rows.length) {
      canvassQuotesList.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;">No supplier quotations encoded yet for this requisition. Use the form above to add bids.</div>`;
      return;
    }

    canvassQuotesList.innerHTML = rows
      .map((q) => {
        const total = Number(q.qty) * Number(q.unitPrice);
        return `
          <div class="quote-mini-card ${q.isWinner ? 'winner-award-card' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
              <strong>${escapeHtml(q.supplier)}</strong>
              ${q.isWinner ? '<span class="winner-badge">Current Winner</span>' : ''}
            </div>
            <div style="font-size:0.8rem;">${escapeHtml(q.itemDesc)} (${q.qty} ${escapeHtml(q.unit)})</div>
            <div style="font-size:0.76rem;color:var(--text-muted);">Brand: ${escapeHtml(q.brand)} • ${escapeHtml(
          q.terms
        )}</div>
            <strong style="margin-top:0.2rem;">${formatPeso(q.unitPrice)} / unit • Total ${formatPeso(total)}</strong>
          </div>`;
      })
      .join('');
  }

  function renderMatrixAndApprovals() {
    updateBadges();
    const req = getSelectedRequisition();
    if (!req) return;
    const aoc = Store.ensureAocForReq(req.rf_control_no);
    renderCanvassQuotes(req, aoc);

    const rows = aoc.quotations || [];
    const sigCount = (aoc.signatures || []).length;
    const totalSig = Number(aoc.requiredSignatures || 4);
    const isFinal = aoc.status === 'AOC Finalized (Ready for PO)';

    if (aocStatusPill) {
      aocStatusPill.textContent = aoc.status || 'Drafting AOC';
      aocStatusPill.classList.toggle('finalized', isFinal);
    }
    if (approvalStatusPill) {
      approvalStatusPill.textContent = aoc.status || 'For Committee Approval';
      approvalStatusPill.classList.toggle('finalized', isFinal);
    }
    if (signCountText) {
      signCountText.textContent = `${sigCount} of ${totalSig} Committee Signatures Completed`;
    }

    if (matrixBody) {
      if (!rows.length) {
        matrixBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No supplier quotations encoded yet for ${escapeHtml(
          req.rf_control_no
        )}.</td></tr>`;
      } else {
        matrixBody.innerHTML = rows
          .map((q) => {
            const totalBid = Number(q.qty) * Number(q.unitPrice);
            return `
              <tr class="${q.isWinner ? 'winner-row' : ''}">
                <td>
                  <strong>${escapeHtml(q.itemDesc)}</strong>
                  <div style="font-size:0.76rem;color:var(--text-muted);">${q.qty} ${escapeHtml(q.unit)}</div>
                </td>
                <td>
                  <strong>${escapeHtml(q.supplier)}</strong>
                  <div style="font-size:0.76rem;color:var(--text-muted);">Brand: ${escapeHtml(
                    q.brand
                  )} • ${escapeHtml(q.terms)}</div>
                </td>
                <td>${formatPeso(q.unitPrice)}</td>
                <td><strong>${formatPeso(totalBid)}</strong></td>
                <td>
                  <label style="display:inline-flex;align-items:center;gap:0.4rem;cursor:pointer;">
                    <input
                      type="radio"
                      name="winner-${escapeHtml(aoc.reqNo)}-${q.itemIndex}"
                      ${q.isWinner ? 'checked' : ''}
                      onchange="selectBacWinner('${escapeHtml(aoc.reqNo)}', ${q.id}, ${q.itemIndex})"
                    />
                    ${q.isWinner ? '<span class="winner-badge">Winning Supplier</span>' : '<span>Select</span>'}
                  </label>
                </td>
              </tr>`;
          })
          .join('');
      }
    }

    const winners = rows.filter((q) => q.isWinner);
    const totalAwardValue = winners.reduce((sum, w) => sum + Number(w.qty) * Number(w.unitPrice), 0);
    if (matrixWinnerSummary) {
      matrixWinnerSummary.textContent = winners.length
        ? `${winners.length} winning supplier line(s) selected — Combined Award Total: ${formatPeso(totalAwardValue)}`
        : 'Select a winning supplier for each quoted item before submitting.';
    }

    if (approvalReqSummary) {
      approvalReqSummary.innerHTML = `
        <div>
          <strong>${escapeHtml(req.rf_control_no)}</strong> &bull; ${escapeHtml(req.department)}
          <div style="color:var(--text-muted);font-size:0.78rem;">${escapeHtml(req.purpose)}</div>
        </div>
        <div><strong>Total Awarded Value: ${formatPeso(totalAwardValue)}</strong></div>
      `;
    }

    if (winningSuppliersGrid) {
      if (!winners.length) {
        winningSuppliersGrid.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;">No winning suppliers selected yet. Select winning bids in the AOC Matrix first.</div>`;
      } else {
        winningSuppliersGrid.innerHTML = winners
          .map(
            (w) => `
              <div class="winner-award-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                  <span class="winner-badge">AWARDED WINNER</span>
                  <strong style="font-size:0.86rem;">${formatPeso(Number(w.qty) * Number(w.unitPrice))}</strong>
                </div>
                <strong style="margin-top:0.2rem;">${escapeHtml(w.supplier)}</strong>
                <div style="font-size:0.8rem;">${escapeHtml(w.itemDesc)} (${w.qty} ${escapeHtml(w.unit)} @ ${formatPeso(
              w.unitPrice
            )})</div>
                <div style="font-size:0.75rem;color:var(--text-muted);">Brand: ${escapeHtml(w.brand)} • ${escapeHtml(
              w.terms
            )}</div>
              </div>`
          )
          .join('');
      }
    }

    if (committeeSignaturesList) {
      const slotTitles = ['BAC Secretary', 'BAC Member 1', 'BAC Member 2', 'BAC Chairperson'];
      const sigs = aoc.signatures || [];
      committeeSignaturesList.innerHTML = slotTitles
        .map((slot, idx) => {
          const signed = sigs[idx];
          return `
            <div class="sig-slot-card ${signed ? 'signed' : ''}">
              <span style="font-size:0.72rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;">${escapeHtml(
                slot
              )}</span>
              <strong>${signed ? escapeHtml(signed.signerName) : 'Awaiting Signature'}</strong>
              <small style="font-size:0.74rem;color:var(--text-muted);">${
                signed ? `Signed: ${escapeHtml(signed.signedAt)}` : 'Pending committee sign-off'
              }</small>
            </div>`;
        })
        .join('');
    }

    if (committeeApproveBtn) {
      committeeApproveBtn.disabled = isFinal || !winners.length;
      committeeApproveBtn.textContent = isFinal
        ? 'AOC Finalized (Sent to PO Hub)'
        : `Approve & Sign AOC (${sigCount}/${totalSig})`;
    }
  }

  window.selectBacWinner = function (reqNo, quoteId, itemIndex) {
    Store.selectAocWinner({ reqNo, quoteId, itemIndex });
    renderMatrixAndApprovals();
    showBanner(`Updated winning supplier selection on AOC for ${reqNo}.`);
  };

  function switchBacSection(section) {
    activeSection = section || 'canvass';
    if (activeSection !== 'menu') {
      lastNonMenuSection = activeSection;
    }

    const meta = VIEW_META[activeSection] || VIEW_META.canvass;
    if (bacHeaderEyebrow) bacHeaderEyebrow.textContent = meta.eyebrow;
    if (bacViewTitle) bacViewTitle.textContent = meta.title;
    if (bacHeaderSub) bacHeaderSub.textContent = meta.sub;

    const isMenu = activeSection === 'menu';
    bacMenuSection?.classList.toggle('hidden', !isMenu);
    bacCanvassFormSection?.classList.toggle('hidden', activeSection !== 'canvass');
    bacMatrixSection?.classList.toggle('hidden', activeSection !== 'matrix');
    bacApprovalsSection?.classList.toggle('hidden', activeSection !== 'approvals');

    if (openMenuBtn) {
      openMenuBtn.classList.remove('hidden');
      openMenuBtn.classList.toggle('active', isMenu);
      openMenuBtn.setAttribute('aria-expanded', isMenu ? 'true' : 'false');
    }

    const highlightTarget = isMenu ? lastNonMenuSection : activeSection;
    document.querySelectorAll('.menu-option-card[data-section]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === highlightTarget);
    });

    renderMatrixAndApprovals();
  }

  quotationForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const req = getSelectedRequisition();
    if (!req) {
      showBanner('No approved requisition selected.', true);
      return;
    }
    const itemIndex = Number(targetItemSelect?.value || 0);
    const itemObj = (req.items || [])[itemIndex];
    const supplier = document.getElementById('supplierName').value.trim();
    const brand = document.getElementById('itemBrand').value.trim();
    const unitPrice = parseFloat(document.getElementById('quotedPrice').value || 0);
    const terms = document.getElementById('deliveryTerms').value.trim();

    if (!supplier || !brand || !terms || unitPrice <= 0) {
      showBanner('Please fill in all quotation details cleanly.', true);
      return;
    }

    Store.addAocQuotation({
      reqNo: req.rf_control_no,
      itemIndex,
      itemDesc: itemObj ? itemObj.description || itemObj.desc : 'Item',
      qty: itemObj ? itemObj.qty : 1,
      unit: itemObj ? itemObj.unit : 'unit',
      supplier,
      brand,
      unitPrice,
      terms,
    });

    quotationForm.reset();
    populateItemOptions();
    renderMatrixAndApprovals();
    showBanner(`Added quotation from ${supplier} for ${req.rf_control_no}.`);
  });

  submitCommitteeBtn?.addEventListener('click', () => {
    const req = getSelectedRequisition();
    if (!req) return;
    const aoc = Store.ensureAocForReq(req.rf_control_no);
    if (!(aoc.quotations || []).some((q) => q.isWinner)) {
      showBanner('Please select at least one winning supplier before submitting AOC.', true);
      return;
    }
    Store.submitAocForApproval(req.rf_control_no);
    renderMatrixAndApprovals();
    showBanner(`AOC for ${req.rf_control_no} submitted to BAC Committee for approval.`);
  });

  committeeApproveBtn?.addEventListener('click', () => {
    const req = getSelectedRequisition();
    if (!req) return;
    let currentUserName = document.body.dataset.userName || 'Clarissa Lim';
    try {
      const u = JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
      if (u?.full_name) currentUserName = u.full_name;
    } catch (e) {
      // ignore
    }

    const updated = Store.signAocCommittee({
      reqNo: req.rf_control_no,
      signerName: currentUserName,
      signerRole: document.body.dataset.userRole || 'BAC Secretary',
    });

    renderMatrixAndApprovals();
    if (updated?.status === 'AOC Finalized (Ready for PO)') {
      showBanner(
        `All committee signatures complete! ${req.rf_control_no} winning supplier awards are now queued in Procurement PO Hub.`
      );
    } else if (updated) {
      showBanner(
        `Recorded committee signature (${updated.signatures.length}/${updated.requiredSignatures}) for ${req.rf_control_no}.`
      );
    }
  });

  openMenuBtn?.addEventListener('click', () => {
    if (activeSection === 'menu') {
      switchBacSection(lastNonMenuSection || 'canvass');
    } else {
      switchBacSection('menu');
    }
  });

  document.querySelectorAll('.menu-option-card[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchBacSection(btn.dataset.section));
  });

  goToMatrixBtn?.addEventListener('click', () => switchBacSection('matrix'));
  goToApprovalsBtn?.addEventListener('click', () => switchBacSection('approvals'));

  reqSelect?.addEventListener('change', () => {
    populateItemOptions();
    renderMatrixAndApprovals();
  });

  Store.subscribeToStorage(() => {
    populateReqSelector(true);
    populateItemOptions();
    renderMatrixAndApprovals();
  });

  populateReqSelector(false);
  populateItemOptions();
  switchBacSection('canvass');
})();
