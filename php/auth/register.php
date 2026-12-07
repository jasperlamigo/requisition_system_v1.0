<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readJsonInput();
$fullName   = trim((string) ($input['full_name'] ?? $input['name'] ?? ''));
$department = trim((string) ($input['department'] ?? ''));
$rawRole    = trim((string) ($input['role'] ?? 'Requestor'));
$email      = trim((string) ($input['email'] ?? ''));
$password   = (string) ($input['password'] ?? '');

if ($fullName === '' || $department === '' || $email === '' || $password === '') {
    jsonResponse(['success' => false, 'error' => 'All fields are required.'], 400);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'error' => 'Please provide a valid work email address.'], 400);
}

if (strlen($password) < 6) {
    jsonResponse(['success' => false, 'error' => 'Password must be at least 6 characters.'], 400);
}

$roleMap = [
    'requester'   => 'Requestor',
    'approver'    => 'Department Head',
    'super_admin' => 'Admin',
];
$role = $roleMap[strtolower($rawRole)] ?? $rawRole;

try {
    $pdo = getDbConnection();

    $check = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $check->execute([':email' => $email]);
    if ($check->fetch()) {
        jsonResponse(['success' => false, 'error' => 'An account with this email already exists.'], 409);
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $stmt = $pdo->prepare(
        'INSERT INTO users (full_name, email, password_hash, department, role, status)
         VALUES (:full_name, :email, :password_hash, :department, :role, :status)'
    );
    $stmt->execute([
        ':full_name'     => $fullName,
        ':email'         => $email,
        ':password_hash' => $passwordHash,
        ':department'    => $department,
        ':role'          => $role,
        ':status'        => 'pending',
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Account registered! Please wait for an administrator to approve and activate your account.',
        'user_id' => (int) $pdo->lastInsertId(),
    ], 201);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error during registration.'], 500);
}
