<?php
declare(strict_types=1);

/**
 * Minimal dependency-free SMTP mailer (STARTTLS / SSL / plain, AUTH LOGIN)
 * for LEYECO III Requisition System. Settings live in mail_config.php.
 */

function loadMailConfig(): array
{
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }

    $defaults = [
        'host'         => '',
        'port'         => 587,
        'encryption'   => 'tls',
        'username'     => '',
        'password'     => '',
        'from_email'   => '',
        'from_name'    => 'LEYECO III Requisition System',
        'admin_emails' => [],
        'app_base_url' => 'http://localhost/requisition_system_v1.0',
        'timeout'      => 12,
        'verify_peer'  => true,
    ];

    $file   = __DIR__ . '/mail_config.php';
    $loaded = is_file($file) ? require $file : [];
    $cfg    = array_merge($defaults, is_array($loaded) ? $loaded : []);

    $cfg['host']       = trim((string) $cfg['host']);
    $cfg['username']   = trim((string) $cfg['username']);
    $cfg['password']   = (string) $cfg['password'];
    $cfg['encryption'] = strtolower(trim((string) $cfg['encryption']));
    if (!in_array($cfg['encryption'], ['tls', 'ssl', 'none'], true)) {
        $cfg['encryption'] = 'tls';
    }
    $cfg['port']    = (int) $cfg['port'];
    $cfg['timeout'] = max(3, (int) $cfg['timeout']);

    $from = trim((string) $cfg['from_email']);
    if ($from === '' && str_contains($cfg['username'], '@')) {
        $from = $cfg['username'];
    }
    $cfg['from_email'] = $from !== '' ? $from : 'noreply@localhost';

    return $cfg;
}

function mailIsConfigured(): bool
{
    return loadMailConfig()['host'] !== '';
}

function appBaseUrl(): string
{
    return rtrim((string) loadMailConfig()['app_base_url'], '/');
}

function cleanHeaderValue(string $value): string
{
    return trim(str_replace(["\r", "\n", "\0"], ' ', $value));
}

function encodeMimeHeader(string $value): string
{
    $value = cleanHeaderValue($value);
    if (preg_match('/^[\x20-\x7E]*$/', $value)) {
        return $value;
    }
    return '=?UTF-8?B?' . base64_encode($value) . '?=';
}

function appendMailLog(string $line): void
{
    $dir = __DIR__ . '/../storage';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    @file_put_contents(
        $dir . '/mail_outbox.log',
        '[' . (new DateTimeImmutable('now'))->format('Y-m-d H:i:s') . '] ' . $line . "\n",
        FILE_APPEND | LOCK_EX
    );
}

/**
 * Builds a branded HTML + plain-text email body.
 *
 * @param string[]                                          $paragraphs
 * @param array<int,array{label:string,url:string,color?:string}> $buttons
 * @param array<string,string>                              $facts
 */
