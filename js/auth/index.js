const htmlEl = document.documentElement;
const themeToggleBtn = document.getElementById("themeToggleBtn");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

const ACCOUNTS_STORAGE_KEY = "leyeco_accounts_v1";

const DEFAULT_VIEW_ACCOUNTS = [
  {
    id: 1,
    full_name: "System Administrator",
    email: "admin@leyeco.com",
    password: "password",
    department: "Administration",
    gender: "male",
    role: "Admin",
    status: "active",
    created_at: "2026-12-01 08:00:00",
  },
  {
    id: 2,
    full_name: "Juan Dela Cruz",
    email: "juan@leyeco.com",
    password: "password",
    department: "Engineering",
    gender: "male",
    role: "Requestor",
    status: "active",
    created_at: "2026-12-01 08:05:00",
  },
  {
    id: 3,
    full_name: "Engr. Roberto Mendoza",
    email: "depthead@leyeco.com",
    password: "password",
    department: "Engineering",
    gender: "male",
    role: "Department Head",
    status: "active",
    created_at: "2026-12-01 08:10:00",
  },
  {
    id: 4,
    full_name: "Ramonito Villanueva (Check)",
    email: "warehousecheck@leyeco.com",
    password: "password",
    department: "Warehouse",
    gender: "male",
    role: "Warehouse Section Head",
    status: "active",
    created_at: "2026-12-01 08:15:00",
  },
  {
    id: 5,
    full_name: "Elena Bautista",
    email: "budget@leyeco.com",
    password: "password",
    department: "Finance",
    gender: "female",
    role: "Budget Officer",
    status: "active",
    created_at: "2026-12-01 08:20:00",
  },
  {
    id: 6,
    full_name: "Atty. Marco Navarro",
    email: "auditor@leyeco.com",
    password: "password",
    department: "Finance",
    gender: "male",
    role: "Auditor",
    status: "active",
    created_at: "2026-12-01 08:25:00",
  },
  {
    id: 7,
    full_name: "Dir. Arturo Villanueva",
    email: "gm@leyeco.com",
    password: "password",
    department: "Administration",
    gender: "male",
    role: "General Manager",
    status: "active",
    created_at: "2026-12-01 08:30:00",
  },
  {
    id: 8,
    full_name: "Approvals Queue Supervisor",
    email: "queue@leyeco.com",
    password: "password",
    department: "Administration",
    gender: "female",
    role: "Approvals Queue",
    status: "active",
    created_at: "2026-12-01 08:35:00",
  },
  {
    id: 9,
    full_name: "Clarissa Lim",
    email: "bac@leyeco.com",
    password: "password",
    department: "BAC",
    gender: "female",
    role: "BAC Secretary",
    status: "active",
    created_at: "2026-12-01 08:40:00",
  },
  {
    id: 10,
    full_name: "Engr. Dennis Ramos",
    email: "bacmember@leyeco.com",
    password: "password",
    department: "BAC",
    gender: "male",
    role: "BAC Member",
    status: "active",
    created_at: "2026-12-01 08:45:00",
  },
  {
    id: 11,
    full_name: "Lorna Mercado",
    email: "purchaser@leyeco.com",
    password: "password",
    department: "Procurement",
    gender: "female",
    role: "Purchaser",
    status: "active",
    created_at: "2026-12-01 08:50:00",
  },
  {
    id: 12,
    full_name: "Ramonito Villanueva",
    email: "warehouse@leyeco.com",
    password: "password",
    department: "Warehouse",
    gender: "male",
    role: "Warehouse Head",
    status: "active",
    created_at: "2026-12-01 08:55:00",
  },
  {
    id: 13,
    full_name: "Maria Santos",
    email: "maria@leyeco.com",
    password: "password",
    department: "Finance",
    gender: "female",
    role: "Budget Officer",
    status: "pending",
    created_at: "2026-12-07 09:00:00",
  },
];

function getLocalAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(DEFAULT_VIEW_ACCOUNTS));
      return DEFAULT_VIEW_ACCOUNTS;
    }
    const parsed = JSON.parse(raw);
    const existingEmails = new Set(parsed.map((a) => (a.email || "").toLowerCase()));
    let changed = false;
    DEFAULT_VIEW_ACCOUNTS.forEach((def) => {
      const hit = parsed.find((a) => (a.email || "").toLowerCase() === def.email.toLowerCase());
      if (!hit) {
        parsed.push(def);
        changed = true;
      } else if (!hit.gender && def.gender) {
        hit.gender = def.gender;
        changed = true;
      }
    });
    if (changed) localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  } catch (e) {
    return DEFAULT_VIEW_ACCOUNTS;
  }
}

function applyTheme(theme) {
  htmlEl.setAttribute("data-theme", theme);
  localStorage.setItem("leyeco_theme", theme);
  if (themeIcon && themeLabel) {
    themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
    themeLabel.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
  }
}

