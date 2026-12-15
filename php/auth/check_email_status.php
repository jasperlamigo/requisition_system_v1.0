<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'active' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$email = trim((string) ($input['email'] ?? ''));

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => true, 'active' => false]);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT status, role FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    $isActive = $user !== false
        && ($user['status'] ?? '') === 'active'
        && trim((string) ($user['role'] ?? '')) !== '';

    jsonResponse([
        'success' => true,
        'active'  => $isActive,
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'active' => false], 500);
}
