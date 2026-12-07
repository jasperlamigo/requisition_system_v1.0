<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$email = trim((string) ($input['email'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($email === '' || $password === '') {
    jsonResponse(['success' => false, 'error' => 'Please enter both email and password.'], 400);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, password_hash, department, role, status
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        jsonResponse(['success' => false, 'error' => 'Invalid email or password.'], 401);
    }

    if ($user['status'] === 'pending') {
        jsonResponse([
            'success' => false,
            'error'   => 'Your account is pending administrator approval.'
        ], 403);
    }

    if ($user['status'] !== 'active') {
        jsonResponse([
            'success' => false,
            'error'   => 'Your account is inactive or restricted. Please contact the administrator.'
        ], 403);
    }

    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_start();
    }
    session_regenerate_id(true);

    $sessionUser = [
        'id'         => (int) $user['id'],
        'full_name'  => $user['full_name'],
        'email'      => $user['email'],
        'department' => $user['department'],
        'role'       => $user['role'],
        'status'     => $user['status'],
    ];

    $_SESSION['user'] = $sessionUser;

    jsonResponse([
        'success' => true,
        'message' => 'Login successful.',
        'user'    => $sessionUser,
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error during login.'], 500);
}
