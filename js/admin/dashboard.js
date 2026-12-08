const ROLES = [
  'Requestor',
  'Department Head',
  'Warehouse Section Head',
  'Budget Officer',
  'Auditor',
  'General Manager',
  'Approvals Queue',
  'BAC Secretary',
  'BAC Member',
  'Purchaser',
  'Warehouse Head',
  'Admin'
];

const ACCOUNTS_STORAGE_KEY = 'leyeco_accounts_v1';

const DEFAULT_LOCAL_ACCOUNTS = [
  { id: 1, full_name: 'System Administrator', email: 'admin@leyeco.com', password: 'password', department: 'Administration', role: 'Admin', status: 'active', created_at: '2026-12-01 08:00:00' },
  { id: 2, full_name: 'Juan Dela Cruz', email: 'juan@leyeco.com', password: 'password', department: 'Engineering', role: 'Requestor', status: 'active', created_at: '2026-12-01 08:05:00' },
  { id: 3, full_name: 'Engr. Roberto Mendoza', email: 'depthead@leyeco.com', password: 'password', department: 'Engineering', role: 'Department Head', status: 'active', created_at: '2026-12-01 08:10:00' },
  { id: 4, full_name: 'Ramonito Villanueva (Check)', email: 'warehousecheck@leyeco.com', password: 'password', department: 'Warehouse', role: 'Warehouse Section Head', status: 'active', created_at: '2026-12-01 08:15:00' },
  { id: 5, full_name: 'Elena Bautista', email: 'budget@leyeco.com', password: 'password', department: 'Finance', role: 'Budget Officer', status: 'active', created_at: '2026-12-01 08:20:00' },
  { id: 6, full_name: 'Atty. Marco Navarro', email: 'auditor@leyeco.com', password: 'password', department: 'Finance', role: 'Auditor', status: 'active', created_at: '2026-12-01 08:25:00' },
  { id: 7, full_name: 'Dir. Arturo Villanueva', email: 'gm@leyeco.com', password: 'password', department: 'Administration', role: 'General Manager', status: 'active', created_at: '2026-12-01 08:30:00' },
  { id: 8, full_name: 'Approvals Queue Supervisor', email: 'queue@leyeco.com', password: 'password', department: 'Administration', role: 'Approvals Queue', status: 'active', created_at: '2026-12-01 08:35:00' },
  { id: 9, full_name: 'Clarissa Lim', email: 'bac@leyeco.com', password: 'password', department: 'BAC', role: 'BAC Secretary', status: 'active', created_at: '2026-12-01 08:40:00' },
  { id: 10, full_name: 'Engr. Dennis Ramos', email: 'bacmember@leyeco.com', password: 'password', department: 'BAC', role: 'BAC Member', status: 'active', created_at: '2026-12-01 08:45:00' },
  { id: 11, full_name: 'Lorna Mercado', email: 'purchaser@leyeco.com', password: 'password', department: 'Procurement', role: 'Purchaser', status: 'active', created_at: '2026-12-01 08:50:00' },
  { id: 12, full_name: 'Ramonito Villanueva', email: 'warehouse@leyeco.com', password: 'password', department: 'Warehouse', role: 'Warehouse Head', status: 'active', created_at: '2026-12-01 08:55:00' },
  { id: 13, full_name: 'Maria Santos', email: 'maria@leyeco.com', password: 'password', department: 'Finance', role: 'Budget Officer', status: 'pending', created_at: '2026-12-07 09:00:00' }
];

function getLocalAccountDirectory() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(DEFAULT_LOCAL_ACCOUNTS));
      return DEFAULT_LOCAL_ACCOUNTS;
    }
    const parsed = JSON.parse(raw);
    const existing = new Set(parsed.map((a) => (a.email || '').toLowerCase()));
    let changed = false;
    DEFAULT_LOCAL_ACCOUNTS.forEach((def) => {
      if (!existing.has(def.email.toLowerCase())) {
        parsed.push(def);
        changed = true;
      }
    });
    if (changed) localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  } catch (e) {
    return DEFAULT_LOCAL_ACCOUNTS;
  }
}

function updateLocalAccount(userId, patch) {
  const list = getLocalAccountDirectory();
  const idx = list.findIndex((u) => Number(u.id) === Number(userId));
  if (idx === -1) return false;
  list[idx] = Object.assign({}, list[idx], patch);
  localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(list));
  allUsers = list;
  renderTables();
  return true;
}

