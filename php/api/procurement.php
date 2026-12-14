<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';
require_once __DIR__ . '/../config/mailer.php';

$currentUser = requireAuth(['Purchaser', 'Admin']);

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success'        => true,
            'purchaseOrders' => fetchAllPurchaseOrders($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));

    if ($action === 'generate_po') {
        $poId = (int) ($input['poAwardId'] ?? 0);
        $reqNo = trim((string) ($input['reqNo'] ?? ''));
        $supplier = trim((string) ($input['supplier'] ?? ''));
        $custom = is_array($input['customDetails'] ?? null) ? $input['customDetails'] : [];

        $pdo->beginTransaction();

        $poRow = null;
        if ($poId > 0) {
            $find = $pdo->prepare('SELECT * FROM purchase_orders WHERE id = :id LIMIT 1');
            $find->execute([':id' => $poId]);
            $poRow = $find->fetch();
        }
        if (!$poRow && $reqNo !== '' && $supplier !== '') {
            $find2 = $pdo->prepare('SELECT * FROM purchase_orders WHERE req_no = :rno AND LOWER(supplier) = LOWER(:sup) LIMIT 1');
            $find2->execute([':rno' => $reqNo, ':sup' => $supplier]);
            $poRow = $find2->fetch();
        }
        if (!$poRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Purchase Order award not found.'], 404);
        }

        $poNo = trim((string) ($poRow['po_no'] ?? ''));
        if ($poNo === '') {
            $year = (new DateTimeImmutable('now'))->format('Y');
            $issuedCount = (int) $pdo->query("SELECT COUNT(*) FROM purchase_orders WHERE po_no <> ''")->fetchColumn();
            $nextNum = $issuedCount + 1;
            $poNo = sprintf('PO-%s-%03d', $year, $nextNum);

            $chk = $pdo->prepare('SELECT COUNT(*) FROM purchase_orders WHERE po_no = :pno');
            while (true) {
                $chk->execute([':pno' => $poNo]);
                if ((int) $chk->fetchColumn() === 0) {
                    break;
                }
                $nextNum++;
                $poNo = sprintf('PO-%s-%03d', $year, $nextNum);
            }
        }

        $profiles = fetchAllProfiles($pdo);
        $samples = getDefaultSampleSignatures();

        $supplierContact = !empty($custom['supplierContact'])
            ? trim((string) $custom['supplierContact'])
            : ((string) $poRow['supplier_contact'] ?: 'Verified LEYECO Vendor on file');
        $terms = !empty($custom['terms'])
            ? trim((string) $custom['terms'])
            : ((string) $poRow['terms'] ?: 'Net 30');
        $deliveryPlace = !empty($custom['deliveryPlace'])
            ? trim((string) $custom['deliveryPlace'])
            : ((string) $poRow['delivery_place'] ?: 'LEYECO III Central Warehouse, Tunga, Leyte');

        $preparedByName = !empty($custom['preparedByName'])
            ? trim((string) $custom['preparedByName'])
            : ($profiles['Purchaser']['fullName'] ?? $currentUser['full_name']);
        $preparedBySig = !empty($custom['preparedBySignature'])
            ? (string) $custom['preparedBySignature']
            : ($profiles['Purchaser']['specimenSignature'] ?? $samples['purchaser']);
        $approvedByName = $profiles['General Manager']['fullName'] ?? 'Dir. Arturo Villanueva';
        $approvedBySig = $profiles['General Manager']['specimenSignature'] ?? $samples['gm'];
        $nowText = formatDisplayNow();

        $pdo->prepare(
            "UPDATE purchase_orders
             SET po_no = :pno,
                 supplier_contact = :contact,
                 terms = :terms,
                 delivery_place = :place,
                 status = 'PO Issued',
                 prepared_by_name = :prep_name,
                 prepared_by_signature = :prep_sig,
                 approved_by_name = :app_name,
                 approved_by_signature = :app_sig,
                 issued_display = :idisp
             WHERE id = :id"
        )->execute([
            ':pno'       => $poNo,
            ':contact'   => $supplierContact,
            ':terms'     => $terms,
            ':place'     => $deliveryPlace,
            ':prep_name' => $preparedByName,
            ':prep_sig'  => $preparedBySig,
            ':app_name'  => $approvedByName,
            ':app_sig'   => $approvedBySig,
            ':idisp'     => $nowText,
            ':id'        => (int) $poRow['id'],
        ]);

        $pdo->prepare("UPDATE requisitions SET current_stage = 'Warehouse Receiving' WHERE control_no = :cno")
            ->execute([':cno' => $poRow['req_no']]);

        insertNotification(
            $pdo,
            'Warehouse Head',
            "Purchase Order Issued: {$poNo}",
            "{$poNo} ({$poRow['req_no']}) issued to {$poRow['supplier']}. Prepare for delivery logging.",
            'delivery',
            $poNo
        );
        insertNotification(
            $pdo,
            'Requestor',
            "PO Issued: {$poNo}",
            "Procurement issued {$poNo} for {$poRow['req_no']} ({$poRow['supplier']}).",
            'info',
            $poNo
        );

        $pdo->commit();

        jsonResponse([
            'success'        => true,
            'po_no'          => $poNo,
            'purchaseOrders' => fetchAllPurchaseOrders($pdo),
            'requisitions'   => fetchAllRequisitions($pdo),
            'notifications'  => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'dispatch_po_email') {
        $poId = (int) ($input['poId'] ?? 0);
        $poNoInput = trim((string) ($input['poNo'] ?? ''));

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
            jsonResponse(['success' => false, 'error' => 'Purchase Order not found for email dispatch.'], 404);
        }

        $poNo = (string) ($poRow['po_no'] ?: 'PO-DRAFT');
        $supplier = (string) $poRow['supplier'];
        $contact = (string) ($poRow['supplier_contact'] ?: '');
        $items = decodeJsonCol($poRow['items_json'], []);

        $total = 0.0;
        $lines = [];
        foreach ($items as $idx => $it) {
            $qty = (float) ($it['qty'] ?? 1);
            $price = (float) ($it['unitPrice'] ?? 0);
            $sub = $qty * $price;
            $total += $sub;
            $lines[] = sprintf(
                "  %d. %s — %s %s @ PHP %s = PHP %s",
                $idx + 1,
                (string) ($it['desc'] ?? 'Item'),
                (string) $qty,
                (string) ($it['unit'] ?? 'unit'),
                number_format($price, 2),
                number_format($sub, 2)
            );
        }

        // Extract email from supplier contact if one is present, otherwise use vendor dispatch placeholder
        $recipientEmail = '';
        if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $contact, $em)) {
            $recipientEmail = $em[0];
        }

        $subject = "LEYECO III Official Purchase Order {$poNo} (Ref: {$poRow['req_no']})";
        $body = "OFFICIAL PURCHASE ORDER DISPATCH — LEYTE III ELECTRIC COOPERATIVE, INC.\r\n"
            . "PO Number      : {$poNo}\r\n"
            . "Requisition Ref: {$poRow['req_no']} ({$poRow['department']})\r\n"
            . "Supplier       : {$supplier} ({$contact})\r\n"
            . "Terms          : {$poRow['terms']}\r\n"
            . "Delivery Place : {$poRow['delivery_place']}\r\n\r\n"
            . "Line Items:\r\n" . implode("\r\n", $lines) . "\r\n\r\n"
            . "Grand Total    : PHP " . number_format($total, 2) . "\r\n"
            . "Prepared By    : " . ($poRow['prepared_by_name'] ?: $currentUser['full_name']) . "\r\n"
            . "Approved By    : " . ($poRow['approved_by_name'] ?: 'Dir. Arturo Villanueva') . "\r\n";

        $mailSent = false;
        if ($recipientEmail !== '') {
            $mailRes = sendMail($recipientEmail, $subject, [
                'text' => $body,
                'html' => '<pre style="font-family:Consolas,monospace;font-size:13px;white-space:pre-wrap;">'
                    . htmlspecialchars($body, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</pre>',
            ]);
            $mailSent = $mailRes['sent'];
        }

        $storageDir = __DIR__ . '/../storage';
        if (!is_dir($storageDir)) {
            @mkdir($storageDir, 0750, true);
        }
        $logRecord = sprintf(
            "[%s] PO_DISPATCH=%s | SUPPLIER=%s | CONTACT=%s | TOTAL=PHP %s | SMTP_SENT=%s\n",
            (new DateTimeImmutable('now'))->format('Y-m-d H:i:s'),
            $poNo,
            $supplier,
            $contact,
            number_format($total, 2),
            $mailSent ? 'yes' : 'logged_outbox'
        );
        @file_put_contents($storageDir . '/mail_outbox.log', $logRecord, FILE_APPEND | LOCK_EX);

        insertNotification(
            $pdo,
            'Warehouse Head',
            "PO Dispatched to Supplier: {$poNo}",
            "Procurement dispatched {$poNo} to {$supplier} (PHP " . number_format($total, 2) . "). Expect incoming delivery.",
            'delivery',
            $poNo
        );

        jsonResponse([
            'success'       => true,
            'mail_sent'     => $mailSent,
            'message'       => $mailSent
                ? "Official Purchase Order {$poNo} emailed to {$supplier} ({$recipientEmail}) and logged."
                : "Official Purchase Order {$poNo} queued & logged in Procurement Outbox for {$supplier}.",
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported procurement action.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while generating Purchase Order.'], 500);
}
