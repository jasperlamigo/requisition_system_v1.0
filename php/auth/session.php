<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

try {
    $user = getAuthenticatedUser();
    if (!$user) {
        jsonResponse([
            'success'       => true,
            'authenticated' => false,
            'user'          => null,
            'redirect'      => '../auth/index.html',
        ]);
    }

    jsonResponse([
        'success'       => true,
        'authenticated' => true,
        'user'          => $user,
        'redirect'      => roleRedirectPath($user['role']),
    ]);
} catch (Throwable $e) {
    jsonResponse([
        'success'       => false,
        'authenticated' => false,
        'error'         => 'Unable to verify server session.',
    ], 500);
}
