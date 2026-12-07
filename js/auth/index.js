const htmlEl = document.documentElement;
const themeToggleBtn = document.getElementById("themeToggleBtn");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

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

document.querySelectorAll(".toggle-pass").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.dataset.target || "loginPassword";
    const input = document.getElementById(targetId);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.textContent = isHidden ? "Hide" : "Show";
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
  if (
    normalized === "department head" ||
    normalized === "budget officer" ||
    normalized === "auditor" ||
    normalized === "general manager" ||
    normalized === "approver"
  ) {
    return "../approvals/queue.html";
  }
  return "../requestor/dashboard.html";
}

function completeLogin(user) {
  localStorage.setItem("leyeco_current_user", JSON.stringify(user));
  const displayName = user.full_name || user.name || user.email;
  showAuthMessage(`Welcome, ${displayName} (${user.role}). Redirecting...`);
  setTimeout(() => {
    window.location.href = getRedirectForRole(user.role);
  }, 600);
}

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
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showAuthMessage(data.error || "Sign in failed.", true);
        return;
      }

      completeLogin(data.user);
    } catch (err) {
      showAuthMessage("Cannot connect to server. Make sure Apache and MySQL are running.", true);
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

  confirmSocialBtn.addEventListener("click", () => {
    const user = {
      name: document.getElementById("socialName").value.trim() || "User",
      department: document.getElementById("socialDept").value,
      role: document.getElementById("socialRole").value,
      provider: selectedProvider
    };
    socialModal.classList.add("hidden");
    completeLogin(user);
  });
}
