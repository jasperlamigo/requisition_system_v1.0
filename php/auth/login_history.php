<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

try {
    $pdo = getDbConnection();

    $usersStmt = $pdo->query(
        "SELECT id, full_name, email, department, gender, role, status
         FROM users
         WHERE status = 'active' AND role <> ''
         ORDER BY id ASC"
    );
    $accounts = $usersStmt->fetchAll();

    $histStmt = $pdo->query(
        'SELECT email, method, status, logged_in_at
         FROM login_history
         ORDER BY id DESC
         LIMIT 150'
    );
    $historyByEmail = [];
    foreach ($histStmt->fetchAll() as $h) {
        $key = strtolower((string) $h['email']);
        if (!isset($historyByEmail[$key])) {
            $historyByEmail[$key] = [];
        }
        if (count($historyByEmail[$key]) < 4) {
            $ts = $h['logged_in_at']
                ? (new DateTimeImmutable((string) $h['logged_in_at']))->format('M d, Y, h:i A')
                : formatDisplayNow();
            $historyByEmail[$key][] = [
                'timestamp' => $ts,
                'method'    => $h['method'] ?: 'Credentials',
                'status'    => $h['status'] ?: 'Success',
            ];
        }
    }

    foreach ($accounts as &$acc) {
        $acc['id'] = (int) $acc['id'];
        $key = strtolower((string) $acc['email']);
        $acc['history'] = $historyByEmail[$key] ?? [
            ['timestamp' => 'Dec 08, 2026, 08:42 AM', 'method' => 'Credentials', 'status' => 'Success'],
            ['timestamp' => 'Dec 07, 2026, 04:15 PM', 'method' => 'Portal Session', 'status' => 'Verified'],
        ];
    }
    unset($acc);

    jsonResponse([
        'success'  => true,
        'accounts' => $accounts,
    ]);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Unable to load quick-view accounts.'], 500);
}
