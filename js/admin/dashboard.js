const ROLES = [
  'Requestor',
  'Department Head',
  'Budget Officer',
  'Auditor',
  'General Manager',
  'BAC Secretary',
  'BAC Member',
  'Purchaser',
  'Warehouse Head',
  'Admin'
];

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
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBanner(data.error || 'Hindi ma-load ang listahan ng users.', true);
      return;
    }
    allUsers = data.users || [];
    renderTables();
  } catch (err) {
    showBanner('Nagka-error sa pag-connect sa server.', true);
  }
}

async function approveUser(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const role = select ? select.value : '';
  if (!role) {
    showBanner('Pumili muna ng role bago i-approve ang account.', true);
    return;
  }

  try {
    const res = await fetch('../../php/admin/approve_user.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, role, status: 'active' })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBanner(data.error || 'Hindi na-approve ang account.', true);
      return;
    }
    showBanner('Na-approve at na-assign na ang role ng user.');
    await loadUsers();
  } catch (err) {
    showBanner('Nagka-error sa pag-approve ng user.', true);
  }
}

async function rejectUser(userId) {
  try {
    const res = await fetch('../../php/admin/approve_user.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, status: 'rejected' })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBanner(data.error || 'Hindi na-reject ang account.', true);
      return;
    }
    showBanner('Na-update ang status ng account.');
    await loadUsers();
  } catch (err) {
    showBanner('Nagka-error sa pag-update ng status.', true);
  }
}

async function updateUserRole(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const role = select ? select.value : '';
  if (!role) {
    showBanner('Pumili ng role bago mag-save.', true);
    return;
  }

  try {
    const res = await fetch('../../php/admin/update_role.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, role })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBanner(data.error || 'Hindi na-save ang bagong role.', true);
      return;
    }
    showBanner('Na-update na ang role ng user.');
    await loadUsers();
  } catch (err) {
    showBanner('Nagka-error sa pag-save ng role.', true);
  }
}

async function toggleUserStatus(userId, nextStatus) {
  try {
    const res = await fetch('../../php/admin/approve_user.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, status: nextStatus })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBanner(data.error || 'Hindi nabago ang status ng account.', true);
      return;
    }
    showBanner(`Na-set na sa ${nextStatus} ang account.`);
    await loadUsers();
  } catch (err) {
    showBanner('Nagka-error sa pagpalit ng status.', true);
  }
}

userSearch?.addEventListener('input', renderTables);
deptFilter?.addEventListener('change', renderTables);
refreshUsersBtn?.addEventListener('click', loadUsers);

loadUsers();