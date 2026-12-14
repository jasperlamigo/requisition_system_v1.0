<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

$currentUser = requireAuth(['Warehouse Head', 'Warehouse Section Head', 'Admin']);

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success'        => true,
            'purchaseOrders' => fetchAllPurchaseOrders($pdo),
            'archive'        => fetchAllArchiveRecords($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));

    if ($action === 'complete_delivery') {
        $poId = (int) ($input['poId'] ?? 0);
        $poNoInput = trim((string) ($input['poNo'] ?? ''));
        $receivedItems = is_array($input['receivedItems'] ?? null) ? $input['receivedItems'] : [];
        $remarks = trim((string) ($input['remarks'] ?? '')) ?: 'Verified complete against Purchase Order.';
        $receivedBy = trim((string) ($input['receivedBy'] ?? ''));

        $pdo->beginTransaction();

        $poRow = null;
        if ($poId > 0) {
            $find = $pdo->prepare('SELECT * FROM purchase_orders WHERE id = :id LIMIT 1');
            $find->execute([':id' => $poId]);
            $poRow = $find->fetch();
        }
        if (!$poRow && $poNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM purchase_orders WHERE po_no = :pno LIMIT 1');
            $find2->execute([':pno' => $poNoInput]);
            $poRow = $find2->fetch();
        }
        if (!$poRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Purchase Order not found for receiving.'], 404);
        }

        $profiles = fetchAllProfiles($pdo);
        $samples = getDefaultSampleSignatures();
        $whProf = $profiles['Warehouse Head'] ?? null;

        $receiverName = $receivedBy !== '' ? $receivedBy : ($whProf['fullName'] ?? $currentUser['full_name']);
        $receiverSig = $whProf['specimenSignature'] ?? $samples['warehouse'];
        $completedDate = formatDisplayDate();

        $poItems = decodeJsonCol($poRow['items_json'], []);
        if (empty($receivedItems)) {
            $receivedItems = $poItems;
        }

        $amount = 0.0;
        foreach ($poItems as $it) {
            $qty = (float) ($it['qty'] ?? $it['orderedQty'] ?? 0);
            $price = (float) ($it['unitPrice'] ?? 0);
            $amount += $qty * $price;
        }

        $pdo->prepare(
            "UPDATE purchase_orders
             SET status = 'Completed & Archived',
                 completed_date = :cdate,
                 receiving_remarks = :rem,
                 received_items_json = :ritems
             WHERE id = :id"
        )->execute([
            ':cdate'  => $completedDate,
            ':rem'    => $remarks,
            ':ritems' => json_encode($receivedItems, JSON_UNESCAPED_UNICODE),
            ':id'     => (int) $poRow['id'],
        ]);

        // Lookup requestor name from requisitions if available
        $reqStmt = $pdo->prepare('SELECT requestor_name FROM requisitions WHERE control_no = :cno LIMIT 1');
        $reqStmt->execute([':cno' => $poRow['req_no']]);
        $requestorName = (string) ($reqStmt->fetchColumn() ?: 'Staff Requestor');

        $poNo = (string) ($poRow['po_no'] ?: $poRow['req_no']);

        $pdo->prepare(
            "INSERT INTO archive_records
             (req_no, po_no, department, requestor, purpose, supplier, supplier_contact, terms, completed_date, amount, remarks, warehouse_by_name, warehouse_by_signature, received_items_json, status)
             VALUES (:rno, :pno, :dept, :req, :purpose, :sup, :contact, :terms, :cdate, :amt, :rem, :wh_name, :wh_sig, :ritems, 'Completed & Archived')"
        )->execute([
            ':rno'     => $poRow['req_no'],
            ':pno'     => $poNo,
            ':dept'    => $poRow['department'],
            ':req'     => $requestorName,
            ':purpose' => $poRow['purpose'],
            ':sup'     => $poRow['supplier'],
            ':contact' => (string) ($poRow['supplier_contact'] ?: 'Verified LEYECO Vendor'),
            ':terms'   => (string) ($poRow['terms'] ?: 'Net 30'),
            ':cdate'   => $completedDate,
            ':amt'     => $amount,
            ':rem'     => $remarks,
            ':wh_name' => $receiverName,
            ':wh_sig'  => $receiverSig,
            ':ritems'  => json_encode($receivedItems, JSON_UNESCAPED_UNICODE),
        ]);
        $archiveId = (int) $pdo->lastInsertId();

        $pdo->prepare(
            "UPDATE requisitions
             SET status = 'Completed', current_stage = 'Completed & Archived'
             WHERE control_no = :cno"
        )->execute([':cno' => $poRow['req_no']]);

        insertNotification(
            $pdo,
            'Requestor',
            "Delivery Completed: {$poNo}",
            "{$poNo} ({$poRow['req_no']}) received cleanly at Warehouse and moved to Archive.",
            'delivery',
            (string) $poRow['req_no']
        );
        insertNotification(
            $pdo,
            'Purchaser',
            "PO Delivered & Closed: {$poNo}",
            "{$poRow['supplier']} delivery for {$poNo} has been logged & archived by Warehouse.",
            'delivery',
            $poNo
        );

        $pdo->commit();

        jsonResponse([
            'success'        => true,
            'archive_id'     => $archiveId,
            'purchaseOrders' => fetchAllPurchaseOrders($pdo),
            'archive'        => fetchAllArchiveRecords($pdo),
            'requisitions'   => fetchAllRequisitions($pdo),
            'notifications'  => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'partial_delivery') {
        $poId          = (int) ($input['poId'] ?? 0);
        $poNoInput     = trim((string) ($input['poNo'] ?? ''));
        $receivedItems = is_array($input['receivedItems'] ?? null) ? $input['receivedItems'] : [];
        $remarks       = trim((string) ($input['remarks'] ?? '')) ?: 'Partial delivery logged; remaining items on backorder.';
        $receivedBy    = trim((string) ($input['receivedBy'] ?? $currentUser['full_name']));

        $pdo->beginTransaction();

        $poRow = null;
        if ($poId > 0) {
            $find = $pdo->prepare('SELECT * FROM purchase_orders WHERE id = :id LIMIT 1');
            $find->execute([':id' => $poId]);
            $poRow = $find->fetch();
        }
        if (!$poRow && $poNoInput !== '') {
            $find2 = $pdo->prepare('SELECT * FROM purchase_orders WHERE po_no = :pno LIMIT 1');
            $find2->execute([':pno' => $poNoInput]);
            $poRow = $find2->fetch();
        }
        if (!$poRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Purchase Order not found for partial delivery.'], 404);
        }

        $nowText = formatDisplayNow();
        $poNo = (string) ($poRow['po_no'] ?: $poRow['req_no']);
        $prevRemarks = trim((string) ($poRow['receiving_remarks'] ?? ''));
        $logLine = "[{$nowText} • {$receivedBy}] {$remarks}";
        $combinedRemarks = $prevRemarks !== '' ? "{$prevRemarks} | {$logLine}" : $logLine;

        $pdo->prepare(
            "UPDATE purchase_orders
             SET status = 'Partially Delivered',
                 receiving_remarks = :rem,
                 received_items_json = :ritems
             WHERE id = :id"
        )->execute([
            ':rem'    => $combinedRemarks,
            ':ritems' => json_encode($receivedItems, JSON_UNESCAPED_UNICODE),
            ':id'     => (int) $poRow['id'],
        ]);

        $pdo->prepare(
            "UPDATE requisitions
             SET current_stage = 'Warehouse Partial Delivery (Backorder)'
             WHERE control_no = :cno AND status <> 'Completed'"
        )->execute([':cno' => $poRow['req_no']]);

        $backorderCount = 0;
        foreach ($receivedItems as $ri) {
            $ord = (float) ($ri['orderedQty'] ?? $ri['qty'] ?? 0);
            $rec = (float) ($ri['receivedQty'] ?? 0);
            if ($rec < $ord) {
                $backorderCount++;
            }
        }

        insertNotification(
            $pdo,
            'Purchaser',
            "Partial Delivery Logged: {$poNo}",
            "{$poNo} ({$poRow['supplier']}): partial receipt recorded by {$receivedBy} ({$backorderCount} item(s) still on backorder).",
            'warning',
            $poNo
        );
        insertNotification(
            $pdo,
            'Requestor',
            "Partial Delivery: {$poNo}",
            "Warehouse logged a partial delivery for {$poNo} ({$poRow['req_no']}). Remaining balance stays open for supplier backorder.",
            'delivery',
            (string) $poRow['req_no']
        );

        $pdo->commit();

        jsonResponse([
            'success'        => true,
            'purchaseOrders' => fetchAllPurchaseOrders($pdo),
            'requisitions'   => fetchAllRequisitions($pdo),
            'notifications'  => fetchAllNotifications($pdo),
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported warehouse action.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while logging delivery.'], 500);
}