function buildMailContent(
    string $heading,
    array $paragraphs,
    array $buttons = [],
    array $facts = [],
    string $highlight = ''
): array {
    $esc = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

    $html  = '<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#eef2f7;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">';
    $html .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">';
    $html .= '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dbe3ee;">';
    $html .= '<tr><td style="background:#1d4ed8;color:#ffffff;padding:18px 24px;font-size:16px;font-weight:700;">LEYECO III &bull; Requisition System</td></tr>';
    $html .= '<tr><td style="padding:24px;">';
    $html .= '<h2 style="margin:0 0 14px;font-size:20px;color:#0f172a;">' . $esc($heading) . '</h2>';

    $text = $heading . "\r\n" . str_repeat('=', min(60, max(8, strlen($heading)))) . "\r\n\r\n";

    foreach ($paragraphs as $p) {
        $html .= '<p style="margin:0 0 12px;line-height:1.55;font-size:14px;">' . nl2br($esc((string) $p)) . '</p>';
        $text .= (string) $p . "\r\n\r\n";
    }

    if ($highlight !== '') {
        $html .= '<div style="margin:16px 0;padding:14px;text-align:center;font-size:30px;letter-spacing:8px;font-weight:800;'
            . 'background:#eff6ff;border:1px dashed #1d4ed8;border-radius:10px;color:#1d4ed8;">' . $esc($highlight) . '</div>';
        $text .= "    {$highlight}\r\n\r\n";
    }

    if ($facts) {
        $html .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 16px;border:1px solid #e2e8f0;border-radius:10px;font-size:13px;">';
        foreach ($facts as $label => $value) {
            $html .= '<tr><td style="padding:8px 12px;color:#64748b;width:38%;border-bottom:1px solid #eef2f7;">' . $esc((string) $label)
                . '</td><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eef2f7;">' . $esc((string) $value) . '</td></tr>';
            $text .= str_pad((string) $label . ':', 18) . (string) $value . "\r\n";
        }
        $html .= '</table>';
        $text .= "\r\n";
    }

    foreach ($buttons as $b) {
        $color = (string) ($b['color'] ?? '#1d4ed8');
        $html .= '<a href="' . $esc((string) $b['url']) . '" style="display:inline-block;margin:6px 8px 6px 0;padding:11px 20px;border-radius:10px;'
            . 'background:' . $esc($color) . ';color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;">' . $esc((string) $b['label']) . '</a>';
        $text .= $b['label'] . ":\r\n" . $b['url'] . "\r\n\r\n";
    }

    $html .= '</td></tr><tr><td style="padding:14px 24px;background:#f8fafc;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;">'
        . 'This is an automated message from the LEYECO III Requisition System. Please do not reply.</td></tr>';
    $html .= '</table></td></tr></table></body></html>';
    $text .= "-- \r\nAutomated message from the LEYECO III Requisition System. Please do not reply.\r\n";

    return ['html' => $html, 'text' => $text];
}

function findCaBundle(): string
{
    $candidates = [
        (string) ini_get('openssl.cafile'),
        (string) ini_get('curl.cainfo'),
    ];
    $bases = array_filter([
        PHP_BINARY !== '' ? dirname(PHP_BINARY) : '',
        'C:/xampp/php',
        'C:/xampp/apache/bin',
    ]);
    foreach ($bases as $base) {
        $candidates[] = $base . '/extras/ssl/cacert.pem';
        $candidates[] = $base . '/curl-ca-bundle.crt';
        $candidates[] = dirname($base) . '/apache/bin/curl-ca-bundle.crt';
        $candidates[] = dirname($base) . '/php/extras/ssl/cacert.pem';
    }
    foreach ($candidates as $c) {
        if ($c !== '' && is_file($c)) {
            return $c;
        }
    }
    return '';
}

/** @return array{0:int,1:string} */
function smtpReadResponse($fp): array
{
    $text = '';
    $code = 0;
    while (($line = fgets($fp, 1024)) !== false) {
        $text .= $line;
        if (strlen($line) >= 4 && $line[3] === ' ') {
            $code = (int) substr($line, 0, 3);
            break;
        }
        if (strlen($line) < 4) {
            break;
        }
    }
    return [$code, trim($text)];
}

function smtpCommand($fp, string $command, array $okCodes): string
{
    fwrite($fp, $command . "\r\n");
    [$code, $text] = smtpReadResponse($fp);
    if (!in_array($code, $okCodes, true)) {
        throw new RuntimeException("SMTP server replied {$code}: {$text}");
    }
    return $text;
}

