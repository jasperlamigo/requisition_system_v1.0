<?php
/**
 * SMTP settings for LEYECO III Requisition System.
 *
 * ┌─ PAANO I-SETUP (Gmail example) ───────────────────────────────────────────┐
 * │ 1. Gamitin ang sariling Gmail ng system (hal. leyeco.requisition@gmail.com)│
 * │ 2. Google Account → Security → i-ON ang 2-Step Verification                │
 * │ 3. Google Account → Security → App passwords → gumawa ng app password     │
 * │    (16 characters) at ilagay sa 'password' sa ibaba (HINDI ang login pass) │
 * │ 4. Ilagay ang 'username' at 'from_email' (same Gmail address)              │
 * │ 5. Set 'app_base_url' sa totoong address ng server (tingnan sa ibaba)     │
 * └────────────────────────────────────────────────────────────────────────────┘
 *
 * Habang walang 'host', hindi magpapadala ng totoong email ang system.
 * Ang mga email ay isusulat lang sa php/storage/mail_outbox.log (protected,
 * hindi ma-access sa browser) para makita pa rin ang flow habang nagde-develop.
 *
 * Huwag i-commit/i-share ang file na ito kapag may laman nang password.
 */

return [
    // SMTP server. Gmail: smtp.gmail.com | Outlook/Office365: smtp.office365.com
    // Leave '' to disable real sending (outbox log only).
    'host'         => '',

    // 587 + 'tls'  (STARTTLS, recommended)   |   465 + 'ssl'   |   25 + 'none'
    'port'         => 587,
    'encryption'   => 'tls',

    // SMTP login (usually the full email address) and its APP PASSWORD.
    'username'     => '',
    'password'     => '',

    // Sender shown on every email. Defaults to 'username' when left blank.
    'from_email'   => '',
    'from_name'    => 'LEYECO III Requisition System',

    // Who receives "New account registration" emails with Approve / Reject buttons.
    // - Leave [] to use every ACTIVE user with role "Admin" in the database.
    // - Or list real admin mailboxes here, e.g. ['admin.office@gmail.com'].
    'admin_emails' => [],

    // Public address of this system, used for the links inside emails.
    // Local PC only:      'http://localhost/requisition_system_v1.0'
    // Other devices/LAN:  'http://192.168.1.10/requisition_system_v1.0'
    // Online hosting:     'https://yourdomain.com/requisition_system_v1.0'
    // IMPORTANT: set this explicitly; it is never guessed from request headers.
    'app_base_url' => 'http://localhost/requisition_system_v1.0',

    // Seconds to wait for the SMTP server.
    'timeout'      => 12,

    // Keep true. Set false ONLY for a private relay with a self-signed certificate.
    'verify_peer'  => true,
];
