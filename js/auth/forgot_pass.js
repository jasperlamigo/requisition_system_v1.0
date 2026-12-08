const requestCodeForm = document.getElementById('requestCodeForm');
const resetPassForm = document.getElementById('resetPassForm');
const fpEmailInput = document.getElementById('fpEmail');
const fpCodeInput = document.getElementById('fpCode');
const newPassInput = document.getElementById('newPassword');
const confirmPassInput = document.getElementById('confirmNewPassword');
const sendCodeBtn = document.getElementById('sendCodeBtn');
const resetPassBtn = document.getElementById('resetPassBtn');
const fpMessage = document.getElementById('fpMessage');
const fpSubtitle = document.getElementById('fpSubtitle');
const backToEmailBtn = document.getElementById('backToEmailBtn');
const themeToggle = document.getElementById('themeToggle');

let activeEmail = '';

function showMessage(text, isError = false) {
  if (!fpMessage) return;
  fpMessage.textContent = text;
  fpMessage.classList.remove('hidden', 'error');
  if (isError) {
    fpMessage.classList.add('error');
  }
}

function hideMessage() {
  if (!fpMessage) return;
  fpMessage.classList.add('hidden');
}

function setButtonLoading(btn, isLoading, loadingText, idleText) {
  if (!btn) return;
  btn.disabled = isLoading;
  btn.textContent = isLoading ? loadingText : idleText;
}

const EYE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

// Show / hide password fields
document.querySelectorAll('.toggle-pass').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    btn.innerHTML = isPassword ? EYE_OFF_ICON_SVG : EYE_ICON_SVG;
    btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  });
});

// Sync theme across documentElement, body, and localStorage
function getSavedTheme() {
  return (
    localStorage.getItem('leyeco_theme') ||
    localStorage.getItem('theme') ||
    'light'
  );
}

function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  document.body.setAttribute('data-theme', normalized);
  document.body.classList.toggle('light-mode', normalized === 'light');
  document.body.classList.toggle('dark-mode', normalized === 'dark');

  localStorage.setItem('leyeco_theme', normalized);
  localStorage.setItem('theme', normalized);

  if (themeToggle) {
    themeToggle.textContent =
      normalized === 'light' ? '🌞 Light Mode' : '🌙 Dark Mode';
  }
}

applyTheme(getSavedTheme());

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    applyTheme(next);
  });
}

// Step 1: Request reset code
if (requestCodeForm) {
  requestCodeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const email = fpEmailInput ? fpEmailInput.value.trim() : '';
    if (!email) {
      showMessage('Ilagay muna ang iyong email.', true);
      if (fpEmailInput) fpEmailInput.focus();
      return;
    }

    setButtonLoading(sendCodeBtn, true, 'Sending...', 'Send Reset Code');

    try {
      const res = await fetch('../../php/auth/forgot_password.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showMessage(data.error || 'Hindi naipadala ang reset code.', true);
        return;
      }

      activeEmail = email;
      requestCodeForm.classList.add('hidden');
      if (resetPassForm) resetPassForm.classList.remove('hidden');
      if (fpSubtitle) {
        fpSubtitle.textContent = `Enter the reset code sent to ${activeEmail} and set your new password.`;
      }

      const codeNote = data.demo_code ? ` (Code: ${data.demo_code})` : '';
      showMessage((data.message || 'Naipadala na ang reset code sa iyong email.') + codeNote);
      if (fpCodeInput) fpCodeInput.focus();
    } catch (err) {
      showMessage('Nagka-error sa koneksyon sa server.', true);
    } finally {
      setButtonLoading(sendCodeBtn, false, 'Sending...', 'Send Reset Code');
    }
  });
}

// Back to Step 1
if (backToEmailBtn) {
  backToEmailBtn.addEventListener('click', () => {
    hideMessage();
    if (resetPassForm) resetPassForm.classList.add('hidden');
    if (requestCodeForm) requestCodeForm.classList.remove('hidden');
    if (fpSubtitle) {
      fpSubtitle.textContent = 'Enter your email to receive a password reset code.';
    }
    if (fpEmailInput) fpEmailInput.focus();
  });
}

// Step 2: Update password
if (resetPassForm) {
  resetPassForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const code = fpCodeInput ? fpCodeInput.value.trim() : '';
    const newPassword = newPassInput ? newPassInput.value : '';
    const confirmPassword = confirmPassInput ? confirmPassInput.value : '';

    if (!code) {
      showMessage('Ilagay ang reset code.', true);
      if (fpCodeInput) fpCodeInput.focus();
      return;
    }

    if (newPassword.length < 6) {
      showMessage('Dapat hindi bababa sa 6 characters ang bagong password.', true);
      if (newPassInput) newPassInput.focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage('Hindi magkapareho ang New Password at Confirm New Password.', true);
      if (confirmPassInput) confirmPassInput.focus();
      return;
    }

    setButtonLoading(resetPassBtn, true, 'Updating...', 'Update Password');

    try {
      const res = await fetch('../../php/auth/reset_password.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: activeEmail,
          code,
          password: newPassword
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showMessage(data.error || 'Hindi na-update ang password.', true);
        return;
      }

      showMessage('Matagumpay na na-update ang password! Ire-redirect ka sa Sign In...');
      resetPassForm.reset();
      setTimeout(() => {
        window.location.href = './index.html';
      }, 1500);
    } catch (err) {
      showMessage('Nagka-error sa pag-update ng password.', true);
    } finally {
      setButtonLoading(resetPassBtn, false, 'Updating...', 'Update Password');
    }
  });
}