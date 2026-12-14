<?php
declare(strict_types=1);

/**
 * Account registration / approval / password-reset email flows.
 *
 *  1. New registration  -> email to the registrant ("wait for admin approval")
 *                       -> email to every Admin with one-time Approve / Reject links
 *  2. Admin decision    -> (from the email page OR the Admin dashboard)
 *                       -> status saved in MySQL (shows on the Admin dashboard automatically)
 *                       -> email back to the registrant (approved as Requester/Approver, or rejected)
 *  3. Forgot password   -> email with a 6-digit reset code
 */

require_once __DIR__ . '/mailer.php';

const DECISION_TOKEN_TTL_DAYS = 7;

/** Roles an Admin may assign from the emailed decision page (Admin is intentionally excluded). */
function assignableRoles(): array
{
    return [
        'Requestor',
        'Department Head',
        'Warehouse Section Head',
        'Budget Officer',
        'Auditor',
        'General Manager',
        'Approvals Queue',
        'BAC Secretary',
        'BAC Member',
        'BAC Chairperson',
        'Purchaser',
        'Warehouse Head',
    ];
}

function describeAccountRole(string $role): string
{
    $r = strtolower(trim($role));
    if ($r === 'requestor' || $r === 'requester') {
        return 'Requester (create and track FM-PUR-05 requisitions)';
    }
    if ($r === 'admin') {
        return 'Administrator';
    }
    return 'Approver / Officer (' . $role . ')';
}

function getAdminRecipients(PDO $pdo): array
{
    $configured = loadMailConfig()['admin_emails'];
    $emails = [];

    if (is_array($configured) && $configured) {
        foreach ($configured as $e) {
            $e = trim((string) $e);
            if (filter_var($e, FILTER_VALIDATE_EMAIL)) {
                $emails[strtolower($e)] = $e;
            }
        }
        return array_values($emails);
    }

    $rows = $pdo->query("SELECT email FROM users WHERE role = 'Admin' AND status = 'active'")->fetchAll();
    foreach ($rows as $row) {
        $e = trim((string) $row['email']);
        if (filter_var($e, FILTER_VALIDATE_EMAIL)) {
            $emails[strtolower($e)] = $e;
        }
    }
    return array_values($emails);
}

function createDecisionToken(PDO $pdo, int $userId, string $adminEmail): string
{
    $token = bin2hex(random_bytes(32));
    $pdo->prepare(
        'INSERT INTO account_decision_tokens (user_id, admin_email, token_hash, expires_at)
         VALUES (:uid, :admin, :hash, :exp)'
    )->execute([
        ':uid'   => $userId,
        ':admin' => $adminEmail,
        ':hash'  => hash('sha256', $token),
        ':exp'   => (new DateTimeImmutable('+' . DECISION_TOKEN_TTL_DAYS . ' days'))->format('Y-m-d H:i:s'),
    ]);
    return $token;
}

/**
 * Sends the "waiting for approval" email to the registrant and the Approve/Reject email to admins.
 * Never throws; registration must succeed even if email delivery fails.
 *
 * @param array{id:int,full_name:string,email:string,department:string,gender?:string,role?:string} $user
 * @return array{user_mail_sent:bool,admin_mail_sent:int,admin_recipients:int,smtp_configured:bool}
 */
