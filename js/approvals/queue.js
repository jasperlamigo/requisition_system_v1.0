(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  const renderForm = window.renderFmPur05Form;

  if (!Store) {
    console.error('LeyecoRequisitionStore is not loaded.');
    return;
  }

  const INTERNAL_STAGES = [
    'Department Head',
    'Warehouse Section Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
  ];

  let selectedReqId = null;
  let selectedControlNo = null;
  let draftWhItems = [];
  let queueSigPad = null;

  const approvalsTableBody = document.getElementById('approvalsTableBody');
  const queueSearch = document.getElementById('queueSearch');
  const stageFilter = document.getElementById('stageFilter');
  const queueBanner = document.getElementById('queueBanner');
  const queueTableSection = document.getElementById('queueTableSection');
  const reviewCard = document.getElementById('reviewCard');
  const queueFmContainer = document.getElementById('queueFmContainer');
  const queueWhBox = document.getElementById('queueWhBox');
  const queueWhBody = document.getElementById('queueWhBody');
  const queueRemarksHistory = document.getElementById('queueRemarksHistory');
  const queueLiveSigBox = document.getElementById('queueLiveSigBox');
  const queueLiveSigTitle = document.getElementById('queueLiveSigTitle');
  const queueSigCanvas = document.getElementById('queueSigCanvas');
  const clearQueueSigBtn = document.getElementById('clearQueueSigBtn');
  const decisionComment = document.getElementById('decisionComment');
  const approveBtn = document.getElementById('approveBtn');
  const disapproveBtn = document.getElementById('disapproveBtn');
  const closeReviewBtn = document.getElementById('closeReviewBtn');
  const printQueueFmBtn = document.getElementById('printQueueFmBtn');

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
    if (!queueBanner) return;
    queueBanner.textContent = msg;
    queueBanner.classList.remove('hidden', 'error');
    if (isError) queueBanner.classList.add('error');
  }

  function clearBanner() {
    queueBanner?.classList.add('hidden');
  }

  function getActiveInternalQueue() {
    return Store.getRequisitions().filter(
      (r) => r.status === 'Pending Approval' && INTERNAL_STAGES.includes(r.current_stage)
    );
  }

  function updateStats(queueList) {
    const pendingCountEl = document.getElementById('pendingQueueCount');
    if (pendingCountEl) pendingCountEl.textContent = String(queueList.length);
  }

  function renderQueue() {
    const queueItems = getActiveInternalQueue();
    updateStats(queueItems);

    if (!approvalsTableBody) return;
    const q = (queueSearch?.value || '').trim().toLowerCase();
    const stageVal = stageFilter?.value || '';

    const filtered = queueItems.filter((req) => {
      const matchesStage = !stageVal || req.current_stage === stageVal;
      const matchesQuery =
        !q ||
        (req.rf_control_no || '').toLowerCase().includes(q) ||
        (req.requestor || '').toLowerCase().includes(q) ||
        (req.department || '').toLowerCase().includes(q) ||
        (req.purpose || '').toLowerCase().includes(q);
      return matchesStage && matchesQuery;
    });

    if (!filtered.length) {
      approvalsTableBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No pending requisitions match this approval stage filter.</td></tr>`;
      return;
    }

    approvalsTableBody.innerHTML = filtered
      .map((req) => {
        const total = Store.computeRequisitionTotal(req);
        const itemsCount = (req.items || []).length;
        return `
          <tr>
            <td>
              <strong>${escapeHtml(req.rf_control_no)}</strong>
              <div><small style="color:var(--text-muted);">${escapeHtml(req.date || '')}</small></div>
            </td>
            <td>
              <div><strong>${escapeHtml(req.requestor)}</strong></div>
              <small style="color:var(--text-muted);">${escapeHtml(req.department)}</small>
            </td>
            <td>
              <div>${escapeHtml(req.purpose)}</div>
              <small style="color:var(--text-muted);">${itemsCount} line item(s)</small>
            </td>
            <td><span class="stage-badge">${escapeHtml(req.current_stage)}</span></td>
            <td><strong>${formatPeso(total)}</strong></td>
            <td>
              <button type="button" class="btn-inspect" data-queue-inspect-id="${req.id}">Inspect FM-PUR-05</button>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderQueueWarehouseEditor(req) {
    const isWhStage = req.current_stage === 'Warehouse Section Head';
    queueWhBox?.classList.toggle('hidden', !isWhStage);
    if (!isWhStage || !queueWhBody) {
      draftWhItems = [];
      return;
    }

    draftWhItems = (req.items || []).map((it) => ({
      warehouse_inventory: it.warehouse_inventory || `0 ${it.unit || 'pc'}`,
      balance_for_purchase: it.balance_for_purchase || `${it.qty} ${it.unit || 'pc'}`,
      remarks: it.remarks || '',
    }));

    queueWhBody.innerHTML = (req.items || [])
      .map(
        (it, idx) => `
          <tr>
            <td>${escapeHtml(it.description)}</td>
            <td><strong>${escapeHtml(it.qty)} ${escapeHtml(it.unit)}</strong></td>
            <td><input type="text" class="q-wh-inp" data-idx="${idx}" data-field="warehouse_inventory" value="${escapeHtml(draftWhItems[idx].warehouse_inventory)}" /></td>
            <td><input type="text" class="q-wh-inp" data-idx="${idx}" data-field="balance_for_purchase" value="${escapeHtml(draftWhItems[idx].balance_for_purchase)}" /></td>
            <td><input type="text" class="q-wh-inp" data-idx="${idx}" data-field="remarks" value="${escapeHtml(draftWhItems[idx].remarks)}" /></td>
          </tr>`
      )
      .join('');
  }

  queueWhBody?.addEventListener('input', (e) => {
    const inp = e.target.closest('.q-wh-inp');
    if (!inp) return;
    const idx = Number(inp.dataset.idx);
    const field = inp.dataset.field;
    if (draftWhItems[idx] && field) {
      draftWhItems[idx][field] = inp.value;
    }
  });

  function inspectRequisition(id) {
    let req = Store.getRequisitionById(id);
    if (!req && selectedControlNo) {
      req = Store.getRequisitions().find((r) => r.rf_control_no === selectedControlNo) || null;
    }
    if (!req) return;

    selectedReqId = req.id;
    selectedControlNo = req.rf_control_no;
    if (decisionComment) decisionComment.value = '';

    const stageLabelEl = document.getElementById('reviewStageLabel');
    const titleEl = document.getElementById('reviewTitle');
    if (stageLabelEl) stageLabelEl.textContent = `${req.current_stage.toUpperCase()} REVIEW`;
    if (titleEl) titleEl.textContent = `${req.rf_control_no} — ${req.purpose}`;

    if (renderForm && queueFmContainer) {
      renderForm(queueFmContainer, req);
    }

    renderQueueWarehouseEditor(req);

    const history = req.approval_history || [];
    if (queueRemarksHistory) {
      if (history.length) {
        queueRemarksHistory.classList.remove('hidden');
        queueRemarksHistory.innerHTML = `
          <strong>Live Signatory &amp; Remarks Audit Trail</strong>
          ${history
            .map(
              (h) => `
                <div class="fm-remark-line">
                  <span><strong>${escapeHtml(h.approverName)}</strong> (${escapeHtml(h.role)}) — ${escapeHtml(h.action)}</span>
                  <small style="color:var(--text-muted);">${escapeHtml(h.timestamp)}</small>
                  ${h.remarks ? `<div style="width:100%;color:var(--text-muted);">Remarks: ${escapeHtml(h.remarks)}</div>` : ''}
                </div>`
            )
            .join('')}
        `;
      } else {
        queueRemarksHistory.classList.add('hidden');
      }
    }

    const stageProfile = Store.getProfile(req.current_stage);
    const hasSpecimen = Boolean(stageProfile?.specimenSignature) && !stageProfile?.simulateFirstLogin;
    queueLiveSigBox?.classList.toggle('hidden', hasSpecimen);

    if (!hasSpecimen) {
      if (queueLiveSigTitle) {
        queueLiveSigTitle.textContent = `Draw ${req.current_stage} E-Signature (${stageProfile?.fullName || req.current_stage})`;
      }
      requestAnimationFrame(() => {
        if (!queueSigPad && queueSigCanvas) {
          queueSigPad = Store.createSignaturePad(queueSigCanvas);
        } else {
          queueSigPad?.clear();
          queueSigPad?.resize();
        }
      });
    }

    if (approveBtn) {
      approveBtn.textContent =
        req.current_stage === 'General Manager'
          ? 'Final Approve & Sign FM-PUR-05'
          : `Approve & Sign (${req.current_stage})`;
    }

    queueTableSection?.classList.add('hidden');
    reviewCard?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-queue-inspect-id]');
    if (!btn) return;
    clearBanner();
    inspectRequisition(Number(btn.dataset.queueInspectId));
  });

  clearQueueSigBtn?.addEventListener('click', () => {
    queueSigPad?.clear();
  });

  printQueueFmBtn?.addEventListener('click', () => {
    window.print();
  });

  function closeReview() {
    reviewCard?.classList.add('hidden');
    queueTableSection?.classList.remove('hidden');
    selectedReqId = null;
    selectedControlNo = null;
  }

  closeReviewBtn?.addEventListener('click', closeReview);

  approveBtn?.addEventListener('click', () => {
    if (!selectedReqId) return;
    const req = Store.getRequisitionById(selectedReqId);
    if (!req) return;

    const roleKey = req.current_stage;
    const profile = Store.getProfile(roleKey);
    let sigDataUrl = !profile?.simulateFirstLogin ? profile?.specimenSignature : null;

    if (!sigDataUrl) {
      if (!queueSigPad || queueSigPad.isEmpty()) {
        showBanner(`Please draw an e-signature for ${roleKey} before approving.`, true);
        queueSigCanvas?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      sigDataUrl = queueSigPad.toDataURL();
      Store.registerInitialSignature(roleKey, sigDataUrl);
    }

    const updated = Store.approveAndSignRequisition({
      reqId: req.id,
      roleKey,
      signatureDataUrl: sigDataUrl,
      remarks: decisionComment?.value.trim() || '',
      updatedItems: roleKey === 'Warehouse Section Head' ? draftWhItems : undefined,
    });

    closeReview();
    renderQueue();
    if (updated) {
      showBanner(
        `${updated.rf_control_no} signed by ${roleKey} on FM-PUR-05 and routed to ${updated.current_stage}.`
      );
    }
  });

  disapproveBtn?.addEventListener('click', () => {
    if (!selectedReqId) return;
    const comment = (decisionComment?.value || '').trim();
    if (!comment) {
      showBanner('Please enter remarks before disapproving and returning to the requestor.', true);
      decisionComment?.focus();
      return;
    }

    const req = Store.getRequisitionById(selectedReqId);
    if (!req) return;

    const updated = Store.disapproveRequisition({
      reqId: req.id,
      roleKey: req.current_stage,
      remarks: comment,
    });

    closeReview();
    renderQueue();
    if (updated) {
      showBanner(`${updated.rf_control_no} returned to requestor with remarks: "${comment}".`);
    }
  });

  function syncQueueMenuActive() {
    const currentStage = stageFilter?.value || 'all';
    document.querySelectorAll('.menu-option-card[data-stage]').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.stage || 'all') === currentStage);
    });
  }

  document.querySelectorAll('.menu-option-card[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearBanner();
      const st = btn.dataset.stage || 'all';
      if (stageFilter) {
        stageFilter.value = st === 'all' ? '' : st;
      }
      closeReview();
      syncQueueMenuActive();
      renderQueue();
    });
  });

  queueSearch?.addEventListener('input', renderQueue);
  stageFilter?.addEventListener('change', () => {
    syncQueueMenuActive();
    renderQueue();
  });

  Store.subscribeToStorage(() => {
    renderQueue();
    if (selectedReqId && reviewCard && !reviewCard.classList.contains('hidden')) {
      inspectRequisition(selectedReqId);
    }
  });

  syncQueueMenuActive();
  renderQueue();
})();