function smtpDeliver(array $cfg, string $to, string $fromEmail, string $rawMessage): void
{
    $enc     = (string) $cfg['encryption'];
    $host    = (string) $cfg['host'];
    $port    = (int) $cfg['port'];
    $timeout = (int) $cfg['timeout'];
    $verify  = (bool) $cfg['verify_peer'];

    $ssl = [
        'verify_peer'       => $verify,
        'verify_peer_name'  => $verify,
        'allow_self_signed' => !$verify,
        'peer_name'         => $host,
        'SNI_enabled'       => true,
    ];
    $ca = $verify ? findCaBundle() : '';
    if ($ca !== '') {
        $ssl['cafile'] = $ca;
    }
    $ctx = stream_context_create(['ssl' => $ssl]);

    $remote = ($enc === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port;
    $fp = @stream_socket_client($remote, $errno, $errstr, (float) $timeout, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        throw new RuntimeException("Cannot connect to SMTP server {$host}:{$port} ({$errstr})");
    }
    stream_set_timeout($fp, $timeout);

    try {
        [$code, $text] = smtpReadResponse($fp);
        if ($code !== 220) {
            throw new RuntimeException("SMTP server greeting failed ({$code}): {$text}");
        }

        smtpCommand($fp, 'EHLO localhost', [250]);

        if ($enc === 'tls') {
            smtpCommand($fp, 'STARTTLS', [220]);
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('Unable to start TLS encryption with the SMTP server (check port/encryption/CA bundle).');
            }
            smtpCommand($fp, 'EHLO localhost', [250]);
        }

        if ($cfg['username'] !== '') {
            smtpCommand($fp, 'AUTH LOGIN', [334]);
            smtpCommand($fp, base64_encode((string) $cfg['username']), [334]);
            smtpCommand($fp, base64_encode((string) $cfg['password']), [235]);
        }

        smtpCommand($fp, "MAIL FROM:<{$fromEmail}>", [250]);
        smtpCommand($fp, "RCPT TO:<{$to}>", [250, 251]);
        smtpCommand($fp, 'DATA', [354]);

        $data = preg_replace('/^\./m', '..', $rawMessage);
        fwrite($fp, $data . "\r\n.\r\n");
        [$code, $text] = smtpReadResponse($fp);
        if ($code !== 250) {
            throw new RuntimeException("SMTP server rejected the message ({$code}): {$text}");
        }

        @fwrite($fp, "QUIT\r\n");
    } finally {
        fclose($fp);
    }
}

/**
 * Sends one email. Never throws.
 *
 * @param array{html:string,text:string} $content
 * @return array{sent:bool,configured:bool,error:string}
 */
function sendMail(string $to, string $subject, array $content): array
{
    $to      = trim($to);
    $subject = cleanHeaderValue($subject);
    $cfg     = loadMailConfig();

    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $to)) {
        appendMailLog("TO={$to} | SUBJECT={$subject} | STATUS=invalid_recipient");
        return ['sent' => false, 'configured' => mailIsConfigured(), 'error' => 'Invalid recipient email address.'];
    }

    if (!mailIsConfigured()) {
        // Dev fallback: keep full text in the protected outbox log so the flow is still testable.
        appendMailLog(
            "TO={$to} | SUBJECT={$subject} | STATUS=not_sent_smtp_not_configured\n"
            . "----- BEGIN MESSAGE -----\n" . str_replace("\r\n", "\n", $content['text']) . "----- END MESSAGE -----"
        );
        return ['sent' => false, 'configured' => false, 'error' => 'SMTP is not configured.'];
    }

    $fromEmail = cleanHeaderValue((string) $cfg['from_email']);
    $fromName  = cleanHeaderValue((string) $cfg['from_name']);
    $boundary  = 'b_' . bin2hex(random_bytes(12));
    $domain    = substr(strrchr($fromEmail, '@') ?: '@localhost', 1);

    $headers = [
        'Date: ' . date('r'),
        'From: ' . encodeMimeHeader($fromName) . " <{$fromEmail}>",
        "To: <{$to}>",
        'Subject: ' . encodeMimeHeader($subject),
        'Message-ID: <' . bin2hex(random_bytes(10)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
        'X-Mailer: LEYECO-III-Requisition-System',
    ];

    $body  = "--{$boundary}\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($content['text']), 76, "\r\n")
        . "--{$boundary}\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($content['html']), 76, "\r\n")
        . "--{$boundary}--\r\n";

    $raw = implode("\r\n", $headers) . "\r\n\r\n" . $body;

    try {
        smtpDeliver($cfg, $to, $fromEmail, $raw);
        appendMailLog("TO={$to} | SUBJECT={$subject} | STATUS=sent");
        return ['sent' => true, 'configured' => true, 'error' => ''];
    } catch (Throwable $e) {
        appendMailLog("TO={$to} | SUBJECT={$subject} | STATUS=failed | ERROR=" . cleanHeaderValue($e->getMessage()));
        return ['sent' => false, 'configured' => true, 'error' => $e->getMessage()];
    }
}
