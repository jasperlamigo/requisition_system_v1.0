<?php
declare(strict_types=1);

/**
 * Emailed Admin decision page (Approve / Reject a pending account request).
 *
 * Reached from the one-time link inside the "New account request" email.
 * GET  -> shows the applicant + role picker (nothing changes on GET, so mail scanners are harmless)
 * POST -> applies the decision, records it on the Admin dashboard, emails the applicant.
 */

require_once __DIR__ . '/../config/session.php';
require_once __DIR__ . '/../config/account_flow.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");

function h(string $v): string
{
    return htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function renderPage(string $title, string $bodyHtml, int $status = 200): void
{
    http_response_code($status);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex,nofollow"><title>' . h($title) . ' - LEYECO III</title><style>'
        . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef2f7;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;padding:20px}'
        . '.card{width:100%;max-width:520px;background:#fff;border:1px solid #dbe3ee;border-radius:16px;box-shadow:0 18px 40px -18px rgba(15,23,42,.35);overflow:hidden}'
        . '.head{background:#1d4ed8;color:#fff;padding:16px 22px;font-weight:700}.body{padding:22px}h1{font-size:20px;margin:0 0 12px}'
        . 'table{width:100%;border-collapse:collapse;margin:10px 0 16px;font-size:14px}td{padding:8px 10px;border-bottom:1px solid #eef2f7}td:first-child{color:#64748b;width:36%}'
        . 'label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px}select,textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:10px;font:inherit}'
        . 'select:hover,textarea:hover,select:focus,textarea:focus{border-color:#1d4ed8;outline:none;box-shadow:0 0 0 3px rgba(29,78,216,.15)}'
        . '.row{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}button{flex:1;min-width:150px;padding:12px;border:0;border-radius:10px;color:#fff;font-weight:700;font-size:14px;cursor:pointer}'
        . '.ok{background:#16a34a}.no{background:#dc2626}.msg{padding:12px 14px;border-radius:10px;font-size:14px;line-height:1.5}'
        . '.msg.good{background:#dcfce7;color:#14532d}.msg.bad{background:#fee2e2;color:#7f1d1d}.msg.info{background:#e0f2fe;color:#0c4a6e}a{color:#1d4ed8}'
        . '</style></head><body><div class="card"><div class="head">LEYECO III &bull; Account Request Decision</div><div class="body">'
        . $bodyHtml . '</div></div></body></html>';
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'POST'], true)) {
    renderPage('Not allowed', '<div class="msg bad">Method not allowed.</div>', 405);
}

$token = (string) ($method === 'POST' ? ($_POST['token'] ?? '') : ($_GET['token'] ?? ''));
if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
    renderPage('Invalid link', '<h1>Invalid link</h1><div class="msg bad">This decision link is not valid. Please use the latest email, or review the request from the Admin dashboard.</div>', 400);
}

