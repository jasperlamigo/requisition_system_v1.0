<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/account_flow.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$email = trim((string) ($input['email'] ?? ''));

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'error' => 'Please enter a valid email address.'], 400);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT id, full_name, email, status, role FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user) {
        jsonResponse(['success' => false, 'error' => 'No account found for that email address.'], 404);
    }

    if (($user['status'] ?? '') !== 'active' || trim((string) ($user['role'] ?? '')) === '') {
        jsonResponse([
            'success' => false,
            'error'   => 'This account is not active. Password reset is only available for active accounts.',
        ], 403);
    }

    // Throttle: one reset email per minute per account (prevents mailbox flooding)
    $recent = $pdo->prepare(
        'SELECT COUNT(*) FROM password_resets WHERE user_id = :uid AND created_at > (NOW() - INTERVAL 60 SECOND)'
    );
    $recent->execute([':uid' => (int) $user['id']]);
    if ((int) $recent->fetchColumn() > 0) {
        jsonResponse([
            'success' => false,
            'error'   => 'A reset code was just sent. Please wait one minute before requesting another.',
        ], 429);
    }

    $pdo->beginTransaction();

    // Invalidate any previous unused reset codes for this user
    $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = :uid AND used_at IS NULL')
        ->execute([':uid' => (int) $user['id']]);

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
    $resetId = (int) $pdo->lastInsertId();

    $pdo->commit();

    $mail = sendPasswordResetEmail($user, $code, $expiresAt);

    // SMTP is configured but delivery failed: never reveal the code, revoke it and report.
    if ($mail['configured'] && !$mail['sent']) {
        $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = :id')->execute([':id' => $resetId]);
        jsonResponse([
            'success' => false,
            'error'   => 'We could not send the reset email right now. Please try again in a few minutes or contact the Administrator.',
        ], 424);
    }

    $payload = ['success' => true, 'mail_sent' => $mail['sent']];

    if ($mail['sent']) {
        $payload['message'] = 'A 6-digit password reset code has been sent to your email. Check your inbox (and spam folder); it expires in 15 minutes.';
    } else {
        // SMTP not configured yet (local development): code is kept in the protected outbox log
        $payload['message'] = 'Email sending is not configured yet. Password reset code generated (valid for 15 minutes).';
        $remoteAddr = $_SERVER['REMOTE_ADDR'] ?? '';
        if (in_array($remoteAddr, ['127.0.0.1', '::1', 'localhost'], true)) {
            $payload['dev_reset_code'] = $code;
        }
    }

    jsonResponse($payload);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while generating reset code.'], 500);
}