const pendingUsersBody = document.getElementById('pendingUsersBody');
const managedUsersBody = document.getElementById('managedUsersBody');
const userSearch = document.getElementById('userSearch');
const deptFilter = document.getElementById('deptFilter');
const refreshUsersBtn = document.getElementById('refreshUsersBtn');
const adminMessage = document.getElementById('adminMessage');
const themeToggle = document.getElementById('themeToggle');

let allUsers = [];

function showBanner(msg, isError = false) {
  if (!adminMessage) return;
  adminMessage.textContent = msg;
  adminMessage.classList.remove('hidden', 'error');
  if (isError) adminMessage.classList.add('error');
}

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
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    applyTheme(current === 'light' ? 'dark' : 'light');
  });
}

function roleOptionsHtml(selectedRole = '') {
  const placeholder = `<option value="">-- Select Role --</option>`;
  const options = ROLES.map((role) => {
    const sel = role === selectedRole ? 'selected' : '';
    return `<option value="${role}" ${sel}>${role}</option>`;
  }).join('');
  return placeholder + options;
}

function renderStats(users) {
  const pendingCount = users.filter((u) => u.status === 'pending' || u.status === 'deactivated').length;
  const activeCount = users.filter((u) => u.status === 'active').length;
  const inactiveCount = users.filter((u) => u.status === 'rejected' || u.status === 'inactive').length;

  document.getElementById('statPending').textContent = pendingCount;
  document.getElementById('statActive').textContent = activeCount;
  document.getElementById('statInactive').textContent = inactiveCount;
  document.getElementById('sidebarPendingCount').textContent = pendingCount;
}

function filterUsers(users) {
  const q = (userSearch?.value || '').trim().toLowerCase();
  const dept = deptFilter?.value || '';

  return users.filter((u) => {
    const matchesDept = !dept || (u.department || '').toLowerCase() === dept.toLowerCase();
    const matchesText =
      !q ||
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q);
    return matchesDept && matchesText;
  });
}

function renderTables() {
  renderStats(allUsers);
  const filtered = filterUsers(allUsers);

  const pending = filtered.filter((u) => u.status === 'pending' || u.status === 'deactivated');
  const managed = filtered.filter((u) => u.status !== 'pending' && u.status !== 'deactivated');

  if (!pending.length) {
    pendingUsersBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No pending accounts to approve.</td></tr>`;
  } else {
    pendingUsersBody.innerHTML = pending
      .map(
        (u) => `
        <tr data-id="${u.id}">
          <td class="user-meta">
            <strong>${escapeHtml(u.full_name)}</strong>
            <small>${escapeHtml(u.email)}</small>
          </td>
          <td>${escapeHtml(u.department || 'N/A')}</td>
          <td>${escapeHtml(u.created_at || '-')}</td>
          <td>
            <select class="role-select" data-role-select="${u.id}">
              ${roleOptionsHtml(u.role)}
            </select>
          </td>
          <td>
            <div class="action-group">
              <button type="button" class="btn-approve" onclick="approveUser(${u.id})">Approve</button>
              <button type="button" class="btn-reject" onclick="rejectUser(${u.id})">Reject</button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  }

  if (!managed.length) {
    managedUsersBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No active or managed accounts found.</td></tr>`;
  } else {
    managedUsersBody.innerHTML = managed
      .map((u) => {
        const isActive = u.status === 'active';
        return `
          <tr data-id="${u.id}">
            <td class="user-meta">
              <strong>${escapeHtml(u.full_name)}</strong>
              <small>${escapeHtml(u.email)}</small>
            </td>
            <td>${escapeHtml(u.department || 'N/A')}</td>
            <td>
              <select class="role-select" data-role-select="${u.id}">
                ${roleOptionsHtml(u.role)}
              </select>
            </td>
            <td>
              <span class="status-badge ${isActive ? 'status-active' : 'status-deactivated'}">
                ${escapeHtml(u.status)}
              </span>
            </td>
            <td>
              <div class="action-group">
                <button type="button" class="btn-save" onclick="updateUserRole(${u.id})">Save Role</button>
                <button type="button" class="btn-reject" onclick="toggleUserStatus(${u.id}, '${isActive ? 'inactive' : 'active'}')">
                  ${isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function loadUsers() {
  try {
    const res = await fetch('../../php/admin/get_users.php');
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      allUsers = getLocalAccountDirectory();
      renderTables();
      return;
    }
    const data = await res.json();
    if (!data.success) {
      showBanner(data.error || 'Hindi ma-load ang listahan ng users.', true);
      return;
    }
    allUsers = data.users || [];
    renderTables();
  } catch (err) {
    allUsers = getLocalAccountDirectory();
    renderTables();
  }
}

async function postAccountAction(endpoint, payload, localPatch, successMessage, failMessage) {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      if (updateLocalAccount(payload.user_id, localPatch)) {
        showBanner(successMessage);
        return;
      }
      showBanner(failMessage, true);
      return;
    }
    const data = await res.json();
    if (!data.success) {
      showBanner(data.error || failMessage, true);
      return;
    }
    showBanner(successMessage);
    await loadUsers();
  } catch (err) {
    if (updateLocalAccount(payload.user_id, localPatch)) {
      showBanner(successMessage);
    } else {
      showBanner(failMessage, true);
    }
  }
}

