<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input    = readJsonInput();
$email    = trim((string) ($input['email'] ?? ''));
$code     = trim((string) ($input['code'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($email === '' || $code === '' || strlen($password) < 6) {
    jsonResponse(['success' => false, 'error' => 'Please provide a valid email, reset code, and password (at least 6 characters).'], 400);
}

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT id, user_id, code, expires_at, used_at
         FROM password_resets
         WHERE email = :email
         ORDER BY id DESC
         LIMIT 5'
    );
    $stmt->execute([':email' => $email]);
    $candidates = $stmt->fetchAll();

    $reset = null;
    foreach ($candidates as $row) {
        if (hash_equals((string) $row['code'], $code)) {
            $reset = $row;
            break;
        }
    }

    if (!$reset) {
        jsonResponse(['success' => false, 'error' => 'Invalid reset code. Please check the 6-digit code and try again.'], 400);
    }

    if ($reset['used_at'] !== null) {
        jsonResponse(['success' => false, 'error' => 'This reset code has already been used. Please request a new code.'], 400);
    }

    if (strtotime((string) $reset['expires_at']) < time()) {
        jsonResponse(['success' => false, 'error' => 'This reset code has expired. Please request a new code.'], 400);
    }

    $pdo->beginTransaction();

    $updateUser = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
    $updateUser->execute([
        ':hash' => password_hash($password, PASSWORD_DEFAULT),
        ':id'   => (int) $reset['user_id'],
    ]);

    $markUsed = $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = :uid AND used_at IS NULL');
    $markUsed->execute([':uid' => (int) $reset['user_id']]);

    $pdo->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Password updated successfully! Redirecting to Sign In...',
    ]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while updating password.'], 500);
}
