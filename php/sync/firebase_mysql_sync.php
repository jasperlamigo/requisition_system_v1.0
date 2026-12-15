<?php
declare(strict_types=1);

/**
 * LEYECO III Requisition System — Firebase <-> PHP + MySQL Conversion & Sync Bridge
 * ---------------------------------------------------------------------------
 * Converts Firebase/AI Studio JSON snapshots into MySQL records using
 * `INSERT ... ON DUPLICATE KEY UPDATE` upserts (zero duplicates, schema-safe)
 * and exports MySQL state into canonical Firebase JSON format.
 *
 * Usage:
 *   HTTP (Admin session required):
 *     GET  php/sync/firebase_mysql_sync.php?action=export_json
 *     POST php/sync/firebase_mysql_sync.php  { "action": "import_json", "snapshot": { ... } }
 *
 *   CLI:
 *     php php/sync/firebase_mysql_sync.php export [path/to/snapshot.json]
 *     php php/sync/firebase_mysql_sync.php import path/to/snapshot.json
 */

require_once __DIR__ . '/../api/_workflow_repo.php';

function firebaseToMysqlSync(PDO $pdo, array $snapshot): array
{
    $stats = [
        'users'               => 0,
        'specimen_signatures' => 0,
        'requisitions'        => 0,
        'requisition_items'   => 0,
        'aocs'                => 0,
        'purchase_orders'     => 0,
        'warehouse_deliveries'=> 0,
        'notifications'       => 0,
        'audit_logs'          => 0,
    ];

    $pdo->beginTransaction();
    try {
        // 1. Users (upsert by unique email)
        $users = is_array($snapshot['users'] ?? null) ? $snapshot['users'] : [];
        $userUpsert = $pdo->prepare(
            "INSERT INTO users (full_name, email, password_hash, department, gender, role, status, avatar_data_url)
             VALUES (:name, :email, :hash, :dept, :gender, :role, :status, :avatar)
             ON DUPLICATE KEY UPDATE
               full_name = VALUES(full_name),
               department = VALUES(department),
               gender = VALUES(gender),
               role = CASE WHEN VALUES(role) <> '' THEN VALUES(role) ELSE role END,
               status = VALUES(status),
               avatar_data_url = COALESCE(VALUES(avatar_data_url), avatar_data_url)"
        );
        foreach ($users as $u) {
            $email = trim((string) ($u['email'] ?? ''));
            if ($email === '') {
                continue;
            }
            $rawPassHash = (string) ($u['password_hash'] ?? '');
            // Only use bcrypt hashes directly for PHP password_verify; otherwise keep default seeded bcrypt hash
            $phpHash = str_starts_with($rawPassHash, '$2y$') || str_starts_with($rawPassHash, '$2a$')
                ? $rawPassHash
                : password_hash('password', PASSWORD_DEFAULT);
            $gender = strtolower(trim((string) ($u['gender'] ?? 'male'))) === 'female' ? 'female' : 'male';
            $status = (string) ($u['status'] ?? 'pending');
            if (!in_array($status, ['pending', 'active', 'deactivated', 'rejected', 'inactive'], true)) {
                $status = 'pending';
            }

            $userUpsert->execute([
                ':name'   => trim((string) ($u['full_name'] ?? 'Staff User')),
                ':email'  => $email,
                ':hash'   => $phpHash,
                ':dept'   => trim((string) ($u['department'] ?? 'Administration')),
                ':gender' => $gender,
                ':role'   => trim((string) ($u['role'] ?? '')),
                ':status' => $status,
                ':avatar' => $u['avatar_url'] ?? ($u['avatarDataUrl'] ?? ($u['avatar_data_url'] ?? null)),
            ]);
            $stats['users']++;
        }

        // 2. Specimen Signatures (upsert by role_key)
        $sigs = is_array($snapshot['specimen_signatures'] ?? ($snapshot['profiles'] ?? null))
            ? ($snapshot['specimen_signatures'] ?? $snapshot['profiles'])
            : [];
        $sigUpsert = $pdo->prepare(
            "INSERT INTO role_signatures (role_key, full_name, role_label, department, gender, email, specimen_signature, name_overridden, simulate_first_login, registered_at)
             VALUES (:rkey, :name, :rlabel, :dept, :gender, :email, :sig, :ovr, :sim, :reg)
             ON DUPLICATE KEY UPDATE
               full_name = VALUES(full_name),
               department = VALUES(department),
               gender = VALUES(gender),
               email = VALUES(email),
               specimen_signature = COALESCE(VALUES(specimen_signature), specimen_signature),
               registered_at = COALESCE(VALUES(registered_at), registered_at)"
        );
        foreach ($sigs as $key => $p) {
            if (!is_array($p)) {
                continue;
            }
            $rkey = trim((string) ($p['role'] ?? $p['key'] ?? $key));
            if ($rkey === '') {
                continue;
            }
            $sigUpsert->execute([
                ':rkey'   => $rkey,
                ':name'   => (string) ($p['fullName'] ?? $p['full_name'] ?? $rkey),
                ':rlabel' => (string) ($p['roleLabel'] ?? $p['role_label'] ?? $rkey),
                ':dept'   => (string) ($p['department'] ?? 'Administration'),
                ':gender' => strtolower((string) ($p['gender'] ?? 'male')) === 'female' ? 'female' : 'male',
                ':email'  => (string) ($p['email'] ?? ''),
                ':sig'    => $p['specimenSignature'] ?? ($p['signature_data'] ?? null),
                ':ovr'    => !empty($p['nameOverridden']) ? 1 : 0,
                ':sim'    => !empty($p['simulateFirstLogin']) ? 1 : 0,
                ':reg'    => $p['registeredAt'] ?? null,
            ]);
            $stats['specimen_signatures']++;
        }

        // 3. Requisitions + Items (upsert by unique control_no)
        $reqs = is_array($snapshot['requisitions'] ?? null) ? $snapshot['requisitions'] : [];
        $reqUpsert = $pdo->prepare(
            "INSERT INTO requisitions (control_no, req_date, requestor_name, submitted_by_role, department, recommended_approver, current_stage, purpose, total_amount, status, signatories_json)
             VALUES (:cno, :rdate, :rname, :srole, :dept, :rec, :stage, :purpose, :total, :status, :sigs)
             ON DUPLICATE KEY UPDATE
               req_date = VALUES(req_date),
               requestor_name = VALUES(requestor_name),
               department = VALUES(department),
               current_stage = VALUES(current_stage),
               purpose = VALUES(purpose),
               total_amount = VALUES(total_amount),
               status = VALUES(status),
               signatories_json = VALUES(signatories_json)"
        );
        $findReqId = $pdo->prepare('SELECT id FROM requisitions WHERE control_no = :cno LIMIT 1');
        $delItems  = $pdo->prepare('DELETE FROM requisition_items WHERE requisition_id = :rid');
        $insItem   = $pdo->prepare(
            'INSERT INTO requisition_items (requisition_id, sort_order, description, unit, quantity, est_unit_cost, subtotal, warehouse_inventory, balance_for_purchase, remarks)
             VALUES (:rid, :ord, :desc, :unit, :qty, :cost, :sub, :wh, :bal, :rem)'
        );

        foreach ($reqs as $r) {
            $cno = trim((string) ($r['rf_control_no'] ?? $r['control_no'] ?? ''));
            if ($cno === '') {
                continue;
            }
            $items = is_array($r['items'] ?? null) ? $r['items'] : [];
            $total = 0.0;
            foreach ($items as $it) {
                $total += ((float) ($it['qty'] ?? 1)) * ((float) ($it['est_unit_cost'] ?? ($it['cost'] ?? 0)));
            }
            $sigsJson = json_encode($r['signatories'] ?? ($r['approvals'] ?? []), JSON_UNESCAPED_UNICODE);

            $reqUpsert->execute([
                ':cno'     => $cno,
                ':rdate'   => (string) ($r['date'] ?? formatDisplayDate()),
                ':rname'   => (string) ($r['requestor'] ?? ($r['full_name'] ?? 'Staff Requestor')),
                ':srole'   => $r['submitted_by_role'] ?? null,
                ':dept'    => (string) ($r['department'] ?? 'Engineering'),
                ':rec'     => (string) ($r['signatories']['recommending_approval']['name'] ?? 'Engr. Roberto Mendoza'),
                ':stage'   => (string) ($r['current_stage'] ?? 'Department Head'),
                ':purpose' => (string) ($r['purpose'] ?? ''),
                ':total'   => $total,
                ':status'  => (string) ($r['status'] ?? 'Pending Approval'),
                ':sigs'    => $sigsJson,
            ]);
            $stats['requisitions']++;

            $findReqId->execute([':cno' => $cno]);
            $rid = (int) $findReqId->fetchColumn();
            if ($rid > 0 && $items) {
                $delItems->execute([':rid' => $rid]);
                foreach ($items as $idx => $it) {
                    $qty = (float) ($it['qty'] ?? 1);
                    $cost = (float) ($it['est_unit_cost'] ?? ($it['cost'] ?? 0));
                    $insItem->execute([
                        ':rid'  => $rid,
                        ':ord'  => $idx,
                        ':desc' => (string) ($it['description'] ?? ($it['desc'] ?? 'Item')),
                        ':unit' => (string) ($it['unit'] ?? 'pc'),
                        ':qty'  => $qty,
                        ':cost' => $cost,
                        ':sub'  => $qty * $cost,
                        ':wh'   => (string) ($it['warehouse_inventory'] ?? ''),
                        ':bal'  => (string) ($it['balance_for_purchase'] ?? ''),
                        ':rem'  => (string) ($it['remarks'] ?? ''),
                    ]);
                    $stats['requisition_items']++;
                }
            }
        }

        // 4. AOCs (upsert by unique req_no)
        $aocs = is_array($snapshot['aocs'] ?? ($snapshot['aoc'] ?? null))
            ? ($snapshot['aocs'] ?? $snapshot['aoc'])
            : [];
        $aocUpsert = $pdo->prepare(
            "INSERT INTO aocs (req_no, department, requestor, purpose, status, return_remarks, required_signatures, suppliers_json, quotations_json, signatures_json, history_json, updated_display)
             VALUES (:rno, :dept, :req, :purp, :status, :ret, :rsig, :sup, :quot, :sigs, :hist, :upd)
             ON DUPLICATE KEY UPDATE
               status = VALUES(status),
               return_remarks = VALUES(return_remarks),
               suppliers_json = VALUES(suppliers_json),
               quotations_json = VALUES(quotations_json),
               signatures_json = VALUES(signatures_json),
               history_json = VALUES(history_json),
               updated_display = VALUES(updated_display)"
        );
        foreach ($aocs as $a) {
            $rno = trim((string) ($a['reqNo'] ?? ($a['control_no'] ?? '')));
            if ($rno === '') {
                continue;
            }
            $aocUpsert->execute([
                ':rno'    => $rno,
                ':dept'   => (string) ($a['department'] ?? 'Engineering'),
                ':req'    => (string) ($a['requestor'] ?? 'Staff Requestor'),
                ':purp'   => (string) ($a['purpose'] ?? ''),
                ':status' => (string) ($a['status'] ?? 'Drafting AOC'),
                ':ret'    => (string) ($a['returnRemarks'] ?? ''),
                ':rsig'   => (int) ($a['requiredSignatures'] ?? 4),
                ':sup'    => json_encode($a['suppliers'] ?? [], JSON_UNESCAPED_UNICODE),
                ':quot'   => json_encode($a['quotations'] ?? [], JSON_UNESCAPED_UNICODE),
                ':sigs'   => json_encode($a['signatures'] ?? [], JSON_UNESCAPED_UNICODE),
                ':hist'   => json_encode($a['history'] ?? [], JSON_UNESCAPED_UNICODE),
                ':upd'    => (string) ($a['updatedAt'] ?? formatDisplayNow()),
            ]);
            $stats['aocs']++;
        }

        // 5. Purchase Orders (upsert by req_no + supplier + po_no lookup)
        $pos = is_array($snapshot['purchase_orders'] ?? ($snapshot['po'] ?? null))
            ? ($snapshot['purchase_orders'] ?? $snapshot['po'])
            : [];
        $findPo = $pdo->prepare('SELECT id FROM purchase_orders WHERE req_no = :rno AND supplier = :sup LIMIT 1');
        $updPo  = $pdo->prepare('UPDATE purchase_orders SET po_no = :pno, status = :st, items_json = :items, received_items_json = :ritems, receiving_remarks = :rrem WHERE id = :id');
        $insPo  = $pdo->prepare(
            'INSERT INTO purchase_orders (req_no, po_no, supplier, supplier_contact, terms, delivery_place, department, purpose, status, items_json, received_items_json, receiving_remarks, created_display, issued_display, completed_date)
             VALUES (:rno, :pno, :sup, :sc, :terms, :dp, :dept, :purp, :st, :items, :ritems, :rrem, :cdt, :idt, :cmp)'
        );
        foreach ($pos as $p) {
            $rno = trim((string) ($p['reqNo'] ?? ($p['control_no'] ?? '')));
            $sup = trim((string) ($p['supplier'] ?? ''));
            if ($rno === '' || $sup === '') {
                continue;
            }
            $findPo->execute([':rno' => $rno, ':sup' => $sup]);
            $existingId = $findPo->fetchColumn();
            $itemsJson = json_encode($p['items'] ?? [], JSON_UNESCAPED_UNICODE);
            $recJson   = isset($p['receivedItems']) ? json_encode($p['receivedItems'], JSON_UNESCAPED_UNICODE) : null;
            if ($existingId) {
                $updPo->execute([
                    ':pno'    => (string) ($p['poNo'] ?? ''),
                    ':st'     => (string) ($p['status'] ?? 'Ready for PO'),
                    ':items'  => $itemsJson,
                    ':ritems' => $recJson,
                    ':rrem'   => $p['receivingRemarks'] ?? null,
                    ':id'     => (int) $existingId,
                ]);
            } else {
                $insPo->execute([
                    ':rno'    => $rno,
                    ':pno'    => (string) ($p['poNo'] ?? ''),
                    ':sup'    => $sup,
                    ':sc'     => (string) ($p['supplierContact'] ?? ''),
                    ':terms'  => (string) ($p['terms'] ?? ''),
                    ':dp'     => (string) ($p['deliveryPlace'] ?? ''),
                    ':dept'   => (string) ($p['department'] ?? ''),
                    ':purp'   => (string) ($p['purpose'] ?? ''),
                    ':st'     => (string) ($p['status'] ?? 'Ready for PO'),
                    ':items'  => $itemsJson,
                    ':ritems' => $recJson,
                    ':rrem'   => $p['receivingRemarks'] ?? null,
                    ':cdt'    => (string) ($p['createdAt'] ?? formatDisplayNow()),
                    ':idt'    => $p['issuedAt'] ?? null,
                    ':cmp'    => $p['completedDate'] ?? null,
                ]);
            }
            $stats['purchase_orders']++;
        }

        // 6. Warehouse Deliveries / Archive Records (upsert by req_no + po_no)
        $deliveries = is_array($snapshot['warehouse_deliveries'] ?? ($snapshot['deliveries'] ?? ($snapshot['archive'] ?? null)))
            ? ($snapshot['warehouse_deliveries'] ?? ($snapshot['deliveries'] ?? $snapshot['archive']))
            : [];
        $findArch = $pdo->prepare('SELECT id FROM archive_records WHERE req_no = :rno AND po_no = :pno LIMIT 1');
        $insArch  = $pdo->prepare(
            'INSERT INTO archive_records (req_no, po_no, department, requestor, purpose, supplier, supplier_contact, terms, completed_date, amount, remarks, warehouse_by_name, warehouse_by_signature, received_items_json, status)
             VALUES (:rno, :pno, :dept, :req, :purp, :sup, :sc, :terms, :cdt, :amt, :rem, :wname, :wsig, :ritems, :st)'
        );
        foreach ($deliveries as $d) {
            $rno = trim((string) ($d['reqNo'] ?? ($d['control_no'] ?? '')));
            $pno = trim((string) ($d['poNo'] ?? ''));
            if ($rno === '' || $pno === '') {
                continue;
            }
            $findArch->execute([':rno' => $rno, ':pno' => $pno]);
            if (!$findArch->fetchColumn()) {
                $insArch->execute([
                    ':rno'    => $rno,
                    ':pno'    => $pno,
                    ':dept'   => (string) ($d['department'] ?? ''),
                    ':req'    => (string) ($d['requestor'] ?? ''),
                    ':purp'   => (string) ($d['purpose'] ?? ''),
                    ':sup'    => (string) ($d['supplier'] ?? ''),
                    ':sc'     => (string) ($d['supplierContact'] ?? ''),
                    ':terms'  => (string) ($d['terms'] ?? ''),
                    ':cdt'    => (string) ($d['completedDate'] ?? formatDisplayDate()),
                    ':amt'    => (float) ($d['amount'] ?? 0),
                    ':rem'    => (string) ($d['remarks'] ?? ''),
                    ':wname'  => (string) ($d['warehouseByName'] ?? 'Ramonito Villanueva'),
                    ':wsig'   => $d['warehouseBySignature'] ?? null,
                    ':ritems' => json_encode($d['receivedItems'] ?? [], JSON_UNESCAPED_UNICODE),
                    ':st'     => (string) ($d['status'] ?? 'Completed & Archived'),
                ]);
                $stats['warehouse_deliveries']++;
            }
        }

        // 7. Notifications (dedupe by title + target_role + ref_code)
        $notifs = is_array($snapshot['notifications'] ?? null) ? $snapshot['notifications'] : [];
        $findNotif = $pdo->prepare('SELECT id FROM notifications WHERE target_role = :role AND title = :title AND ref_code = :ref LIMIT 1');
        $insNotif  = $pdo->prepare(
            'INSERT INTO notifications (target_role, title, message, type, ref_code, timestamp_display, is_read, read_at_display)
             VALUES (:role, :title, :msg, :type, :ref, :ts, :rd, :rat)'
        );
        foreach ($notifs as $n) {
            $role  = (string) ($n['targetRole'] ?? 'All');
            $title = (string) ($n['title'] ?? '');
            $ref   = (string) ($n['ref'] ?? '');
            if ($title === '') {
                continue;
            }
            $findNotif->execute([':role' => $role, ':title' => $title, ':ref' => $ref]);
            if (!$findNotif->fetchColumn()) {
                $insNotif->execute([
                    ':role'  => $role,
                    ':title' => $title,
                    ':msg'   => (string) ($n['message'] ?? ''),
                    ':type'  => (string) ($n['type'] ?? 'info'),
                    ':ref'   => $ref,
                    ':ts'    => (string) ($n['timestamp'] ?? formatDisplayNow()),
                    ':rd'    => !empty($n['read']) ? 1 : 0,
                    ':rat'   => $n['readAt'] ?? null,
                ]);
                $stats['notifications']++;
            }
        }

        $pdo->commit();
        return ['success' => true, 'synced' => $stats];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function mysqlToFirebaseSnapshot(PDO $pdo): array
{
    $users = $pdo->query(
        'SELECT id, full_name, email, department, gender, role, status, avatar_data_url AS avatar_url, created_at, last_login_at
         FROM users ORDER BY id ASC'
    )->fetchAll();

    return [
        'exported_at'          => (new DateTimeImmutable('now'))->format('Y-m-d H:i:s'),
        'source'               => 'mysql',
        'users'                => $users,
        'specimen_signatures'  => fetchAllProfiles($pdo),
        'signature_change_requests' => fetchChangeRequests($pdo),
        'audit_logs'           => fetchSignatureHistory($pdo),
        'requisitions'         => fetchAllRequisitions($pdo),
        'aocs'                 => fetchAllAocs($pdo),
        'purchase_orders'      => fetchAllPurchaseOrders($pdo),
        'warehouse_deliveries' => fetchAllArchiveRecords($pdo),
        'notifications'        => fetchAllNotifications($pdo),
    ];
}

// ---- CLI Entrypoint ---------------------------------------------------------
if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $pdo = getDbConnection();
    $cmd = $argv[1] ?? 'export';
    if ($cmd === 'export') {
        $json = json_encode(mysqlToFirebaseSnapshot($pdo), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        if (!empty($argv[2])) {
            file_put_contents($argv[2], $json);
            echo "Exported MySQL snapshot to {$argv[2]}\n";
        } else {
            echo $json . "\n";
        }
        exit(0);
    }
    if ($cmd === 'import') {
        $file = $argv[2] ?? '';
        if ($file === '' || !is_file($file)) {
            fwrite(STDERR, "Usage: php firebase_mysql_sync.php import <snapshot.json>\n");
            exit(1);
        }
        $decoded = json_decode((string) file_get_contents($file), true);
        if (!is_array($decoded)) {
            fwrite(STDERR, "Invalid JSON snapshot file.\n");
            exit(1);
        }
        $res = firebaseToMysqlSync($pdo, $decoded);
        echo json_encode($res, JSON_PRETTY_PRINT) . "\n";
        exit(0);
    }
    fwrite(STDERR, "Unknown command: {$cmd}\n");
    exit(1);
}

// ---- HTTP Entrypoint (Admin-only) -------------------------------------------
$admin = requireAuth(['Admin']);
$pdo = getDbConnection();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    jsonResponse(mysqlToFirebaseSnapshot($pdo));
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? 'import_json'));
    if ($action === 'export_json') {
        jsonResponse(mysqlToFirebaseSnapshot($pdo));
    }
    $snapshot = is_array($input['snapshot'] ?? null) ? $input['snapshot'] : $input;
    $res = firebaseToMysqlSync($pdo, $snapshot);
    jsonResponse([
        'success' => true,
        'message' => 'Firebase snapshot synced into MySQL successfully.',
        'synced'  => $res['synced'],
    ]);
}

jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
