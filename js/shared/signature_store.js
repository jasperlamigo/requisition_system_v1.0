(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    PROFILES: 'leyeco_approver_profiles_v1',
    REQUISITIONS: 'leyeco_approver_requisitions_v1',
    CHANGE_REQUESTS: 'leyeco_sig_change_requests_v1',
    SIG_HISTORY: 'leyeco_sig_history_v1',
    CURRENT_USER: 'leyeco_current_user',
  };

  const STAGE_FLOW = [
    'Department Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Canvassing',
  ];

  /**
   * Generates a crisp cursive-style SVG data URL for demo/seeded specimen signatures.
   */
  function makeSampleSignatureSvg(label, strokePath) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120">
      <rect width="360" height="120" fill="#ffffff"/>
      <path d="${strokePath}" fill="none" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="16" y="106" font-family="Georgia, serif" font-style="italic" font-size="11" fill="#64748b">${label}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const SAMPLE_SIGS = {
    deptHead: makeSampleSignatureSvg(
      'R. Mendoza',
      'M26,74 C44,24 58,28 54,78 C52,92 78,42 96,52 C110,60 98,84 116,74 C138,62 152,32 164,70 C174,84 212,48 242,60 C272,72 302,56 326,52'
    ),
    budgetOfficer: makeSampleSignatureSvg(
      'E. Bautista',
      'M28,68 C48,18 68,26 56,74 C64,52 92,48 106,68 C120,84 142,36 164,56 C182,74 202,42 224,66 C252,78 286,52 320,60'
    ),
    budgetOfficerNew: makeSampleSignatureSvg(
      'E. Bautista-Cruz',
      'M24,72 C42,20 74,22 60,76 C72,44 102,46 118,68 C134,86 156,30 182,58 C198,74 228,36 254,66 C276,82 308,44 336,54'
    ),
    auditor: makeSampleSignatureSvg(
      'M. Navarro',
      'M22,78 C36,24 56,30 62,74 C76,34 94,32 104,72 C118,52 146,56 168,68 C196,80 230,38 268,62 C294,76 314,50 334,58'
    ),
    gm: makeSampleSignatureSvg(
      'A. Villanueva',
      'M30,78 C54,18 76,20 82,76 C64,58 108,52 132,64 C158,76 174,34 198,66 C220,84 252,40 284,64 C308,76 326,48 340,56'
    ),
  };

  function defaultProfiles() {
    return {
      'Department Head': {
        key: 'Department Head',
        fullName: 'Engr. Roberto Mendoza',
        role: 'Department Head',
        department: 'Engineering',
        email: 'depthead@leyeco.com',
        specimenSignature: null, // Intentionally null so First-Login modal showcases immediately
        registeredAt: null,
        simulateFirstLogin: false,
      },
      'Budget Officer': {
        key: 'Budget Officer',
        fullName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        email: 'budget@leyeco.com',
        specimenSignature: SAMPLE_SIGS.budgetOfficer,
        registeredAt: '2026-11-15 09:10 AM',
        simulateFirstLogin: false,
      },
      Auditor: {
        key: 'Auditor',
        fullName: 'Atty. Marco Navarro',
        role: 'Auditor',
        department: 'Finance / Internal Audit',
        email: 'auditor@leyeco.com',
        specimenSignature: SAMPLE_SIGS.auditor,
        registeredAt: '2026-11-16 02:20 PM',
        simulateFirstLogin: false,
      },
      'General Manager': {
        key: 'General Manager',
        fullName: 'Dir. Arturo Villanueva',
        role: 'General Manager',
        department: 'Administration',
        email: 'gm@leyeco.com',
        specimenSignature: SAMPLE_SIGS.gm,
        registeredAt: '2026-11-14 08:30 AM',
        simulateFirstLogin: false,
      },
    };
  }

  function defaultRequisitions() {
    return [
      {
        id: 101,
        controlNo: 'REQ-2026-014',
        requestor: 'Engr. Carlo Reyes',
        department: 'Engineering',
        purpose: 'Distribution line maintenance materials for Feeder 3',
        stage: 'Department Head',
        status: 'Pending Approval',
        createdAt: '2026-12-07 09:15 AM',
        items: [
          { desc: 'ACSR Conductor Wire #2', unit: 'meter', qty: 120, cost: 95 },
          { desc: 'Suspension Clamp Heavy Duty', unit: 'pc', qty: 20, cost: 240 },
          { desc: 'Pin Insulator 15kV', unit: 'pc', qty: 15, cost: 420 },
        ],
        approvalHistory: [],
      },
      {
        id: 102,
        controlNo: 'REQ-2026-017',
        requestor: 'Jomar Cabello',
        department: 'Technical / Operations',
        purpose: 'Emergency pole hardware replacement kit',
        stage: 'Department Head',
        status: 'Pending Approval',
        createdAt: '2026-12-08 08:05 AM',
        items: [
          { desc: 'Crossarm Steel Brace 28"', unit: 'pair', qty: 12, cost: 380 },
          { desc: 'Machine Bolt 5/8 x 12"', unit: 'pc', qty: 50, cost: 68 },
        ],
        approvalHistory: [],
      },
      {
        id: 103,
        controlNo: 'REQ-2026-015',
        requestor: 'Ana Mae Cruz',
        department: 'Finance',
        purpose: 'Billing office thermal receipt rolls and printer toner',
        stage: 'Budget Officer',
        status: 'Pending Approval',
        createdAt: '2026-12-06 01:40 PM',
        items: [
          { desc: 'Thermal Billing Roll 80mm', unit: 'box', qty: 10, cost: 850 },
          { desc: 'Laser Toner Cartridge TN-2380', unit: 'pc', qty: 2, cost: 3400 },
        ],
        approvalHistory: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            stage: 'Department Head',
            action: 'Approved',
            remarks: 'Verified urgent billing supplies inventory.',
            timestamp: '2026-12-06 03:18 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
        ],
      },
      {
        id: 104,
        controlNo: 'REQ-2026-018',
        requestor: 'Kristine Salgado',
        department: 'IT',
        purpose: 'Backup UPS units for SCADA telemetry workstations',
        stage: 'Auditor',
        status: 'Pending Approval',
        createdAt: '2026-12-05 10:12 AM',
        items: [
          { desc: 'APC Smart-UPS 1500VA', unit: 'unit', qty: 3, cost: 14500 },
          { desc: 'Surge Protector 6-Outlet', unit: 'pc', qty: 4, cost: 1250 },
        ],
        approvalHistory: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            stage: 'Department Head',
            action: 'Approved',
            remarks: 'Endorsed for substation telemetry uptime.',
            timestamp: '2026-12-05 01:25 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            stage: 'Budget Officer',
            action: 'Approved',
            remarks: 'Funds available under Q4 IT CapEx.',
            timestamp: '2026-12-06 10:04 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
        ],
      },
      {
        id: 105,
        controlNo: 'REQ-2026-016',
        requestor: 'Ramonito Villanueva',
        department: 'Warehouse',
        purpose: 'PPE and dielectric safety gear for stock & line crew',
        stage: 'General Manager',
        status: 'Pending Approval',
        createdAt: '2026-12-04 09:30 AM',
        items: [
          { desc: 'Dielectric Safety Boots', unit: 'pair', qty: 6, cost: 2450 },
          { desc: 'Insulated Lineman Gloves Class 2', unit: 'pair', qty: 4, cost: 3800 },
        ],
        approvalHistory: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            stage: 'Department Head',
            action: 'Approved',
            remarks: 'OSH compliance priority.',
            timestamp: '2026-12-04 11:45 AM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            stage: 'Budget Officer',
            action: 'Approved',
            remarks: 'Charged to Safety & Welfare budget.',
            timestamp: '2026-12-05 09:20 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
          {
            approverName: 'Atty. Marco Navarro',
            role: 'Auditor',
            stage: 'Auditor',
            action: 'Approved',
            remarks: 'Specifications and pricing audited.',
            timestamp: '2026-12-06 04:12 PM',
            signatureDataUrl: SAMPLE_SIGS.auditor,
          },
        ],
      },
    ];
  }

  function defaultChangeRequests() {
    return [
      {
        id: 1,
        roleKey: 'Budget Officer',
        approverName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        currentSignature: SAMPLE_SIGS.budgetOfficer,
        proposedName: 'Elena Bautista-Cruz',
        proposedSignature: SAMPLE_SIGS.budgetOfficerNew,
        reason: 'Updated legal surname following civil registry update.',
        status: 'pending',
        submittedAt: '2026-12-07 04:30 PM',
        reviewedAt: null,
      },
    ];
  }

  function defaultSigHistory() {
    return [
      {
        id: 1,
        roleKey: 'General Manager',
        approverName: 'Dir. Arturo Villanueva',
        role: 'General Manager',
        department: 'Administration',
        signatureDataUrl: SAMPLE_SIGS.gm,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: '2026-11-14 08:30 AM',
      },
      {
        id: 2,
        roleKey: 'Budget Officer',
        approverName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: '2026-11-15 09:10 AM',
      },
      {
        id: 3,
        roleKey: 'Auditor',
        approverName: 'Atty. Marco Navarro',
        role: 'Auditor',
        department: 'Finance / Internal Audit',
        signatureDataUrl: SAMPLE_SIGS.auditor,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: '2026-11-16 02:20 PM',
      },
    ];
  }

  function readJson(key, fallbackFactory) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        const initial = fallbackFactory();
        localStorage.setItem(key, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw);
    } catch (e) {
      return fallbackFactory();
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function formatNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function getProfiles() {
    return readJson(STORAGE_KEYS.PROFILES, defaultProfiles);
  }

  function getProfile(roleKey) {
    const profiles = getProfiles();
    if (!profiles[roleKey]) {
      const defaults = defaultProfiles();
      profiles[roleKey] = defaults[roleKey] || {
        key: roleKey,
        fullName: roleKey,
        role: roleKey,
        department: 'Administration',
        email: '',
        specimenSignature: null,
        registeredAt: null,
        simulateFirstLogin: false,
      };
      writeJson(STORAGE_KEYS.PROFILES, profiles);
    }

    // Sync name from current session user if matching role
    try {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
      if (current && current.role === roleKey && current.full_name && !profiles[roleKey].nameOverridden) {
        profiles[roleKey].fullName = current.full_name;
      }
    } catch (e) {
      // ignore invalid JSON
    }

    return profiles[roleKey];
  }

  function saveProfile(roleKey, updates) {
    const profiles = getProfiles();
    profiles[roleKey] = Object.assign({}, getProfile(roleKey), updates);
    writeJson(STORAGE_KEYS.PROFILES, profiles);
    return profiles[roleKey];
  }

  function registerInitialSignature(roleKey, signatureDataUrl) {
    const profile = saveProfile(roleKey, {
      specimenSignature: signatureDataUrl,
      registeredAt: formatNow(),
      simulateFirstLogin: false,
    });

    const history = getSigHistory();
    history.forEach((item) => {
      if (item.roleKey === roleKey && item.status === 'Active') {
        item.status = 'Archived';
      }
    });
    history.unshift({
      id: Date.now(),
      roleKey,
      approverName: profile.fullName,
      role: profile.role,
      department: profile.department,
      signatureDataUrl,
      status: 'Active',
      reason: 'Initial First-Login Specimen Registration',
      timestamp: formatNow(),
    });
    writeJson(STORAGE_KEYS.SIG_HISTORY, history);
    return profile;
  }

  function getRequisitions() {
    return readJson(STORAGE_KEYS.REQUISITIONS, defaultRequisitions);
  }

  function saveRequisitions(list) {
    writeJson(STORAGE_KEYS.REQUISITIONS, list);
  }

  function getChangeRequests() {
    return readJson(STORAGE_KEYS.CHANGE_REQUESTS, defaultChangeRequests);
  }

  function submitChangeRequest({ roleKey, proposedName, reason, proposedSignature }) {
    const profile = getProfile(roleKey);
    const list = getChangeRequests();
    const request = {
      id: Date.now(),
      roleKey,
      approverName: profile.fullName,
      role: profile.role,
      department: profile.department,
      currentSignature: profile.specimenSignature,
      proposedName: (proposedName || '').trim(),
      proposedSignature,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: formatNow(),
      reviewedAt: null,
    };
    list.unshift(request);
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);
    return request;
  }

  function reviewChangeRequest(requestId, decision) {
    const list = getChangeRequests();
    const idx = list.findIndex((r) => r.id === requestId);
    if (idx === -1) return null;

    const req = list[idx];
    req.status = decision === 'approve' ? 'approved' : 'rejected';
    req.reviewedAt = formatNow();
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);

    if (decision === 'approve') {
      const profile = getProfile(req.roleKey);
      const history = getSigHistory();

      // Archive previous active signature if present
      history.forEach((h) => {
        if (h.roleKey === req.roleKey && h.status === 'Active') {
          h.status = 'Archived';
        }
      });

      const nextName = req.proposedName ? req.proposedName : profile.fullName;
      saveProfile(req.roleKey, {
        fullName: nextName,
        nameOverridden: Boolean(req.proposedName),
        specimenSignature: req.proposedSignature,
        registeredAt: formatNow(),
        simulateFirstLogin: false,
      });

      history.unshift({
        id: Date.now() + 1,
        roleKey: req.roleKey,
        approverName: nextName,
        role: profile.role,
        department: profile.department,
        signatureDataUrl: req.proposedSignature,
        status: 'Active',
        reason: `Admin Approved Change Request: ${req.reason}`,
        timestamp: formatNow(),
      });
      writeJson(STORAGE_KEYS.SIG_HISTORY, history);
    }

    return req;
  }

  function getSigHistory() {
    return readJson(STORAGE_KEYS.SIG_HISTORY, defaultSigHistory);
  }

  /**
   * Attaches drawing behavior to an HTML5 <canvas> supporting mouse, touch, and stylus/pen.
   */
  function createSignaturePad(canvas, onChange) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    let isDrawing = false;
    let hasStrokes = false;
    let lastPoint = null;

    function prepareSurface() {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || canvas.width || 460;
      const height = rect.height || canvas.height || 170;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Paint crisp white paper background so exported PNG is always high contrast
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Signature baseline guide
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(20, height - 30);
      ctx.lineTo(width - 20, height - 30);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function getPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }

    function handlePointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      isDrawing = true;
      lastPoint = getPoint(e);

      ctx.beginPath();
      ctx.arc(lastPoint.x, lastPoint.y, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      hasStrokes = true;
      onChange?.(true);
    }

    function handlePointerMove(e) {
      if (!isDrawing) return;
      e.preventDefault();
      const current = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(current.x, current.y);
      ctx.stroke();
      lastPoint = current;
      hasStrokes = true;
    }

    function handlePointerUp(e) {
      if (!isDrawing) return;
      e.preventDefault();
      isDrawing = false;
      lastPoint = null;
    }

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerUp);

    prepareSurface();

    return {
      clear() {
        hasStrokes = false;
        prepareSurface();
        onChange?.(false);
      },
      resize() {
        if (!hasStrokes) {
          prepareSurface();
        }
      },
      isEmpty() {
        return !hasStrokes;
      },
      toDataURL() {
        return canvas.toDataURL('image/png');
      },
    };
  }

  global.LeyecoSignatureStore = {
    STORAGE_KEYS,
    STAGE_FLOW,
    formatNow,
    getProfiles,
    getProfile,
    saveProfile,
    registerInitialSignature,
    getRequisitions,
    saveRequisitions,
    getChangeRequests,
    submitChangeRequest,
    reviewChangeRequest,
    getSigHistory,
    createSignaturePad,
  };
})(window);
