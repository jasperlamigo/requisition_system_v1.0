<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

$currentUser = requireAuth();

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success'      => true,
            'requisitions' => fetchAllRequisitions($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));

    if ($action === 'create') {
        $requestorName   = trim((string) ($input['requestorName'] ?? $currentUser['full_name']));
        $department      = trim((string) ($input['department'] ?? $currentUser['department']));
        $purpose         = trim((string) ($input['purpose'] ?? ''));
        $sigDataUrl      = trim((string) ($input['signatureDataUrl'] ?? ''));
        $submittedByRole = isset($input['submittedByRole']) && $input['submittedByRole'] !== ''
            ? trim((string) $input['submittedByRole'])
            : (string) $currentUser['role'];
        $rawItems        = is_array($input['items'] ?? null) ? $input['items'] : [];

        if ($requestorName === '' || $department === '' || $purpose === '' || empty($rawItems)) {
            jsonResponse(['success' => false, 'error' => 'Requestor, department, purpose, and at least one item are required.'], 400);
        }

        $pdo->beginTransaction();

        // Generate unique sequential control number RF-YYYY-NNN
        $year = (new DateTimeImmutable('now'))->format('Y');
        $prefix = "RF-{$year}-";
        $seqStmt = $pdo->prepare('SELECT control_no FROM requisitions WHERE control_no LIKE :pfx ORDER BY id DESC LIMIT 1');
        $seqStmt->execute([':pfx' => $prefix . '%']);
        $lastCode = (string) ($seqStmt->fetchColumn() ?: '');
        $nextNum = 1;
        if (preg_match('/-(\d+)$/', $lastCode, $m)) {
            $nextNum = ((int) $m[1]) + 1;
        } else {
            $nextNum = ((int) $pdo->query('SELECT COUNT(*) FROM requisitions')->fetchColumn()) + 1;
        }
        $controlNo = sprintf('RF-%s-%03d', $year, $nextNum);

        // Ensure strict uniqueness
        $chkStmt = $pdo->prepare('SELECT COUNT(*) FROM requisitions WHERE control_no = :cno');
        while (true) {
            $chkStmt->execute([':cno' => $controlNo]);
            if ((int) $chkStmt->fetchColumn() === 0) {
                break;
            }
            $nextNum++;
            $controlNo = sprintf('RF-%s-%03d', $year, $nextNum);
        }

        $profiles = fetchAllProfiles($pdo);
        $nowText = formatDisplayNow();
        $dateText = formatDisplayDate();

        $signatories = buildEmptySignatoriesArray([
            'requested_by' => [
                'name'               => $requestorName,
                'signature_data_url' => $sigDataUrl ?: null,
                'signed_at'          => $nowText,
                'status'             => 'signed',
            ],
            'recommending_approval' => ['name' => $profiles['Department Head']['fullName'] ?? 'Engr. Roberto Mendoza'],
            'inventory_checked'     => ['name' => $profiles['Warehouse Section Head']['fullName'] ?? 'Ramonito Villanueva'],
            'budget_approved'       => ['name' => $profiles['Budget Officer']['fullName'] ?? 'Elena Bautista'],
            'checked_by'            => ['name' => $profiles['Auditor']['fullName'] ?? 'Atty. Marco Navarro'],
            'approved_by'           => ['name' => $profiles['General Manager']['fullName'] ?? 'Dir. Arturo Villanueva'],
        ]);

        $totalAmount = 0.0;
        $cleanItems = [];
        foreach ($rawItems as $it) {
            if (!is_array($it)) {
                continue;
            }
            $desc = trim((string) ($it['description'] ?? $it['desc'] ?? ''));
            if ($desc === '') {
                continue;
            }
            $qty = max(0.01, (float) ($it['qty'] ?? 1));
            $cost = max(0.0, (float) ($it['est_unit_cost'] ?? $it['cost'] ?? 0));
            $sub = $qty * $cost;
            $totalAmount += $sub;
            $cleanItems[] = [
                'qty'                  => $qty,
                'unit'                 => trim((string) ($it['unit'] ?? 'pc')) ?: 'pc',
                'description'          => $desc,
                'est_unit_cost'        => $cost,
                'subtotal'             => $sub,
                'warehouse_inventory'  => trim((string) ($it['warehouse_inventory'] ?? '')),
                'balance_for_purchase' => trim((string) ($it['balance_for_purchase'] ?? '')),
                'remarks'              => trim((string) ($it['remarks'] ?? '')),
            ];
        }

        if (empty($cleanItems)) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'At least one valid line item is required.'], 400);
        }

        $insReq = $pdo->prepare(
            'INSERT INTO requisitions
             (control_no, req_date, requestor_id, requestor_name, submitted_by_role, department, recommended_approver, current_stage, purpose, total_amount, status, signatories_json)
             VALUES (:cno, :rdate, :uid, :rname, :sub_role, :dept, :rec_app, :stage, :purpose, :total, :status, :sigs)'
        );
        $insReq->execute([
            ':cno'      => $controlNo,
            ':rdate'    => $dateText,
            ':uid'      => (int) $currentUser['id'],
            ':rname'    => $requestorName,
            ':sub_role' => $submittedByRole,
            ':dept'     => $department,
            ':rec_app'  => $profiles['Department Head']['fullName'] ?? 'Engr. Roberto Mendoza',
            ':stage'    => 'Department Head',
            ':purpose'  => $purpose,
            ':total'    => $totalAmount,
            ':status'   => 'Pending Approval',
            ':sigs'     => json_encode($signatories, JSON_UNESCAPED_UNICODE),
        ]);
        $reqId = (int) $pdo->lastInsertId();

        $insItem = $pdo->prepare(
            'INSERT INTO requisition_items
             (requisition_id, sort_order, description, unit, quantity, est_unit_cost, subtotal, warehouse_inventory, balance_for_purchase, remarks)
             VALUES (:rid, :ord, :desc, :unit, :qty, :cost, :sub, :wh, :bal, :rem)'
        );
        foreach ($cleanItems as $idx => $ci) {
            $insItem->execute([
                ':rid'  => $reqId,
                ':ord'  => $idx,
                ':desc' => $ci['description'],
                ':unit' => $ci['unit'],
                ':qty'  => $ci['qty'],
                ':cost' => $ci['est_unit_cost'],
                ':sub'  => $ci['subtotal'],
                ':wh'   => $ci['warehouse_inventory'],
                ':bal'  => $ci['balance_for_purchase'],
                ':rem'  => $ci['remarks'],
            ]);
        }

        $pdo->prepare(
            'INSERT INTO approval_logs
             (requisition_id, approver_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aid, :aname, :role, :slot, :stage, :action, :rem, :sig, :disp)'
        )->execute([
            ':rid'    => $reqId,
            ':aid'    => (int) $currentUser['id'],
            ':aname'  => $requestorName,
            ':role'   => 'Requestor',
            ':slot'   => 'requested_by',
            ':stage'  => 'Requestor',
            ':action' => 'Submitted & Signed',
            ':rem'    => 'Requisition submitted via FM-PUR-05.',
            ':sig'    => $sigDataUrl ?: null,
            ':disp'   => $nowText,
        ]);

        insertNotification(
            $pdo,
            'Department Head',
            "New Requisition {$controlNo}",
            "{$requestorName} ({$department}) submitted FM-PUR-05 awaiting Department Head signature.",
            'requisition',
            $controlNo
        );

        $pdo->commit();

        jsonResponse([
            'success'       => true,
            'requisitions'  => fetchAllRequisitions($pdo),
            'notifications' => fetchAllNotifications($pdo),
            'created_id'    => $reqId,
            'control_no'    => $controlNo,
        ], 201);
    }

    if ($action === 'approve') {
        $reqId = (int) ($input['reqId'] ?? 0);
        $controlNoInput = trim((string) ($input['controlNo'] ?? ''));
        $roleKey = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $sigDataUrl = trim((string) ($input['signatureDataUrl'] ?? ''));
        $remarks = trim((string) ($input['remarks'] ?? ''));
        $updatedItems = is_array($input['updatedItems'] ?? null) ? $input['updatedItems'] : null;

        $allowedApprovers = ['department head', 'warehouse section head', 'warehouse head', 'budget officer', 'auditor', 'general manager', 'approvals queue', 'admin'];
        if (!in_array(strtolower((string) $currentUser['role']), $allowedApprovers, true)) {
            jsonResponse(['success' => false, 'error' => 'Unauthorized to approve requisitions.'], 403);
        }

        $pdo->beginTransaction();

        $find = $reqId > 0
            ? $pdo->prepare('SELECT * FROM requisitions WHERE id = :id LIMIT 1')
            : $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
        $find->execute($reqId > 0 ? [':id' => $reqId] : [':cno' => $controlNoInput]);
        $reqRow = $find->fetch();
        if (!$reqRow && $controlNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
            $find2->execute([':cno' => $controlNoInput]);
            $reqRow = $find2->fetch();
        }
        if (!$reqRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Requisition not found.'], 404);
        }

        $rid = (int) $reqRow['id'];
        $profiles = fetchAllProfiles($pdo);
        $approverName = $profiles[$roleKey]['fullName'] ?? $currentUser['full_name'];
        if ($sigDataUrl === '' && !empty($profiles[$roleKey]['specimenSignature'])) {
            $sigDataUrl = (string) $profiles[$roleKey]['specimenSignature'];
        }

        if (is_array($updatedItems)) {
            $itemRowsStmt = $pdo->prepare('SELECT id FROM requisition_items WHERE requisition_id = :rid ORDER BY sort_order ASC, id ASC');
            $itemRowsStmt->execute([':rid' => $rid]);
            $itemIds = $itemRowsStmt->fetchAll(PDO::FETCH_COLUMN);
            $updItemStmt = $pdo->prepare(
                'UPDATE requisition_items
                 SET warehouse_inventory = :wh, balance_for_purchase = :bal, remarks = :rem
                 WHERE id = :iid'
            );
            foreach ($itemIds as $idx => $iid) {
                if (isset($updatedItems[$idx]) && is_array($updatedItems[$idx])) {
                    $updItemStmt->execute([
                        ':wh'  => trim((string) ($updatedItems[$idx]['warehouse_inventory'] ?? '')),
                        ':bal' => trim((string) ($updatedItems[$idx]['balance_for_purchase'] ?? '')),
                        ':rem' => trim((string) ($updatedItems[$idx]['remarks'] ?? '')),
                        ':iid' => (int) $iid,
                    ]);
                }
            }
        }

        $slotKey = ROLE_TO_SIGNATORY_SLOT[$roleKey] ?? null;
        $nowText = formatDisplayNow();
        $isFinal = ($roleKey === 'General Manager');
        $stageIdx = array_search($roleKey, STAGE_FLOW_LIST, true);
        $nextStage = ($stageIdx !== false && isset(STAGE_FLOW_LIST[$stageIdx + 1]))
            ? STAGE_FLOW_LIST[$stageIdx + 1]
            : 'BAC Canvassing';

        $signatories = decodeJsonCol($reqRow['signatories_json'], buildEmptySignatoriesArray());
        if ($slotKey && isset($signatories[$slotKey])) {
            $signatories[$slotKey]['name'] = $approverName;
            $signatories[$slotKey]['signature_data_url'] = $sigDataUrl ?: null;
            $signatories[$slotKey]['signed_at'] = $nowText;
            $signatories[$slotKey]['status'] = 'signed';
        }

        $nextStatus = $isFinal ? 'Approved' : (string) $reqRow['status'];

        $pdo->prepare(
            'UPDATE requisitions
             SET current_stage = :stage, status = :status, signatories_json = :sigs
             WHERE id = :id'
        )->execute([
            ':stage'  => $nextStage,
            ':status' => $nextStatus,
            ':sigs'   => json_encode($signatories, JSON_UNESCAPED_UNICODE),
            ':id'     => $rid,
        ]);

        $finalRemarks = $remarks !== ''
            ? $remarks
            : ($isFinal ? 'Final internal approval granted.' : "Signed and forwarded to {$nextStage}.");

        $pdo->prepare(
            'INSERT INTO approval_logs
             (requisition_id, approver_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aid, :aname, :role, :slot, :stage, :action, :rem, :sig, :disp)'
        )->execute([
            ':rid'    => $rid,
            ':aid'    => (int) $currentUser['id'],
            ':aname'  => $approverName,
            ':role'   => $roleKey,
            ':slot'   => $slotKey,
            ':stage'  => $roleKey,
            ':action' => $isFinal ? 'Final Approved' : 'Approved',
            ':rem'    => $finalRemarks,
            ':sig'    => $sigDataUrl ?: null,
            ':disp'   => $nowText,
        ]);

        $cno = (string) $reqRow['control_no'];
        $notifTarget = $nextStage === 'BAC Canvassing' ? 'BAC Secretary' : $nextStage;
        insertNotification(
            $pdo,
            $notifTarget,
            $isFinal ? "{$cno} Approved by GM" : "{$cno} Signed ({$roleKey})",
            $isFinal
                ? "{$approverName} signed Final Approval for {$cno}. Ready for BAC Canvassing."
                : "{$approverName} ({$roleKey}) signed {$cno}. Forwarded to {$nextStage}.",
            'signature',
            $cno
        );
        insertNotification(
            $pdo,
            'Requestor',
            $isFinal ? "{$cno} Ready for BAC" : "{$cno} Signed by {$roleKey}",
            $isFinal
                ? "Your requisition {$cno} received General Manager final signature."
                : "Your requisition {$cno} was approved by {$approverName} ({$roleKey}).",
            'signature',
            $cno
        );

        $pdo->commit();

        jsonResponse([
            'success'       => true,
            'requisitions'  => fetchAllRequisitions($pdo),
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'disapprove') {
        $reqId = (int) ($input['reqId'] ?? 0);
        $controlNoInput = trim((string) ($input['controlNo'] ?? ''));
        $roleKey = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $remarks = trim((string) ($input['remarks'] ?? ''));

        $allowedApprovers = ['department head', 'warehouse section head', 'warehouse head', 'budget officer', 'auditor', 'general manager', 'approvals queue', 'admin'];
        if (!in_array(strtolower((string) $currentUser['role']), $allowedApprovers, true)) {
            jsonResponse(['success' => false, 'error' => 'Unauthorized to return/disapprove requisitions.'], 403);
        }

        $pdo->beginTransaction();

        $find = $reqId > 0
            ? $pdo->prepare('SELECT * FROM requisitions WHERE id = :id LIMIT 1')
            : $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
        $find->execute($reqId > 0 ? [':id' => $reqId] : [':cno' => $controlNoInput]);
        $reqRow = $find->fetch();
        if (!$reqRow && $controlNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
            $find2->execute([':cno' => $controlNoInput]);
            $reqRow = $find2->fetch();
        }
        if (!$reqRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Requisition not found.'], 404);
        }

        $rid = (int) $reqRow['id'];
        $profiles = fetchAllProfiles($pdo);
        $approverName = $profiles[$roleKey]['fullName'] ?? $currentUser['full_name'];
        $slotKey = ROLE_TO_SIGNATORY_SLOT[$roleKey] ?? null;
        $nowText = formatDisplayNow();

        $signatories = decodeJsonCol($reqRow['signatories_json'], buildEmptySignatoriesArray());
        if ($slotKey && isset($signatories[$slotKey])) {
            $signatories[$slotKey]['name'] = $approverName;
            $signatories[$slotKey]['signature_data_url'] = null;
            $signatories[$slotKey]['signed_at'] = $nowText;
            $signatories[$slotKey]['status'] = 'disapproved';
        }

        $pdo->prepare(
            "UPDATE requisitions
             SET current_stage = 'Returned to Requestor', status = 'Returned', signatories_json = :sigs
             WHERE id = :id"
        )->execute([
            ':sigs' => json_encode($signatories, JSON_UNESCAPED_UNICODE),
            ':id'   => $rid,
        ]);

        $pdo->prepare(
            'INSERT INTO approval_logs
             (requisition_id, approver_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aid, :aname, :role, :slot, :stage, :action, :rem, NULL, :disp)'
        )->execute([
            ':rid'    => $rid,
            ':aid'    => (int) $currentUser['id'],
            ':aname'  => $approverName,
            ':role'   => $roleKey,
            ':slot'   => $slotKey,
            ':stage'  => $roleKey,
            ':action' => 'Disapproved & Returned',
            ':rem'    => $remarks,
            ':disp'   => $nowText,
        ]);

        $cno = (string) $reqRow['control_no'];
        insertNotification(
            $pdo,
            'Requestor',
            "{$cno} Disapproved / Returned",
            "{$approverName} ({$roleKey}) returned {$cno}" . ($remarks !== '' ? ": {$remarks}" : '.'),
            'warning',
            $cno
        );

        $pdo->commit();

        jsonResponse([
            'success'       => true,
            'requisitions'  => fetchAllRequisitions($pdo),
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'resubmit') {
        $reqId          = (int) ($input['reqId'] ?? 0);
        $controlNoInput = trim((string) ($input['controlNo'] ?? ''));
        $requestorName  = trim((string) ($input['requestorName'] ?? $currentUser['full_name']));
        $department     = trim((string) ($input['department'] ?? $currentUser['department']));
        $purpose        = trim((string) ($input['purpose'] ?? ''));
        $sigDataUrl     = trim((string) ($input['signatureDataUrl'] ?? ''));
        $rawItems       = is_array($input['items'] ?? null) ? $input['items'] : [];

        if ($purpose === '' || empty($rawItems)) {
            jsonResponse(['success' => false, 'error' => 'Purpose and at least one item are required to resubmit.'], 400);
        }

        $pdo->beginTransaction();

        $find = $reqId > 0
            ? $pdo->prepare('SELECT * FROM requisitions WHERE id = :id LIMIT 1')
            : $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
        $find->execute($reqId > 0 ? [':id' => $reqId] : [':cno' => $controlNoInput]);
        $reqRow = $find->fetch();
        if (!$reqRow && $controlNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
            $find2->execute([':cno' => $controlNoInput]);
            $reqRow = $find2->fetch();
        }
        if (!$reqRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Requisition not found for resubmission.'], 404);
        }

        $currStatus = strtolower((string) $reqRow['status']);
        if (!in_array($currStatus, ['returned', 'disapproved', 'cancelled', 'pending approval'], true)) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Only Returned, Disapproved, or Pending requisitions can be revised and resubmitted.'], 400);
        }

        $rid = (int) $reqRow['id'];
        $cno = (string) $reqRow['control_no'];
        $profiles = fetchAllProfiles($pdo);
        $nowText = formatDisplayNow();
        $dateText = formatDisplayDate();

        $totalAmount = 0.0;
        $cleanItems = [];
        foreach ($rawItems as $it) {
            if (!is_array($it)) {
                continue;
            }
            $desc = trim((string) ($it['description'] ?? $it['desc'] ?? ''));
            if ($desc === '') {
                continue;
            }
            $qty = max(0.01, (float) ($it['qty'] ?? 1));
            $cost = max(0.0, (float) ($it['est_unit_cost'] ?? $it['cost'] ?? 0));
            $sub = $qty * $cost;
            $totalAmount += $sub;
            $cleanItems[] = [
                'qty'           => $qty,
                'unit'          => trim((string) ($it['unit'] ?? 'pc')) ?: 'pc',
                'description'   => $desc,
                'est_unit_cost' => $cost,
                'subtotal'      => $sub,
                'remarks'       => trim((string) ($it['remarks'] ?? '')),
            ];
        }

        if (empty($cleanItems)) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'At least one valid line item is required.'], 400);
        }

        $signatories = buildEmptySignatoriesArray([
            'requested_by' => [
                'name'               => $requestorName,
                'signature_data_url' => $sigDataUrl ?: null,
                'signed_at'          => $nowText,
                'status'             => 'signed',
            ],
            'recommending_approval' => ['name' => $profiles['Department Head']['fullName'] ?? 'Engr. Roberto Mendoza'],
            'inventory_checked'     => ['name' => $profiles['Warehouse Section Head']['fullName'] ?? 'Ramonito Villanueva'],
            'budget_approved'       => ['name' => $profiles['Budget Officer']['fullName'] ?? 'Elena Bautista'],
            'checked_by'            => ['name' => $profiles['Auditor']['fullName'] ?? 'Atty. Marco Navarro'],
            'approved_by'           => ['name' => $profiles['General Manager']['fullName'] ?? 'Dir. Arturo Villanueva'],
        ]);

        $pdo->prepare(
            "UPDATE requisitions
             SET req_date = :rdate,
                 requestor_name = :rname,
                 department = :dept,
                 current_stage = 'Department Head',
                 purpose = :purpose,
                 total_amount = :total,
                 status = 'Pending Approval',
                 signatories_json = :sigs
             WHERE id = :id"
        )->execute([
            ':rdate'   => $dateText,
            ':rname'   => $requestorName,
            ':dept'    => $department,
            ':purpose' => $purpose,
            ':total'   => $totalAmount,
            ':sigs'    => json_encode($signatories, JSON_UNESCAPED_UNICODE),
            ':id'      => $rid,
        ]);

        $pdo->prepare('DELETE FROM requisition_items WHERE requisition_id = :rid')->execute([':rid' => $rid]);

        $insItem = $pdo->prepare(
            "INSERT INTO requisition_items
             (requisition_id, sort_order, description, unit, quantity, est_unit_cost, subtotal, warehouse_inventory, balance_for_purchase, remarks)
             VALUES (:rid, :ord, :desc, :unit, :qty, :cost, :sub, '', '', :rem)"
        );
        foreach ($cleanItems as $idx => $ci) {
            $insItem->execute([
                ':rid'  => $rid,
                ':ord'  => $idx,
                ':desc' => $ci['description'],
                ':unit' => $ci['unit'],
                ':qty'  => $ci['qty'],
                ':cost' => $ci['est_unit_cost'],
                ':sub'  => $ci['subtotal'],
                ':rem'  => $ci['remarks'],
            ]);
        }

        $pdo->prepare(
            'INSERT INTO approval_logs
             (requisition_id, approver_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aid, :aname, :role, :slot, :stage, :action, :rem, :sig, :disp)'
        )->execute([
            ':rid'    => $rid,
            ':aid'    => (int) $currentUser['id'],
            ':aname'  => $requestorName,
            ':role'   => 'Requestor',
            ':slot'   => 'requested_by',
            ':stage'  => 'Requestor',
            ':action' => 'Revised & Resubmitted',
            ':rem'    => 'Updated items/purpose and re-signed FM-PUR-05 for Department Head review.',
            ':sig'    => $sigDataUrl ?: null,
            ':disp'   => $nowText,
        ]);

        insertNotification(
            $pdo,
            'Department Head',
            "Resubmitted Requisition {$cno}",
            "{$requestorName} ({$department}) revised and resubmitted {$cno} for Department Head approval.",
            'requisition',
            $cno
        );

        $pdo->commit();

        jsonResponse([
            'success'       => true,
            'requisitions'  => fetchAllRequisitions($pdo),
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'cancel') {
        $reqId          = (int) ($input['reqId'] ?? 0);
        $controlNoInput = trim((string) ($input['controlNo'] ?? ''));
        $remarks        = trim((string) ($input['remarks'] ?? '')) ?: 'Withdrawn / cancelled by requestor.';

        $pdo->beginTransaction();

        $find = $reqId > 0
            ? $pdo->prepare('SELECT * FROM requisitions WHERE id = :id LIMIT 1')
            : $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
        $find->execute($reqId > 0 ? [':id' => $reqId] : [':cno' => $controlNoInput]);
        $reqRow = $find->fetch();
        if (!$reqRow && $controlNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
            $find2->execute([':cno' => $controlNoInput]);
            $reqRow = $find2->fetch();
        }
        if (!$reqRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Requisition not found.'], 404);
        }

        $currStatus = strtolower((string) $reqRow['status']);
        if (in_array($currStatus, ['approved', 'completed', 'in procurement'], true)) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Finalized or completed requisitions cannot be cancelled.'], 400);
        }

        $rid = (int) $reqRow['id'];
        $cno = (string) $reqRow['control_no'];
        $nowText = formatDisplayNow();

        $pdo->prepare(
            "UPDATE requisitions
             SET status = 'Cancelled', current_stage = 'Cancelled by Requestor'
             WHERE id = :id"
        )->execute([':id' => $rid]);

        $pdo->prepare(
            'INSERT INTO approval_logs
             (requisition_id, approver_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aid, :aname, :role, NULL, :stage, :action, :rem, NULL, :disp)'
        )->execute([
            ':rid'    => $rid,
            ':aid'    => (int) $currentUser['id'],
            ':aname'  => $currentUser['full_name'],
            ':role'   => $currentUser['role'],
            ':stage'  => $currentUser['role'],
            ':action' => 'Cancelled / Withdrawn',
            ':rem'    => $remarks,
            ':disp'   => $nowText,
        ]);

        $pdo->commit();

        jsonResponse([
            'success'       => true,
            'requisitions'  => fetchAllRequisitions($pdo),
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported requisition action.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while processing requisition.'], 500);
}
