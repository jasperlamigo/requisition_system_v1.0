let incomingOrders = [
    {
        id: 1,
        poNo: 'PO-2026-001',
        reqNo: 'REQ-2026-014',
        supplier: 'Leyte Power Supply Co.',
        department: 'Engineering',
        amount: 15740,
        items: [
            { desc: 'ACSR Conductor Wire (Phelps Dodge)', orderedQty: 120, unit: 'meter' },
            { desc: 'Suspension Clamp (Heavy Duty)', orderedQty: 20, unit: 'pc' }
        ]
    }
];

let archivedOrders = [
    {
        reqNo: 'REQ-2026-011',
        poNo: 'PO-2025-089',
        department: 'Finance',
        supplier: 'Eastern Visayas Office Mart',
        completedDate: 'Nov 28, 2026',
        amount: 9450,
        status: 'Completed & Archived'
    }
];

let activeInspectId = null;

const themeToggle = document.getElementById('themeToggle');
const incomingPoBody = document.getElementById('incomingPoBody');
const archiveTableBody = document.getElementById('archiveTableBody');
const deliveryInspectionCard = document.getElementById('deliveryInspectionCard');
const inspectionItemsBody = document.getElementById('inspectionItemsBody');
const completeDeliveryBtn = document.getElementById('completeDeliveryBtn');
const closeInspectBtn = document.getElementById('closeInspectBtn');
const archiveSearch = document.getElementById('archiveSearch');
const whBanner = document.getElementById('whBanner');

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

function showBanner(msg) {
    whBanner.textContent = msg;
    whBanner.classList.remove('hidden');
}

function updateStats() {
    const loggedTotal = archivedOrders.reduce((sum, o) => sum + Number(o.amount || 0), 0);
    document.getElementById('statIncoming').textContent = incomingOrders.length;
    document.getElementById('incomingBadge').textContent = incomingOrders.length;
    document.getElementById('statArchived').textContent = archivedOrders.length;
    document.getElementById('archiveBadge').textContent = archivedOrders.length;
    document.getElementById('statLoggedValue').textContent = formatPeso(loggedTotal);
}

function renderIncomingTable() {
    if (!incomingOrders.length) {
        incomingPoBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No open Purchase Orders awaiting delivery.</td></tr>`;
        return;
    }

    incomingPoBody.innerHTML = incomingOrders
        .map(
            (po) => `
      <tr>
        <td>
          <strong>${po.poNo}</strong>
          <div style="font-size:0.75rem;color:var(--text-muted);">Ref: ${po.reqNo}</div>
        </td>
        <td>${po.supplier}</td>
        <td>${po.department}</td>
        <td>${po.items.length} item(s)</td>
        <td><span class="status-pill">Awaiting Delivery</span></td>
        <td>
          <button type="button" class="ghost-3d-btn" onclick="openInspection(${po.id})">Log Delivery</button>
        </td>
      </tr>`
        )
        .join('');
}

function renderArchiveTable() {
    const q = (archiveSearch?.value || '').trim().toLowerCase();
    const rows = archivedOrders.filter(
        (rec) =>
            !q ||
            rec.reqNo.toLowerCase().includes(q) ||
            rec.poNo.toLowerCase().includes(q) ||
            rec.department.toLowerCase().includes(q) ||
            rec.supplier.toLowerCase().includes(q)
    );

    if (!rows.length) {
        archiveTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No archived records match your search.</td></tr>`;
        return;
    }

    archiveTableBody.innerHTML = rows
        .map(
            (rec) => `
      <tr>
        <td><strong>${rec.reqNo}</strong></td>
        <td>${rec.poNo}</td>
        <td>${rec.department}</td>
        <td>${rec.supplier}</td>
        <td>${rec.completedDate}</td>
        <td><span class="status-pill completed">${rec.status}</span></td>
      </tr>`
        )
        .join('');
}

window.openInspection = function (id) {
    const po = incomingOrders.find((o) => o.id === id);
    if (!po) return;

    activeInspectId = id;
    document.getElementById('inspectPoTitle').textContent = `${po.poNo} (${po.reqNo}) — ${po.supplier}`;
    document.getElementById('deliveryRemarks').value = '';

    inspectionItemsBody.innerHTML = po.items
        .map(
            (it, i) => `
      <tr>
        <td>${it.desc}</td>
        <td><strong>${it.orderedQty}</strong> ${it.unit}</td>
        <td>
          <input type="number" class="recv-qty-input" id="recvQty-${i}" min="0" value="${it.orderedQty}" />
        </td>
        <td>
          <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer;">
            <input type="checkbox" checked /> Verified vs PO
          </label>
        </td>
      </tr>`
        )
        .join('');

    deliveryInspectionCard.classList.remove('hidden');
    deliveryInspectionCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

closeInspectBtn?.addEventListener('click', () => {
    deliveryInspectionCard.classList.add('hidden');
    activeInspectId = null;
});

completeDeliveryBtn?.addEventListener('click', () => {
    if (!activeInspectId) return;
    const idx = incomingOrders.findIndex((o) => o.id === activeInspectId);
    if (idx === -1) return;

    const [completedPo] = incomingOrders.splice(idx, 1);
    archivedOrders.unshift({
        reqNo: completedPo.reqNo,
        poNo: completedPo.poNo,
        department: completedPo.department,
        supplier: completedPo.supplier,
        completedDate: 'Dec 07, 2026',
        amount: completedPo.amount,
        status: 'Completed & Archived'
    });

    deliveryInspectionCard.classList.add('hidden');
    activeInspectId = null;

    updateStats();
    renderIncomingTable();
    renderArchiveTable();
    showBanner(`UI Preview: ${completedPo.poNo} (${completedPo.reqNo}) marked as Completed and moved to Archive.`);
});

archiveSearch?.addEventListener('input', renderArchiveTable);

const whMenuSection = document.getElementById('whMenuSection');
const whActiveView = document.getElementById('whActiveView');
const whViewTitle = document.getElementById('whViewTitle');
const deliveriesSection = document.getElementById('deliveriesSection');
const archiveSection = document.getElementById('archiveSection');
const openMenuBtn = document.getElementById('openMenuBtn');

function switchWhView(view) {
    whMenuSection?.classList.add('hidden');
    whActiveView?.classList.remove('hidden');

    if (view === 'archive') {
        deliveriesSection?.classList.add('hidden');
        deliveryInspectionCard?.classList.add('hidden');
        archiveSection?.classList.remove('hidden');
        if (whViewTitle) whViewTitle.textContent = 'Warehouse — Completed Archive';
    } else {
        deliveriesSection?.classList.remove('hidden');
        archiveSection?.classList.add('hidden');
        if (whViewTitle) whViewTitle.textContent = 'Warehouse Receiving — Log Deliveries';
    }
}

openMenuBtn?.addEventListener('click', () => {
    whActiveView?.classList.add('hidden');
    whMenuSection?.classList.remove('hidden');
});

document.querySelectorAll('.menu-option-card[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchWhView(btn.dataset.view));
});

updateStats();
renderIncomingTable();
renderArchiveTable();
switchWhView('deliveries');