async function approveUser(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const role = select ? select.value : '';
  if (!role) {
    showBanner('Pumili muna ng role bago i-approve ang account.', true);
    return;
  }
  await postAccountAction(
    '../../php/admin/approve_user.php',
    { user_id: userId, role, status: 'active' },
    { role, status: 'active' },
    'Na-approve at na-assign na ang role ng user.',
    'Hindi na-approve ang account.'
  );
}

async function rejectUser(userId) {
  await postAccountAction(
    '../../php/admin/approve_user.php',
    { user_id: userId, status: 'rejected' },
    { status: 'rejected' },
    'Na-update ang status ng account.',
    'Hindi na-reject ang account.'
  );
}

async function updateUserRole(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const role = select ? select.value : '';
  if (!role) {
    showBanner('Pumili ng role bago mag-save.', true);
    return;
  }
  await postAccountAction(
    '../../php/admin/update_role.php',
    { user_id: userId, role },
    { role },
    'Na-update na ang role ng user.',
    'Hindi na-save ang bagong role.'
  );
}

async function toggleUserStatus(userId, nextStatus) {
  await postAccountAction(
    '../../php/admin/approve_user.php',
    { user_id: userId, status: nextStatus },
    { status: nextStatus },
    `Na-set na sa ${nextStatus} ang account.`,
    'Hindi nabago ang status ng account.'
  );
}

userSearch?.addEventListener('input', renderTables);
deptFilter?.addEventListener('change', renderTables);
refreshUsersBtn?.addEventListener('click', loadUsers);

/* --------------------------------------------------------------------------
 * Signature Registry & History (Admin Governance)
 * ----------------------------------------------------------------------- */
const usersTabSection = document.getElementById('usersTabSection');
const signatureRegistrySection = document.getElementById('signatureRegistrySection');
const sidebarSigRequestCount = document.getElementById('sidebarSigRequestCount');
const sigRegistryBanner = document.getElementById('sigRegistryBanner');
const pendingSigRequestsContainer = document.getElementById('pendingSigRequestsContainer');
const activeRegistryBody = document.getElementById('activeRegistryBody');
const sigHistoryBody = document.getElementById('sigHistoryBody');
const sigHistorySearch = document.getElementById('sigHistorySearch');
const refreshRegistryBtn = document.getElementById('refreshRegistryBtn');

function showRegistryBanner(msg, isError = false) {
  if (!sigRegistryBanner) return;
  sigRegistryBanner.textContent = msg;
  sigRegistryBanner.classList.remove('hidden', 'error');
  if (isError) sigRegistryBanner.classList.add('error');
}

function updateSignatureRegistryStats() {
  const Store = window.LeyecoSignatureStore;
  if (!Store) return [];

  const requests = Store.getChangeRequests();
  const pendingReqs = requests.filter((r) => r.status === 'pending');
  const profiles = Object.values(Store.getProfiles());
  const activeSpecimens = profiles.filter((p) => Boolean(p.specimenSignature) && !p.simulateFirstLogin);
  const history = Store.getSigHistory();

  if (sidebarSigRequestCount) sidebarSigRequestCount.textContent = pendingReqs.length;
  const statSigPending = document.getElementById('statSigPending');
  const statSigActive = document.getElementById('statSigActive');
  const statSigHistory = document.getElementById('statSigHistory');
  if (statSigPending) statSigPending.textContent = pendingReqs.length;
  if (statSigActive) statSigActive.textContent = activeSpecimens.length;
  if (statSigHistory) statSigHistory.textContent = history.length;

  return { pendingReqs, profiles, history };
}

