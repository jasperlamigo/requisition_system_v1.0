<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$email = trim((string) ($input['email'] ?? ''));

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'error' => 'Ilagay ang valid na work email.'], 400);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT id, email FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user) {
        jsonResponse(['success' => false, 'error' => 'Walang nakitang account para sa email na iyan.'], 404);
    }

    $code = (string) random_int(100000, 999999);
    $expiresAt = (new DateTimeImmutable('+15 minutes'))->format('Y-m-d H:i:s');

    $insert = $pdo->prepare(
        'INSERT INTO password_resets (user_id, email, code, expires_at)
         VALUES (:user_id, :email, :code, :expires_at)'
    );
    $insert->execute([
        ':user_id'    => (int) $user['id'],
        ':email'      => $user['email'],
        ':code'       => $code,
        ':expires_at' => $expiresAt,
    ]);

    // demo_code is returned for local XAMPP testing since no SMTP mailer is configured yet.
    jsonResponse([
        'success'   => true,
        'message'   => 'Naipadala na ang reset code sa iyong email.',
        'demo_code' => $code,
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error while generating reset code.'], 500);
}
