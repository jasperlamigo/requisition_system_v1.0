(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    REQUISITIONS: 'leyeco_requisitions',
    USERS_SIGNATURES: 'leyeco_users_signatures',
    CHANGE_REQUESTS: 'leyeco_sig_change_requests_v1',
    SIG_HISTORY: 'leyeco_sig_history_v1',
    CURRENT_USER: 'leyeco_current_user',
  };

  /**
   * Official FM-PUR-05 6-slot signatory workflow order.
   */
  const SIGNATORY_SLOTS = [
    {
      slotKey: 'requested_by',
      stageName: 'Requestor',
      boxTitle: 'Requested by:',
      roleLabel: 'Name & Signature',
    },
    {
      slotKey: 'recommending_approval',
      stageName: 'Department Head',
      boxTitle: 'Recommending Approval:',
      roleLabel: 'Section Head/ Div. Head/Department Head',
    },
    {
      slotKey: 'inventory_checked',
      stageName: 'Warehouse Section Head',
      boxTitle: 'Inventory Checked:',
      roleLabel: 'Warehouse Section Head',
    },
    {
      slotKey: 'budget_approved',
      stageName: 'Budget Officer',
      boxTitle: 'Budget Approved:',
      roleLabel: 'Acctg. Div. Supervisor/Budget Officer',
    },
    {
      slotKey: 'checked_by',
      stageName: 'Auditor',
      boxTitle: 'Checked by:',
      roleLabel: 'Internal Auditor',
    },
    {
      slotKey: 'approved_by',
      stageName: 'General Manager',
      boxTitle: 'Approved By:',
      roleLabel: 'General Manager',
    },
  ];

  const STAGE_FLOW = [
    'Department Head',
    'Warehouse Section Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Canvassing',
  ];

  const ROLE_TO_SLOT = {
    Requestor: 'requested_by',
    'Department Head': 'recommending_approval',
    'Warehouse Section Head': 'inventory_checked',
    'Budget Officer': 'budget_approved',
    Auditor: 'checked_by',
    'General Manager': 'approved_by',
  };

  /**
   * Generates a crisp transparent-background cursive SVG signature data URL
   * so it floats cleanly right above the printed uppercase name on FM-PUR-05.
   */
  function makeSampleSignatureSvg(strokePath) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="96" viewBox="0 0 320 96">
      <path d="${strokePath}" fill="none" stroke="#0f172a" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const SAMPLE_SIGS = {
    requestor: makeSampleSignatureSvg(
      'M22,66 C38,20 58,24 52,68 C64,46 88,42 104,60 C120,76 144,30 168,54 C186,70 218,38 248,56 C272,68 292,46 304,50'
    ),
    deptHead: makeSampleSignatureSvg(
      'M20,68 C38,16 56,22 50,72 C52,82 76,36 96,46 C112,56 100,76 122,66 C144,54 162,24 176,62 C192,76 226,42 258,54 C280,62 296,48 308,44'
    ),
    warehouse: makeSampleSignatureSvg(
      'M18,64 C32,26 48,70 62,26 C74,66 94,24 110,64 C126,50 152,48 176,60 C200,72 232,34 264,54 C284,64 298,48 308,52'
    ),
    budgetOfficer: makeSampleSignatureSvg(
      'M24,62 C44,14 66,22 54,68 C64,46 92,42 108,62 C122,78 146,30 168,50 C186,68 210,36 234,60 C260,72 286,46 306,54'
    ),
    budgetOfficerNew: makeSampleSignatureSvg(
      'M20,66 C40,14 70,18 58,70 C70,38 100,42 118,62 C136,78 158,24 186,52 C204,68 232,30 258,60 C278,74 298,40 312,48'
    ),
    auditor: makeSampleSignatureSvg(
      'M18,70 C32,18 52,24 58,68 C74,28 92,26 104,66 C118,46 146,50 170,62 C198,74 232,32 268,56 C290,68 302,44 312,52'
    ),
    gm: makeSampleSignatureSvg(
      'M26,70 C50,14 72,18 78,68 C62,52 106,46 132,58 C158,70 176,28 200,60 C222,76 254,34 284,58 C298,68 308,44 314,50'
    ),
  };

  function formatNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDateOnly(dateObj = new Date()) {
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function createEmptySignatories(overrides = {}) {
    const base = {
      requested_by: {
        name: '',
        role_label: 'Name & Signature',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      recommending_approval: {
        name: 'Engr. Roberto Mendoza',
        role_label: 'Section Head/ Div. Head/Department Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      inventory_checked: {
        name: 'Ramonito Villanueva',
        role_label: 'Warehouse Section Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      budget_approved: {
        name: 'Elena Bautista',
        role_label: 'Acctg. Div. Supervisor/Budget Officer',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      checked_by: {
        name: 'Atty. Marco Navarro',
        role_label: 'Internal Auditor',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      approved_by: {
        name: 'Dir. Arturo Villanueva',
        role_label: 'General Manager',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
    };

    Object.keys(overrides).forEach((slotKey) => {
      if (base[slotKey]) {
        base[slotKey] = Object.assign({}, base[slotKey], overrides[slotKey]);
      }
    });

    return base;
  }

  function defaultUsersSignatures() {
    return {
      'Department Head': {
        key: 'Department Head',
        fullName: 'Engr. Roberto Mendoza',
        role: 'Department Head',
        roleLabel: 'Section Head/ Div. Head/Department Head',
        department: 'Engineering',
        email: 'depthead@leyeco.com',
        specimenSignature: null, // Null initially so First-Login modal showcases on dept_head.html
        registeredAt: null,
        simulateFirstLogin: false,
      },
      'Warehouse Section Head': {
        key: 'Warehouse Section Head',
        fullName: 'Ramonito Villanueva',
        role: 'Warehouse Section Head',
        roleLabel: 'Warehouse Section Head',
        department: 'Warehouse',
        email: 'warehouse@leyeco.com',
        specimenSignature: SAMPLE_SIGS.warehouse,
        registeredAt: 'Nov 14, 2026, 09:45 AM',
        simulateFirstLogin: false,
      },
      'Budget Officer': {
        key: 'Budget Officer',
        fullName: 'Elena Bautista',
        role: 'Budget Officer',
        roleLabel: 'Acctg. Div. Supervisor/Budget Officer',
        department: 'Finance',
        email: 'budget@leyeco.com',
        specimenSignature: SAMPLE_SIGS.budgetOfficer,
        registeredAt: 'Nov 15, 2026, 09:10 AM',
        simulateFirstLogin: false,
      },
      Auditor: {
        key: 'Auditor',
        fullName: 'Atty. Marco Navarro',
        role: 'Auditor',
        roleLabel: 'Internal Auditor',
        department: 'Finance / Internal Audit',
        email: 'auditor@leyeco.com',
        specimenSignature: SAMPLE_SIGS.auditor,
        registeredAt: 'Nov 16, 2026, 02:20 PM',
        simulateFirstLogin: false,
      },
      'General Manager': {
        key: 'General Manager',
        fullName: 'Dir. Arturo Villanueva',
        role: 'General Manager',
        roleLabel: 'General Manager',
        department: 'Administration',
        email: 'gm@leyeco.com',
        specimenSignature: SAMPLE_SIGS.gm,
        registeredAt: 'Nov 14, 2026, 08:30 AM',
        simulateFirstLogin: false,
      },
    };
  }

  function defaultRequisitions() {
    return [
      {
        id: 101,
        rf_control_no: 'RF-2026-001',
        date: 'Dec 07, 2026',
        department: 'Engineering',
        requestor: 'Engr. Carlo Reyes',
        purpose: 'Distribution line preventive maintenance and Feeder 3 conductor replacement',
        current_stage: 'Department Head',
        status: 'Pending Approval',
        items: [
          {
            qty: 120,
            unit: 'meter',
            description: 'ACSR Conductor Wire #2 AWG',
            est_unit_cost: 95,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Urgent line rehab',
          },
          {
            qty: 20,
            unit: 'pc',
            description: 'Suspension Clamp Heavy Duty Aluminum',
            est_unit_cost: 240,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Standard NEA spec',
          },
          {
            qty: 15,
            unit: 'pc',
            description: 'Pin Insulator 15kV Porcelain',
            est_unit_cost: 420,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Replacement spares',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Engr. Carlo Reyes',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 07, 2026, 09:15 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Carlo Reyes',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted official FM-PUR-05 requisition for Feeder 3 maintenance.',
            timestamp: 'Dec 07, 2026, 09:15 AM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
        ],
      },
      {
        id: 102,
        rf_control_no: 'RF-2026-002',
        date: 'Dec 06, 2026',
        department: 'Finance',
        requestor: 'Ana Mae Cruz',
        purpose: 'Monthly billing operations thermal receipt rolls and laser toner replenishment',
        current_stage: 'Warehouse Section Head',
        status: 'Pending Approval',
        items: [
          {
            qty: 10,
            unit: 'box',
            description: 'Thermal Billing Roll 80mm x 70mm',
            est_unit_cost: 850,
            warehouse_inventory: '2 boxes',
            balance_for_purchase: '8 boxes',
            remarks: 'For main & area tellers',
          },
          {
            qty: 3,
            unit: 'pc',
            description: 'Laser Toner Cartridge TN-2380 (Original)',
            est_unit_cost: 3400,
            warehouse_inventory: '0 pc',
            balance_for_purchase: '3 pcs',
            remarks: 'Billing printer backup',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Ana Mae Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 06, 2026, 01:40 PM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 06, 2026, 03:18 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Ana Mae Cruz',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted for Q4 billing cycle.',
            timestamp: 'Dec 06, 2026, 01:40 PM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Verified urgent billing supplies requirement.',
            timestamp: 'Dec 06, 2026, 03:18 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
        ],
      },
      {
        id: 103,
        rf_control_no: 'RF-2026-003',
        date: 'Dec 05, 2026',
        department: 'IT',
        requestor: 'Kristine Salgado',
        purpose: 'Uninterruptible Power Supply (UPS) units for SCADA substation monitoring terminals',
        current_stage: 'Budget Officer',
        status: 'Pending Approval',
        items: [
          {
            qty: 3,
            unit: 'unit',
            description: 'Smart-UPS 1500VA / 1000W Pure Sinewave',
            est_unit_cost: 14500,
            warehouse_inventory: '0 unit',
            balance_for_purchase: '3 units',
            remarks: 'Critical SCADA uptime',
          },
          {
            qty: 4,
            unit: 'pc',
            description: 'Heavy-Duty Surge Protector 6-Outlet',
            est_unit_cost: 1250,
            warehouse_inventory: '1 pc',
            balance_for_purchase: '3 pcs',
            remarks: 'Server rack protection',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Kristine Salgado',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 05, 2026, 10:12 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 05, 2026, 01:25 PM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 05, 2026, 04:05 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Endorsed for substation telemetry uptime.',
            timestamp: 'Dec 05, 2026, 01:25 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Checked stockroom: 0 UPS and 1 surge protector available.',
            timestamp: 'Dec 05, 2026, 04:05 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
        ],
      },
      {
        id: 104,
        rf_control_no: 'RF-2026-004',
        date: 'Dec 04, 2026',
        department: 'Warehouse',
        requestor: 'Juan Dela Cruz',
        purpose: 'Dielectric PPE and safety equipment for distribution line maintenance crews',
        current_stage: 'Auditor',
        status: 'Pending Approval',
        items: [
          {
            qty: 6,
            unit: 'pair',
            description: 'Dielectric Safety Boots (ASTM F2413)',
            est_unit_cost: 2450,
            warehouse_inventory: '0 pair',
            balance_for_purchase: '6 pairs',
            remarks: 'OSH compliance',
          },
          {
            qty: 4,
            unit: 'pair',
            description: 'Insulated Lineman Rubber Gloves Class 2',
            est_unit_cost: 3800,
            warehouse_inventory: '0 pair',
            balance_for_purchase: '4 pairs',
            remarks: '17kV max use rating',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 04, 2026, 09:30 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 04, 2026, 11:45 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 04, 2026, 02:10 PM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Elena Bautista',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 05, 2026, 09:20 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'OSH compliance priority.',
            timestamp: 'Dec 04, 2026, 11:45 AM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Zero stock on hand; full quantity for purchase.',
            timestamp: 'Dec 04, 2026, 02:10 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            slotKey: 'budget_approved',
            action: 'Approved',
            remarks: 'Charged to Safety & Welfare budget code 510-04.',
            timestamp: 'Dec 05, 2026, 09:20 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
        ],
      },
      {
        id: 105,
        rf_control_no: 'RF-2026-005',
        date: 'Dec 03, 2026',
        department: 'Administration',
        requestor: 'Juan Dela Cruz',
        purpose: 'Annual substation transformer oil dielectric testing & filtration kit',
        current_stage: 'General Manager',
        status: 'Pending Approval',
        items: [
          {
            qty: 2,
            unit: 'drum',
            description: 'Inhibited Insulating Transformer Oil (200L)',
            est_unit_cost: 28500,
            warehouse_inventory: '0 drum',
            balance_for_purchase: '2 drums',
            remarks: 'IEC 60296 compliant',
          },
          {
            qty: 1,
            unit: 'set',
            description: 'Oil Sampling Syringe & Test Bottle Kit',
            est_unit_cost: 6400,
            warehouse_inventory: '0 set',
            balance_for_purchase: '1 set',
            remarks: 'For Tunga Substation',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 03, 2026, 08:50 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 03, 2026, 10:30 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 03, 2026, 01:45 PM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Elena Bautista',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 04, 2026, 09:15 AM',
            status: 'signed',
          },
          checked_by: {
            name: 'Atty. Marco Navarro',
            signature_data_url: SAMPLE_SIGS.auditor,
            signed_at: 'Dec 05, 2026, 03:40 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Scheduled substation PM.',
            timestamp: 'Dec 03, 2026, 10:30 AM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Verified no drums remaining in warehouse.',
            timestamp: 'Dec 03, 2026, 01:45 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            slotKey: 'budget_approved',
            action: 'Approved',
            remarks: 'Covered under Substation Maintenance CapEx.',
            timestamp: 'Dec 04, 2026, 09:15 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
          {
            approverName: 'Atty. Marco Navarro',
            role: 'Auditor',
            slotKey: 'checked_by',
            action: 'Approved',
            remarks: 'Pricing and technical specs verified compliant.',
            timestamp: 'Dec 05, 2026, 03:40 PM',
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
        submittedAt: 'Dec 07, 2026, 04:30 PM',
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
        timestamp: 'Nov 14, 2026, 08:30 AM',
      },
      {
        id: 2,
        roleKey: 'Warehouse Section Head',
        approverName: 'Ramonito Villanueva',
        role: 'Warehouse Section Head',
        department: 'Warehouse',
        signatureDataUrl: SAMPLE_SIGS.warehouse,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: 'Nov 14, 2026, 09:45 AM',
      },
      {
        id: 3,
        roleKey: 'Budget Officer',
        approverName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: 'Nov 15, 2026, 09:10 AM',
      },
      {
        id: 4,
        roleKey: 'Auditor',
        approverName: 'Atty. Marco Navarro',
        role: 'Auditor',
        department: 'Finance / Internal Audit',
        signatureDataUrl: SAMPLE_SIGS.auditor,
        status: 'Active',
        reason: 'Initial specimen registration upon onboarding',
        timestamp: 'Nov 16, 2026, 02:20 PM',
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

  function computeRequisitionTotal(req) {
    return (req?.items || []).reduce((sum, item) => {
      const qty = Number(item.qty ?? 0);
      const cost = Number(item.est_unit_cost ?? item.cost ?? 0);
      return sum + qty * cost;
    }, 0);
  }

  /* --------------------------------------------------------------------------
   * Users & Signatures Registry (`leyeco_users_signatures`)
   * ----------------------------------------------------------------------- */
  function getProfiles() {
    const stored = readJson(STORAGE_KEYS.USERS_SIGNATURES, defaultUsersSignatures);
    const defaults = defaultUsersSignatures();
    let changed = false;
    Object.keys(defaults).forEach((k) => {
      if (!stored[k]) {
        stored[k] = defaults[k];
        changed = true;
      }
    });
    if (changed) writeJson(STORAGE_KEYS.USERS_SIGNATURES, stored);
    return stored;
  }

  function getProfile(roleKey) {
    const profiles = getProfiles();
    if (!profiles[roleKey]) {
      profiles[roleKey] = {
        key: roleKey,
        fullName: roleKey,
        role: roleKey,
        roleLabel: roleKey,
        department: 'Administration',
        email: '',
        specimenSignature: null,
        registeredAt: null,
        simulateFirstLogin: false,
      };
      writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
    }

    try {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
      if (current && current.role === roleKey && current.full_name && !profiles[roleKey].nameOverridden) {
        profiles[roleKey].fullName = current.full_name;
      }
    } catch (e) {
      // ignore
    }

    return profiles[roleKey];
  }

  function saveProfile(roleKey, updates) {
    const profiles = getProfiles();
    profiles[roleKey] = Object.assign({}, getProfile(roleKey), updates);
    writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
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

  /* --------------------------------------------------------------------------
   * Requisitions CRUD (`leyeco_requisitions`)
   * ----------------------------------------------------------------------- */
  function getRequisitions() {
    return readJson(STORAGE_KEYS.REQUISITIONS, defaultRequisitions);
  }

  function saveRequisitions(list) {
    writeJson(STORAGE_KEYS.REQUISITIONS, list);
  }

  function getRequisitionById(id) {
    return getRequisitions().find((r) => Number(r.id) === Number(id)) || null;
  }

  function createRequisition({
    requestorName,
    department,
    purpose,
    items,
    signatureDataUrl,
    submittedByRole = null,
  }) {
    const list = getRequisitions();
    const year = new Date().getFullYear();
    const nextSeq = list.length + 1;
    const rfControlNo = `RF-${year}-${String(nextSeq).padStart(3, '0')}`;
    const nowText = formatNow();

    const profiles = getProfiles();
    const cleanItems = (items || []).map((item) => ({
      qty: Number(item.qty || 1),
      unit: (item.unit || '').trim(),
      description: (item.description || item.desc || '').trim(),
      est_unit_cost: Number(item.est_unit_cost ?? item.cost ?? 0),
      warehouse_inventory: (item.warehouse_inventory || '').trim(),
      balance_for_purchase: (item.balance_for_purchase || '').trim(),
      remarks: (item.remarks || '').trim(),
    }));

    const newReq = {
      id: Date.now(),
      rf_control_no: rfControlNo,
      date: formatDateOnly(),
      department,
      requestor: requestorName,
      submitted_by_role: submittedByRole || null,
      purpose,
      current_stage: 'Department Head',
      status: 'Pending Approval',
      items: cleanItems,
      signatories: createEmptySignatories({
        requested_by: {
          name: requestorName,
          signature_data_url: signatureDataUrl,
          signed_at: nowText,
          status: 'signed',
        },
        recommending_approval: {
          name: profiles['Department Head']?.fullName || 'Engr. Roberto Mendoza',
        },
        inventory_checked: {
          name: profiles['Warehouse Section Head']?.fullName || 'Ramonito Villanueva',
        },
        budget_approved: {
          name: profiles['Budget Officer']?.fullName || 'Elena Bautista',
        },
        checked_by: {
          name: profiles['Auditor']?.fullName || 'Atty. Marco Navarro',
        },
        approved_by: {
          name: profiles['General Manager']?.fullName || 'Dir. Arturo Villanueva',
        },
      }),
      approval_history: [
        {
          approverName: requestorName,
          role: 'Requestor',
          slotKey: 'requested_by',
          action: 'Submitted & Signed',
          remarks: 'Requisition submitted via FM-PUR-05.',
          timestamp: nowText,
          signatureDataUrl,
        },
      ],
    };

    list.unshift(newReq);
    saveRequisitions(list);
    return newReq;
  }

  function approveAndSignRequisition({ reqId, roleKey, signatureDataUrl, remarks, updatedItems }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const profile = getProfile(roleKey);
    const slotKey = ROLE_TO_SLOT[roleKey];
    const nowText = formatNow();
    const isFinal = roleKey === 'General Manager';
    const nextStageIdx = STAGE_FLOW.indexOf(roleKey) + 1;
    const nextStage = STAGE_FLOW[nextStageIdx] || 'BAC Canvassing';

    if (Array.isArray(updatedItems) && updatedItems.length === req.items.length) {
      req.items = req.items.map((item, idx) =>
        Object.assign({}, item, {
          warehouse_inventory: updatedItems[idx].warehouse_inventory ?? item.warehouse_inventory,
          balance_for_purchase: updatedItems[idx].balance_for_purchase ?? item.balance_for_purchase,
          remarks: updatedItems[idx].remarks ?? item.remarks,
        })
      );
    }

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: profile.fullName,
        signature_data_url: signatureDataUrl,
        signed_at: nowText,
        status: 'signed',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: profile.fullName,
      role: roleKey,
      slotKey,
      action: isFinal ? 'Final Approved' : 'Approved',
      remarks:
        (remarks || '').trim() ||
        (isFinal ? 'Final internal approval granted.' : `Signed and forwarded to ${nextStage}.`),
      timestamp: nowText,
      signatureDataUrl,
    });

    req.current_stage = nextStage;
    if (isFinal) {
      req.status = 'Approved';
    }

    saveRequisitions(list);
    return req;
  }

  function disapproveRequisition({ reqId, roleKey, remarks }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const profile = getProfile(roleKey);
    const slotKey = ROLE_TO_SLOT[roleKey];
    const nowText = formatNow();

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: profile.fullName,
        signature_data_url: null,
        signed_at: nowText,
        status: 'disapproved',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: profile.fullName,
      role: roleKey,
      slotKey,
      action: 'Disapproved & Returned',
      remarks: (remarks || '').trim(),
      timestamp: nowText,
      signatureDataUrl: null,
    });

    req.status = 'Returned';
    req.current_stage = 'Returned to Requestor';

    saveRequisitions(list);
    return req;
  }

  /* --------------------------------------------------------------------------
   * Change Requests & Signature Audit History
   * ----------------------------------------------------------------------- */
  function getChangeRequests() {
    return readJson(STORAGE_KEYS.CHANGE_REQUESTS, defaultChangeRequests);
  }

  function submitChangeRequest({ roleKey, approverName, department, proposedName, reason, proposedSignature }) {
    const profile = getProfile(roleKey);
    const list = getChangeRequests();
    const request = {
      id: Date.now(),
      roleKey,
      approverName: approverName || profile.fullName,
      role: profile.role || roleKey,
      department: department || profile.department,
      currentSignature: profile.specimenSignature || null,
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

  /* --------------------------------------------------------------------------
   * Cross-Tab Live Sync Subscription (`window` `storage` event)
   * ----------------------------------------------------------------------- */
  function subscribeToStorage(callback) {
    const watched = new Set(Object.values(STORAGE_KEYS));
    const handler = (event) => {
      if (!event.key || watched.has(event.key)) {
        callback(event.key);
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  /* --------------------------------------------------------------------------
   * HTML5 <canvas> Signature Pad (Mouse, Touch & Stylus — Transparent PNG Export)
   * ----------------------------------------------------------------------- */
  function createSignaturePad(canvas, onChange) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    let isDrawing = false;
    let hasStrokes = false;
    let lastPoint = null;

    function prepareSurface() {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || canvas.width || 460;
      const height = rect.height || canvas.height || 165;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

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
      ctx.arc(lastPoint.x, lastPoint.y, 1.35, 0, Math.PI * 2);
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

  const StoreAPI = {
    STORAGE_KEYS,
    SIGNATORY_SLOTS,
    STAGE_FLOW,
    ROLE_TO_SLOT,
    formatNow,
    formatDateOnly,
    computeRequisitionTotal,
    getProfiles,
    getProfile,
    saveProfile,
    registerInitialSignature,
    getRequisitions,
    saveRequisitions,
    getRequisitionById,
    createRequisition,
    approveAndSignRequisition,
    disapproveRequisition,
    getChangeRequests,
    submitChangeRequest,
    reviewChangeRequest,
    getSigHistory,
    subscribeToStorage,
    createSignaturePad,
  };

  global.LeyecoRequisitionStore = StoreAPI;
  // Backward-compatible alias for Admin Dashboard & existing modules
  global.LeyecoSignatureStore = StoreAPI;
})(window);
