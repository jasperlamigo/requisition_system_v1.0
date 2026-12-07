<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$email    = trim((string) ($input['email'] ?? ''));
$code     = trim((string) ($input['code'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($email === '' || $code === '' || strlen($password) < 6) {
    jsonResponse(['success' => false, 'error' => 'Invalid email, reset code, or password.'], 400);
}

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT id, user_id, expires_at, used_at
         FROM password_resets
         WHERE email = :email AND code = :code
         ORDER BY id DESC
         LIMIT 1'
    );
    $stmt->execute([':email' => $email, ':code' => $code]);
    $reset = $stmt->fetch();

    if (!$reset) {
        jsonResponse(['success' => false, 'error' => 'Mali ang reset code.'], 400);
    }

    if ($reset['used_at'] !== null) {
        jsonResponse(['success' => false, 'error' => 'Nagamit na ang reset code na ito.'], 400);
    }

    if (strtotime($reset['expires_at']) < time()) {
        jsonResponse(['success' => false, 'error' => 'Nag-expire na ang reset code. Humingi ng bago.'], 400);
    }

    $pdo->beginTransaction();

    $updateUser = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
    $updateUser->execute([
        ':hash' => password_hash($password, PASSWORD_DEFAULT),
        ':id'   => (int) $reset['user_id'],
    ]);

    $markUsed = $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = :id');
    $markUsed->execute([':id' => (int) $reset['id']]);

    $pdo->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Matagumpay na na-update ang password!',
    ]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while updating password.'], 500);
}
