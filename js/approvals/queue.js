const STAGE_FLOW = [
    'Department Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Secretary'
];

let queueItems = [
    {
        id: 1,
        controlNo: 'REQ-2026-014',
        requestor: 'Engr. Carlo Reyes',
        department: 'Engineering',
        purpose: 'Distribution line maintenance materials',
        stage: 'Department Head',
        items: [
            { desc: 'ACSR Conductor Wire', unit: 'meter', qty: 120, cost: 95 },
            { desc: 'Suspension Clamp', unit: 'pc', qty: 20, cost: 240 }
        ]
    },
    {
        id: 2,
        controlNo: 'REQ-2026-015',
        requestor: 'Ana Mae Cruz',
        department: 'Finance',
        purpose: 'Billing office receipt rolls and toner',
        stage: 'Budget Officer',
        items: [
            { desc: 'Thermal Billing Roll', unit: 'box', qty: 10, cost: 850 },
            { desc: 'Laser Toner Cartridge', unit: 'pc', qty: 2, cost: 3400 }
        ]
    },
    {
        id: 3,
        controlNo: 'REQ-2026-016',
        requestor: 'Ramonito Villanueva',
        department: 'Warehouse',
        purpose: 'Safety gear for stock handling crew',
        stage: 'General Manager',
        items: [
            { desc: 'Safety Shoes', unit: 'pair', qty: 6, cost: 1850 }
        ]
    }
];

let approvedCount = 0;
let disapprovedCount = 0;
let selectedReqId = null;

const themeToggle = document.getElementById('themeToggle');
const approvalsTableBody = document.getElementById('approvalsTableBody');
const queueSearch = document.getElementById('queueSearch');
const stageFilter = document.getElementById('stageFilter');
const queueBanner = document.getElementById('queueBanner');
const reviewCard = document.getElementById('reviewCard');
const queueTableSection = document.getElementById('queueTableSection');
const reviewMeta = document.getElementById('reviewMeta');
const reviewItemsBody = document.getElementById('reviewItemsBody');
const decisionComment = document.getElementById('decisionComment');
const approveBtn = document.getElementById('approveBtn');
const disapproveBtn = document.getElementById('disapproveBtn');
const closeReviewBtn = document.getElementById('closeReviewBtn');

function getSavedTheme() {
    return localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
}

function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    document.body.setAttribute('data-theme', normalized);
    localStorage.setItem('leyeco_theme', normalized);
    localStorage.setItem('theme', normalized);
    if (themeToggle) {
        themeToggle.textContent = normalized === 'light' ? '🌞 Light Mode' : '🌙 Dark Mode';
    }
}

applyTheme(getSavedTheme());
themeToggle?.addEventListener('click', () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    applyTheme(current === 'light' ? 'dark' : 'light');
});

function formatPeso(amount) {
    return `₱${Number(amount || 0).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function computeTotal(items) {
    return (items || []).reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.cost || 0), 0);
}

function showBanner(msg, isError = false) {
    queueBanner.textContent = msg;
    queueBanner.classList.remove('hidden', 'error');
    if (isError) queueBanner.classList.add('error');
}

function updateStats() {
    const statAwaiting = document.getElementById('statAwaiting');
    const pendingCountEl = document.getElementById('pendingQueueCount');
    const statApproved = document.getElementById('statApproved');
    const statDisapproved = document.getElementById('statDisapproved');
    if (statAwaiting) statAwaiting.textContent = queueItems.length;
    if (pendingCountEl) pendingCountEl.textContent = queueItems.length;
    if (statApproved) statApproved.textContent = approvedCount;
    if (statDisapproved) statDisapproved.textContent = disapprovedCount;
}

function renderQueue() {
    updateStats();
    const q = (queueSearch?.value || '').trim().toLowerCase();
    const stageVal = stageFilter?.value || '';

    const filtered = queueItems.filter((req) => {
        const matchesStage = !stageVal || req.stage === stageVal;
        const matchesText =
            !q ||
            req.controlNo.toLowerCase().includes(q) ||
            req.requestor.toLowerCase().includes(q) ||
            req.department.toLowerCase().includes(q) ||
            req.purpose.toLowerCase().includes(q);
        return matchesStage && matchesText;
    });

    if (!filtered.length) {
        approvalsTableBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No pending requisitions in this filter.</td></tr>`;
        return;
    }

    approvalsTableBody.innerHTML = filtered
        .map((req) => {
            const total = computeTotal(req.items);
            return `
        <tr>
          <td><strong>${req.controlNo}</strong></td>
          <td>
            <div>${req.requestor}</div>
            <small style="color: var(--text-muted);">${req.department}</small>
          </td>
          <td>
            <div>${req.purpose}</div>
            <small style="color: var(--text-muted);">${req.items.length} item(s)</small>
          </td>
          <td><span class="stage-pill">${req.stage}</span></td>
          <td><strong>${formatPeso(total)}</strong></td>
          <td>
            <button type="button" class="btn-inspect" onclick="inspectRequisition(${req.id})">Inspect</button>
          </td>
        </tr>`;
        })
        .join('');
}

