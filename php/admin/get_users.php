<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

requireAuth(['Admin']);

try {
    $pdo = getDbConnection();
    $stmt = $pdo->query(
        "SELECT id, full_name, email, department, gender, role, secondary_role, status, created_at, last_login_at, decided_at, decided_by, decision_note
         FROM users
         ORDER BY FIELD(status, 'pending', 'active', 'inactive', 'deactivated', 'rejected'), id DESC"
    );
    $users = $stmt->fetchAll();
    foreach ($users as &$u) {
        $u['id'] = (int) $u['id'];
    }
    unset($u);

    jsonResponse([
        'success' => true,
        'users'   => $users,
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Failed to load user directory.'], 500);
}
