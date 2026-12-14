<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

/**
 * Shared MySQL query & serialization helpers matching LeyecoRequisitionStore data contracts.
 */

const STAGE_FLOW_LIST = [
    'Department Head',
    'Warehouse Section Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Canvassing',
];

const ROLE_TO_SIGNATORY_SLOT = [
    'Requestor'              => 'requested_by',
    'Department Head'        => 'recommending_approval',
    'Warehouse Section Head' => 'inventory_checked',
    'Budget Officer'         => 'budget_approved',
    'Auditor'                => 'checked_by',
    'General Manager'        => 'approved_by',
];

const BAC_COMMITTEE_SLOTS_LIST = [
    ['key' => 'BAC Secretary',   'label' => 'BAC Secretary / TWG',      'defaultName' => 'Clarissa Lim'],
    ['key' => 'BAC Member',      'label' => 'BAC Committee Member 1',   'defaultName' => 'Engr. Dennis Ramos'],
    ['key' => 'BAC Member 2',    'label' => 'BAC Committee Member 2',   'defaultName' => 'Engr. Raul Santos'],
    ['key' => 'BAC Chairperson', 'label' => 'BAC Chairperson',          'defaultName' => 'Atty. Sofia Gomez'],
];

function decodeJsonCol(?string $raw, array $fallback = []): array
{
    if ($raw === null || trim($raw) === '') {
        return $fallback;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $fallback;
}

function fetchAllProfiles(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM role_signatures ORDER BY role_key ASC');
    $profiles = [];
    foreach ($stmt->fetchAll() as $row) {
        $key = (string) $row['role_key'];
        $profiles[$key] = [
            'key'                => $key,
            'fullName'           => $row['full_name'],
            'role'               => $key,
            'roleLabel'          => $row['role_label'],
            'department'         => $row['department'],
            'gender'             => $row['gender'] ?: 'male',
            'email'              => $row['email'] ?: '',
            'specimenSignature'  => $row['specimen_signature'] ?: null,
            'nameOverridden'     => (bool) $row['name_overridden'],
            'simulateFirstLogin' => (bool) $row['simulate_first_login'],
            'registeredAt'       => $row['registered_at'] ?: null,
        ];
    }
    return $profiles;
}

function fetchAllRequisitions(PDO $pdo): array
{
    $reqsStmt = $pdo->query('SELECT * FROM requisitions ORDER BY id DESC');
    $reqRows = $reqsStmt->fetchAll();
    if (!$reqRows) {
        return [];
    }

    $itemsByReq = [];
    $itemsStmt = $pdo->query('SELECT * FROM requisition_items ORDER BY requisition_id ASC, sort_order ASC, id ASC');
    foreach ($itemsStmt->fetchAll() as $it) {
        $rid = (int) $it['requisition_id'];
        $itemsByReq[$rid][] = [
            'qty'                  => (float) $it['quantity'],
            'unit'                 => $it['unit'],
            'description'          => $it['description'],
            'est_unit_cost'        => (float) $it['est_unit_cost'],
            'warehouse_inventory'  => (string) ($it['warehouse_inventory'] ?? ''),
            'balance_for_purchase' => (string) ($it['balance_for_purchase'] ?? ''),
            'remarks'              => (string) ($it['remarks'] ?? ''),
        ];
    }

    $logsByReq = [];
    $logsStmt = $pdo->query('SELECT * FROM approval_logs ORDER BY requisition_id ASC, id ASC');
    foreach ($logsStmt->fetchAll() as $lg) {
        $rid = (int) $lg['requisition_id'];
        $tsDisplay = trim((string) ($lg['acted_at_display'] ?? ''));
        if ($tsDisplay === '' && !empty($lg['acted_at'])) {
            $tsDisplay = (new DateTimeImmutable((string) $lg['acted_at']))->format('M d, Y, h:i A');
        }
        $logsByReq[$rid][] = [
            'approverName'     => $lg['approver_name'] ?: ($lg['stage'] ?: 'Approver'),
            'role'             => $lg['role_name'] ?: ($lg['stage'] ?: 'Approver'),
            'slotKey'          => $lg['slot_key'] ?: null,
            'action'           => $lg['action'],
            'remarks'          => (string) ($lg['remarks'] ?? ''),
            'timestamp'        => $tsDisplay,
            'signatureDataUrl' => $lg['signature_data_url'] ?: null,
        ];
    }

    $out = [];
    foreach ($reqRows as $r) {
        $rid = (int) $r['id'];
        $dateStr = trim((string) ($r['req_date'] ?? ''));
        if ($dateStr === '' && !empty($r['created_at'])) {
            $dateStr = (new DateTimeImmutable((string) $r['created_at']))->format('M d, Y');
        }
        $sigs = decodeJsonCol($r['signatories_json'] ?? null, []);
        if (empty($sigs)) {
            $sigs = buildEmptySignatoriesArray([
                'requested_by' => ['name' => $r['requestor_name'] ?: 'Requestor'],
            ]);
        }

        $out[] = [
            'id'                => $rid,
            'rf_control_no'     => $r['control_no'],
            'date'              => $dateStr,
            'department'        => $r['department'],
            'requestor'         => $r['requestor_name'] ?: 'Staff Requestor',
            'submitted_by_role' => $r['submitted_by_role'] ?: null,
            'purpose'           => $r['purpose'],
            'current_stage'     => $r['current_stage'],
            'status'            => $r['status'],
            'items'             => $itemsByReq[$rid] ?? [],
            'signatories'       => $sigs,
            'approval_history'  => $logsByReq[$rid] ?? [],
        ];
    }
    return $out;
}

function fetchChangeRequests(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM signature_change_requests ORDER BY id DESC');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'                => (int) $row['id'],
            'roleKey'           => $row['role_key'],
            'approverName'      => $row['approver_name'],
            'role'              => $row['role_name'],
            'department'        => $row['department'],
            'currentSignature'  => $row['current_signature'] ?: null,
            'proposedName'      => $row['proposed_name'] ?: '',
            'proposedSignature' => $row['proposed_signature'],
            'reason'            => $row['reason'],
            'status'            => $row['status'],
            'submittedAt'       => $row['submitted_at'],
            'reviewedAt'        => $row['reviewed_at'] ?: null,
        ];
    }
    return $out;
}

