<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$accessToken = trim((string) ($input['access_token'] ?? ''));

if ($accessToken === '') {
    jsonResponse(['success' => false, 'error' => 'Missing Google access token.'], 400);
}

function fetchGoogleUserInfo(string $accessToken): ?array
{
    $url = 'https://www.googleapis.com/oauth2/v3/userinfo';

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 10,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Bearer ' . $accessToken,
                'Accept: application/json',
            ],
        ]);
        $raw = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($raw === false || $code < 200 || $code >= 300) {
            return null;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : null;
    }

    $ctx = stream_context_create([
        'http' => [
            'method'  => 'GET',
            'header'  => "Authorization: Bearer {$accessToken}\r\nAccept: application/json\r\n",
            'timeout' => 10,
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if ($raw === false) {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

$profile = fetchGoogleUserInfo($accessToken);
if (!$profile || empty($profile['email'])) {
    jsonResponse(['success' => false, 'error' => 'Unable to verify your Google / Gmail account. Please try again.'], 401);
}

if (isset($profile['email_verified']) && !$profile['email_verified']) {
    jsonResponse(['success' => false, 'error' => 'Your Google email address is not verified.'], 403);
}

$email = trim((string) $profile['email']);
$picture = trim((string) ($profile['picture'] ?? ''));

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, department, gender, role, secondary_role, status, avatar_data_url
         FROM users
         WHERE LOWER(email) = LOWER(:email)
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user) {
        jsonResponse([
            'success' => false,
            'error'   => "No LEYECO account found for {$email}. Please register first using Create Account.",
        ], 404);
    }

    if ($user['status'] === 'pending' || $user['status'] === 'deactivated') {
        jsonResponse([
            'success' => false,
            'error'   => 'Account status: Pending Admin Approval / Deactivated. Please wait for an Administrator to activate your account and assign your role.',
        ], 403);
    }

    if ($user['status'] !== 'active') {
        jsonResponse([
            'success' => false,
            'error'   => 'Your account is ' . $user['status'] . '. Please contact the Administrator.',
        ], 403);
    }

    if (trim((string) $user['role']) === '') {
        jsonResponse([
            'success' => false,
            'error'   => 'Account status: Pending Admin Approval / Deactivated (No role assigned yet by the Administrator).',
        ], 403);
    }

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
        ':method' => 'Google',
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
        'avatarDataUrl'  => $user['avatar_data_url'] ?: ($picture !== '' ? $picture : null),
        'provider'       => 'Google',
    ];

    $_SESSION['user'] = $sessionUser;

    jsonResponse([
        'success'  => true,
        'message'  => "Signed in with Google ({$email}).",
        'user'     => $sessionUser,
        'redirect' => roleRedirectPath($sessionUser['role']),
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Database error during Google sign-in.'], 500);
}
