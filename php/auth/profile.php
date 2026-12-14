<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$currentUser = requireAuth();
$input = readJsonInput();
$action = trim((string) ($input['action'] ?? ''));

try {
    $pdo = getDbConnection();

    if ($action === 'upload_avatar') {
        $avatarDataUrl = trim((string) ($input['avatar_data_url'] ?? ''));
        if ($avatarDataUrl !== '' && !str_starts_with($avatarDataUrl, 'data:image/')) {
            jsonResponse(['success' => false, 'error' => 'Invalid image payload.'], 400);
        }

        $stmt = $pdo->prepare('UPDATE users SET avatar_data_url = :avatar WHERE id = :id');
        $stmt->execute([
            ':avatar' => $avatarDataUrl !== '' ? $avatarDataUrl : null,
            ':id'     => (int) $currentUser['id'],
        ]);

        $_SESSION['user']['avatarDataUrl'] = $avatarDataUrl !== '' ? $avatarDataUrl : null;

        jsonResponse([
            'success' => true,
            'message' => 'Profile picture saved.',
            'user'    => $_SESSION['user'],
        ]);
    }

    if ($action === 'delete_account') {
        $pdo->beginTransaction();

        // Reset role specimen signature if this account holds one
        $clearSig = $pdo->prepare(
            'UPDATE role_signatures
             SET specimen_signature = NULL, registered_at = NULL
             WHERE LOWER(email) = LOWER(:email)'
        );
        $clearSig->execute([':email' => (string) $currentUser['email']]);

        $del = $pdo->prepare('DELETE FROM users WHERE id = :id');
        $del->execute([':id' => (int) $currentUser['id']]);

        $pdo->commit();

        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'] ?? '/',
                $params['domain'] ?? '',
                (bool) ($params['secure'] ?? false),
                (bool) ($params['httponly'] ?? true)
            );
        }
        session_destroy();

        jsonResponse([
            'success'  => true,
            'message'  => 'Account permanently removed.',
            'redirect' => '../auth/index.html',
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported profile action.'], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonResponse(['success' => false, 'error' => 'Server error while updating profile.'], 500);
}
