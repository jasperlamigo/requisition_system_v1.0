<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';
require_once __DIR__ . '/../config/account_flow.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$admin = requireAuth(['Admin']);
$input = readJsonInput();

$userId = (int) ($input['user_id'] ?? 0);
$status = strtolower(trim((string) ($input['status'] ?? '')));
$hasRoleField          = array_key_exists('role', $input);
$role                  = trim((string) ($input['role'] ?? ''));
$hasSecondaryRoleField = array_key_exists('secondary_role', $input);
$secondaryRole         = trim((string) ($input['secondary_role'] ?? ''));
$note                  = mb_substr(trim((string) ($input['note'] ?? '')), 0, 250);

$allowedStatuses = ['pending', 'active', 'deactivated', 'rejected', 'inactive'];
if ($userId <= 0 || !in_array($status, $allowedStatuses, true)) {
    jsonResponse(['success' => false, 'error' => 'Invalid user ID or target status.'], 400);
}

if ($userId === (int) $admin['id'] && $status !== 'active') {
    jsonResponse(['success' => false, 'error' => 'You cannot deactivate or reject your own active Administrator account.'], 400);
}

try {
    $pdo = getDbConnection();

    $find = $pdo->prepare('SELECT id, full_name, email, department, gender, role, secondary_role, status FROM users WHERE id = :id LIMIT 1');
    $find->execute([':id' => $userId]);
    $target = $find->fetch();
    if (!$target) {
        jsonResponse(['success' => false, 'error' => 'User account not found.'], 404);
    }

    $effectiveRole = $hasRoleField && $role !== '' ? $role : (string) $target['role'];
    $effectiveSecondaryRole = $hasSecondaryRoleField ? $secondaryRole : (string) ($target['secondary_role'] ?? '');
    if ($effectiveSecondaryRole === $effectiveRole) {
        $effectiveSecondaryRole = '';
    }
    if ($status === 'active' && $effectiveRole === '') {
        jsonResponse(['success' => false, 'error' => 'Please select a system role before activating this account.'], 400);
    }

    $upd = $pdo->prepare('UPDATE users SET role = :role, secondary_role = :sec_role, status = :status WHERE id = :id');
    $upd->execute([
        ':role'     => $effectiveRole,
        ':sec_role' => $effectiveSecondaryRole,
        ':status'   => $status,
        ':id'       => $userId,
    ]);

    $statusChanged = $target['status'] !== $status;
    $wasDecision   = $statusChanged && in_array($status, ['active', 'rejected'], true);
    $mailSent      = null;

    if ($wasDecision) {
        $pdo->prepare('UPDATE users SET decided_at = NOW(), decided_by = :by, decision_note = :note WHERE id = :id')
            ->execute([':by' => $admin['full_name'] . ' (Admin dashboard)', ':note' => $note, ':id' => $userId]);
        $pdo->prepare('UPDATE account_decision_tokens SET used_at = NOW() WHERE user_id = :id AND used_at IS NULL')
            ->execute([':id' => $userId]);
    }

    if ($status === 'active' && $effectiveRole !== '') {
        // Sync officer holder metadata if this role exists in role_signatures and is not name-overridden
        $syncSig = $pdo->prepare(
            'UPDATE role_signatures
             SET full_name = :name, department = :dept, gender = :gender, email = :email
             WHERE role_key = :rkey AND name_overridden = 0'
        );
        $syncSig->execute([
            ':name'   => $target['full_name'],
            ':dept'   => $target['department'],
            ':gender' => $target['gender'] ?: 'male',
            ':email'  => $target['email'],
            ':rkey'   => $effectiveRole,
        ]);

        insertNotification(
            $pdo,
            $effectiveRole,
            'Account Activated',
            "Administrator activated {$target['full_name']} and assigned role {$effectiveRole}.",
            'info',
            $target['email']
        );
    }

    if ($wasDecision) {
        // Tell the applicant the outcome (Requester / Approver role, or rejection)
        $mail = sendAccountDecisionEmail(
            $target,
            $status === 'active',
            $effectiveRole,
            $note,
            $admin['full_name'] . ' (Administrator)'
        );
        $mailSent = $mail['sent'];
    }

    jsonResponse([
        'success'   => true,
        'mail_sent' => $mailSent,
        'message'   => "Updated {$target['full_name']} to status '{$status}'" . ($effectiveRole !== '' ? " ({$effectiveRole})" : '') . '.'
            . ($mailSent === true ? ' Email notification sent to the applicant.' : ''),
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error while updating account status.'], 500);
}