function renderSignatureRegistry() {
  const Store = window.LeyecoSignatureStore;
  if (!Store) return;

  const { pendingReqs, profiles, history } = updateSignatureRegistryStats();

  // 1. Pending Signature / Name Change Requests (Side-by-Side)
  if (pendingSigRequestsContainer) {
    if (!pendingReqs.length) {
      pendingSigRequestsContainer.innerHTML = `<div class="empty-cell">No pending signature or name change requests.</div>`;
    } else {
      pendingSigRequestsContainer.innerHTML = pendingReqs
        .map(
          (req) => `
          <div class="sig-compare-card">
            <div class="sig-compare-head">
              <div>
                <strong>${escapeHtml(req.approverName)} &bull; ${escapeHtml(req.role)}</strong>
                <small>${escapeHtml(req.department)} &bull; Submitted ${escapeHtml(req.submittedAt)}</small>
                ${
                  req.proposedName
                    ? `<div><small style="color: var(--primary); font-weight: 700;">Requested Legal Name: ${escapeHtml(req.proposedName)}</small></div>`
                    : ''
                }
              </div>
              <div class="action-group">
                <button type="button" class="btn-approve" data-sig-decision="approve" data-sig-id="${req.id}">Approve Change</button>
                <button type="button" class="btn-reject" data-sig-decision="reject" data-sig-id="${req.id}">Reject</button>
              </div>
            </div>

            <div class="sig-reason-box">
              <strong>Reason:</strong> ${escapeHtml(req.reason)}
            </div>

            <div class="sig-pair">
              <div class="sig-slot">
                <span class="sig-slot-label">Current Active Signature</span>
                <div class="sig-frame-box">
                  ${
                    req.currentSignature
                      ? `<img src="${req.currentSignature}" alt="Current signature" />`
                      : `<span class="sig-empty-note">No prior specimen registered</span>`
                  }
                </div>
              </div>
              <div class="sig-slot">
                <span class="sig-slot-label">Proposed New Signature</span>
                <div class="sig-frame-box">
                  <img src="${req.proposedSignature}" alt="Proposed new signature" />
                </div>
              </div>
            </div>
          </div>`
        )
        .join('');
    }
  }

  // 2. Active Approver Specimen Registry
  if (activeRegistryBody) {
    if (!profiles.length) {
      activeRegistryBody.innerHTML = `<tr><td colspan="4" class="empty-cell">No approver profiles found.</td></tr>`;
    } else {
      activeRegistryBody.innerHTML = profiles
        .map((p) => {
          const hasSig = Boolean(p.specimenSignature) && !p.simulateFirstLogin;
          return `
            <tr>
              <td class="user-meta">
                <strong>${escapeHtml(p.fullName)}</strong>
                <small>${escapeHtml(p.email || p.role)}</small>
              </td>
              <td>
                <div>${escapeHtml(p.role)}</div>
                <small style="color: var(--text-muted);">${escapeHtml(p.department)}</small>
              </td>
              <td>${escapeHtml(p.registeredAt || 'Pending First Login')}</td>
              <td>
                <div class="sig-frame-box compact">
                  ${
                    hasSig
                      ? `<img src="${p.specimenSignature}" alt="Specimen of ${escapeHtml(p.fullName)}" />`
                      : `<span class="sig-empty-note">Not yet registered</span>`
                  }
                </div>
              </td>
            </tr>`;
        })
        .join('');
    }
  }

  // 3. Immutable Signature History & Audit Log
  if (sigHistoryBody) {
    const q = (sigHistorySearch?.value || '').trim().toLowerCase();
    const filteredHistory = history.filter(
      (h) =>
        !q ||
        (h.approverName || '').toLowerCase().includes(q) ||
        (h.role || '').toLowerCase().includes(q) ||
        (h.reason || '').toLowerCase().includes(q)
    );

    if (!filteredHistory.length) {
      sigHistoryBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No signature history records match your filter.</td></tr>`;
    } else {
      sigHistoryBody.innerHTML = filteredHistory
        .map((h) => {
          const badgeClass = h.status === 'Active' ? 'status-active' : 'status-archived';
          return `
            <tr>
              <td><small>${escapeHtml(h.timestamp)}</small></td>
              <td class="user-meta">
                <strong>${escapeHtml(h.approverName)}</strong>
                <small>${escapeHtml(h.role)} &bull; ${escapeHtml(h.department)}</small>
              </td>
              <td>
                <div class="sig-frame-box compact">
                  <img src="${h.signatureDataUrl}" alt="Historical signature of ${escapeHtml(h.approverName)}" />
                </div>
              </td>
              <td><span class="status-badge ${badgeClass}">${escapeHtml(h.status)}</span></td>
              <td><small>${escapeHtml(h.reason)}</small></td>
            </tr>`;
        })
        .join('');
    }
  }
}

pendingSigRequestsContainer?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sig-decision]');
  if (!btn || !window.LeyecoSignatureStore) return;

  const decision = btn.dataset.sigDecision;
  const reqId = Number(btn.dataset.sigId);
  const updated = window.LeyecoSignatureStore.reviewChangeRequest(reqId, decision);

  if (updated) {
    showRegistryBanner(
      decision === 'approve'
        ? `Approved signature change for ${updated.approverName}. Old specimen archived to immutable log.`
        : `Rejected signature change request from ${updated.approverName}. Active specimen remains unchanged.`
    );
    renderSignatureRegistry();
  }
});

sigHistorySearch?.addEventListener('input', renderSignatureRegistry);
refreshRegistryBtn?.addEventListener('click', () => {
  renderSignatureRegistry();
  showRegistryBanner('Signature Registry refreshed.');
});

const adminMenuSection = document.getElementById('adminMenuSection');
const requisitionPipelineSection = document.getElementById('requisitionPipelineSection');
const pendingUsersPanel = document.getElementById('pendingUsersPanel');
const managedUsersPanel = document.getElementById('managedUsersPanel');
const usersSectionTitle = document.getElementById('usersSectionTitle');
const usersSectionSub = document.getElementById('usersSectionSub');
const adminPipelineBody = document.getElementById('adminPipelineBody');
const menuPipelineCount = document.getElementById('menuPipelineCount');

function renderAdminPipeline() {
  const Store = window.LeyecoRequisitionStore;
  if (!Store) return;
  const reqs = Store.getRequisitions();
  if (menuPipelineCount) menuPipelineCount.textContent = reqs.length;

  if (!adminPipelineBody) return;
  if (!reqs.length) {
    adminPipelineBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No requisitions in the pipeline yet.</td></tr>`;
    return;
  }

  adminPipelineBody.innerHTML = reqs
    .map((r) => {
      const badgeClass =
        r.status === 'Approved' || r.status === 'Completed'
          ? 'status-active'
          : r.status === 'Returned' || r.status === 'Disapproved'
            ? 'status-deactivated'
            : 'status-pending';
      return `
        <tr>
          <td><strong>${escapeHtml(r.rf_control_no)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(r.date)}</small></td>
          <td class="user-meta"><strong>${escapeHtml(r.requestor)}</strong><small>${escapeHtml(r.department)}</small></td>
          <td>${escapeHtml(r.purpose)}</td>
          <td>${escapeHtml(r.current_stage)}</td>
          <td><span class="status-badge ${badgeClass}">${escapeHtml(r.status)}</span></td>
        </tr>`;
    })
    .join('');
}

function openAdminMenu() {
  adminMenuSection?.classList.remove('hidden');
  usersTabSection?.classList.add('hidden');
  requisitionPipelineSection?.classList.add('hidden');
  signatureRegistrySection?.classList.add('hidden');
  renderAdminPipeline();
  updateSignatureRegistryStats();
}

function switchAdminTab(tabKey) {
  adminMenuSection?.classList.add('hidden');
  usersTabSection?.classList.add('hidden');
  requisitionPipelineSection?.classList.add('hidden');
  signatureRegistrySection?.classList.add('hidden');

  if (tabKey === 'signature-registry') {
    signatureRegistrySection?.classList.remove('hidden');
    renderSignatureRegistry();
  } else if (tabKey === 'requisitions') {
    requisitionPipelineSection?.classList.remove('hidden');
    renderAdminPipeline();
  } else if (tabKey === 'active-users') {
    usersTabSection?.classList.remove('hidden');
    pendingUsersPanel?.classList.add('hidden');
    managedUsersPanel?.classList.remove('hidden');
    if (usersSectionTitle) usersSectionTitle.textContent = 'Active Users & Roles';
    if (usersSectionSub) usersSectionSub.textContent = 'Update role assignments or activate/deactivate staff portal access.';
  } else {
    usersTabSection?.classList.remove('hidden');
    pendingUsersPanel?.classList.remove('hidden');
    managedUsersPanel?.classList.add('hidden');
    if (usersSectionTitle) usersSectionTitle.textContent = 'Account Approval & Role Assignment';
    if (usersSectionSub) usersSectionSub.textContent = 'Review newly registered staff accounts, assign system roles, and manage active access.';
  }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-admin-menu]')) {
    openAdminMenu();
    return;
  }
  const tabCard = e.target.closest('.menu-option-card[data-tab]');
  if (tabCard) {
    switchAdminTab(tabCard.dataset.tab);
  }
});

loadUsers();
updateSignatureRegistryStats();
renderAdminPipeline();

if (window.LeyecoRequisitionStore?.subscribeToStorage) {
  window.LeyecoRequisitionStore.subscribeToStorage(() => {
    updateSignatureRegistryStats();
    renderAdminPipeline();
    if (signatureRegistrySection && !signatureRegistrySection.classList.contains('hidden')) {
      renderSignatureRegistry();
    }
  });
}