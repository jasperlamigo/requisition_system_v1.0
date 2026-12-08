const reqItemsByControl = {
    'REQ-2026-014': [
        { id: 'itm-1', desc: 'ACSR Conductor Wire', qty: 120, unit: 'meter' },
        { id: 'itm-2', desc: 'Suspension Clamp', qty: 20, unit: 'pc' }
    ],
    'REQ-2026-015': [
        { id: 'itm-3', desc: 'Thermal Billing Roll', qty: 10, unit: 'box' },
        { id: 'itm-4', desc: 'Laser Toner Cartridge', qty: 2, unit: 'pc' }
    ]
};

let quotations = [
    {
        id: 1,
        reqNo: 'REQ-2026-014',
        itemId: 'itm-1',
        itemDesc: 'ACSR Conductor Wire',
        qty: 120,
        unit: 'meter',
        supplier: 'Leyte Power Supply Co.',
        brand: 'Phelps Dodge',
        unitPrice: 92,
        terms: '15 days delivery',
        isWinner: true
    },
    {
        id: 2,
        reqNo: 'REQ-2026-014',
        itemId: 'itm-1',
        itemDesc: 'ACSR Conductor Wire',
        qty: 120,
        unit: 'meter',
        supplier: 'Tacloban Electrical Depot',
        brand: 'Standard Spec',
        unitPrice: 98,
        terms: '10 days delivery',
        isWinner: false
    }
];

let signaturesCount = 0;
const totalSignatories = 4; // 3 BAC Members + Chairperson

const themeToggle = document.getElementById('themeToggle');
const reqSelect = document.getElementById('reqSelect');
const targetItemSelect = document.getElementById('targetItemSelect');
const quotationForm = document.getElementById('quotationForm');
const matrixBody = document.getElementById('matrixBody');
const bacBanner = document.getElementById('bacBanner');
const aocStatusPill = document.getElementById('aocStatusPill');
const signCountText = document.getElementById('signCountText');
const submitCommitteeBtn = document.getElementById('submitCommitteeBtn');
const committeeApproveBtn = document.getElementById('committeeApproveBtn');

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
    bacBanner.textContent = msg;
    bacBanner.classList.remove('hidden');
}

function populateItemOptions() {
    const reqNo = reqSelect.value;
    const items = reqItemsByControl[reqNo] || [];
    targetItemSelect.innerHTML = items
        .map((it) => `<option value="${it.id}">${it.desc} (${it.qty} ${it.unit})</option>`)
        .join('');
}

function renderMatrix() {
    const reqNo = reqSelect.value;
    const rows = quotations.filter((q) => q.reqNo === reqNo);

    signCountText.textContent = `${signaturesCount} of ${totalSignatories} Committee Signatures Completed`;
    document.getElementById('committeeBadge').textContent = Math.max(0, totalSignatories - signaturesCount);

    if (!rows.length) {
        matrixBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.4rem;">No supplier quotations encoded yet for ${reqNo}.</td></tr>`;
        return;
    }

    matrixBody.innerHTML = rows
        .map((q) => {
            const totalBid = Number(q.qty) * Number(q.unitPrice);
            return `
        <tr class="${q.isWinner ? 'winner-row' : ''}">
          <td>
            <strong>${q.itemDesc}</strong>
            <div style="font-size:0.76rem;color:var(--text-muted);">${q.qty} ${q.unit}</div>
          </td>
          <td>
            <strong>${q.supplier}</strong>
            <div style="font-size:0.76rem;color:var(--text-muted);">Brand: ${q.brand} • ${q.terms}</div>
          </td>
          <td>${formatPeso(q.unitPrice)}</td>
          <td><strong>${formatPeso(totalBid)}</strong></td>
          <td>
            <label style="display:inline-flex;align-items:center;gap:0.4rem;cursor:pointer;">
              <input
                type="radio"
                name="winner-${q.reqNo}-${q.itemId}"
                ${q.isWinner ? 'checked' : ''}
                onchange="selectWinner(${q.id}, '${q.reqNo}', '${q.itemId}')"
              />
              ${q.isWinner ? '<span class="winner-badge">Winning Bid</span>' : '<span>Select</span>'}
            </label>
          </td>
        </tr>`;
        })
        .join('');
}

