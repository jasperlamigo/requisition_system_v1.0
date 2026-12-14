<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

$currentUser = requireAuth();

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success'        => true,
            'profiles'       => fetchAllProfiles($pdo),
            'changeRequests' => fetchChangeRequests($pdo),
            'sigHistory'     => fetchSignatureHistory($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));

    if ($action === 'save_profile') {
        $roleKey = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $updates = is_array($input['updates'] ?? null) ? $input['updates'] : [];

        $stmt = $pdo->prepare('SELECT * FROM role_signatures WHERE role_key = :rk LIMIT 1');
        $stmt->execute([':rk' => $roleKey]);
        $existing = $stmt->fetch();

        if (!$existing) {
            $pdo->prepare(
                'INSERT INTO role_signatures (role_key, full_name, role_label, department, gender, email)
                 VALUES (:rk, :name, :label, :dept, :gender, :email)'
            )->execute([
                ':rk'     => $roleKey,
                ':name'   => $currentUser['full_name'],
                ':label'  => $roleKey,
                ':dept'   => $currentUser['department'],
                ':gender' => $currentUser['gender'] ?: 'male',
                ':email'  => $currentUser['email'],
            ]);
            $stmt->execute([':rk' => $roleKey]);
            $existing = $stmt->fetch();
        }

        $fullName = array_key_exists('fullName', $updates) ? (string) $updates['fullName'] : (string) $existing['full_name'];
        $specSig  = array_key_exists('specimenSignature', $updates) ? $updates['specimenSignature'] : $existing['specimen_signature'];
        $regAt    = array_key_exists('registeredAt', $updates) ? $updates['registeredAt'] : $existing['registered_at'];
        $simFirst = array_key_exists('simulateFirstLogin', $updates) ? ((bool) $updates['simulateFirstLogin'] ? 1 : 0) : (int) $existing['simulate_first_login'];
        $nameOver = array_key_exists('nameOverridden', $updates) ? ((bool) $updates['nameOverridden'] ? 1 : 0) : (int) $existing['name_overridden'];

        $pdo->prepare(
            'UPDATE role_signatures
             SET full_name = :name, specimen_signature = :sig, registered_at = :reg, simulate_first_login = :sim, name_overridden = :nov
             WHERE role_key = :rk'
        )->execute([
            ':name' => $fullName,
            ':sig'  => $specSig,
            ':reg'  => $regAt,
            ':sim'  => $simFirst,
            ':nov'  => $nameOver,
            ':rk'   => $roleKey,
        ]);

        jsonResponse([
            'success'  => true,
            'profiles' => fetchAllProfiles($pdo),
        ]);
    }

    if ($action === 'register_initial') {
        $roleKey = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $sigDataUrl = trim((string) ($input['signatureDataUrl'] ?? ''));

        if ($roleKey === '' || $sigDataUrl === '') {
            jsonResponse(['success' => false, 'error' => 'Role key and specimen signature are required.'], 400);
        }

        $pdo->beginTransaction();
        $nowText = formatDisplayNow();

        $stmt = $pdo->prepare('SELECT * FROM role_signatures WHERE role_key = :rk LIMIT 1');
        $stmt->execute([':rk' => $roleKey]);
        $prof = $stmt->fetch();

        if ($prof) {
            $pdo->prepare(
                'UPDATE role_signatures
                 SET specimen_signature = :sig, registered_at = :reg, simulate_first_login = 0
                 WHERE role_key = :rk'
            )->execute([
                ':sig' => $sigDataUrl,
                ':reg' => $nowText,
                ':rk'  => $roleKey,
            ]);
            $holderName = (string) $prof['full_name'];
            $holderDept = (string) $prof['department'];
        } else {
            $holderName = (string) $currentUser['full_name'];
            $holderDept = (string) $currentUser['department'];
            $pdo->prepare(
                'INSERT INTO role_signatures (role_key, full_name, role_label, department, gender, email, specimen_signature, registered_at, simulate_first_login)
                 VALUES (:rk, :name, :label, :dept, :gender, :email, :sig, :reg, 0)'
            )->execute([
                ':rk'     => $roleKey,
                ':name'   => $holderName,
                ':label'  => $roleKey,
                ':dept'   => $holderDept,
                ':gender' => $currentUser['gender'] ?: 'male',
                ':email'  => $currentUser['email'],
                ':sig'    => $sigDataUrl,
                ':reg'    => $nowText,
            ]);
        }

        $pdo->prepare("UPDATE signature_history SET status = 'Archived' WHERE role_key = :rk AND status = 'Active'")
            ->execute([':rk' => $roleKey]);

        $pdo->prepare(
            "INSERT INTO signature_history (role_key, approver_name, role_name, department, signature_data_url, status, reason, recorded_at)
             VALUES (:rk, :name, :role, :dept, :sig, 'Active', 'Initial First-Login Specimen Registration', :rec)"
        )->execute([
            ':rk'   => $roleKey,
            ':name' => $holderName,
            ':role' => $roleKey,
            ':dept' => $holderDept,
            ':sig'  => $sigDataUrl,
            ':rec'  => $nowText,
        ]);

        $pdo->commit();

        jsonResponse([
            'success'    => true,
            'profiles'   => fetchAllProfiles($pdo),
            'sigHistory' => fetchSignatureHistory($pdo),
        ]);
    }

    if ($action === 'submit_change') {
        $roleKey      = trim((string) ($input['roleKey'] ?? $currentUser['role']));
        $approverName = trim((string) ($input['approverName'] ?? $currentUser['full_name']));
        $department   = trim((string) ($input['department'] ?? $currentUser['department']));
        $proposedName = trim((string) ($input['proposedName'] ?? ''));
        $reason       = trim((string) ($input['reason'] ?? ''));
        $proposedSig  = trim((string) ($input['proposedSignature'] ?? ''));

        if ($reason === '' || $proposedSig === '') {
            jsonResponse(['success' => false, 'error' => 'Reason and proposed signature are required.'], 400);
        }

        $profiles = fetchAllProfiles($pdo);
        $currSig = $profiles[$roleKey]['specimenSignature'] ?? null;
        $nowText = formatDisplayNow();

        $pdo->beginTransaction();

        $pdo->prepare(
            "INSERT INTO signature_change_requests
             (role_key, approver_name, role_name, department, current_signature, proposed_name, proposed_signature, reason, status, submitted_at)
             VALUES (:rk, :aname, :rname, :dept, :curr, :pname, :psig, :reason, 'pending', :sub)"
        )->execute([
            ':rk'     => $roleKey,
            ':aname'  => $approverName,
            ':rname'  => $roleKey,
            ':dept'   => $department,
            ':curr'   => $currSig,
            ':pname'  => $proposedName,
            ':psig'   => $proposedSig,
            ':reason' => $reason,
            ':sub'    => $nowText,
        ]);
        $reqId = (int) $pdo->lastInsertId();

        insertNotification(
            $pdo,
            'Admin',
            'Signature Change Request',
            "{$approverName} ({$roleKey}) requested a specimen signature/name update.",
            'signature',
            (string) $reqId
        );

        $pdo->commit();

        jsonResponse([
            'success'        => true,
            'changeRequests' => fetchChangeRequests($pdo),
            'notifications'  => fetchAllNotifications($pdo),
        ], 201);
    }

    if ($action === 'review_change') {
        if (strtolower((string) $currentUser['role']) !== 'admin') {
            jsonResponse(['success' => false, 'error' => 'Only Administrators can approve or reject signature change requests.'], 403);
        }

        $requestId = (int) ($input['requestId'] ?? 0);
        $decision  = strtolower(trim((string) ($input['decision'] ?? '')));

        if ($requestId <= 0 || !in_array($decision, ['approve', 'reject'], true)) {
            jsonResponse(['success' => false, 'error' => 'Valid request ID and decision are required.'], 400);
        }

        $pdo->beginTransaction();

        $find = $pdo->prepare('SELECT * FROM signature_change_requests WHERE id = :id LIMIT 1');
        $find->execute([':id' => $requestId]);
        $reqRow = $find->fetch();
        if (!$reqRow) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => 'Signature change request not found.'], 404);
        }

        $nowText = formatDisplayNow();
        $newStatus = $decision === 'approve' ? 'approved' : 'rejected';

        $pdo->prepare('UPDATE signature_change_requests SET status = :st, reviewed_at = :rev WHERE id = :id')
            ->execute([':st' => $newStatus, ':rev' => $nowText, ':id' => $requestId]);

        $roleKey = (string) $reqRow['role_key'];
        if ($decision === 'approve') {
            $profStmt = $pdo->prepare('SELECT * FROM role_signatures WHERE role_key = :rk LIMIT 1');
            $profStmt->execute([':rk' => $roleKey]);
            $prof = $profStmt->fetch();

            $nextName = trim((string) $reqRow['proposed_name']) !== ''
                ? trim((string) $reqRow['proposed_name'])
                : ($prof['full_name'] ?? $reqRow['approver_name']);
            $nameOverridden = trim((string) $reqRow['proposed_name']) !== '' ? 1 : 0;

            if ($prof) {
                $pdo->prepare(
                    'UPDATE role_signatures
                     SET full_name = :name, name_overridden = :nov, specimen_signature = :sig, registered_at = :reg, simulate_first_login = 0
                     WHERE role_key = :rk'
                )->execute([
                    ':name' => $nextName,
                    ':nov'  => $nameOverridden,
                    ':sig'  => $reqRow['proposed_signature'],
                    ':reg'  => $nowText,
                    ':rk'   => $roleKey,
                ]);

                if ($nameOverridden && !empty($prof['email'])) {
                    $pdo->prepare('UPDATE users SET full_name = :name WHERE LOWER(email) = LOWER(:email)')
                        ->execute([':name' => $nextName, ':email' => $prof['email']]);
                }
            } else {
                $pdo->prepare(
                    'INSERT INTO role_signatures (role_key, full_name, role_label, department, specimen_signature, name_overridden, registered_at, simulate_first_login)
                     VALUES (:rk, :name, :label, :dept, :sig, :nov, :reg, 0)'
                )->execute([
                    ':rk'    => $roleKey,
                    ':name'  => $nextName,
                    ':label' => $roleKey,
                    ':dept'  => $reqRow['department'],
                    ':sig'   => $reqRow['proposed_signature'],
                    ':nov'   => $nameOverridden,
                    ':reg'   => $nowText,
                ]);
            }

            $pdo->prepare("UPDATE signature_history SET status = 'Archived' WHERE role_key = :rk AND status = 'Active'")
                ->execute([':rk' => $roleKey]);

            $pdo->prepare(
                "INSERT INTO signature_history (role_key, approver_name, role_name, department, signature_data_url, status, reason, recorded_at)
                 VALUES (:rk, :name, :role, :dept, :sig, 'Active', :reason, :rec)"
            )->execute([
                ':rk'     => $roleKey,
                ':name'   => $nextName,
                ':role'   => $roleKey,
                ':dept'   => $reqRow['department'],
                ':sig'    => $reqRow['proposed_signature'],
                ':reason' => 'Admin Approved Change Request: ' . $reqRow['reason'],
                ':rec'    => $nowText,
            ]);
        }

        insertNotification(
            $pdo,
            $roleKey,
            'Signature Request ' . ($decision === 'approve' ? 'Approved' : 'Rejected'),
            $decision === 'approve'
                ? 'Administrator approved your specimen signature change request.'
                : 'Administrator rejected your specimen signature change request.',
            $decision === 'approve' ? 'signature' : 'warning',
            (string) $requestId
        );

        $pdo->commit();

        jsonResponse([
            'success'        => true,
            'profiles'       => fetchAllProfiles($pdo),
            'changeRequests' => fetchChangeRequests($pdo),
            'sigHistory'     => fetchSignatureHistory($pdo),
            'notifications'  => fetchAllNotifications($pdo),
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported signature action.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while processing signature registry.'], 500);
}
