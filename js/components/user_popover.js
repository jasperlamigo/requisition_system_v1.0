(function (global) {
  'use strict';

  const THEME_KEYS = ['leyeco_theme', 'theme'];
  const CURRENT_USER_KEY = 'leyeco_current_user';
  const ACCOUNTS_STORAGE_KEY = 'leyeco_accounts_v1';
  const CHANGE_REQUESTS_KEY = 'leyeco_sig_change_requests_v1';
  const USERS_SIG_KEY = 'leyeco_users_signatures';

  function getSavedTheme() {
    return localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
  }

  function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    document.body.setAttribute('data-theme', normalized);
    THEME_KEYS.forEach((k) => localStorage.setItem(k, normalized));

    const pillBtn = document.getElementById('popoverThemeToggle');
    if (pillBtn) {
      pillBtn.innerHTML =
        normalized === 'dark'
          ? '<span>☀️ Light Mode</span><span>Theme</span>'
          : '<span>🌙 Dark Mode</span><span>Theme</span>';
    }
  }

  function toggleTheme() {
    const current =
      document.body.getAttribute('data-theme') ||
      document.documentElement.getAttribute('data-theme') ||
      'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function resolveUserIdentity() {
    const body = document.body;
    const approverRole = body.dataset.approverRole || '';
    const defaultName = body.dataset.userName || approverRole || 'Staff User';
    const defaultRole = approverRole || body.dataset.userRole || 'Staff';
    const defaultDept = body.dataset.userDept || 'LEYECO III';

    let name = defaultName;
    let role = defaultRole;
    let department = defaultDept;
    let specimenSignature = null;

    if (approverRole && global.LeyecoRequisitionStore?.getProfile) {
      const profile = global.LeyecoRequisitionStore.getProfile(approverRole);
      if (profile) {
        name = profile.fullName || name;
        role = profile.role || role;
        department = profile.department || department;
        specimenSignature = !profile.simulateFirstLogin ? profile.specimenSignature : null;
      }
    } else {
      try {
        const current = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
        if (current) {
          const currentRole = (current.role || '').toLowerCase();
          const expectedRole = defaultRole.toLowerCase();
          if (!defaultRole || currentRole === expectedRole || currentRole === 'requester') {
            name = current.full_name || current.name || name;
            department = current.department || department;
            if (current.role && currentRole === expectedRole) {
              role = current.role;
            }
          }
        }
      } catch (e) {
        // ignore invalid JSON
      }
    }

    return {
      name,
      role,
      department,
      specimenSignature,
      isApprover: Boolean(approverRole),
      roleKey: approverRole || role,
    };
  }

  function logoutUser() {
    localStorage.removeItem(CURRENT_USER_KEY);
    window.location.href = '../auth/index.html';
  }

  function createFallbackCanvasPad(canvas) {
    if (!canvas) return null;
    if (global.LeyecoRequisitionStore?.createSignaturePad) {
      return global.LeyecoRequisitionStore.createSignaturePad(canvas);
    }

    const ctx = canvas.getContext('2d');
    let drawing = false;
    let hasStrokes = false;
    let last = null;

    function prep() {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || canvas.width || 440;
      const h = rect.height || canvas.height || 165;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function pt(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      drawing = true;
      last = pt(e);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      hasStrokes = true;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const cur = pt(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
      last = cur;
      hasStrokes = true;
    });

    const stop = () => {
      drawing = false;
      last = null;
    };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
    prep();

    return {
      clear() {
        hasStrokes = false;
        prep();
      },
      resize() {
        if (!hasStrokes) prep();
      },
      isEmpty() {
        return !hasStrokes;
      },
      toDataURL() {
        return canvas.toDataURL('image/png');
      },
    };
  }

  function submitSignatureChange(identity, { proposedName, reason, proposedSignature }) {
    if (global.LeyecoRequisitionStore?.submitChangeRequest) {
      return global.LeyecoRequisitionStore.submitChangeRequest({
        roleKey: identity.roleKey,
        approverName: identity.name,
        department: identity.department,
        proposedName,
        reason,
        proposedSignature,
      });
    }

    const list = JSON.parse(localStorage.getItem(CHANGE_REQUESTS_KEY) || '[]');
    const req = {
      id: Date.now(),
      roleKey: identity.roleKey,
      approverName: identity.name,
      role: identity.role,
      department: identity.department,
      currentSignature: null,
      proposedName: (proposedName || '').trim(),
      proposedSignature,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      reviewedAt: null,
    };
    list.unshift(req);
    localStorage.setItem(CHANGE_REQUESTS_KEY, JSON.stringify(list));
    return req;
  }

  /* --------------------------------------------------------------------------
   * Strict Settings Modal (ONLY: Request Signature Change & Delete Account)
   * + Sub-modals: Signature Change Request Form Modal & Delete Account Confirm
   * ----------------------------------------------------------------------- */
  let sigChangePad = null;

  function ensureSettingsModals() {
    if (document.getElementById('globalSettingsModal')) return;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <!-- SETTINGS MODAL (Strict Separation: NO Dark Mode, NO Log Out) -->
      <div id="globalSettingsModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="globalSettingsTitle">
          <div class="global-settings-head">
            <div>
              <span class="eyebrow">Account Settings</span>
              <h3 id="globalSettingsTitle">Settings</h3>
              <p>Manage signature registration requests or account removal.</p>
            </div>
            <button type="button" id="closeGlobalSettingsBtn" class="ghost-3d-btn">&larr; Back</button>
          </div>

          <div id="globalSettingsFeedback" class="alert-banner hidden"></div>

          <div class="global-settings-btn-row">
            <div class="global-settings-card">
              <div class="global-settings-option">
                <div>
                  <strong>Signature &amp; Legal Name</strong>
                  <small>Submit a new specimen signature or name update for Admin review.</small>
                </div>
                <button type="button" id="openSigChangeModalBtn" class="primary-3d-btn">
                  Request Signature Change
                </button>
              </div>
            </div>

            <div class="global-settings-card danger-card">
              <div class="global-settings-option">
                <div>
                  <strong style="color:#dc2626;">Account Removal</strong>
                  <small>Permanently remove this account profile from local storage.</small>
                </div>
                <button type="button" id="openDeleteAccountModalBtn" class="danger-3d-btn">
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SIGNATURE CHANGE REQUEST FORM MODAL -->
      <div id="globalSigChangeModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog" style="max-width: 560px;" role="dialog" aria-modal="true" aria-labelledby="globalSigChangeTitle">
          <div class="global-settings-head">
            <div>
              <span class="eyebrow">Admin Signature Registry</span>
              <h3 id="globalSigChangeTitle">Request Signature Change</h3>
              <p>Draw your proposed signature and state your reason. Admin approval is required before replacing your active signature.</p>
            </div>
            <button type="button" id="closeSigChangeModalBtn" class="ghost-3d-btn">&larr; Back</button>
          </div>

          <div id="globalSigChangeBanner" class="alert-banner hidden"></div>

          <form id="globalSigChangeForm" style="display:flex; flex-direction:column; gap:0.85rem;">
            <div class="field-group" style="display:flex; flex-direction:column; gap:0.35rem;">
              <label for="globalSigNewName" style="font-size:0.82rem; font-weight:700;">New Legal Name (Optional)</label>
              <input type="text" id="globalSigNewName" class="global-settings-input" placeholder="Leave blank to keep your current name" />
            </div>

            <div class="field-group" style="display:flex; flex-direction:column; gap:0.35rem;">
              <label for="globalSigReason" style="font-size:0.82rem; font-weight:700;">Reason for Signature Change (Required)</label>
              <textarea id="globalSigReason" class="global-settings-textarea" rows="2" placeholder="State the reason for updating your specimen signature..." required></textarea>
            </div>

            <div style="display:flex; flex-direction:column; gap:0.45rem;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.82rem; font-weight:700;">Proposed New Signature Pad</span>
                <small style="font-size:0.74rem; color:var(--text-muted);">Mouse, touch, or stylus</small>
              </div>
              <canvas id="globalSigChangeCanvas" class="global-sig-canvas"></canvas>
            </div>

            <div class="global-modal-actions">
              <button type="button" id="clearGlobalSigChangeBtn" class="ghost-3d-btn">Clear</button>
              <button type="button" id="cancelGlobalSigChangeBtn" class="ghost-3d-btn">&larr; Back</button>
              <button type="submit" class="primary-3d-btn">Submit Request</button>
            </div>
          </form>
        </div>
      </div>

      <!-- DELETE ACCOUNT CONFIRMATION MODAL -->
      <div id="globalDeleteAccModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog" style="max-width: 430px;" role="dialog" aria-modal="true" aria-labelledby="globalDeleteAccTitle">
          <div class="global-settings-head">
            <div>
              <span class="eyebrow" style="color:#dc2626;">Confirm Action</span>
              <h3 id="globalDeleteAccTitle">Delete Account</h3>
              <p>Are you sure you want to delete this account from your local session and return to Sign In?</p>
            </div>
          </div>
          <div class="global-modal-actions">
            <button type="button" id="cancelGlobalDeleteBtn" class="ghost-3d-btn">&larr; Back</button>
            <button type="button" id="confirmGlobalDeleteBtn" class="danger-3d-btn">Confirm Delete</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(wrapper);

    const settingsModal = document.getElementById('globalSettingsModal');
    const sigChangeModal = document.getElementById('globalSigChangeModal');
    const deleteModal = document.getElementById('globalDeleteAccModal');
    const sigCanvas = document.getElementById('globalSigChangeCanvas');
    const sigBanner = document.getElementById('globalSigChangeBanner');
    const settingsFeedback = document.getElementById('globalSettingsFeedback');

    function bindBackdropDismiss(modalEl, onClose) {
      if (!modalEl) return;
      let downOnBackdrop = false;
      modalEl.addEventListener('pointerdown', (e) => {
        downOnBackdrop = e.target === modalEl;
      });
      modalEl.addEventListener('click', (e) => {
        if (downOnBackdrop && e.target === modalEl) onClose();
        downOnBackdrop = false;
      });
    }

    document.getElementById('closeGlobalSettingsBtn')?.addEventListener('click', () => {
      settingsModal?.classList.add('hidden');
    });

    bindBackdropDismiss(settingsModal, () => {
      settingsModal?.classList.add('hidden');
    });

    function openSigChangeModal() {
      settingsModal?.classList.add('hidden');
      sigBanner?.classList.add('hidden');
      sigChangeModal?.classList.remove('hidden');
      requestAnimationFrame(() => {
        if (!sigChangePad) {
          sigChangePad = createFallbackCanvasPad(sigCanvas);
        } else {
          sigChangePad.clear();
          sigChangePad.resize();
        }
      });
    }

    document.getElementById('openSigChangeModalBtn')?.addEventListener('click', openSigChangeModal);

    function closeSigChangeModal() {
      sigChangeModal?.classList.add('hidden');
    }

    document.getElementById('closeSigChangeModalBtn')?.addEventListener('click', closeSigChangeModal);
    document.getElementById('cancelGlobalSigChangeBtn')?.addEventListener('click', closeSigChangeModal);
    bindBackdropDismiss(sigChangeModal, closeSigChangeModal);

    document.getElementById('clearGlobalSigChangeBtn')?.addEventListener('click', () => {
      sigBanner?.classList.add('hidden');
      sigChangePad?.clear();
    });

    document.getElementById('globalSigChangeForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const reasonEl = document.getElementById('globalSigReason');
      const nameEl = document.getElementById('globalSigNewName');
      const reason = (reasonEl?.value || '').trim();
      const proposedName = (nameEl?.value || '').trim();

      if (!reason) {
        if (sigBanner) {
          sigBanner.textContent = 'Ilagay muna ang dahilan para sa Signature Change request.';
          sigBanner.classList.remove('hidden');
          sigBanner.classList.add('error');
        }
        reasonEl?.focus();
        return;
      }

      if (!sigChangePad || sigChangePad.isEmpty()) {
        if (sigBanner) {
          sigBanner.textContent = 'Pumirma muna sa canvas bago mag-submit.';
          sigBanner.classList.remove('hidden');
          sigBanner.classList.add('error');
        }
        return;
      }

      const identity = resolveUserIdentity();
      submitSignatureChange(identity, {
        proposedName,
        reason,
        proposedSignature: sigChangePad.toDataURL(),
      });

      e.target.reset();
      sigChangePad.clear();
      closeSigChangeModal();

      if (settingsFeedback) {
        settingsFeedback.textContent =
          'Signature Change Request submitted to Admin Signature Registry!';
        settingsFeedback.classList.remove('hidden', 'error');
      }
      settingsModal?.classList.remove('hidden');
      global.dispatchEvent(new CustomEvent('leyeco:sig-request-submitted'));
    });

    // Delete Account Confirmation
    document.getElementById('openDeleteAccountModalBtn')?.addEventListener('click', () => {
      settingsModal?.classList.add('hidden');
      deleteModal?.classList.remove('hidden');
    });

    document.getElementById('cancelGlobalDeleteBtn')?.addEventListener('click', () => {
      deleteModal?.classList.add('hidden');
    });

    bindBackdropDismiss(deleteModal, () => {
      deleteModal?.classList.add('hidden');
    });

    global.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (sigChangeModal && !sigChangeModal.classList.contains('hidden')) {
        closeSigChangeModal();
      } else if (deleteModal && !deleteModal.classList.contains('hidden')) {
        deleteModal.classList.add('hidden');
      } else if (settingsModal && !settingsModal.classList.contains('hidden')) {
        settingsModal.classList.add('hidden');
      }
    });

    document.getElementById('confirmGlobalDeleteBtn')?.addEventListener('click', () => {
      const identity = resolveUserIdentity();
      if (identity.isApprover) {
        try {
          const profiles = JSON.parse(localStorage.getItem(USERS_SIG_KEY) || '{}');
          delete profiles[identity.roleKey];
          localStorage.setItem(USERS_SIG_KEY, JSON.stringify(profiles));
        } catch (err) {
          // ignore
        }
      }

      try {
        const current = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
        if (current?.email) {
          const accounts = JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || '[]');
          const filtered = accounts.filter(
            (a) => (a.email || '').toLowerCase() !== current.email.toLowerCase()
          );
          localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(filtered));
        }
      } catch (err) {
        // ignore
      }

      localStorage.removeItem(CURRENT_USER_KEY);
      deleteModal?.classList.add('hidden');
      window.location.href = '../auth/index.html';
    });
  }

  function openSettingsModal() {
    ensureSettingsModals();
    document.getElementById('globalSettingsFeedback')?.classList.add('hidden');
    document.getElementById('globalSettingsModal')?.classList.remove('hidden');
  }

  function openSignatureChangeModal() {
    ensureSettingsModals();
    document.getElementById('openSigChangeModalBtn')?.click();
  }

  function refreshTopbarIdentity() {
    const identity = resolveUserIdentity();
    const pillName = document.getElementById('topbarUserPillName');
    const popName = document.getElementById('popoverUserName');
    const popDept = document.getElementById('popoverUserDept');
    const popRole = document.getElementById('popoverUserRole');
    const popSpec = document.getElementById('popoverSpecimenWrap');

    if (pillName) pillName.textContent = identity.name;
    if (popName) popName.textContent = identity.name;
    if (popDept) popDept.textContent = identity.department;
    if (popRole) popRole.textContent = identity.role;
    if (popSpec) {
      if (identity.specimenSignature) {
        popSpec.innerHTML = `<img src="${identity.specimenSignature}" alt="Active Specimen Signature" />`;
        popSpec.classList.remove('hidden');
      } else {
        popSpec.innerHTML = '';
        popSpec.classList.add('hidden');
      }
    }
  }

  function getPortalNotifications(roleKey) {
    if (global.LeyecoRequisitionStore?.getNotifications) {
      return global.LeyecoRequisitionStore.getNotifications(roleKey);
    }
    try {
      const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
      if (!roleKey) return list;
      const norm = String(roleKey).toLowerCase();
      return list.filter((n) => {
        const t = String(n.targetRole || 'All').toLowerCase();
        return t === 'all' || t === norm || (norm.includes('bac') && t.includes('bac')) || (norm.includes('warehouse') && t.includes('warehouse'));
      });
    } catch (e) {
      return [];
    }
  }

  function renderTopbarNotifications() {
    const identity = resolveUserIdentity();
    const listEl = document.getElementById('notifPopoverList');
    const badgeEl = document.getElementById('notifCountBadge');
    if (!listEl || !badgeEl) return;

    const items = getPortalNotifications(identity.roleKey);
    const unread = items.filter((n) => !n.read).length;

    badgeEl.textContent = String(unread);
    badgeEl.classList.toggle('hidden', unread === 0);

    if (!items.length) {
      listEl.innerHTML = `<div class="notif-empty">No status or signature alerts right now.</div>`;
      return;
    }

    listEl.innerHTML = items
      .slice(0, 12)
      .map(
        (n) => `
          <button type="button" class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}">
            <div class="notif-item-top">
              <strong>${escapeHtml(n.title)}</strong>
              ${n.read ? '' : '<span style="width:7px;height:7px;border-radius:50%;background:var(--primary);display:inline-block;"></span>'}
            </div>
            <p>${escapeHtml(n.message)}</p>
            <small>${escapeHtml(n.timestamp || '')}</small>
          </button>`
      )
      .join('');

    listEl.querySelectorAll('.notif-item[data-notif-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.notifId);
        if (global.LeyecoRequisitionStore?.markNotificationRead) {
          global.LeyecoRequisitionStore.markNotificationRead(id);
        } else {
          try {
            const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
            const hit = list.find((item) => Number(item.id) === id);
            if (hit) hit.read = true;
            localStorage.setItem('leyeco_notifications_v1', JSON.stringify(list));
          } catch (e) {
            // ignore
          }
        }
        renderTopbarNotifications();
      });
    });
  }

  function initTopbarUserPopover() {
    const container = document.querySelector('.topbar-actions');
    if (!container) return;

    const identity = resolveUserIdentity();

    container.innerHTML = `
      <div class="notif-menu-wrap" id="notifMenuWrap">
        <button
          type="button"
          class="notif-bell-btn"
          id="notifBellBtn"
          aria-label="Notifications"
          aria-haspopup="true"
          aria-expanded="false"
        >
          <span aria-hidden="true">🔔</span>
          <span class="notif-count-badge hidden" id="notifCountBadge">0</span>
        </button>

        <div class="notif-popover-card" id="notifPopoverCard" role="region" aria-label="Status and signature notifications">
          <div class="notif-head">
            <strong>Notifications</strong>
            <button type="button" id="notifMarkAllBtn" class="notif-mark-all-btn">Mark all read</button>
          </div>
          <div id="notifPopoverList" class="notif-list"></div>
        </div>
      </div>

      <div class="user-menu-wrap" id="userMenuWrap">
        <button
          type="button"
          class="user-pill-btn"
          id="userPillBtn"
          aria-haspopup="true"
          aria-expanded="false"
        >
          <span class="status-dot"></span>
          <span id="topbarUserPillName">${escapeHtml(identity.name)}</span>
          <span class="user-pill-caret" aria-hidden="true">▾</span>
        </button>

        <div class="user-popover-card" id="userPopoverCard" role="menu">
          <div class="popover-profile-head">
            <strong id="popoverUserName">${escapeHtml(identity.name)}</strong>
            <span class="popover-profile-dept" id="popoverUserDept">${escapeHtml(identity.department)}</span>
            <span class="popover-role-badge" id="popoverUserRole">${escapeHtml(identity.role)}</span>
            <div id="popoverSpecimenWrap" class="popover-specimen-box ${identity.specimenSignature ? '' : 'hidden'}">
              ${identity.specimenSignature ? `<img src="${identity.specimenSignature}" alt="Active Specimen Signature" />` : ''}
            </div>
          </div>

          <div class="popover-actions">
            <button type="button" id="popoverThemeToggle" class="popover-action-btn"></button>
            <button type="button" id="popoverSettingsBtn" class="popover-action-btn">
              <span>⚙️ Settings</span>
              <span>Open</span>
            </button>
            <button type="button" id="popoverLogoutBtn" class="popover-action-btn danger">
              <span>🚪 Log Out</span>
              <span>&rarr;</span>
            </button>
          </div>
        </div>
      </div>
    `;

    const wrap = document.getElementById('userMenuWrap');
    const pillBtn = document.getElementById('userPillBtn');
    const notifWrap = document.getElementById('notifMenuWrap');
    const notifBtn = document.getElementById('notifBellBtn');

    notifBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap?.classList.remove('open');
      pillBtn?.setAttribute('aria-expanded', 'false');
      const isOpen = notifWrap.classList.toggle('open');
      notifBtn.setAttribute('aria-expanded', String(isOpen));
      renderTopbarNotifications();
    });

    document.getElementById('notifMarkAllBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (global.LeyecoRequisitionStore?.markAllNotificationsRead) {
        global.LeyecoRequisitionStore.markAllNotificationsRead(resolveUserIdentity().roleKey);
      } else {
        try {
          const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
          list.forEach((n) => {
            n.read = true;
          });
          localStorage.setItem('leyeco_notifications_v1', JSON.stringify(list));
        } catch (err) {
          // ignore
        }
      }
      renderTopbarNotifications();
    });

    pillBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      notifWrap?.classList.remove('open');
      notifBtn?.setAttribute('aria-expanded', 'false');
      const isOpen = wrap.classList.toggle('open');
      pillBtn.setAttribute('aria-expanded', String(isOpen));
    });

    document.addEventListener('click', (e) => {
      if (wrap && !wrap.contains(e.target)) {
        wrap.classList.remove('open');
        pillBtn?.setAttribute('aria-expanded', 'false');
      }
      if (notifWrap && !notifWrap.contains(e.target)) {
        notifWrap.classList.remove('open');
        notifBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (wrap?.classList.contains('open')) {
          wrap.classList.remove('open');
          pillBtn?.setAttribute('aria-expanded', 'false');
        }
        if (notifWrap?.classList.contains('open')) {
          notifWrap.classList.remove('open');
          notifBtn?.setAttribute('aria-expanded', 'false');
        }
      }
    });

    document.getElementById('popoverThemeToggle')?.addEventListener('click', toggleTheme);
    document.getElementById('popoverLogoutBtn')?.addEventListener('click', logoutUser);

    document.getElementById('popoverSettingsBtn')?.addEventListener('click', () => {
      wrap?.classList.remove('open');
      pillBtn?.setAttribute('aria-expanded', 'false');
      openSettingsModal();
    });

    renderTopbarNotifications();
    applyTheme(getSavedTheme());
  }

  window.addEventListener('storage', (e) => {
    if (!e.key || THEME_KEYS.includes(e.key)) {
      applyTheme(getSavedTheme());
    }
    refreshTopbarIdentity();
    renderTopbarNotifications();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTopbarUserPopover);
  } else {
    initTopbarUserPopover();
  }

  global.LeyecoUserPopover = {
    refresh: refreshTopbarIdentity,
    refreshNotifications: renderTopbarNotifications,
    applyTheme,
    toggleTheme,
    openSettingsModal,
    openSignatureChangeModal,
  };
})(window);