try {
    $pdo = getDbConnection();
    $find = $pdo->prepare(
        'SELECT t.id AS token_id, t.user_id, t.admin_email, t.expires_at, t.used_at,
                u.full_name, u.email, u.department, u.gender, u.role, u.status, u.created_at
         FROM account_decision_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = :hash
         LIMIT 1'
    );
    $find->execute([':hash' => hash('sha256', $token)]);
    $row = $find->fetch();

    if (!$row) {
        renderPage('Invalid link', '<h1>Invalid link</h1><div class="msg bad">This decision link was not recognized.</div>', 404);
    }

    if ($row['status'] !== 'pending' || $row['used_at'] !== null) {
        $by = '';
        $who = $pdo->prepare('SELECT decided_by, decided_at FROM users WHERE id = :id');
        $who->execute([':id' => (int) $row['user_id']]);
        $d = $who->fetch();
        if ($d && $d['decided_by']) {
            $by = ' Decided by ' . h((string) $d['decided_by']) . ' on ' . h((string) $d['decided_at']) . '.';
        }
        renderPage(
            'Already handled',
            '<h1>Already handled</h1><div class="msg info">The request from <strong>' . h((string) $row['full_name'])
            . '</strong> is already <strong>' . h((string) $row['status']) . '</strong>.' . $by . '</div>'
        );
    }

    if (strtotime((string) $row['expires_at']) < time()) {
        renderPage('Link expired', '<h1>Link expired</h1><div class="msg bad">This link has expired. Please approve or reject the request from the Admin dashboard instead.</div>', 410);
    }

    $decidedBy = $row['admin_email'] . ' (Admin via email)';

    if ($method === 'POST') {
        $decision = (string) ($_POST['decision'] ?? '');
        $role     = trim((string) ($_POST['role'] ?? ''));
        $note     = (string) ($_POST['note'] ?? '');

        $res = applyAccountDecision($pdo, (int) $row['user_id'], $decision, $role, $note, $decidedBy);

        if (!$res['ok']) {
            renderPage('Could not save', '<h1>Could not save</h1><div class="msg bad">' . h((string) $res['error']) . '</div>'
                . '<p><a href="?token=' . h($token) . '">&larr; Back</a></p>', 400);
        }

        if ($decision === 'approve') {
            renderPage(
                'Approved',
                '<h1>Account approved</h1><div class="msg good"><strong>' . h((string) $row['full_name']) . '</strong> is now active as <strong>'
                . h($role) . '</strong> (' . h(describeAccountRole($role)) . '). '
                . ($res['mail_sent'] ? 'An approval email was sent to the applicant.' : 'The decision was recorded on the Admin dashboard.')
                . '</div><p>The Admin dashboard has been updated automatically.</p>'
            );
        }

        renderPage(
            'Rejected',
            '<h1>Account rejected</h1><div class="msg good">The request from <strong>' . h((string) $row['full_name']) . '</strong> was rejected. '
            . ($res['mail_sent'] ? 'The applicant was notified by email.' : 'The decision was recorded on the Admin dashboard.')
            . '</div><p>The Admin dashboard has been updated automatically.</p>'
        );
    }

    // ---- GET: confirmation form -------------------------------------------------
    $intent = (string) ($_GET['intent'] ?? 'approve');
    $preRole = in_array((string) $row['role'], assignableRoles(), true) ? (string) $row['role'] : '';

    $options = '<option value="">-- Select Role --</option>';
    foreach (assignableRoles() as $r) {
        $options .= '<option value="' . h($r) . '"' . ($r === $preRole ? ' selected' : '') . '>' . h($r) . '</option>';
    }

    $body = '<h1>' . ($intent === 'reject' ? 'Reject account request' : 'Approve account request') . '</h1>'
        . '<table>'
        . '<tr><td>Applicant</td><td><strong>' . h((string) $row['full_name']) . '</strong></td></tr>'
        . '<tr><td>Email</td><td>' . h((string) $row['email']) . '</td></tr>'
        . '<tr><td>Department</td><td>' . h((string) $row['department']) . '</td></tr>'
        . '<tr><td>Gender</td><td>' . h(ucfirst((string) $row['gender'])) . '</td></tr>'
        . '<tr><td>Registered</td><td>' . h((string) $row['created_at']) . '</td></tr>'
        . '</table>'
        . '<form method="post" action="">'
        . '<input type="hidden" name="token" value="' . h($token) . '">'
        . '<label for="role">Assign system role (required to approve)</label>'
        . '<select id="role" name="role">' . $options . '</select>'
        . '<label for="note">Remarks / reason (optional, included in the email to the applicant)</label>'
        . '<textarea id="note" name="note" rows="3" maxlength="250"></textarea>'
        . '<div class="row">'
        . '<button class="ok" type="submit" name="decision" value="approve">Approve &amp; Activate</button>'
        . '<button class="no" type="submit" name="decision" value="reject">Reject</button>'
        . '</div></form>';

    renderPage('Decide', $body);
} catch (Throwable $e) {
    renderPage('Server error', '<h1>Server error</h1><div class="msg bad">Something went wrong while processing this request. Please use the Admin dashboard instead.</div>', 500);
}