applyTheme(localStorage.getItem("leyeco_theme") || "light");

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const current = htmlEl.getAttribute("data-theme");
    applyTheme(current === "light" ? "dark" : "light");
  });
}

const EYE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

document.querySelectorAll(".toggle-pass").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.dataset.target || "loginPassword";
    const input = document.getElementById(targetId);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.innerHTML = isHidden ? EYE_OFF_ICON_SVG : EYE_ICON_SVG;
    btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
  });
});

const authMessage = document.getElementById("authMessage");

function showAuthMessage(text, isError = false) {
  if (!authMessage) return;
  authMessage.textContent = text;
  authMessage.style.borderColor = isError ? "#ef4444" : "var(--primary)";
  authMessage.style.background = isError
    ? "rgba(239, 68, 68, 0.14)"
    : "rgba(29, 78, 216, 0.12)";
  authMessage.classList.remove("hidden");
}

function getRedirectForRole(role) {
  const normalized = (role || "").toLowerCase();
  if (normalized === "admin" || normalized === "super_admin") {
    return "../admin/dashboard.html";
  }
  if (normalized === "department head" || normalized === "approver") {
    return "../approvals/dept_head.html";
  }
  if (normalized === "warehouse section head") {
    return "../approvals/warehouse_check.html";
  }
  if (normalized === "budget officer") {
    return "../approvals/budget_officer.html";
  }
  if (normalized === "auditor") {
    return "../approvals/auditor.html";
  }
  if (normalized === "general manager") {
    return "../approvals/general_manager.html";
  }
  if (normalized === "approvals queue") {
    return "../approvals/queue.html";
  }
  if (normalized === "bac secretary" || normalized === "bac member") {
    return "../bac/canvassing.html";
  }
  if (normalized === "purchaser") {
    return "../procurement/po_hub.html";
  }
  if (normalized === "warehouse head") {
    return "../warehouse/receiving.html";
  }
  return "../requestor/dashboard.html";
}

const LOGIN_HISTORY_KEY = "leyeco_login_history_v1";

function getSeededHistory(email, role) {
  return [
    { timestamp: "Dec 08, 2026, 08:42 AM", method: "Credentials", status: "Success" },
    { timestamp: "Dec 07, 2026, 04:15 PM", method: "Portal Session", status: "Verified" },
  ];
}