function notifyNewRegistration(PDO $pdo, array $user, string $source = 'Create Account'): array
{
    $result = [
        'user_mail_sent'   => false,
        'admin_mail_sent'  => 0,
        'admin_recipients' => 0,
        'smtp_configured'  => mailIsConfigured(),
    ];

    $name = (string) $user['full_name'];
    $when = formatDisplayNow();

    try {
        $content = buildMailContent(
            'Registration received - please wait for approval',
            [
                "Hello {$name},",
                'Thank you for registering. Your account is now PENDING ADMIN APPROVAL and cannot be used to sign in yet.',
                'An Administrator will review your request and assign your system role. You will receive another email as soon as a decision is made.',
            ],
            [],
            [
                'Name'       => $name,
                'Email'      => (string) $user['email'],
                'Department' => (string) $user['department'],
                'Status'     => 'Pending Admin Approval',
                'Submitted'  => $when,
            ]
        );
        $res = sendMail((string) $user['email'], 'LEYECO III - Registration received (waiting for approval)', $content);
        $result['user_mail_sent'] = $res['sent'];
    } catch (Throwable $e) {
        // ignore - registration already saved
    }

    try {
        $admins = getAdminRecipients($pdo);
        $result['admin_recipients'] = count($admins);
        $base = appBaseUrl();

        foreach ($admins as $adminEmail) {
            $token = createDecisionToken($pdo, (int) $user['id'], $adminEmail);
            $url   = $base . '/php/admin/email_decision.php?token=' . $token;

            $content = buildMailContent(
                'New account request needs your decision',
                [
                    "{$name} ({$user['department']}) has requested a LEYECO III Requisition System account via {$source}.",
                    'Use the buttons below to approve (and choose the role) or reject the request. The decision is recorded on the Admin dashboard automatically and the applicant is notified by email.',
                    'These links are private and valid for ' . DECISION_TOKEN_TTL_DAYS . ' days. Do not forward this email.',
                ],
                [
                    ['label' => 'Review & Approve', 'url' => $url . '&intent=approve', 'color' => '#16a34a'],
                    ['label' => 'Review & Reject',  'url' => $url . '&intent=reject',  'color' => '#dc2626'],
                ],
                [
                    'Applicant'      => $name,
                    'Email'          => (string) $user['email'],
                    'Department'     => (string) $user['department'],
                    'Gender'         => ucfirst((string) ($user['gender'] ?? 'male')),
                    'Requested role' => ((string) ($user['role'] ?? '')) !== '' ? (string) $user['role'] : '(none - Admin assigns)',
                    'Submitted'      => $when,
                ]
            );
            $res = sendMail($adminEmail, "Action needed: new account request from {$name}", $content);
            if ($res['sent']) {
                $result['admin_mail_sent']++;
            }
        }
    } catch (Throwable $e) {
        // ignore - the Admin dashboard still lists the pending account
    }

    return $result;
}

/** Emails the applicant the outcome of the Admin's decision. */
function sendAccountDecisionEmail(array $user, bool $approved, string $role, string $note, string $decidedBy): array
{
    $name  = (string) $user['full_name'];
    $login = appBaseUrl() . '/html/auth/index.html';

    if ($approved) {
        $content = buildMailContent(
            'Your account has been approved',
            [
                "Hello {$name},",
                'Good news! The Administrator approved your LEYECO III Requisition System account. You can now sign in with the email and password you registered.',
            ],
            [['label' => 'Sign In', 'url' => $login, 'color' => '#1d4ed8']],
            [
                'Account type' => describeAccountRole($role),
                'Assigned role' => $role,
                'Email'        => (string) $user['email'],
                'Decided by'   => $decidedBy,
                'Decided on'   => formatDisplayNow(),
            ]
        );
        return sendMail((string) $user['email'], 'LEYECO III - Your account was approved', $content);
    }

    $paragraphs = [
        "Hello {$name},",
        'We are sorry, but the Administrator did not approve your LEYECO III Requisition System account request.',
    ];
    if (trim($note) !== '') {
        $paragraphs[] = 'Reason / remarks: ' . trim($note);
    }
    $paragraphs[] = 'If you believe this is a mistake, please contact the Administrator or register again with the correct details.';

    $content = buildMailContent(
        'Your account request was not approved',
        $paragraphs,
        [],
        [
            'Status'     => 'Rejected',
            'Email'      => (string) $user['email'],
            'Decided by' => $decidedBy,
            'Decided on' => formatDisplayNow(),
        ]
    );
    return sendMail((string) $user['email'], 'LEYECO III - Your account request was not approved', $content);
}

