<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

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
        'SELECT id, full_name, email, password_hash, department, gender, role, secondary_role, status, avatar_data_url
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        jsonResponse(['success' => false, 'error' => 'Invalid email or password.'], 401);
    }

    if ($user['status'] === 'pending' || $user['status'] === 'deactivated') {
        jsonResponse([
            'success' => false,
            'error'   => 'Account status: Pending Admin Approval / Deactivated. Please wait for the Administrator to activate your account and assign your role.',
        ], 403);
    }

    if ($user['status'] !== 'active') {
        jsonResponse([
            'success' => false,
            'error'   => 'Your account is inactive or restricted (' . $user['status'] . '). Please contact the Administrator.',
        ], 403);
    }

    if (trim((string) $user['role']) === '') {
        jsonResponse([
            'success' => false,
            'error'   => 'Account status: Pending Admin Approval / Deactivated (No role assigned yet by the Administrator).',
        ], 403);
    }

    // Update last_login_at and record login_history
    $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = :id')
        ->execute([':id' => (int) $user['id']]);

    $ip = $_SERVER['REMOTE_ADDR'] ?? null;
    $pdo->prepare(
        'INSERT INTO login_history (user_id, email, role, method, status, ip_address)
         VALUES (:uid, :email, :role, :method, :status, :ip)'
    )->execute([
        ':uid'    => (int) $user['id'],
        ':email'  => $user['email'],
        ':role'   => $user['role'],
        ':method' => 'Credentials',
        ':status' => 'Success',
        ':ip'     => $ip,
    ]);

    startSecureSession();
    session_regenerate_id(true);

    $sessionUser = [
        'id'             => (int) $user['id'],
        'full_name'      => $user['full_name'],
        'email'          => $user['email'],
        'department'     => $user['department'],
        'gender'         => $user['gender'] ?: 'male',
        'role'           => $user['role'],
        'secondary_role' => (string) ($user['secondary_role'] ?? ''),
        'status'         => $user['status'],
        'avatarDataUrl'  => $user['avatar_data_url'] ?: null,
    ];

    $_SESSION['user'] = $sessionUser;

    jsonResponse([
        'success'  => true,
        'message'  => 'Login successful.',
        'user'     => $sessionUser,
        'redirect' => roleRedirectPath($sessionUser['role']),
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error during login.'], 500);
}