function fetchSignatureHistory(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM signature_history ORDER BY id DESC');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'               => (int) $row['id'],
            'roleKey'          => $row['role_key'],
            'approverName'     => $row['approver_name'],
            'role'             => $row['role_name'],
            'department'       => $row['department'],
            'signatureDataUrl' => $row['signature_data_url'],
            'status'           => $row['status'],
            'reason'           => $row['reason'],
            'timestamp'        => $row['recorded_at'],
        ];
    }
    return $out;
}

function fetchAllAocs(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM aocs ORDER BY id DESC');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'                 => (int) $row['id'],
            'reqNo'              => $row['req_no'],
            'reqId'              => $row['req_id'] ? (int) $row['req_id'] : (int) $row['id'],
            'department'         => $row['department'],
            'requestor'          => $row['requestor'],
            'purpose'            => $row['purpose'],
            'status'             => $row['status'],
            'returnRemarks'      => (string) ($row['return_remarks'] ?? ''),
            'requiredSignatures' => (int) $row['required_signatures'],
            'suppliers'          => decodeJsonCol($row['suppliers_json'], []),
            'quotations'         => decodeJsonCol($row['quotations_json'], []),
            'signatures'         => decodeJsonCol($row['signatures_json'], []),
            'history'            => decodeJsonCol($row['history_json'], []),
            'updatedAt'          => $row['updated_display'] ?: formatDisplayNow(),
        ];
    }
    return $out;
}

function fetchAllPurchaseOrders(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM purchase_orders ORDER BY id DESC');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'                  => (int) $row['id'],
            'reqNo'               => $row['req_no'],
            'poNo'                => (string) ($row['po_no'] ?? ''),
            'supplier'            => $row['supplier'],
            'supplierContact'     => (string) ($row['supplier_contact'] ?? ''),
            'terms'               => (string) ($row['terms'] ?? ''),
            'deliveryPlace'       => (string) ($row['delivery_place'] ?? ''),
            'department'          => $row['department'],
            'purpose'             => $row['purpose'],
            'status'              => $row['status'],
            'items'               => decodeJsonCol($row['items_json'], []),
            'receivedItems'       => $row['received_items_json'] ? decodeJsonCol($row['received_items_json'], []) : null,
            'receivingRemarks'    => $row['receiving_remarks'] ?: null,
            'preparedByName'      => $row['prepared_by_name'] ?: null,
            'preparedBySignature' => $row['prepared_by_signature'] ?: null,
            'approvedByName'      => $row['approved_by_name'] ?: null,
            'approvedBySignature' => $row['approved_by_signature'] ?: null,
            'createdAt'           => $row['created_display'] ?: formatDisplayNow(),
            'issuedAt'            => $row['issued_display'] ?: null,
            'completedDate'       => $row['completed_date'] ?: null,
        ];
    }
    return $out;
}

function fetchAllArchiveRecords(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM archive_records ORDER BY id DESC');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'                   => (int) $row['id'],
            'reqNo'                => $row['req_no'],
            'poNo'                 => $row['po_no'],
            'department'           => $row['department'],
            'requestor'            => $row['requestor'],
            'purpose'              => $row['purpose'],
            'supplier'             => $row['supplier'],
            'supplierContact'      => (string) ($row['supplier_contact'] ?? ''),
            'terms'                => (string) ($row['terms'] ?? ''),
            'completedDate'        => $row['completed_date'],
            'amount'               => (float) $row['amount'],
            'remarks'              => (string) ($row['remarks'] ?? ''),
            'warehouseByName'      => $row['warehouse_by_name'],
            'warehouseBySignature' => $row['warehouse_by_signature'] ?: null,
            'receivedItems'        => decodeJsonCol($row['received_items_json'], []),
            'status'               => $row['status'],
        ];
    }
    return $out;
}

function fetchAllNotifications(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM notifications ORDER BY id DESC LIMIT 100');
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[] = [
            'id'         => (int) $row['id'],
            'targetRole' => $row['target_role'],
            'title'      => $row['title'],
            'message'    => $row['message'],
            'type'       => $row['type'],
            'ref'        => (string) ($row['ref_code'] ?? ''),
            'timestamp'  => $row['timestamp_display'],
            'read'       => (bool) $row['is_read'],
            'readAt'     => $row['read_at_display'] ?: null,
        ];
    }
    return $out;
}

function fetchFullSystemState(PDO $pdo, array $currentUser): array
{
    return [
        'success'        => true,
        'user'           => $currentUser,
        'profiles'       => fetchAllProfiles($pdo),
        'requisitions'   => fetchAllRequisitions($pdo),
        'changeRequests' => fetchChangeRequests($pdo),
        'sigHistory'     => fetchSignatureHistory($pdo),
        'aocs'           => fetchAllAocs($pdo),
        'purchaseOrders' => fetchAllPurchaseOrders($pdo),
        'archive'        => fetchAllArchiveRecords($pdo),
        'notifications'  => fetchAllNotifications($pdo),
    ];
}
