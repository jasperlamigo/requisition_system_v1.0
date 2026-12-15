<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';
require_once __DIR__ . '/../config/account_flow.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input      = readJsonInput();
$provider   = trim((string) ($input['provider'] ?? 'Email Account')) ?: 'Email Account';
$email      = trim((string) ($input['email'] ?? ''));
$password   = (string) ($input['password'] ?? '');
$fullName   = trim((string) ($input['full_name'] ?? $input['name'] ?? ''));
$department = trim((string) ($input['department'] ?? ''));
$rawGender  = strtolower(trim((string) ($input['gender'] ?? 'male')));
$gender     = $rawGender === 'female' ? 'female' : 'male';
$rawRole    = strtolower(trim((string) ($input['role'] ?? 'requestor')));
$roleMap = [
    'requestor'              => 'Requestor',
    'requester'              => 'Requestor',
    'depthead'               => 'Department Head',
    'department head'        => 'Department Head',
    'warehouse'              => 'Warehouse Head',
    'warehouse head'         => 'Warehouse Head',
    'warehousecheck'         => 'Warehouse Head',
    'warehouse section head' => 'Warehouse Head',
    'budget'                 => 'Budget Officer',
    'budget officer'         => 'Budget Officer',
    'auditor'                => 'Internal Auditor',
    'internal auditor'       => 'Internal Auditor',
    'gm'                     => 'General Manager',
    'general manager'        => 'General Manager',
];
$requestedRole = $roleMap[$rawRole] ?? 'Requestor';

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'error' => 'Please enter a valid email address.'], 400);
}

if ($password === '') {
    jsonResponse(['success' => false, 'error' => 'Password is required to verify or register your account.'], 400);
}

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, password_hash, department, gender, role, status, avatar_data_url
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    // Case 1: Existing account — verify password & enforce active status + assigned role
    if ($user) {
        if (!password_verify($password, (string) $user['password_hash'])) {
            jsonResponse([
                'success' => false,
                'error'   => 'Incorrect password for this existing LEYECO account.',
            ], 401);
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
            ':method' => $provider,
            ':status' => 'Success',
            ':ip'     => $ip,
        ]);

        startSecureSession();
        session_regenerate_id(true);

        $sessionUser = [
            'id'            => (int) $user['id'],
            'full_name'     => $user['full_name'],
            'email'         => $user['email'],
            'department'    => $user['department'],
            'gender'        => $user['gender'] ?: 'male',
            'role'          => $user['role'],
            'status'        => $user['status'],
            'avatarDataUrl' => $user['avatar_data_url'] ?: null,
            'provider'      => $provider,
        ];

        $_SESSION['user'] = $sessionUser;

        jsonResponse([
            'success'  => true,
            'mode'     => 'login',
            'message'  => "Signed in via {$provider}.",
            'user'     => $sessionUser,
            'redirect' => roleRedirectPath($sessionUser['role']),
        ]);
    }

    // Case 2: Unregistered email — onboard safely as Pending Admin Approval (never self-assign role)
    if (strlen($password) < 6) {
        jsonResponse(['success' => false, 'error' => 'Password must be at least 6 characters to register a new account.'], 400);
    }

    if ($fullName === '' || $department === '') {
        jsonResponse([
            'success' => false,
            'error'   => 'No existing account found for this email. Please create an account first.',
        ], 404);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $ins = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, department, gender, role, status)
         VALUES (:name, :email, :hash, :dept, :gender, :role, 'pending')"
    );
    $ins->execute([
        ':name'   => $fullName,
        ':email'  => $email,
        ':hash'   => $hash,
        ':dept'   => $department,
        ':gender' => $gender,
        ':role'   => $requestedRole,
    ]);
    $newUserId = (int) $pdo->lastInsertId();

    insertNotification(
        $pdo,
        'Admin',
        "New {$provider} Registration",
        "{$fullName} ({$department}) registered via {$provider}. Status: Pending Admin Approval / Deactivated.",
        'info',
        $email
    );

    $mail = notifyNewRegistration($pdo, [
        'id'         => $newUserId,
        'full_name'  => $fullName,
        'email'      => $email,
        'department' => $department,
        'gender'     => $gender,
        'role'       => $requestedRole,
    ], $provider);

    jsonResponse([
        'success'    => true,
        'mode'       => 'registered_pending',
        'user_id'    => $newUserId,
        'email_sent' => $mail['user_mail_sent'],
        'message'    => "Account submitted via {$provider} for {$fullName} ({$department}). Status: Pending Admin Approval / Deactivated until an Administrator activates your account and assigns your role."
            . ($mail['user_mail_sent'] ? " A confirmation email was sent to {$email}." : '')
            . ' You will be emailed once the Administrator decides.',
    ], 201);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error during provider authentication.'], 500);
}
