// 1. DARK / LIGHT MODE TOGGLE (Synced with index.html)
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

// 2. SHOW / HIDE PASSWORD BUTTONS
document.querySelectorAll(".toggle-pass").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.textContent = isHidden ? "Hide" : "Show";
  });
});

// 3. CREATE ACCOUNT FORM SUBMIT
const createAccForm = document.getElementById("createAccForm");
const authMessage = document.getElementById("authMessage");

function showMessage(text, isError = false) {
  authMessage.textContent = text;
  authMessage.style.borderColor = isError ? "#ef4444" : "var(--primary)";
  authMessage.style.background = isError
    ? "rgba(239, 68, 68, 0.14)"
    : "rgba(29, 78, 216, 0.12)";
  authMessage.classList.remove("hidden");
}

if (createAccForm) {
  createAccForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("regName").value.trim();
    const department = document.getElementById("regDepartment").value;
    const role = document.getElementById("regRole").value;
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const confirmPassword = document.getElementById("regConfirmPassword").value;

    if (password.length < 6) {
      showMessage("Password must be at least 6 characters.", true);
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Hindi magkapareho ang Password at Confirm Password.", true);
      return;
    }

    const submitBtn = createAccForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating Account...";
    }

    try {
      const res = await fetch("../../php/auth/register.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: name,
          department,
          role,
          email,
          password
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showMessage(data.error || "Registration failed.", true);
        return;
      }

      showMessage(data.message || "Account created! Redirecting to Sign In...");
      createAccForm.reset();
      setTimeout(() => {
        window.location.href = "index.html";
      }, 1500);
    } catch (err) {
      showMessage("Cannot connect to server. Make sure Apache and MySQL are running.", true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Create Account & Enter →";
      }
    }
  });
}
