<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';
require_once __DIR__ . '/../config/account_flow.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input      = readJsonInput();
$fullName   = trim((string) ($input['full_name'] ?? $input['name'] ?? ''));
$department = trim((string) ($input['department'] ?? ''));
$rawGender  = strtolower(trim((string) ($input['gender'] ?? '')));
$rawRole    = trim((string) ($input['role'] ?? ''));
$email      = trim((string) ($input['email'] ?? ''));
$password   = (string) ($input['password'] ?? '');

if ($fullName === '' || $department === '' || $rawGender === '' || $email === '' || $password === '') {
    jsonResponse(['success' => false, 'error' => 'All fields including Gender are required.'], 400);
}

if (!in_array($rawGender, ['male', 'female'], true)) {
    jsonResponse(['success' => false, 'error' => 'Please select a valid Gender (Male or Female).'], 400);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'error' => 'Please provide a valid email address.'], 400);
}

if (strlen($password) < 6) {
    jsonResponse(['success' => false, 'error' => 'Password must be at least 6 characters.'], 400);
}

// Keep role empty on self-registration so Administrator explicitly assigns & activates it
$roleMap = [
    'requester'   => 'Requestor',
    'approver'    => 'Department Head',
    'super_admin' => 'Admin',
];
$role = $rawRole !== '' ? ($roleMap[strtolower($rawRole)] ?? $rawRole) : '';

try {
    $pdo = getDbConnection();

    $check = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $check->execute([':email' => $email]);
    if ($check->fetch()) {
        jsonResponse(['success' => false, 'error' => 'An account with this email already exists.'], 409);
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $stmt = $pdo->prepare(
        'INSERT INTO users (full_name, email, password_hash, department, gender, role, status)
         VALUES (:full_name, :email, :password_hash, :department, :gender, :role, :status)'
    );
    $stmt->execute([
        ':full_name'     => $fullName,
        ':email'         => $email,
        ':password_hash' => $passwordHash,
        ':department'    => $department,
        ':gender'        => $rawGender,
        ':role'          => $role,
        ':status'        => 'pending',
    ]);
    $userId = (int) $pdo->lastInsertId();

    insertNotification(
        $pdo,
        'Admin',
        'New Account Registration',
        "{$fullName} ({$department}) registered with status Pending Admin Approval / Deactivated. Assign a role to activate.",
        'info',
        $email
    );

    $mail = notifyNewRegistration($pdo, [
        'id'         => $userId,
        'full_name'  => $fullName,
        'email'      => $email,
        'department' => $department,
        'gender'     => $rawGender,
        'role'       => $role,
    ]);

    $notice = $mail['user_mail_sent']
        ? " A confirmation email was sent to {$email}."
        : '';

    jsonResponse([
        'success'    => true,
        'message'    => "Registration submitted for {$fullName} ({$department}). Status: Pending Admin Approval / Deactivated until an Administrator activates your account and assigns your role." . $notice
            . " You will be emailed once the Administrator decides.",
        'user_id'    => $userId,
        'email_sent' => $mail['user_mail_sent'],
    ], 201);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error during registration.'], 500);
}