function getLoginHistoryMap() {
  try {
    return JSON.parse(localStorage.getItem(LOGIN_HISTORY_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function getAccountLoginHistory(email, role) {
  const map = getLoginHistoryMap();
  const key = (email || "").toLowerCase();
  if (Array.isArray(map[key]) && map[key].length) {
    return map[key];
  }
  return getSeededHistory(email, role);
}

function recordLoginHistory(user) {
  if (!user || !user.email) return;
  const map = getLoginHistoryMap();
  const key = user.email.toLowerCase();
  const existing = Array.isArray(map[key]) ? map[key] : getSeededHistory(user.email, user.role);
  existing.unshift({
    timestamp: new Date().toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    method: user.provider || "Credentials",
    status: "Success",
  });
  map[key] = existing.slice(0, 4);
  localStorage.setItem(LOGIN_HISTORY_KEY, JSON.stringify(map));
}

function completeLogin(user) {
  recordLoginHistory(user);
  localStorage.setItem("leyeco_current_user", JSON.stringify(user));
  const displayName = user.full_name || user.name || user.email;
  showAuthMessage(`Welcome, ${displayName} (${user.role}). Redirecting...`);
  setTimeout(() => {
    window.location.href = getRedirectForRole(user.role);
  }, 500);
}

function tryLocalLogin(email, password) {
  const accounts = getLocalAccounts();
  const match = accounts.find(
    (a) => (a.email || "").toLowerCase() === email.toLowerCase() && a.password === password
  );
  if (!match) {
    return { ok: false, error: "Invalid email or password." };
  }
  if (match.status === "pending" || match.status === "deactivated") {
    return {
      ok: false,
      error: "Account status: Pending Admin Approval / Deactivated. Please wait for the Administrator to activate your account and assign your role.",
    };
  }
  if (match.status !== "active") {
    return {
      ok: false,
      error: "Account status: Inactive or Restricted (" + (match.status || "inactive") + "). Contact the Administrator.",
    };
  }
  if (!match.role) {
    return {
      ok: false,
      error: "Account status: Pending Admin Approval / Deactivated (No role assigned yet by the Administrator).",
    };
  }
  return {
    ok: true,
    user: {
      id: match.id,
      full_name: match.full_name,
      email: match.email,
      department: match.department,
      gender: match.gender || "male",
      role: match.role,
      status: match.status,
    },
  };
}

// Quick View Accounts Modal with Hover Login History (Email-only fill)
const quickViewModal = document.getElementById("quickViewModal");
const openQuickViewBtn = document.getElementById("openQuickViewBtn");
const closeQuickViewBtn = document.getElementById("closeQuickViewBtn");
const demoAccountsGrid = document.getElementById("demoAccountsGrid");

function renderQuickViewAccounts() {
  if (!demoAccountsGrid) return;
  const activeAccounts = getLocalAccounts().filter((a) => a.status === "active");
  demoAccountsGrid.innerHTML = activeAccounts
    .map((acc) => {
      const history = getAccountLoginHistory(acc.email, acc.role).slice(0, 3);
      const historyHtml = history
        .map(
          (entry) => `
          <div class="qhc-entry">
            <strong>${entry.timestamp}</strong>
            <span>${entry.method} &bull; ${entry.status}</span>
          </div>`
        )
        .join("");

      return `
        <div class="quick-acc-item">
          <button type="button" class="demo-acc-pill" data-fill-email="${acc.email}">
            <div>
              <strong>${acc.full_name}</strong>
              <small>${acc.email}</small>
            </div>
            <span class="quick-role-tag">${acc.role}</span>
          </button>

          <div class="quick-history-hover-card" role="tooltip">
            <div class="qhc-head">
              <strong>${acc.role} (${acc.department})</strong>
              <span class="qhc-status">Active</span>
            </div>
            <div class="qhc-list">
              ${historyHtml}
            </div>
            <div class="qhc-foot">Click to fill email only &bull; Password required</div>
          </div>
        </div>`;
    })
    .join("");
}

openQuickViewBtn?.addEventListener("click", () => {
  renderQuickViewAccounts();
  quickViewModal?.classList.remove("hidden");
});

function bindSafeBackdropClose(modalEl, onClose) {
  if (!modalEl) return;
  let pointerDownOnBackdrop = false;
  modalEl.addEventListener("pointerdown", (e) => {
    pointerDownOnBackdrop = e.target === modalEl;
  });
  modalEl.addEventListener("click", (e) => {
    if (pointerDownOnBackdrop && e.target === modalEl) {
      onClose();
    }
    pointerDownOnBackdrop = false;
  });
}

closeQuickViewBtn?.addEventListener("click", () => {
  quickViewModal?.classList.add("hidden");
});

bindSafeBackdropClose(quickViewModal, () => {
  quickViewModal?.classList.add("hidden");
});

demoAccountsGrid?.addEventListener("click", (e) => {
  const pill = e.target.closest("[data-fill-email]");
  if (!pill) return;
  document.getElementById("loginEmail").value = pill.dataset.fillEmail;
  quickViewModal?.classList.add("hidden");
  document.getElementById("loginPassword")?.focus();
  showAuthMessage(`Filled email ${pill.dataset.fillEmail} — enter your password to sign in.`);
});

const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in...";
    }

    try {
      const res = await fetch("../../php/auth/login.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = await res.json();
        if (res.ok && data.success) {
          completeLogin(data.user);
          return;
        }
        // If server rejected because account isn't seeded into MySQL yet, check localStorage demo accounts
        if (res.status === 401) {
          const localAttempt = tryLocalLogin(email, password);
          if (localAttempt.ok) {
            completeLogin(localAttempt.user);
            return;
          }
        }
        showAuthMessage(data.error || "Sign in failed.", true);
        return;
      }

      // Non-JSON response (e.g., 404 or static server without PHP)
      const localAttempt = tryLocalLogin(email, password);
      if (localAttempt.ok) {
        completeLogin(localAttempt.user);
      } else {
        showAuthMessage(localAttempt.error, true);
      }
    } catch (err) {
      const localAttempt = tryLocalLogin(email, password);
      if (localAttempt.ok) {
        completeLogin(localAttempt.user);
      } else {
        showAuthMessage(localAttempt.error, true);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign In to Portal →";
      }
    }
  });
}

const socialModal = document.getElementById("socialModal");
const socialModalTitle = document.getElementById("socialModalTitle");
const cancelSocialBtn = document.getElementById("cancelSocialBtn");
const confirmSocialBtn = document.getElementById("confirmSocialBtn");
let selectedProvider = "Email Account";

if (socialModal) {
  document.querySelectorAll(".social-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedProvider = btn.dataset.provider;
      socialModalTitle.textContent = `Continue with ${selectedProvider}`;
      socialModal.classList.remove("hidden");
    });
  });

  cancelSocialBtn.addEventListener("click", () => {
    socialModal.classList.add("hidden");
  });

  bindSafeBackdropClose(socialModal, () => {
    socialModal.classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (quickViewModal && !quickViewModal.classList.contains("hidden")) {
      quickViewModal.classList.add("hidden");
    }
    if (socialModal && !socialModal.classList.contains("hidden")) {
      socialModal.classList.add("hidden");
    }
  });

  confirmSocialBtn.addEventListener("click", () => {
    const user = {
      name: document.getElementById("socialName").value.trim() || "User",
      department: document.getElementById("socialDept").value,
      role: document.getElementById("socialRole").value,
      provider: selectedProvider,
    };
    socialModal.classList.add("hidden");
    completeLogin(user);
  });
}
