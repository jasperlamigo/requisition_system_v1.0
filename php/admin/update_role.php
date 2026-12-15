<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$admin = requireAuth(['Admin']);
$input = readJsonInput();

$userId        = (int) ($input['user_id'] ?? 0);
$role          = trim((string) ($input['role'] ?? ''));
$secondaryRole = trim((string) ($input['secondary_role'] ?? ''));
if ($secondaryRole === $role) {
    $secondaryRole = '';
}

if ($userId <= 0 || $role === '') {
    jsonResponse(['success' => false, 'error' => 'Valid user ID and role are required.'], 400);
}

if ($userId === (int) $admin['id'] && strtolower($role) !== 'admin') {
    jsonResponse(['success' => false, 'error' => 'You cannot remove Administrator privileges from your own active session.'], 400);
}

try {
    $pdo = getDbConnection();

    $find = $pdo->prepare('SELECT id, full_name, email, department, gender FROM users WHERE id = :id LIMIT 1');
    $find->execute([':id' => $userId]);
    $target = $find->fetch();
    if (!$target) {
        jsonResponse(['success' => false, 'error' => 'User account not found.'], 404);
    }

    $upd = $pdo->prepare('UPDATE users SET role = :role, secondary_role = :sec_role WHERE id = :id');
    $upd->execute([
        ':role'     => $role,
        ':sec_role' => $secondaryRole,
        ':id'       => $userId,
    ]);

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
        ':rkey'   => $role,
    ]);

    insertNotification(
        $pdo,
        $role,
        'Role Assignment Updated',
        "Administrator assigned {$target['full_name']} to role {$role}.",
        'info',
        $target['email']
    );

    jsonResponse([
        'success' => true,
        'message' => "Updated {$target['full_name']} role to {$role}.",
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error while updating user role.'], 500);
}
