const themeToggle = document.getElementById('themeToggle');
const itemsTableBody = document.getElementById('itemsTableBody');
const addItemRowBtn = document.getElementById('addItemRowBtn');
const clearFormBtn = document.getElementById('clearFormBtn');
const requisitionForm = document.getElementById('requisitionForm');
const requisitionsBody = document.getElementById('requisitionsBody');
const reqBanner = document.getElementById('reqBanner');
const reqGrandTotal = document.getElementById('reqGrandTotal');
const reqSearch = document.getElementById('reqSearch');

let submittedRequisitions = [];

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

function recalculateTotals() {
  let grandTotal = 0;
  itemsTableBody.querySelectorAll('.item-row').forEach((row) => {
    const qty = parseFloat(row.querySelector('.item-qty')?.value || 0);
    const cost = parseFloat(row.querySelector('.item-cost')?.value || 0);
    const sub = Math.max(0, qty) * Math.max(0, cost);
    grandTotal += sub;
    const subCell = row.querySelector('.item-subtotal');
    if (subCell) subCell.textContent = formatPeso(sub);
  });
  if (reqGrandTotal) reqGrandTotal.textContent = formatPeso(grandTotal);
  return grandTotal;
}

function createItemRow() {
  const tr = document.createElement('tr');
  tr.className = 'item-row';
  tr.innerHTML = `
    <td><input type="text" class="item-desc" placeholder="Item description" required /></td>
    <td><input type="text" class="item-unit" placeholder="unit" required /></td>
    <td><input type="number" class="item-qty" min="1" value="1" required /></td>
    <td><input type="number" class="item-cost" min="0" step="0.01" value="0.00" required /></td>
    <td class="item-subtotal">₱0.00</td>
    <td><button type="button" class="btn-remove-row" title="Remove row">&times;</button></td>
  `;
  return tr;
}

addItemRowBtn?.addEventListener('click', () => {
  itemsTableBody.appendChild(createItemRow());
  recalculateTotals();
});

itemsTableBody?.addEventListener('input', (e) => {
  if (e.target.classList.contains('item-qty') || e.target.classList.contains('item-cost')) {
    recalculateTotals();
  }
});

itemsTableBody?.addEventListener('click', (e) => {
  if (e.target.classList.contains('btn-remove-row')) {
    const rows = itemsTableBody.querySelectorAll('.item-row');
    if (rows.length > 1) {
      e.target.closest('tr').remove();
      recalculateTotals();
    }
  }
});

clearFormBtn?.addEventListener('click', () => {
  requisitionForm.reset();
  itemsTableBody.innerHTML = '';
  itemsTableBody.appendChild(createItemRow());
  recalculateTotals();
});

function renderRequisitionsTable() {
  const q = (reqSearch?.value || '').trim().toLowerCase();
  const rows = submittedRequisitions.filter(
    (r) =>
      !q ||
      r.controlNo.toLowerCase().includes(q) ||
      r.purpose.toLowerCase().includes(q) ||
      r.department.toLowerCase().includes(q)
  );

  document.getElementById('totalReqBadge').textContent = submittedRequisitions.length;
  document.getElementById('statPendingReq').textContent = submittedRequisitions.length;

  if (!rows.length) {
    requisitionsBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No matching requisitions found.</td></tr>`;
    return;
  }

  requisitionsBody.innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${r.controlNo}</strong></td>
        <td>
          <div>${r.purpose}</div>
          <small style="color: var(--text-muted);">${r.department}</small>
        </td>
        <td>${r.approver}</td>
        <td>${formatPeso(r.total)}</td>
        <td><span class="status-pill">${r.status}</span></td>
      </tr>`
    )
    .join('');
}

requisitionForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const department = document.getElementById('reqDepartment').value;
  const approver = document.getElementById('reqApprover').value;
  const purpose = document.getElementById('reqPurpose').value.trim();
  const total = recalculateTotals();

  const controlNo = `REQ-${new Date().getFullYear()}-${String(submittedRequisitions.length + 1).padStart(3, '0')}`;
  submittedRequisitions.unshift({
    controlNo,
    department,
    approver,
    purpose,
    total,
    status: 'Pending Approval'
  });

  reqBanner.textContent = `UI Preview: Requisition ${controlNo} added to tracker.`;
  reqBanner.classList.remove('hidden');

  renderRequisitionsTable();
  clearFormBtn.click();
});

reqSearch?.addEventListener('input', renderRequisitionsTable);
recalculateTotals();