<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

$currentUser = requireAuth(['BAC Secretary', 'BAC Member', 'BAC Member 2', 'BAC Chairperson', 'Admin']);

/**
 * Ensures an AOC row exists in MySQL for the given requisition control number and returns it.
 */
function loadOrCreateAocRow(PDO $pdo, string $reqNo): array
{
    $stmt = $pdo->prepare('SELECT * FROM aocs WHERE req_no = :rno LIMIT 1');
    $stmt->execute([':rno' => $reqNo]);
    $row = $stmt->fetch();
    if ($row) {
        return $row;
    }

    $reqStmt = $pdo->prepare('SELECT * FROM requisitions WHERE control_no = :cno LIMIT 1');
    $reqStmt->execute([':cno' => $reqNo]);
    $reqRow = $reqStmt->fetch();

    $dept = $reqRow['department'] ?? 'Engineering';
    $requestor = $reqRow['requestor_name'] ?? 'Staff';
    $purpose = $reqRow['purpose'] ?? 'Approved requisition items';
    $reqId = $reqRow ? (int) $reqRow['id'] : null;
    $nowText = formatDisplayNow();

    $pdo->prepare(
        'INSERT INTO aocs (req_no, req_id, department, requestor, purpose, status, return_remarks, required_signatures, suppliers_json, quotations_json, signatures_json, history_json, updated_display)
         VALUES (:rno, :rid, :dept, :req, :purpose, :status, :ret, 4, :sup, :quot, :sigs, :hist, :upd)'
    )->execute([
        ':rno'     => $reqNo,
        ':rid'     => $reqId,
        ':dept'    => $dept,
        ':req'     => $requestor,
        ':purpose' => $purpose,
        ':status'  => 'Drafting AOC',
        ':ret'     => '',
        ':sup'     => '[]',
        ':quot'    => '[]',
        ':sigs'    => '[]',
        ':hist'    => '[]',
        ':upd'     => $nowText,
    ]);

    $stmt->execute([':rno' => $reqNo]);
    return (array) $stmt->fetch();
}

/**
 * Syncs winning supplier quotations from a finalized AOC into purchase_orders (Ready for PO).
 */
