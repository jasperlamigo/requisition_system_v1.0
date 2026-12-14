<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
}

$currentUser = requireAuth();

try {
    $pdo = getDbConnection();
    jsonResponse(fetchFullSystemState($pdo, $currentUser));
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Failed to load system state from MySQL.'], 500);
}
