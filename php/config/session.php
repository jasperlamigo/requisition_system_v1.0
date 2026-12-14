<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

/**
 * Starts a hardened PHP session for LEYECO III Requisition System.
 */
function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    ini_set('session.use_strict_mode', '1');
    ini_set('session.cookie_httponly', '1');
    session_name('LEYECO_SESSID');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/**
 * Maps an assigned user role to its relative dashboard HTML path (from /html/<module>/).
 */
function roleRedirectPath(string $role): string
{
    $norm = strtolower(trim($role));
    return match ($norm) {
        'admin', 'super_admin'                                               => '../admin/dashboard.html',
        'department head', 'approver'                                        => '../approvals/dept_head.html',
        'warehouse section head'                                             => '../approvals/warehouse_check.html',
        'budget officer'                                                     => '../approvals/budget_officer.html',
        'auditor'                                                            => '../approvals/auditor.html',
        'general manager'                                                    => '../approvals/general_manager.html',
        'approvals queue'                                                    => '../approvals/queue.html',
        'bac secretary', 'bac member', 'bac member 2', 'bac chairperson'     => '../bac/canvassing.html',
        'purchaser'                                                          => '../procurement/po_hub.html',
        'warehouse head'                                                     => '../warehouse/receiving.html',
        default                                                              => '../requestor/dashboard.html',
    };
}

/**
 * Re-validates the active session against the MySQL users table so deactivated,
 * role-changed, or deleted users are synced or evicted immediately.
 */
function getAuthenticatedUser(?PDO $pdo = null): ?array
{
    startSecureSession();

    if (empty($_SESSION['user']) || empty($_SESSION['user']['id'])) {
        return null;
    }

    $pdo = $pdo ?? getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, department, gender, role, status, avatar_data_url
         FROM users
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->execute([':id' => (int) $_SESSION['user']['id']]);
    $row = $stmt->fetch();

    if (!$row || $row['status'] !== 'active' || trim((string) $row['role']) === '') {
        unset($_SESSION['user']);
        return null;
    }

    $sessionUser = [
        'id'            => (int) $row['id'],
        'full_name'     => $row['full_name'],
        'email'         => $row['email'],
        'department'    => $row['department'],
        'gender'        => $row['gender'] ?: 'male',
        'role'          => $row['role'],
        'status'        => $row['status'],
        'avatarDataUrl' => $row['avatar_data_url'] ?: null,
    ];

    $_SESSION['user'] = $sessionUser;
    return $sessionUser;
}

/**
 * Enforces authentication and optional role whitelist on API endpoints.
 *
 * @param string[] $allowedRoles Empty array allows any active authenticated user.
 */
function requireAuth(array $allowedRoles = []): array
{
    $user = getAuthenticatedUser();
    if (!$user) {
        jsonResponse([
            'success'       => false,
            'authenticated' => false,
            'error'         => 'Session expired or not signed in. Please sign in to continue.',
            'redirect'      => '../auth/index.html',
        ], 401);
    }

    if (!empty($allowedRoles)) {
        $userRoleNorm = strtolower(trim((string) $user['role']));
        $matched = false;
        foreach ($allowedRoles as $allowed) {
            if (strtolower(trim($allowed)) === $userRoleNorm) {
                $matched = true;
                break;
            }
        }
        if (!$matched) {
            jsonResponse([
                'success'       => false,
                'authenticated' => true,
                'authorized'    => false,
                'error'         => 'Access denied for role: ' . $user['role'],
                'user'          => $user,
                'redirect'      => roleRedirectPath($user['role']),
            ], 403);
        }
    }

    return $user;
}

/**
 * Inserts a role-targeted notification into MySQL notifications table.
 */
function insertNotification(
    PDO $pdo,
    string $targetRole,
    string $title,
    string $message,
    string $type = 'info',
    string $ref = ''
): array {
    $ts = formatDisplayNow();
    $stmt = $pdo->prepare(
        'INSERT INTO notifications (target_role, title, message, type, ref_code, timestamp_display, is_read)
         VALUES (:role, :title, :msg, :type, :ref, :ts, 0)'
    );
    $stmt->execute([
        ':role'  => $targetRole ?: 'All',
        ':title' => $title,
        ':msg'   => $message,
        ':type'  => $type ?: 'info',
        ':ref'   => $ref,
        ':ts'    => $ts,
    ]);

    return [
        'id'        => (int) $pdo->lastInsertId(),
        'targetRole'=> $targetRole ?: 'All',
        'title'     => $title,
        'message'   => $message,
        'type'      => $type ?: 'info',
        'ref'       => $ref,
        'timestamp' => $ts,
        'read'      => false,
        'readAt'    => null,
    ];
}