/** Keeps the officer-holder record in role_signatures aligned with the newly activated account. */
function syncRoleHolder(PDO $pdo, array $user, string $role): void
{
    $pdo->prepare(
        'UPDATE role_signatures
         SET full_name = :name, department = :dept, gender = :gender, email = :email
         WHERE role_key = :rkey AND name_overridden = 0'
    )->execute([
        ':name'   => $user['full_name'],
        ':dept'   => $user['department'],
        ':gender' => ($user['gender'] ?? '') ?: 'male',
        ':email'  => $user['email'],
        ':rkey'   => $role,
    ]);
}

/**
 * Applies an Admin decision (from the emailed link) and notifies the applicant.
 *
 * @return array{ok:bool,error?:string,status?:string,role?:string,mail_sent?:bool}
 */
function applyAccountDecision(PDO $pdo, int $userId, string $decision, string $role, string $note, string $decidedBy): array
{
    $find = $pdo->prepare('SELECT id, full_name, email, department, gender, role, status FROM users WHERE id = :id LIMIT 1');
    $find->execute([':id' => $userId]);
    $user = $find->fetch();
    if (!$user) {
        return ['ok' => false, 'error' => 'Account not found.'];
    }
    if ($user['status'] !== 'pending') {
        return ['ok' => false, 'error' => 'This request was already handled (current status: ' . $user['status'] . ').'];
    }

    $note = mb_substr(trim($note), 0, 250);

    if ($decision === 'approve') {
        if (!in_array($role, assignableRoles(), true)) {
            return ['ok' => false, 'error' => 'Please choose a valid system role before approving.'];
        }
        $pdo->prepare(
            "UPDATE users SET role = :role, status = 'active', decided_at = NOW(), decided_by = :by, decision_note = :note WHERE id = :id"
        )->execute([':role' => $role, ':by' => $decidedBy, ':note' => $note, ':id' => $userId]);
        syncRoleHolder($pdo, $user, $role);

        insertNotification($pdo, 'Admin', 'Account Approved (via email)', "{$user['full_name']} was approved as {$role} by {$decidedBy}.", 'info', (string) $user['email']);
        insertNotification($pdo, $role, 'Account Activated', "Administrator activated {$user['full_name']} and assigned role {$role}.", 'info', (string) $user['email']);
    } elseif ($decision === 'reject') {
        $pdo->prepare(
            "UPDATE users SET status = 'rejected', decided_at = NOW(), decided_by = :by, decision_note = :note WHERE id = :id"
        )->execute([':by' => $decidedBy, ':note' => $note, ':id' => $userId]);

        insertNotification($pdo, 'Admin', 'Account Rejected (via email)', "{$user['full_name']} was rejected by {$decidedBy}." . ($note !== '' ? " Reason: {$note}" : ''), 'info', (string) $user['email']);
    } else {
        return ['ok' => false, 'error' => 'Unknown decision.'];
    }

    // One decision closes every emailed link for this applicant
    $pdo->prepare('UPDATE account_decision_tokens SET used_at = NOW() WHERE user_id = :id AND used_at IS NULL')
        ->execute([':id' => $userId]);

    $mail = sendAccountDecisionEmail($user, $decision === 'approve', $role, $note, $decidedBy);

    return [
        'ok'        => true,
        'status'    => $decision === 'approve' ? 'active' : 'rejected',
        'role'      => $decision === 'approve' ? $role : '',
        'mail_sent' => $mail['sent'],
        'user'      => $user,
    ];
}

/** Emails the 6-digit password reset code. */
function sendPasswordResetEmail(array $user, string $code, string $expiresAt): array
{
    $content = buildMailContent(
        'Password reset code',
        [
            'Hello ' . $user['full_name'] . ',',
            'Use the 6-digit code below on the Forgot Password page to set a new password.',
            "This code expires at {$expiresAt} (15 minutes). If you did not request a password reset, you can safely ignore this email - your password will not change.",
        ],
        [],
        [],
        $code
    );
    return sendMail((string) $user['email'], 'LEYECO III - Your password reset code', $content);
}