function syncFinalizedAocToPurchaseOrders(PDO $pdo, array $aocRow, array $quotations, array $suppliers): void
{
    $winners = array_values(array_filter($quotations, static fn ($q) => !empty($q['isWinner'])));
    if (empty($winners)) {
        return;
    }

    $supplierMeta = [];
    foreach ($suppliers as $s) {
        $k = strtolower(trim((string) ($s['name'] ?? '')));
        if ($k !== '') {
            $supplierMeta[$k] = $s;
        }
    }

    $bySupplier = [];
    foreach ($winners as $w) {
        $supName = trim((string) ($w['supplier'] ?? 'Awarded Supplier'));
        if (!isset($bySupplier[$supName])) {
            $meta = $supplierMeta[strtolower($supName)] ?? [];
            $bySupplier[$supName] = [
                'contact' => trim((string) ($meta['contact'] ?? 'Verified LEYECO Vendor')),
                'terms'   => trim((string) ($w['terms'] ?? ($meta['terms'] ?? 'Net 30 days'))),
                'items'   => [],
            ];
        }
        $brand = trim((string) ($w['brand'] ?? ''));
        $itemDesc = trim((string) ($w['itemDesc'] ?? 'Item'));
        $bySupplier[$supName]['items'][] = [
            'desc'      => $brand !== '' ? "{$itemDesc} ({$brand})" : $itemDesc,
            'unit'      => trim((string) ($w['unit'] ?? 'unit')),
            'qty'       => (float) ($w['qty'] ?? 1),
            'unitPrice' => (float) ($w['unitPrice'] ?? 0),
        ];
    }

    $checkStmt = $pdo->prepare(
        'SELECT COUNT(*) FROM purchase_orders WHERE req_no = :rno AND LOWER(supplier) = LOWER(:sup)'
    );
    $insStmt = $pdo->prepare(
        'INSERT INTO purchase_orders
         (req_no, po_no, supplier, supplier_contact, terms, delivery_place, department, purpose, status, items_json, created_display)
         VALUES (:rno, \'\', :sup, :contact, :terms, :place, :dept, :purpose, \'Ready for PO\', :items, :cdisp)'
    );

    $nowText = formatDisplayNow();
    foreach ($bySupplier as $supName => $info) {
        $checkStmt->execute([':rno' => $aocRow['req_no'], ':sup' => $supName]);
        if ((int) $checkStmt->fetchColumn() === 0) {
            $insStmt->execute([
                ':rno'     => $aocRow['req_no'],
                ':sup'     => $supName,
                ':contact' => $info['contact'],
                ':terms'   => $info['terms'],
                ':place'   => 'LEYECO III Central Warehouse, Tunga, Leyte',
                ':dept'    => $aocRow['department'],
                ':purpose' => $aocRow['purpose'],
                ':items'   => json_encode($info['items'], JSON_UNESCAPED_UNICODE),
                ':cdisp'   => $nowText,
            ]);
        }
    }
}

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success' => true,
            'aocs'    => fetchAllAocs($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));
    $reqNo = trim((string) ($input['reqNo'] ?? ''));

    if ($reqNo === '') {
        jsonResponse(['success' => false, 'error' => 'Requisition control number (reqNo) is required.'], 400);
    }

    $pdo->beginTransaction();
    $row = loadOrCreateAocRow($pdo, $reqNo);
    $suppliers  = decodeJsonCol($row['suppliers_json'], []);
    $quotations = decodeJsonCol($row['quotations_json'], []);
    $signatures = decodeJsonCol($row['signatures_json'], []);
    $history    = decodeJsonCol($row['history_json'], []);
    $status     = (string) $row['status'];
    $retRemarks = (string) ($row['return_remarks'] ?? '');
    $reqSigs    = (int) ($row['required_signatures'] ?: 4);
    $nowText    = formatDisplayNow();

    if ($action === 'ensure_aoc') {
        // Already loaded/created
    } elseif ($action === 'save_aoc' && is_array($input['aoc'] ?? null)) {
        $aocIn      = $input['aoc'];
        $suppliers  = is_array($aocIn['suppliers'] ?? null) ? $aocIn['suppliers'] : $suppliers;
        $quotations = is_array($aocIn['quotations'] ?? null) ? $aocIn['quotations'] : $quotations;
        $signatures = is_array($aocIn['signatures'] ?? null) ? $aocIn['signatures'] : $signatures;
        $history    = is_array($aocIn['history'] ?? null) ? $aocIn['history'] : $history;
        $status     = trim((string) ($aocIn['status'] ?? $status)) ?: $status;
        $retRemarks = (string) ($aocIn['returnRemarks'] ?? $retRemarks);
    } elseif ($action === 'add_supplier') {
        $name = trim((string) ($input['name'] ?? ''));
        if ($name !== '') {
            $exists = false;
            foreach ($suppliers as $s) {
                if (strtolower((string) ($s['name'] ?? '')) === strtolower($name)) {
                    $exists = true;
                    break;
                }
            }
            if (!$exists) {
                $suppliers[] = [
                    'id'      => (int) round(microtime(true) * 1000),
                    'name'    => $name,
                    'contact' => trim((string) ($input['contact'] ?? '')) ?: 'On file',
                    'terms'   => trim((string) ($input['terms'] ?? '')) ?: '30 days validity • Net 30',
                ];
            }
        }
    } elseif ($action === 'remove_supplier') {
        $supName = strtolower(trim((string) ($input['supplierName'] ?? '')));
        $suppliers = array_values(array_filter(
            $suppliers,
            static fn ($s) => strtolower(trim((string) ($s['name'] ?? ''))) !== $supName
        ));
        $quotations = array_values(array_filter(
            $quotations,
            static fn ($q) => strtolower(trim((string) ($q['supplier'] ?? ''))) !== $supName
        ));
    } elseif ($action === 'upsert_quote') {
        $itemIdx = (int) ($input['itemIndex'] ?? 0);
        $supName = trim((string) ($input['supplier'] ?? ''));
        if ($supName !== '') {
            $foundIdx = null;
            $hasWinner = false;
            foreach ($quotations as $idx => $q) {
                if ((int) ($q['itemIndex'] ?? -1) === $itemIdx) {
                    if (!empty($q['isWinner'])) {
                        $hasWinner = true;
                    }
                    if (strtolower(trim((string) ($q['supplier'] ?? ''))) === strtolower($supName)) {
                        $foundIdx = $idx;
                    }
                }
            }
            if ($foundIdx !== null) {
                if (array_key_exists('brand', $input)) {
                    $quotations[$foundIdx]['brand'] = trim((string) $input['brand']);
                }
                if (array_key_exists('unitPrice', $input)) {
                    $quotations[$foundIdx]['unitPrice'] = (float) $input['unitPrice'];
                }
                if (array_key_exists('terms', $input)) {
                    $quotations[$foundIdx]['terms'] = trim((string) $input['terms']);
                }
            } else {
                $price = (float) ($input['unitPrice'] ?? 0);
                $quotations[] = [
                    'id'        => (int) round(microtime(true) * 1000) + random_int(1, 500),
                    'itemIndex' => $itemIdx,
                    'itemDesc'  => trim((string) ($input['itemDesc'] ?? 'Item')),
                    'qty'       => (float) ($input['qty'] ?? 1),
                    'unit'      => trim((string) ($input['unit'] ?? 'unit')) ?: 'unit',
                    'supplier'  => $supName,
                    'brand'     => trim((string) ($input['brand'] ?? '')) ?: 'Standard Spec',
                    'unitPrice' => $price,
                    'terms'     => trim((string) ($input['terms'] ?? '')) ?: 'Net 30',
                    'isWinner'  => !$hasWinner && $price > 0,
                ];
            }
        }
    } elseif ($action === 'select_winner') {
        $itemIdx = (int) ($input['itemIndex'] ?? 0);
        $quoteId = (int) ($input['quoteId'] ?? 0);
        $supName = strtolower(trim((string) ($input['supplier'] ?? '')));
        foreach ($quotations as &$q) {
            if ((int) ($q['itemIndex'] ?? -1) === $itemIdx) {
                if ($quoteId > 0 && (int) ($q['id'] ?? 0) === $quoteId) {
                    $q['isWinner'] = true;
                } elseif ($supName !== '' && strtolower(trim((string) ($q['supplier'] ?? ''))) === $supName) {
                    $q['isWinner'] = true;
                } else {
                    $q['isWinner'] = false;
                }
            }
        }
        unset($q);
    } elseif ($action === 'submit_for_approval') {
        $status = 'For Committee Approval';
        $retRemarks = '';
        array_unshift($history, [
            'action'    => 'Submitted for Committee Approval',
            'actor'     => $currentUser['full_name'] . ' (' . $currentUser['role'] . ')',
            'remarks'   => 'Comparison matrix and winning suppliers submitted.',
            'timestamp' => $nowText,
        ]);
        insertNotification(
            $pdo,
            'BAC Member',
            "AOC Submitted: {$reqNo}",
            "Abstract of Canvass for {$reqNo} ({$row['department']}) submitted to BAC Committee for review & signing.",
            'aoc',
            $reqNo
        );
    } elseif ($action === 'return_recanvass') {
        $cleanRemarks = trim((string) ($input['remarks'] ?? '')) ?: 'Recanvass requested by BAC Committee.';
        $actorName = trim((string) ($input['signerName'] ?? $currentUser['full_name']));
        $actorRole = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $status = 'Returned for Recanvass';
        $retRemarks = $cleanRemarks;
        $signatures = [];
        array_unshift($history, [
            'action'    => 'Returned for Recanvass',
            'actor'     => "{$actorName} ({$actorRole})",
            'remarks'   => $cleanRemarks,
            'timestamp' => $nowText,
        ]);
        insertNotification(
            $pdo,
            'BAC Secretary',
            "AOC Returned for Recanvass: {$reqNo}",
            "{$actorName} returned {$reqNo} AOC: {$cleanRemarks}",
            'warning',
            $reqNo
        );
    } elseif ($action === 'sign_committee') {
        $slotIndex = array_key_exists('slotIndex', $input) && $input['slotIndex'] !== null
            ? (int) $input['slotIndex']
            : null;
        $profiles = fetchAllProfiles($pdo);
        $samples = getDefaultSampleSignatures();
        $sigFallbacks = [$samples['bacSec'], $samples['bacMem1'], $samples['bacMem2'], $samples['bacChair']];

        if ($slotIndex === null) {
            foreach (BAC_COMMITTEE_SLOTS_LIST as $idx => $slot) {
                $signedAlready = false;
                foreach ($signatures as $s) {
                    if (($s['roleKey'] ?? '') === $slot['key']) {
                        $signedAlready = true;
                        break;
                    }
                }
                if (!$signedAlready) {
                    $slotIndex = $idx;
                    break;
                }
            }
            if ($slotIndex === null) {
                $slotIndex = min(count($signatures), $reqSigs - 1);
            }
        }

        $slotDef = BAC_COMMITTEE_SLOTS_LIST[$slotIndex] ?? [
            'key'         => trim((string) ($input['signerRole'] ?? 'BAC Member')),
            'label'       => trim((string) ($input['signerRole'] ?? 'BAC Committee Member')),
            'defaultName' => trim((string) ($input['signerName'] ?? $currentUser['full_name'])),
        ];

        $roleKey = $slotDef['key'];
        $alreadySigned = false;
        foreach ($signatures as $s) {
            if (($s['roleKey'] ?? '') === $roleKey) {
                $alreadySigned = true;
                break;
            }
        }

        if (!$alreadySigned && count($signatures) < $reqSigs) {
            $prof = $profiles[$roleKey] ?? null;
            $sigImg = trim((string) ($input['signatureDataUrl'] ?? ''))
                ?: ($prof['specimenSignature'] ?? $sigFallbacks[$slotIndex % count($sigFallbacks)]);
            $finalName = (!empty($input['signerName']) && $slotIndex === 0)
                ? trim((string) $input['signerName'])
                : ($prof['fullName'] ?? $slotDef['defaultName']);

            $signatures[] = [
                'roleKey'          => $roleKey,
                'slotRole'         => $slotDef['label'],
                'signerName'       => $finalName,
                'signatureDataUrl' => $sigImg,
                'signedAt'         => $nowText,
            ];
            array_unshift($history, [
                'action'    => 'Signed by ' . $slotDef['label'],
                'actor'     => $finalName,
                'remarks'   => 'Committee member affixed specimen e-signature on AOC.',
                'timestamp' => $nowText,
            ]);
        }

        $hasChair = false;
        foreach ($signatures as $s) {
            if (($s['roleKey'] ?? '') === 'BAC Chairperson') {
                $hasChair = true;
                break;
            }
        }
        $done = count($signatures) >= $reqSigs && $hasChair;
        $status = $done ? 'Finalized / Ready for Procurement (PO)' : 'Partial Committee Approval';

        if ($done) {
            syncFinalizedAocToPurchaseOrders($pdo, $row, $quotations, $suppliers);
            $pdo->prepare("UPDATE requisitions SET current_stage = 'Procurement PO' WHERE control_no = :cno")
                ->execute([':cno' => $reqNo]);

            insertNotification(
                $pdo,
                'Purchaser',
                "AOC Finalized: {$reqNo}",
                "All {$reqSigs}/{$reqSigs} BAC Committee signatures complete for {$reqNo}. Generate Purchase Order(s) now.",
                'aoc',
                $reqNo
            );
            insertNotification(
                $pdo,
                'Requestor',
                "AOC Approved for {$reqNo}",
                "Winning suppliers finalized for {$reqNo}; forwarded to Procurement for PO issuance.",
                'signature',
                $reqNo
            );
        }
    } else {
        $pdo->rollBack();
        jsonResponse(['success' => false, 'error' => 'Unsupported BAC action.'], 400);
    }

    $pdo->prepare(
        'UPDATE aocs
         SET status = :st, return_remarks = :ret, suppliers_json = :sup, quotations_json = :quot, signatures_json = :sigs, history_json = :hist, updated_display = :upd
         WHERE id = :id'
    )->execute([
        ':st'   => $status,
        ':ret'  => $retRemarks,
        ':sup'  => json_encode($suppliers, JSON_UNESCAPED_UNICODE),
        ':quot' => json_encode($quotations, JSON_UNESCAPED_UNICODE),
        ':sigs' => json_encode($signatures, JSON_UNESCAPED_UNICODE),
        ':hist' => json_encode($history, JSON_UNESCAPED_UNICODE),
        ':upd'  => $nowText,
        ':id'   => (int) $row['id'],
    ]);

    $pdo->commit();

    jsonResponse([
        'success'        => true,
        'aocs'           => fetchAllAocs($pdo),
        'purchaseOrders' => fetchAllPurchaseOrders($pdo),
        'requisitions'   => fetchAllRequisitions($pdo),
        'notifications'  => fetchAllNotifications($pdo),
    ]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while processing BAC AOC.'], 500);
}
