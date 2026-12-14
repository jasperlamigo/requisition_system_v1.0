<?php
declare(strict_types=1);

require_once __DIR__ . '/_workflow_repo.php';

$currentUser = requireAuth();

function roleMatchesNotificationTarget(string $targetRole, ?string $roleFilter): bool
{
    if ($roleFilter === null || trim($roleFilter) === '') {
        return true;
    }
    $norm = strtolower(trim($roleFilter));
    $t = strtolower(trim($targetRole ?: 'All'));
    if ($t === 'all' || $t === $norm) {
        return true;
    }
    if (str_contains($norm, 'bac') && str_contains($t, 'bac')) {
        return true;
    }
    return false;
}

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        jsonResponse([
            'success'       => true,
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => false, 'error' => 'Method not allowed.'], 405);
    }

    $input = readJsonInput();
    $action = trim((string) ($input['action'] ?? ''));

    if ($action === 'add') {
        $title = trim((string) ($input['title'] ?? ''));
        $message = trim((string) ($input['message'] ?? ''));
        if ($title === '' || $message === '') {
            jsonResponse(['success' => false, 'error' => 'Notification title and message are required.'], 400);
        }
        insertNotification(
            $pdo,
            trim((string) ($input['targetRole'] ?? 'All')) ?: 'All',
            $title,
            $message,
            trim((string) ($input['type'] ?? 'info')) ?: 'info',
            trim((string) ($input['ref'] ?? ''))
        );

        jsonResponse([
            'success'       => true,
            'notifications' => fetchAllNotifications($pdo),
        ], 201);
    }

    if ($action === 'mark_read') {
        $id = (int) ($input['id'] ?? 0);
        if ($id > 0) {
            $pdo->prepare(
                'UPDATE notifications
                 SET is_read = 1, read_at_display = COALESCE(read_at_display, :ts)
                 WHERE id = :id'
            )->execute([
                ':ts' => formatDisplayNow(),
                ':id' => $id,
            ]);
        }
        jsonResponse([
            'success'       => true,
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'mark_all_read') {
        $roleFilter = isset($input['roleFilter']) ? trim((string) $input['roleFilter']) : (string) $currentUser['role'];
        $nowText = formatDisplayNow();
        $rows = $pdo->query('SELECT id, target_role FROM notifications WHERE is_read = 0')->fetchAll();
        $upd = $pdo->prepare('UPDATE notifications SET is_read = 1, read_at_display = :ts WHERE id = :id');
        foreach ($rows as $r) {
            if (roleMatchesNotificationTarget((string) $r['target_role'], $roleFilter)) {
                $upd->execute([':ts' => $nowText, ':id' => (int) $r['id']]);
            }
        }
        jsonResponse([
            'success'       => true,
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    if ($action === 'clear_read') {
        $roleFilter = isset($input['roleFilter']) ? trim((string) $input['roleFilter']) : (string) $currentUser['role'];
        $rows = $pdo->query('SELECT id, target_role FROM notifications WHERE is_read = 1')->fetchAll();
        $del = $pdo->prepare('DELETE FROM notifications WHERE id = :id');
        foreach ($rows as $r) {
            if (roleMatchesNotificationTarget((string) $r['target_role'], $roleFilter)) {
                $del->execute([':id' => (int) $r['id']]);
            }
        }
        jsonResponse([
            'success'       => true,
            'notifications' => fetchAllNotifications($pdo),
        ]);
    }

    jsonResponse(['success' => false, 'error' => 'Unsupported notification action.'], 400);
} catch (Throwable $e) {
    jsonResponse(['success' => false, 'error' => 'Server error while updating notifications.'], 500);
}
