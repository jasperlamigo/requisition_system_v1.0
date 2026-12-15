/**
 * LEYECO III Requisition System — Firebase (Firestore) Driver
 * ---------------------------------------------------------------------------
 * Used automatically by js/data-service.js when running in Google AI Studio or
 * any static preview host where PHP + MySQL is not available.
 *
 * Uses Firestore REST API when valid Firebase config is present (in
 * js/firebase-config.js or /firebase-applet-config.json), and maintains a
 * synchronized local collection mirror using identical field names so previewing
 * in AI Studio works immediately even before Firestore keys are entered.
 *
 * Exposes window.LeyecoFirebaseBridge for JSON export/import with
 * php/sync/firebase_mysql_sync.php.
 */
(function (global) {
  'use strict';

  const DRIVER_DB_KEY = 'leyeco_firebase_mirror_v1';
  const SESSION_KEY = 'leyeco_firebase_session_v1';
  const CURRENT_USER_KEY = 'leyeco_current_user';

  let resolvedConfig = null;
  let configChecked = false;

  function nowIso() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }

  function displayNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function displayDate() {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function jsonRes(status, data) {
    return global.LeyecoData.makeResponse(status, data, 'application/json');
  }

  function parseBody(init) {
    if (!init || !init.body) return {};
    if (typeof init.body === 'object') return init.body;
    try {
      return JSON.parse(String(init.body));
    } catch (e) {
      return {};
    }
  }

  /* --------------------------------------------------------------------------
   * Firebase Config & Firestore REST Helpers
   * ----------------------------------------------------------------------- */
  async function loadFirebaseConfig() {
    if (configChecked) return resolvedConfig;
    configChecked = true;

    let cfg = global.LEYECO_FIREBASE_CONFIG || null;
    if (!cfg || !cfg.projectId || String(cfg.projectId).startsWith('YOUR_')) {
      try {
        const rootUrl = global.LeyecoData?.rootUrl || new URL('../../', global.location.href);
        const res = await global.fetch(new URL('firebase-applet-config.json', rootUrl).href);
        if (res.ok) {
          const appletCfg = await res.json();
          if (appletCfg && appletCfg.projectId) {
            cfg = appletCfg;
          }
        }
      } catch (e) {
        // No applet config present; mirror mode remains active
      }
    }

    if (cfg && cfg.apiKey && cfg.projectId && !String(cfg.apiKey).startsWith('YOUR_') && !String(cfg.projectId).startsWith('YOUR_')) {
      resolvedConfig = cfg;
    }
    return resolvedConfig;
  }

  function toFirestoreValue(val) {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') {
      return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    }
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map(toFirestoreValue) } };
    }
    if (typeof val === 'object') {
      const fields = {};
      Object.keys(val).forEach((k) => {
        fields[k] = toFirestoreValue(val[k]);
      });
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  }

  async function syncDocToFirestore(collectionName, docId, payload) {
    const cfg = await loadFirebaseConfig();
    if (!cfg) return false;
    const dbId = cfg.firestoreDatabaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(dbId)}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(String(docId))}?key=${encodeURIComponent(cfg.apiKey)}`;
    const fields = {};
    Object.keys(payload || {}).forEach((k) => {
      fields[k] = toFirestoreValue(payload[k]);
    });
    try {
      const res = await global.fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  /* --------------------------------------------------------------------------
   * Canonical Collection Store (Mirrors MySQL + Firestore Schemas)
   * ----------------------------------------------------------------------- */
  function readDb() {
    let db = null;
    try {
      db = JSON.parse(localStorage.getItem(DRIVER_DB_KEY) || 'null');
    } catch (e) {
      db = null;
    }
    if (!db || typeof db !== 'object') {
      db = {
        users: [],
        login_history: [],
        password_resets: [],
        specimen_signatures: {},
        signature_change_requests: [],
        audit_logs: [],
        requisitions: [],
        aocs: [],
        purchase_orders: [],
        warehouse_deliveries: [],
        notifications: [],
      };
    }

    // Hydrate from LeyecoAuthCrypto & LeyecoRequisitionStore defaults if empty
    if (!Array.isArray(db.users) || !db.users.length) {
      const localAccounts = global.LeyecoAuthCrypto?.getLocalAccounts
        ? global.LeyecoAuthCrypto.getLocalAccounts()
        : [];
      db.users = localAccounts.map((a) => ({
        id: Number(a.id),
        full_name: a.full_name,
        email: a.email,
        password_hash: a.password_hash || '',
        department: a.department,
        gender: a.gender || 'male',
        role: a.role || '',
        status: a.status || 'pending',
        avatar_url: a.avatarDataUrl || a.avatar_url || null,
        created_at: a.created_at || nowIso(),
        last_login_at: a.last_login_at || null,
      }));
    }

    const Store = global.LeyecoRequisitionStore;
    if (Store) {
      if (!db.specimen_signatures || !Object.keys(db.specimen_signatures).length) {
        db.specimen_signatures = Store.getProfiles();
      }
      if (!Array.isArray(db.requisitions) || !db.requisitions.length) {
        db.requisitions = Store.getRequisitions();
      }
      if (!Array.isArray(db.signature_change_requests) || !db.signature_change_requests.length) {
        db.signature_change_requests = Store.getChangeRequests();
      }
      if (!Array.isArray(db.audit_logs) || !db.audit_logs.length) {
        db.audit_logs = Store.getSignatureHistory();
      }
      if (!Array.isArray(db.aocs) || !db.aocs.length) {
        db.aocs = Store.getAocs();
      }
      if (!Array.isArray(db.purchase_orders) || !db.purchase_orders.length) {
        db.purchase_orders = Store.getPurchaseOrders();
      }
      if (!Array.isArray(db.warehouse_deliveries) || !db.warehouse_deliveries.length) {
        db.warehouse_deliveries = Store.getArchive();
      }
      if (!Array.isArray(db.notifications) || !db.notifications.length) {
        db.notifications = Store.getNotifications();
      }
    }

    saveDb(db);
    return db;
  }

  function saveDb(db) {
    try {
      localStorage.setItem(DRIVER_DB_KEY, JSON.stringify(db));
      if (Array.isArray(db.users) && global.LeyecoAuthCrypto?.saveLocalAccounts) {
        global.LeyecoAuthCrypto.saveLocalAccounts(db.users);
      }
    } catch (e) {
      // ignore storage quota errors
    }
  }

  function getSessionUser(db) {
    try {
      const sess = JSON.parse(localStorage.getItem(SESSION_KEY) || localStorage.getItem(CURRENT_USER_KEY) || 'null');
      if (!sess || !sess.email) return null;
      const fresh = db.users.find((u) => String(u.email).toLowerCase() === String(sess.email).toLowerCase());
      if (!fresh || fresh.status !== 'active' || !String(fresh.role || '').trim()) {
        return null;
      }
      return {
        id: Number(fresh.id),
        full_name: fresh.full_name,
        email: fresh.email,
        department: fresh.department,
        gender: fresh.gender || 'male',
        role: fresh.role,
        secondary_role: fresh.secondary_role || '',
        status: fresh.status,
        avatarDataUrl: fresh.avatar_url || null,
      };
    } catch (e) {
      return null;
    }
  }

  function setSessionUser(user) {
    if (!user) {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(CURRENT_USER_KEY);
      return;
    }
    const stamped = Object.assign({}, user, { authSource: 'firebase' });
    localStorage.setItem(SESSION_KEY, JSON.stringify(stamped));
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(stamped));
  }

  function buildFullState(db, currentUser) {
    return {
      success: true,
      driver: 'firebase',
      user: currentUser,
      profiles: db.specimen_signatures || {},
      requisitions: db.requisitions || [],
      changeRequests: db.signature_change_requests || [],
      sigHistory: db.audit_logs || [],
      aocs: db.aocs || [],
      purchaseOrders: db.purchase_orders || [],
      archive: db.warehouse_deliveries || [],
      notifications: db.notifications || [],
    };
  }

  function addNotificationRecord(db, targetRole, title, message, type = 'info', ref = '') {
    const item = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      targetRole: targetRole || 'All',
      title,
      message,
      type,
      ref: ref || '',
      timestamp: displayNow(),
      read: false,
      readAt: null,
    };
    db.notifications.unshift(item);
    db.notifications = db.notifications.slice(0, 100);
    syncDocToFirestore('notifications', item.id, item);
    return item;
  }

  /* --------------------------------------------------------------------------
   * Unified Route Dispatcher (Mirrors php/auth, php/admin, php/api)
   * ----------------------------------------------------------------------- */
  async function handleFetch(route, init) {
    const method = String((init && init.method) || 'GET').toUpperCase();
    const body = parseBody(init);
    const db = readDb();

    // ---- AUTH ROUTES --------------------------------------------------------
    if (route === 'auth/session') {
      const u = getSessionUser(db);
      if (!u) {
        return jsonRes(200, { success: true, authenticated: false, user: null, redirect: '../auth/index.html' });
      }
      return jsonRes(200, {
        success: true,
        authenticated: true,
        user: u,
        redirect: global.LeyecoData.roleRedirect(u.role),
      });
    }

    if (route === 'auth/login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u || !global.LeyecoAuthCrypto?.verifyPassword(u, password)) {
        return jsonRes(401, { success: false, error: 'Invalid email or password.' });
      }
      if (u.status === 'pending' || u.status === 'deactivated') {
        return jsonRes(403, {
          success: false,
          error: 'Account status: Pending Admin Approval / Deactivated. Please wait for the Administrator to activate your account and assign your role.',
        });
      }
      if (u.status !== 'active') {
        return jsonRes(403, { success: false, error: `Your account is ${u.status}. Please contact the Administrator.` });
      }
      if (!String(u.role || '').trim()) {
        return jsonRes(403, {
          success: false,
          error: 'Account status: Pending Admin Approval / Deactivated (No role assigned yet by the Administrator).',
        });
      }

      u.last_login_at = nowIso();
      const histItem = {
        id: Date.now(),
        email: u.email,
        role: u.role,
        method: 'Credentials (Firebase)',
        status: 'Success',
        timestamp: displayNow(),
      };
      db.login_history.unshift(histItem);
      saveDb(db);
      syncDocToFirestore('users', u.id, u);
      syncDocToFirestore('login_history', histItem.id, histItem);

      const sessionUser = getSessionUser(db) || {
        id: u.id,
        full_name: u.full_name,
        email: u.email,
        department: u.department,
        gender: u.gender || 'male',
        role: u.role,
        status: u.status,
        avatarDataUrl: u.avatar_url || null,
      };
      setSessionUser(sessionUser);

      return jsonRes(200, {
        success: true,
        message: 'Login successful (Firebase driver).',
        user: sessionUser,
        redirect: global.LeyecoData.roleRedirect(sessionUser.role),
      });
    }

    if (route === 'auth/register') {
      const fullName = String(body.full_name || body.name || '').trim();
      const department = String(body.department || '').trim();
      const gender = String(body.gender || '').toLowerCase() === 'female' ? 'female' : 'male';
      const rawRole = String(body.role || '').trim();
      const safeRole = rawRole && rawRole.toLowerCase() !== 'admin' && rawRole.toLowerCase() !== 'super_admin' ? rawRole : 'Requestor';
      const rawSecRole = String(body.secondary_role || '').trim();
      const safeSecRole =
        rawSecRole && rawSecRole.toLowerCase() !== 'admin' && rawSecRole.toLowerCase() !== 'super_admin' && rawSecRole !== safeRole
          ? rawSecRole
          : '';
      const email = String(body.email || '').trim();
      const password = String(body.password || '');

      if (!fullName || !department || !email || password.length < 6) {
        return jsonRes(400, { success: false, error: 'All fields including Gender, Role, and 6+ char password are required.' });
      }
      if (db.users.some((x) => String(x.email).toLowerCase() === email.toLowerCase())) {
        return jsonRes(409, { success: false, error: 'An account with this email already exists.' });
      }

      const newUser = {
        id: Date.now(),
        full_name: fullName,
        email,
        password_hash: global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(email, password) : '',
        department,
        gender,
        role: safeRole,
        secondary_role: safeSecRole,
        status: 'pending',
        avatar_url: null,
        created_at: nowIso(),
        last_login_at: null,
      };
      db.users.push(newUser);
      addNotificationRecord(
        db,
        'Admin',
        'New Account Registration',
        `${fullName} (${department}) registered with status Pending Admin Approval / Deactivated.`,
        'info',
        email
      );
      saveDb(db);
      syncDocToFirestore('users', newUser.id, newUser);

      return jsonRes(201, {
        success: true,
        user_id: newUser.id,
        message: `Registration submitted for ${fullName} (${department}). Status: Pending Admin Approval / Deactivated until an Administrator activates your account and assigns your role.`,
      });
    }

    if (route === 'auth/google_login') {
      const accessToken = String(body.access_token || '').trim();
      if (!accessToken) {
        return jsonRes(400, { success: false, error: 'Missing Google access token.' });
      }
      try {
        const gRes = await global.fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!gRes.ok) {
          return jsonRes(401, { success: false, error: 'Unable to verify your Google / Gmail account.' });
        }
        const profile = await gRes.json();
        const email = String(profile.email || '').trim().toLowerCase();
        if (!email) {
          return jsonRes(401, { success: false, error: 'Google account did not return an email address.' });
        }
        const existing = db.users.find((x) => String(x.email || '').toLowerCase() === email);
        if (!existing) {
          return jsonRes(404, {
            success: false,
            error: `No LEYECO account found for ${profile.email}. Please register first using Create Account.`,
          });
        }
        if (existing.status !== 'active' || !existing.role) {
          return jsonRes(403, {
            success: false,
            error: 'Account status: Pending Admin Approval / Deactivated. Please wait for an Administrator to activate your account.',
          });
        }
        const sess = {
          id: existing.id,
          full_name: existing.full_name,
          email: existing.email,
          department: existing.department,
          gender: existing.gender || 'male',
          role: existing.role,
          secondary_role: existing.secondary_role || '',
          status: existing.status,
          avatarDataUrl: existing.avatar_url || profile.picture || null,
          provider: 'Google',
        };
        setSessionUser(sess);
        return jsonRes(200, {
          success: true,
          user: sess,
          redirect: global.LeyecoData.roleRedirect(sess.role),
        });
      } catch (e) {
        return jsonRes(500, { success: false, error: 'Failed to verify Google account.' });
      }
    }

    if (route === 'auth/social_login') {
      const provider = String(body.provider || 'Google');
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      const fullName = String(body.full_name || body.name || '').trim();
      const department = String(body.department || '').trim();
      const gender = String(body.gender || '').toLowerCase() === 'female' ? 'female' : 'male';
      const rawRole = String(body.role || '').trim();
      const safeRole = rawRole && rawRole.toLowerCase() !== 'admin' && rawRole.toLowerCase() !== 'super_admin' ? rawRole : 'Requestor';

      const existing = db.users.find((x) => String(x.email).toLowerCase() === email.toLowerCase());
      if (existing) {
        if (!global.LeyecoAuthCrypto?.verifyPassword(existing, password)) {
          return jsonRes(401, { success: false, error: 'Incorrect password for this existing LEYECO account.' });
        }
        if (existing.status !== 'active' || !existing.role) {
          return jsonRes(403, {
            success: false,
            error: 'Account status: Pending Admin Approval / Deactivated. Please wait for an Administrator to activate your account.',
          });
        }
        const sess = {
          id: existing.id,
          full_name: existing.full_name,
          email: existing.email,
          department: existing.department,
          gender: existing.gender || 'male',
          role: existing.role,
          status: existing.status,
          avatarDataUrl: existing.avatar_url || null,
          provider,
        };
        setSessionUser(sess);
        return jsonRes(200, {
          success: true,
          mode: 'login',
          user: sess,
          redirect: global.LeyecoData.roleRedirect(sess.role),
        });
      }

      if (!fullName || !department || password.length < 6) {
        return jsonRes(404, {
          success: false,
          error: 'No existing account found for this email. Please create an account first.',
        });
      }

      const newUser = {
        id: Date.now(),
        full_name: fullName,
        email,
        password_hash: global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(email, password) : '',
        department,
        gender,
        role: safeRole,
        status: 'pending',
        avatar_url: null,
        created_at: nowIso(),
        last_login_at: null,
      };
      db.users.push(newUser);
      addNotificationRecord(db, 'Admin', `New ${provider} Registration`, `${fullName} (${department}) registered via ${provider}.`, 'info', email);
      saveDb(db);
      syncDocToFirestore('users', newUser.id, newUser);
      return jsonRes(201, {
        success: true,
        mode: 'registered_pending',
        user_id: newUser.id,
        message: `Account submitted via ${provider} for ${fullName} (${department}). Status: Pending Admin Approval / Deactivated.`,
      });
    }

    if (route === 'auth/logout') {
      setSessionUser(null);
      return jsonRes(200, { success: true });
    }

    if (route === 'auth/login_history') {
      const activeAccounts = db.users
        .filter((u) => u.status === 'active' && String(u.role || '').trim() !== '')
        .map((u) => ({
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          department: u.department,
          gender: u.gender || 'male',
          role: u.role,
          status: u.status,
          history: db.login_history
            .filter((h) => String(h.email).toLowerCase() === String(u.email).toLowerCase())
            .slice(0, 4),
        }));
      return jsonRes(200, { success: true, accounts: activeAccounts });
    }

    if (route === 'auth/check_email_status') {
      const email = String(body.email || '').trim().toLowerCase();
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      const active = Boolean(u && u.status === 'active' && String(u.role || '').trim() !== '');
      return jsonRes(200, { success: true, active });
    }

    if (route === 'auth/forgot_password') {
      const email = String(body.email || '').trim().toLowerCase();
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u) return jsonRes(404, { success: false, error: 'No account found for that email address.' });
      if (u.status !== 'active' || !String(u.role || '').trim()) {
        return jsonRes(403, { success: false, error: 'This account is not active. Password reset is only available for active accounts.' });
      }
      const code = String(100000 + Math.floor(Math.random() * 900000));
      db.password_resets.push({
        email: u.email,
        code,
        expiresAt: Date.now() + 15 * 60 * 1000,
        used: false,
      });
      saveDb(db);
      return jsonRes(200, {
        success: true,
        mail_sent: false,
        dev_reset_code: code,
        message: 'Password reset code generated (Firebase preview mode).',
      });
    }

    if (route === 'auth/reset_password') {
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').trim();
      const password = String(body.password || '');
      const rec = [...db.password_resets].reverse().find(
        (r) => String(r.email).toLowerCase() === email && r.code === code && !r.used && r.expiresAt >= Date.now()
      );
      if (!rec) return jsonRes(400, { success: false, error: 'Invalid or expired reset code.' });
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u) return jsonRes(404, { success: false, error: 'Account not found.' });
      rec.used = true;
      u.password_hash = global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(u.email, password) : u.password_hash;
      saveDb(db);
      syncDocToFirestore('users', u.id, u);
      return jsonRes(200, { success: true, message: 'Password updated successfully! Redirecting to Sign In...' });
    }

    // ---- AUTHENTICATED SESSION CHECK FOR ADMIN & WORKFLOW ROUTES -----------
    const currentUser = getSessionUser(db);
    if (!currentUser) {
      return jsonRes(401, {
        success: false,
        authenticated: false,
        error: 'Session expired or not signed in.',
        redirect: '../auth/index.html?auth=required',
      });
    }

    if (route === 'auth/profile') {
      const action = String(body.action || '');
      const u = db.users.find((x) => String(x.email).toLowerCase() === String(currentUser.email).toLowerCase());
      if (action === 'upload_avatar' && u) {
        u.avatar_url = body.avatar_data_url || null;
        saveDb(db);
        syncDocToFirestore('users', u.id, u);
        currentUser.avatarDataUrl = u.avatar_url;
        setSessionUser(currentUser);
        return jsonRes(200, { success: true, user: currentUser, message: 'Profile picture saved.' });
      }
      if (action === 'delete_account' && u) {
        db.users = db.users.filter((x) => Number(x.id) !== Number(u.id));
        saveDb(db);
        setSessionUser(null);
        return jsonRes(200, { success: true, redirect: '../auth/index.html', message: 'Account permanently removed.' });
      }
      return jsonRes(400, { success: false, error: 'Unsupported profile action.' });
    }

    // ---- ADMIN ROUTES -------------------------------------------------------
    if (route === 'admin/get_users') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      return jsonRes(200, { success: true, users: db.users });
    }

    if (route === 'admin/approve_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const u = db.users.find((x) => Number(x.id) === Number(body.user_id));
      if (!u) return jsonRes(404, { success: false, error: 'User account not found.' });
      const nextStatus = String(body.status || u.status);
      const nextRole = body.role !== undefined && String(body.role).trim() !== '' ? String(body.role).trim() : u.role;
      const nextSecRole = body.secondary_role !== undefined ? String(body.secondary_role).trim() : (u.secondary_role || '');
      u.status = nextStatus;
      u.role = nextRole;
      u.secondary_role = nextSecRole === nextRole ? '' : nextSecRole;
      if (nextStatus === 'active' && nextRole) {
        addNotificationRecord(db, nextRole, 'Account Activated', `Administrator activated ${u.full_name} (${nextRole}).`, 'info', u.email);
      }
      saveDb(db);
      syncDocToFirestore('users', u.id, u);
      return jsonRes(200, { success: true, message: `Updated ${u.full_name} to '${nextStatus}'${nextRole ? ` (${nextRole})` : ''}.` });
    }

    if (route === 'admin/update_role') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const u = db.users.find((x) => Number(x.id) === Number(body.user_id));
      if (!u) return jsonRes(404, { success: false, error: 'User account not found.' });
      u.role = String(body.role || u.role);
      if (body.secondary_role !== undefined) {
        const s = String(body.secondary_role).trim();
        u.secondary_role = s === u.role ? '' : s;
      }
      saveDb(db);
      syncDocToFirestore('users', u.id, u);
      return jsonRes(200, { success: true, message: `Updated ${u.full_name} role to ${u.role}.` });
    }

    // ---- WORKFLOW STATE & API ROUTES ----------------------------------------
    if (route === 'api/state' && method === 'GET') {
      return jsonRes(200, buildFullState(db, currentUser));
    }

    // For all api/* mutations, mirror the latest state updated by LeyecoRequisitionStore
    // into Firebase/canonical collections so Firestore and JSON export stay 100% in sync.
    if (route.startsWith('api/')) {
      const Store = global.LeyecoRequisitionStore;
      if (Store) {
        setTimeout(() => {
          const latest = readDb();
          latest.specimen_signatures = Store.getProfiles();
          latest.requisitions = Store.getRequisitions();
          latest.signature_change_requests = Store.getChangeRequests();
          latest.audit_logs = Store.getSignatureHistory();
          latest.aocs = Store.getAocs();
          latest.purchase_orders = Store.getPurchaseOrders();
          latest.warehouse_deliveries = Store.getArchive();
          latest.notifications = Store.getNotifications();
          saveDb(latest);
          syncDocToFirestore('leyeco_snapshots', 'latest', {
            updated_at: nowIso(),
            route,
            action: body.action || method,
          });
        }, 0);
      }
      return jsonRes(200, Object.assign({ success: true, driver: 'firebase' }, buildFullState(db, currentUser)));
    }

    return jsonRes(404, { success: false, error: `Unknown route: ${route}` });
  }

  /* --------------------------------------------------------------------------
   * JSON Export / Import Bridge for php/sync/firebase_mysql_sync.php
   * ----------------------------------------------------------------------- */
  function exportSnapshotJson() {
    const db = readDb();
    const Store = global.LeyecoRequisitionStore;
    return {
      exported_at: nowIso(),
      source: 'firebase',
      users: db.users || [],
      specimen_signatures: Store ? Store.getProfiles() : db.specimen_signatures || {},
      signature_change_requests: Store ? Store.getChangeRequests() : db.signature_change_requests || [],
      audit_logs: Store ? Store.getSignatureHistory() : db.audit_logs || [],
      requisitions: Store ? Store.getRequisitions() : db.requisitions || [],
      aocs: Store ? Store.getAocs() : db.aocs || [],
      purchase_orders: Store ? Store.getPurchaseOrders() : db.purchase_orders || [],
      warehouse_deliveries: Store ? Store.getArchive() : db.warehouse_deliveries || [],
      notifications: Store ? Store.getNotifications() : db.notifications || [],
    };
  }

  function importSnapshotJson(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const db = readDb();
    if (Array.isArray(snapshot.users)) db.users = snapshot.users;
    if (snapshot.specimen_signatures) db.specimen_signatures = snapshot.specimen_signatures;
    if (Array.isArray(snapshot.signature_change_requests)) db.signature_change_requests = snapshot.signature_change_requests;
    if (Array.isArray(snapshot.audit_logs)) db.audit_logs = snapshot.audit_logs;
    if (Array.isArray(snapshot.requisitions)) db.requisitions = snapshot.requisitions;
    if (Array.isArray(snapshot.aocs)) db.aocs = snapshot.aocs;
    if (Array.isArray(snapshot.purchase_orders)) db.purchase_orders = snapshot.purchase_orders;
    if (Array.isArray(snapshot.warehouse_deliveries)) db.warehouse_deliveries = snapshot.warehouse_deliveries;
    if (Array.isArray(snapshot.notifications)) db.notifications = snapshot.notifications;
    saveDb(db);
    return true;
  }

  if (global.LeyecoData && typeof global.LeyecoData.registerDriver === 'function') {
    global.LeyecoData.registerDriver('firebase', { fetch: handleFetch });
  }

  global.LeyecoFirebaseBridge = {
    exportSnapshotJson,
    importSnapshotJson,
    readDb,
  };
})(window);
