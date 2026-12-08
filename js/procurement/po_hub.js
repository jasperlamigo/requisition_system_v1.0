let poAwards = [
    {
        id: 1,
        reqNo: 'REQ-2026-014',
        poNo: '',
        supplier: 'Leyte Power Supply Co.',
        terms: '15 days delivery • Net 30',
        department: 'Engineering',
        purpose: 'Distribution line maintenance materials',
        status: 'Ready for PO',
        items: [
            { desc: 'ACSR Conductor Wire (Phelps Dodge)', unit: 'meter', qty: 120, unitPrice: 92 },
            { desc: 'Suspension Clamp (Heavy Duty)', unit: 'pc', qty: 20, unitPrice: 235 }
        ]
    },
    {
        id: 2,
        reqNo: 'REQ-2026-015',
        poNo: 'PO-2026-001',
        supplier: 'Eastern Visayas Office Mart',
        terms: '7 days delivery • COD / Check',
        department: 'Finance',
        purpose: 'Billing office receipt rolls and toner',
        status: 'PO Issued',
        items: [
            { desc: 'Thermal Billing Roll 80mm', unit: 'box', qty: 10, unitPrice: 820 },
            { desc: 'Laser Toner Cartridge TN-2380', unit: 'pc', qty: 2, unitPrice: 3250 }
        ]
    }
];

let activeFilter = 'all';

const themeToggle = document.getElementById('themeToggle');
const poQueueBody = document.getElementById('poQueueBody');
const poSearch = document.getElementById('poSearch');
const poBanner = document.getElementById('poBanner');
const poDocumentSection = document.getElementById('poDocumentSection');
const printPoBtn = document.getElementById('printPoBtn');
const emailSupplierBtn = document.getElementById('emailSupplierBtn');
const closePoPreviewBtn = document.getElementById('closePoPreviewBtn');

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

function awardTotal(items) {
    return (items || []).reduce((sum, it) => sum + Number(it.qty) * Number(it.unitPrice), 0);
}

function showBanner(msg) {
    poBanner.textContent = msg;
    poBanner.classList.remove('hidden');
}

function updateStats() {
    const ready = poAwards.filter((p) => !p.poNo).length;
    const issued = poAwards.filter((p) => Boolean(p.poNo)).length;
    const totalVal = poAwards.reduce((sum, p) => sum + awardTotal(p.items), 0);

    document.getElementById('readyPoCount').textContent = poAwards.length;
    document.getElementById('statReadyPo').textContent = ready;
    document.getElementById('statIssuedPo').textContent = issued;
    document.getElementById('statTotalAward').textContent = formatPeso(totalVal);
}

function renderPoTable() {
    updateStats();
    const q = (poSearch?.value || '').trim().toLowerCase();

    const filtered = poAwards.filter((p) => {
        const matchesTab =
            activeFilter === 'all' ||
            (activeFilter === 'generated' && Boolean(p.poNo)) ||
            (activeFilter === 'pending' && !p.poNo);

        const matchesText =
            !q ||
            p.reqNo.toLowerCase().includes(q) ||
            (p.poNo || '').toLowerCase().includes(q) ||
            p.supplier.toLowerCase().includes(q) ||
            p.department.toLowerCase().includes(q);

        return matchesTab && matchesText;
    });

    if (!filtered.length) {
        poQueueBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No records match the current filter.</td></tr>`;
        return;
    }

    poQueueBody.innerHTML = filtered
        .map((p) => {
            const isIssued = Boolean(p.poNo);
            return `
        <tr>
          <td>
            <strong>${isIssued ? p.poNo : p.reqNo}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">${isIssued ? `Ref: ${p.reqNo}` : 'AOC Finalized'}</div>
          </td>
          <td>
            <strong>${p.supplier}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">${p.terms}</div>
          </td>
          <td>
            <div>${p.purpose}</div>
            <small style="color:var(--text-muted);">${p.department}</small>
          </td>
          <td><strong>${formatPeso(awardTotal(p.items))}</strong></td>
          <td>
            <span class="status-pill ${isIssued ? 'issued' : ''}">${p.status}</span>
          </td>
          <td>
            <div class="decision-actions">
              ${!isIssued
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
    const item = poAwards.find((p) => p.id === id);
    if (!item) return;

    const nextNum = poAwards.filter((p) => p.poNo).length + 1;
    item.poNo = `PO-2026-${String(nextNum).padStart(3, '0')}`;
    item.status = 'PO Issued';

    renderPoTable();
    previewPo(id);
    showBanner(`UI Preview: Generated ${item.poNo} for ${item.supplier}.`);
};

window.previewPo = function (id) {
    const item = poAwards.find((p) => p.id === id);
    if (!item) return;

    document.getElementById('poPreviewHeading').textContent = `${item.poNo || 'Draft PO'} — ${item.supplier}`;
    document.getElementById('docPoNumber').textContent = item.poNo || 'DRAFT-PO';
    document.getElementById('docSupplierName').textContent = item.supplier;
    document.getElementById('docSupplierTerms').textContent = item.terms;
    document.getElementById('docReqControl').textContent = item.reqNo;
    document.getElementById('docReqDept').textContent = `${item.department} • ${item.purpose}`;

    document.getElementById('docItemsBody').innerHTML = item.items
        .map((it, idx) => {
            const sub = Number(it.qty) * Number(it.unitPrice);
            return `
        <tr>
          <td>${idx + 1}</td>
          <td>${it.desc}</td>
          <td>${it.unit}</td>
          <td>${it.qty}</td>
          <td>${formatPeso(it.unitPrice)}</td>
          <td>${formatPeso(sub)}</td>
        </tr>`;
        })
        .join('');

    document.getElementById('docGrandTotal').textContent = formatPeso(awardTotal(item.items));
    poDocumentSection.classList.remove('hidden');
    poDocumentSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

printPoBtn?.addEventListener('click', () => {
    if (window.LeyecoPrintModal) {
        window.LeyecoPrintModal.openPrintModal('#printablePoPaper');
    } else {
        window.print();
    }
});

emailSupplierBtn?.addEventListener('click', () => {
    const poNo = document.getElementById('docPoNumber').textContent;
    const supplier = document.getElementById('docSupplierName').textContent;
    showBanner(`UI Preview: Purchase Order ${poNo} queued for email dispatch to ${supplier}.`);
});

closePoPreviewBtn?.addEventListener('click', () => {
    poDocumentSection.classList.add('hidden');
});

const poMenuSection = document.getElementById('poMenuSection');
const poActiveView = document.getElementById('poActiveView');
const poViewTitle = document.getElementById('poViewTitle');
const openMenuBtn = document.getElementById('openMenuBtn');

const PO_TITLES = {
    all: 'Purchase Order (PO) Hub — All Finalized AOCs',
    generated: 'Issued Purchase Orders',
    pending: 'Pending For PO Generation'
};

openMenuBtn?.addEventListener('click', () => {
    poActiveView?.classList.add('hidden');
    poMenuSection?.classList.remove('hidden');
});

document.querySelectorAll('.menu-option-card[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter || 'all';
        if (poViewTitle) poViewTitle.textContent = PO_TITLES[activeFilter] || PO_TITLES.all;
        poMenuSection?.classList.add('hidden');
        poActiveView?.classList.remove('hidden');
        renderPoTable();
    });
});

poSearch?.addEventListener('input', renderPoTable);
renderPoTable();