window.selectWinner = function (quoteId, reqNo, itemId) {
    quotations = quotations.map((q) => {
        if (q.reqNo === reqNo && q.itemId === itemId) {
            return { ...q, isWinner: q.id === quoteId };
        }
        return q;
    });
    renderMatrix();
};

quotationForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const reqNo = reqSelect.value;
    const itemId = targetItemSelect.value;
    const itemObj = (reqItemsByControl[reqNo] || []).find((i) => i.id === itemId);
    const supplier = document.getElementById('supplierName').value.trim();
    const brand = document.getElementById('itemBrand').value.trim();
    const unitPrice = parseFloat(document.getElementById('quotedPrice').value || 0);
    const terms = document.getElementById('deliveryTerms').value.trim();

    const hasWinnerForItem = quotations.some((q) => q.reqNo === reqNo && q.itemId === itemId && q.isWinner);

    quotations.push({
        id: Date.now(),
        reqNo,
        itemId,
        itemDesc: itemObj ? itemObj.desc : 'Item',
        qty: itemObj ? itemObj.qty : 1,
        unit: itemObj ? itemObj.unit : 'unit',
        supplier,
        brand,
        unitPrice,
        terms,
        isWinner: !hasWinnerForItem
    });

    quotationForm.reset();
    populateItemOptions();
    renderMatrix();
    showBanner(`UI Preview: Added quotation from ${supplier} for ${reqNo}.`);
});

submitCommitteeBtn?.addEventListener('click', () => {
    aocStatusPill.textContent = 'For Committee Approval';
    showBanner(`UI Preview: AOC for ${reqSelect.value} submitted to BAC Committee.`);
});

committeeApproveBtn?.addEventListener('click', () => {
    if (signaturesCount < totalSignatories) {
        signaturesCount += 1;
    }
    if (signaturesCount >= totalSignatories) {
        aocStatusPill.textContent = 'AOC Finalized (Ready for PO)';
        showBanner(`UI Preview: All committee signatures complete! ${reqSelect.value} is ready for Purchase Order.`);
    } else {
        aocStatusPill.textContent = 'Partial Committee Approval';
        showBanner(`UI Preview: Recorded 1 committee signature (${signaturesCount}/${totalSignatories}).`);
    }
    renderMatrix();
});

const bacMenuSection = document.getElementById('bacMenuSection');
const bacActiveView = document.getElementById('bacActiveView');
const bacCanvassFormSection = document.getElementById('bacCanvassFormSection');
const bacMatrixSection = document.getElementById('bacMatrixSection');
const bacViewTitle = document.getElementById('bacViewTitle');
const openMenuBtn = document.getElementById('openMenuBtn');

function switchBacSection(section) {
    bacMenuSection?.classList.add('hidden');
    bacActiveView?.classList.remove('hidden');

    if (section === 'canvass') {
        bacCanvassFormSection?.classList.remove('hidden');
        bacMatrixSection?.classList.add('hidden');
        if (bacViewTitle) bacViewTitle.textContent = 'Canvassing — Add Supplier Quotation';
    } else if (section === 'approvals') {
        bacCanvassFormSection?.classList.add('hidden');
        bacMatrixSection?.classList.remove('hidden');
        if (bacViewTitle) bacViewTitle.textContent = 'BAC Committee Approvals';
    } else {
        bacCanvassFormSection?.classList.add('hidden');
        bacMatrixSection?.classList.remove('hidden');
        if (bacViewTitle) bacViewTitle.textContent = 'AOC Comparison Matrix';
    }
    renderMatrix();
}

openMenuBtn?.addEventListener('click', () => {
    bacActiveView?.classList.add('hidden');
    bacMenuSection?.classList.remove('hidden');
});

document.querySelectorAll('.menu-option-card[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchBacSection(btn.dataset.section));
});

reqSelect?.addEventListener('change', () => {
    populateItemOptions();
    renderMatrix();
});

populateItemOptions();
switchBacSection('canvass');