window.inspectRequisition = function (id) {
    const req = queueItems.find((r) => r.id === id);
    if (!req) return;

    selectedReqId = id;
    decisionComment.value = '';
    document.getElementById('reviewStageLabel').textContent = `${req.stage.toUpperCase()} REVIEW`;
    document.getElementById('reviewTitle').textContent = `${req.controlNo} — ${req.purpose}`;

    reviewMeta.innerHTML = `
    <div class="meta-box"><small>Requestor</small><strong>${req.requestor}</strong></div>
    <div class="meta-box"><small>Department</small><strong>${req.department}</strong></div>
    <div class="meta-box"><small>Current Stage</small><strong>${req.stage}</strong></div>
    <div class="meta-box"><small>Estimated Total</small><strong>${formatPeso(computeTotal(req.items))}</strong></div>
  `;

    reviewItemsBody.innerHTML = req.items
        .map((item) => {
            const sub = Number(item.qty) * Number(item.cost);
            return `
        <tr>
          <td>${item.desc}</td>
          <td>${item.unit}</td>
          <td>${item.qty}</td>
          <td>${formatPeso(item.cost)}</td>
          <td>${formatPeso(sub)}</td>
        </tr>`;
        })
        .join('');

    queueTableSection?.classList.add('hidden');
    reviewCard.classList.remove('hidden');
    reviewCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

closeReviewBtn?.addEventListener('click', () => {
    reviewCard.classList.add('hidden');
    queueTableSection?.classList.remove('hidden');
    selectedReqId = null;
});

approveBtn?.addEventListener('click', () => {
    if (!selectedReqId) return;
    const idx = queueItems.findIndex((r) => r.id === selectedReqId);
    if (idx === -1) return;

    const current = queueItems[idx];
    const stageIdx = STAGE_FLOW.indexOf(current.stage);
    const nextStage = stageIdx >= 0 && stageIdx < STAGE_FLOW.length - 1 ? STAGE_FLOW[stageIdx + 1] : 'BAC Canvassing';

    queueItems.splice(idx, 1);
    approvedCount += 1;
    reviewCard.classList.add('hidden');
    queueTableSection?.classList.remove('hidden');
    selectedReqId = null;

    showBanner(`UI Preview: ${current.controlNo} approved and routed to ${nextStage}.`);
    renderQueue();
});

disapproveBtn?.addEventListener('click', () => {
    if (!selectedReqId) return;
    const comment = decisionComment.value.trim();
    if (!comment) {
        showBanner('Maglagay muna ng comment bago i-disapprove at ibalik sa requestor.', true);
        decisionComment.focus();
        return;
    }

    const idx = queueItems.findIndex((r) => r.id === selectedReqId);
    if (idx === -1) return;

    const current = queueItems[idx];
    queueItems.splice(idx, 1);
    disapprovedCount += 1;
    reviewCard.classList.add('hidden');
    queueTableSection?.classList.remove('hidden');
    selectedReqId = null;

    showBanner(`UI Preview: ${current.controlNo} disapproved and returned to requestor with comment: "${comment}".`);
    renderQueue();
});

function syncQueueMenuActive() {
    const currentStage = stageFilter?.value || 'all';
    document.querySelectorAll('.menu-option-card[data-stage]').forEach((btn) => {
        btn.classList.toggle('active', (btn.dataset.stage || 'all') === currentStage);
    });
}

document.querySelectorAll('.menu-option-card[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const st = btn.dataset.stage || 'all';
        if (stageFilter) {
            stageFilter.value = st === 'all' ? '' : st;
        }
        reviewCard?.classList.add('hidden');
        queueTableSection?.classList.remove('hidden');
        selectedReqId = null;
        syncQueueMenuActive();
        renderQueue();
    });
});

queueSearch?.addEventListener('input', renderQueue);
stageFilter?.addEventListener('change', () => {
    syncQueueMenuActive();
    renderQueue();
});

syncQueueMenuActive();
renderQueue();