<?php
declare(strict_types=1);

/**
 * Automatic schema migration & default seed bootstrap for LEYECO III Requisition System.
 * Ensures existing or brand-new MySQL installations have all 13 tables, columns, and initial records.
 */

function makeSampleSigDataUrl(string $strokePath): string
{
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="96" viewBox="0 0 320 96">'
        . '<path d="' . $strokePath . '" fill="none" stroke="#0f172a" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>'
        . '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' . rawurlencode($svg);
}

function getDefaultSampleSignatures(): array
{
    return [
        'requestor' => makeSampleSigDataUrl('M22,66 C38,20 58,24 52,68 C64,46 88,42 104,60 C120,76 144,30 168,54 C186,70 218,38 248,56 C272,68 292,46 304,50'),
        'deptHead' => makeSampleSigDataUrl('M20,68 C38,16 56,22 50,72 C52,82 76,36 96,46 C112,56 100,76 122,66 C144,54 162,24 176,62 C192,76 226,42 258,54 C280,62 296,48 308,44'),
        'warehouse' => makeSampleSigDataUrl('M18,64 C32,26 48,70 62,26 C74,66 94,24 110,64 C126,50 152,48 176,60 C200,72 232,34 264,54 C284,64 298,48 308,52'),
        'budgetOfficer' => makeSampleSigDataUrl('M24,62 C44,14 66,22 54,68 C64,46 92,42 108,62 C122,78 146,30 168,50 C186,68 210,36 234,60 C260,72 286,46 306,54'),
        'budgetOfficerNew' => makeSampleSigDataUrl('M20,66 C40,14 70,18 58,70 C70,38 100,42 118,62 C136,78 158,24 186,52 C204,68 232,30 258,60 C278,74 298,40 312,48'),
        'auditor' => makeSampleSigDataUrl('M18,70 C32,18 52,24 58,68 C74,28 92,26 104,66 C118,46 146,50 170,62 C198,74 232,32 268,56 C290,68 302,44 312,52'),
        'gm' => makeSampleSigDataUrl('M26,70 C50,14 72,18 78,68 C62,52 106,46 132,58 C158,70 176,28 200,60 C222,76 254,34 284,58 C298,68 308,44 314,50'),
        'bacSec' => makeSampleSigDataUrl('M22,64 C36,24 58,20 56,66 C66,46 92,42 110,58 C132,74 162,28 190,56 C214,68 250,36 296,54'),
        'bacMem1' => makeSampleSigDataUrl('M18,68 C40,18 62,28 54,68 C68,42 96,38 114,60 C138,76 170,28 206,58 C236,70 270,38 306,48'),
        'bacMem2' => makeSampleSigDataUrl('M24,62 C44,18 68,26 60,64 C74,40 104,48 124,62 C150,74 182,30 220,56 C252,70 282,42 308,52'),
        'bacChair' => makeSampleSigDataUrl('M20,70 C38,16 66,18 66,68 C82,38 112,34 134,58 C160,76 196,24 232,56 C262,74 288,36 312,48'),
        'purchaser' => makeSampleSigDataUrl('M22,68 C34,20 56,28 52,66 C68,44 96,42 118,58 C142,74 176,28 212,58 C242,70 276,40 308,50'),
    ];
}

function tableExists(PDO $pdo, string $table): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t'
    );
    $stmt->execute([':t' => $table]);
    return ((int) $stmt->fetchColumn()) > 0;
}

function columnExists(PDO $pdo, string $table, string $column): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
    );
    $stmt->execute([':t' => $table, ':c' => $column]);
    return ((int) $stmt->fetchColumn()) > 0;
}

function ensureColumn(PDO $pdo, string $table, string $column, string $definitionSql): void
{
    if (!columnExists($pdo, $table, $column)) {
        $pdo->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definitionSql}");
    }
}

function ensureDatabaseSchema(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    // Fast path if schema upgrade already ran
    if (
        tableExists($pdo, 'notifications') &&
        tableExists($pdo, 'archive_records') &&
        tableExists($pdo, 'purchase_orders') &&
        tableExists($pdo, 'aocs') &&
        tableExists($pdo, 'role_signatures') &&
        tableExists($pdo, 'login_history') &&
        columnExists($pdo, 'users', 'avatar_data_url') &&
        columnExists($pdo, 'users', 'decided_at') &&
        columnExists($pdo, 'users', 'secondary_role') &&
        tableExists($pdo, 'account_decision_tokens') &&
        columnExists($pdo, 'requisitions', 'signatories_json') &&
        columnExists($pdo, 'requisition_items', 'warehouse_inventory') &&
        columnExists($pdo, 'approval_logs', 'acted_at_display')
    ) {
        seedInitialDataIfEmpty($pdo);
        return;
    }

    // 1. Core tables
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `users` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `full_name` VARCHAR(150) NOT NULL,
          `email` VARCHAR(150) NOT NULL,
          `password_hash` VARCHAR(255) NOT NULL,
          `department` VARCHAR(100) NOT NULL,
          `gender` ENUM('male', 'female') NOT NULL DEFAULT 'male',
          `role` VARCHAR(60) NOT NULL DEFAULT '',
          `secondary_role` VARCHAR(60) NOT NULL DEFAULT '',
          `status` ENUM('pending', 'active', 'deactivated', 'rejected', 'inactive') NOT NULL DEFAULT 'pending',
          `avatar_data_url` LONGTEXT NULL DEFAULT NULL,
          `last_login_at` DATETIME NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_users_email` (`email`),
          KEY `idx_users_status` (`status`),
          KEY `idx_users_role` (`role`),
          KEY `idx_users_department` (`department`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    ensureColumn($pdo, 'users', 'secondary_role', "VARCHAR(60) NOT NULL DEFAULT '' AFTER `role`");
    ensureColumn($pdo, 'users', 'gender', "ENUM('male', 'female') NOT NULL DEFAULT 'male' AFTER `department`");
    ensureColumn($pdo, 'users', 'avatar_data_url', "LONGTEXT NULL DEFAULT NULL AFTER `status`");
    ensureColumn($pdo, 'users', 'last_login_at', "DATETIME NULL DEFAULT NULL AFTER `avatar_data_url`");
    ensureColumn($pdo, 'users', 'decided_at', "DATETIME NULL DEFAULT NULL AFTER `last_login_at`");
    ensureColumn($pdo, 'users', 'decided_by', "VARCHAR(150) NULL DEFAULT NULL AFTER `decided_at`");
    ensureColumn($pdo, 'users', 'decision_note', "VARCHAR(255) NULL DEFAULT NULL AFTER `decided_by`");
    $pdo->exec("ALTER TABLE `users` MODIFY COLUMN `role` VARCHAR(60) NOT NULL DEFAULT ''");
    $pdo->exec("ALTER TABLE `users` MODIFY COLUMN `status` ENUM('pending', 'active', 'deactivated', 'rejected', 'inactive') NOT NULL DEFAULT 'pending'");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `account_decision_tokens` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `user_id` INT UNSIGNED NOT NULL,
          `admin_email` VARCHAR(150) NOT NULL,
          `token_hash` CHAR(64) NOT NULL,
          `expires_at` DATETIME NOT NULL,
          `used_at` DATETIME NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_decision_token_hash` (`token_hash`),
          KEY `idx_decision_tokens_user` (`user_id`),
          CONSTRAINT `fk_decision_tokens_user`
            FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `login_history` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `user_id` INT UNSIGNED NULL DEFAULT NULL,
          `email` VARCHAR(150) NOT NULL,
          `role` VARCHAR(60) NOT NULL DEFAULT '',
          `secondary_role` VARCHAR(60) NOT NULL DEFAULT '',
          `method` VARCHAR(50) NOT NULL DEFAULT 'Credentials',
          `status` VARCHAR(30) NOT NULL DEFAULT 'Success',
          `ip_address` VARCHAR(45) NULL DEFAULT NULL,
          `logged_in_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_login_history_email` (`email`, `logged_in_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `password_resets` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `user_id` INT UNSIGNED NOT NULL,
          `email` VARCHAR(150) NOT NULL,
          `code` VARCHAR(12) NOT NULL,
          `expires_at` DATETIME NOT NULL,
          `used_at` DATETIME NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_password_resets_email_code` (`email`, `code`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `role_signatures` (
          `role_key` VARCHAR(60) NOT NULL,
          `full_name` VARCHAR(150) NOT NULL,
          `role_label` VARCHAR(120) NOT NULL,
          `department` VARCHAR(100) NOT NULL,
          `gender` ENUM('male', 'female') NOT NULL DEFAULT 'male',
          `email` VARCHAR(150) NOT NULL DEFAULT '',
          `specimen_signature` LONGTEXT NULL DEFAULT NULL,
          `name_overridden` TINYINT(1) NOT NULL DEFAULT 0,
          `simulate_first_login` TINYINT(1) NOT NULL DEFAULT 0,
          `registered_at` VARCHAR(60) NULL DEFAULT NULL,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`role_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `signature_change_requests` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `role_key` VARCHAR(60) NOT NULL,
          `approver_name` VARCHAR(150) NOT NULL,
          `role_name` VARCHAR(60) NOT NULL,
          `department` VARCHAR(100) NOT NULL,
          `current_signature` LONGTEXT NULL DEFAULT NULL,
          `proposed_name` VARCHAR(150) NOT NULL DEFAULT '',
          `proposed_signature` LONGTEXT NOT NULL,
          `reason` TEXT NOT NULL,
          `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
          `submitted_at` VARCHAR(60) NOT NULL,
          `reviewed_at` VARCHAR(60) NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_sig_change_status` (`status`),
          KEY `idx_sig_change_role` (`role_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `signature_history` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `role_key` VARCHAR(60) NOT NULL,
          `approver_name` VARCHAR(150) NOT NULL,
          `role_name` VARCHAR(60) NOT NULL,
          `department` VARCHAR(100) NOT NULL,
          `signature_data_url` LONGTEXT NOT NULL,
          `status` VARCHAR(30) NOT NULL DEFAULT 'Active',
          `reason` TEXT NOT NULL,
          `recorded_at` VARCHAR(60) NOT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_sig_history_role` (`role_key`, `status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `requisitions` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `control_no` VARCHAR(30) NOT NULL,
          `req_date` VARCHAR(40) NOT NULL DEFAULT '',
          `requestor_id` INT UNSIGNED NULL DEFAULT NULL,
          `requestor_name` VARCHAR(150) NOT NULL DEFAULT '',
          `submitted_by_role` VARCHAR(60) NULL DEFAULT NULL,
          `department` VARCHAR(100) NOT NULL,
          `recommended_approver` VARCHAR(150) NOT NULL DEFAULT '',
          `current_stage` VARCHAR(100) NOT NULL DEFAULT 'Department Head',
          `purpose` TEXT NOT NULL,
          `total_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
          `status` VARCHAR(40) NOT NULL DEFAULT 'Pending Approval',
          `signatories_json` LONGTEXT NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_requisitions_control_no` (`control_no`),
          KEY `idx_requisitions_stage_status` (`current_stage`, `status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    ensureColumn($pdo, 'requisitions', 'req_date', "VARCHAR(40) NOT NULL DEFAULT '' AFTER `control_no`");
    ensureColumn($pdo, 'requisitions', 'requestor_name', "VARCHAR(150) NOT NULL DEFAULT '' AFTER `requestor_id`");
    ensureColumn($pdo, 'requisitions', 'submitted_by_role', "VARCHAR(60) NULL DEFAULT NULL AFTER `requestor_name`");
    ensureColumn($pdo, 'requisitions', 'signatories_json', "LONGTEXT NULL DEFAULT NULL AFTER `status`");
    $pdo->exec("ALTER TABLE `requisitions` MODIFY COLUMN `requestor_id` INT UNSIGNED NULL DEFAULT NULL");
    $pdo->exec("ALTER TABLE `requisitions` MODIFY COLUMN `recommended_approver` VARCHAR(150) NOT NULL DEFAULT ''");
    $pdo->exec("ALTER TABLE `requisitions` MODIFY COLUMN `status` VARCHAR(40) NOT NULL DEFAULT 'Pending Approval'");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `requisition_items` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `requisition_id` BIGINT UNSIGNED NOT NULL,
          `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
          `description` VARCHAR(255) NOT NULL,
          `unit` VARCHAR(50) NOT NULL,
          `quantity` DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
          `est_unit_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
          `subtotal` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
          `warehouse_inventory` VARCHAR(120) NOT NULL DEFAULT '',
          `balance_for_purchase` VARCHAR(120) NOT NULL DEFAULT '',
          `remarks` VARCHAR(255) NOT NULL DEFAULT '',
          PRIMARY KEY (`id`),
          KEY `idx_requisition_items_req` (`requisition_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    ensureColumn($pdo, 'requisition_items', 'sort_order', "INT UNSIGNED NOT NULL DEFAULT 0 AFTER `requisition_id`");
    ensureColumn($pdo, 'requisition_items', 'warehouse_inventory', "VARCHAR(120) NOT NULL DEFAULT '' AFTER `subtotal`");
    ensureColumn($pdo, 'requisition_items', 'balance_for_purchase', "VARCHAR(120) NOT NULL DEFAULT '' AFTER `warehouse_inventory`");
    ensureColumn($pdo, 'requisition_items', 'remarks', "VARCHAR(255) NOT NULL DEFAULT '' AFTER `balance_for_purchase`");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `approval_logs` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `requisition_id` BIGINT UNSIGNED NOT NULL,
          `approver_id` INT UNSIGNED NULL DEFAULT NULL,
          `approver_name` VARCHAR(150) NOT NULL DEFAULT '',
          `role_name` VARCHAR(60) NOT NULL DEFAULT '',
          `slot_key` VARCHAR(50) NULL DEFAULT NULL,
          `stage` VARCHAR(100) NOT NULL,
          `action` VARCHAR(60) NOT NULL,
          `remarks` TEXT NULL,
          `signature_data_url` LONGTEXT NULL DEFAULT NULL,
          `acted_at_display` VARCHAR(60) NOT NULL DEFAULT '',
          `acted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_approval_logs_req` (`requisition_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    ensureColumn($pdo, 'approval_logs', 'approver_name', "VARCHAR(150) NOT NULL DEFAULT '' AFTER `approver_id`");
    ensureColumn($pdo, 'approval_logs', 'role_name', "VARCHAR(60) NOT NULL DEFAULT '' AFTER `approver_name`");
    ensureColumn($pdo, 'approval_logs', 'slot_key', "VARCHAR(50) NULL DEFAULT NULL AFTER `role_name`");
    ensureColumn($pdo, 'approval_logs', 'signature_data_url', "LONGTEXT NULL DEFAULT NULL AFTER `remarks`");
    ensureColumn($pdo, 'approval_logs', 'acted_at_display', "VARCHAR(60) NOT NULL DEFAULT '' AFTER `signature_data_url`");
    $pdo->exec("ALTER TABLE `approval_logs` MODIFY COLUMN `action` VARCHAR(60) NOT NULL");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `aocs` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `req_no` VARCHAR(30) NOT NULL,
          `req_id` BIGINT UNSIGNED NULL DEFAULT NULL,
          `department` VARCHAR(100) NOT NULL,
          `requestor` VARCHAR(150) NOT NULL,
          `purpose` TEXT NOT NULL,
          `status` VARCHAR(80) NOT NULL DEFAULT 'Drafting AOC',
          `return_remarks` TEXT NULL,
          `required_signatures` TINYINT UNSIGNED NOT NULL DEFAULT 4,
          `suppliers_json` LONGTEXT NOT NULL,
          `quotations_json` LONGTEXT NOT NULL,
          `signatures_json` LONGTEXT NOT NULL,
          `history_json` LONGTEXT NOT NULL,
          `updated_display` VARCHAR(60) NOT NULL DEFAULT '',
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_aocs_req_no` (`req_no`),
          KEY `idx_aocs_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `purchase_orders` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `req_no` VARCHAR(30) NOT NULL,
          `po_no` VARCHAR(40) NOT NULL DEFAULT '',
          `supplier` VARCHAR(180) NOT NULL,
          `supplier_contact` VARCHAR(255) NOT NULL DEFAULT '',
          `terms` VARCHAR(150) NOT NULL DEFAULT '',
          `delivery_place` VARCHAR(255) NOT NULL DEFAULT '',
          `department` VARCHAR(100) NOT NULL,
          `purpose` TEXT NOT NULL,
          `status` VARCHAR(60) NOT NULL DEFAULT 'Ready for PO',
          `items_json` LONGTEXT NOT NULL,
          `received_items_json` LONGTEXT NULL DEFAULT NULL,
          `receiving_remarks` TEXT NULL,
          `prepared_by_name` VARCHAR(150) NULL DEFAULT NULL,
          `prepared_by_signature` LONGTEXT NULL DEFAULT NULL,
          `approved_by_name` VARCHAR(150) NULL DEFAULT NULL,
          `approved_by_signature` LONGTEXT NULL DEFAULT NULL,
          `created_display` VARCHAR(60) NOT NULL DEFAULT '',
          `issued_display` VARCHAR(60) NULL DEFAULT NULL,
          `completed_date` VARCHAR(40) NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_po_req_no` (`req_no`),
          KEY `idx_po_no` (`po_no`),
          KEY `idx_po_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `archive_records` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `req_no` VARCHAR(30) NOT NULL,
          `po_no` VARCHAR(40) NOT NULL,
          `department` VARCHAR(100) NOT NULL,
          `requestor` VARCHAR(150) NOT NULL,
          `purpose` TEXT NOT NULL,
          `supplier` VARCHAR(180) NOT NULL,
          `supplier_contact` VARCHAR(255) NOT NULL DEFAULT '',
          `terms` VARCHAR(150) NOT NULL DEFAULT '',
          `completed_date` VARCHAR(40) NOT NULL,
          `amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
          `remarks` TEXT NULL,
          `warehouse_by_name` VARCHAR(150) NOT NULL,
          `warehouse_by_signature` LONGTEXT NULL DEFAULT NULL,
          `received_items_json` LONGTEXT NOT NULL,
          `status` VARCHAR(60) NOT NULL DEFAULT 'Completed & Archived',
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_archive_req_po` (`req_no`, `po_no`),
          KEY `idx_archive_dept` (`department`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `notifications` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `target_role` VARCHAR(60) NOT NULL DEFAULT 'All',
          `title` VARCHAR(200) NOT NULL,
          `message` TEXT NOT NULL,
          `type` VARCHAR(40) NOT NULL DEFAULT 'info',
          `ref_code` VARCHAR(60) NOT NULL DEFAULT '',
          `timestamp_display` VARCHAR(60) NOT NULL,
          `is_read` TINYINT(1) NOT NULL DEFAULT 0,
          `read_at_display` VARCHAR(60) NULL DEFAULT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_notifications_role_read` (`target_role`, `is_read`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    seedInitialDataIfEmpty($pdo);
}

function buildEmptySignatoriesArray(array $overrides = []): array
{
    $base = [
        'requested_by' => [
            'name' => '',
            'role_label' => 'Name & Signature',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
        'recommending_approval' => [
            'name' => 'Engr. Roberto Mendoza',
            'role_label' => 'Section Head/ Div. Head/Department Head',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
        'inventory_checked' => [
            'name' => 'Ramonito Villanueva',
            'role_label' => 'Warehouse Section Head',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
        'budget_approved' => [
            'name' => 'Elena Bautista',
            'role_label' => 'Acctg. Div. Supervisor/Budget Officer',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
        'checked_by' => [
            'name' => 'Atty. Marco Navarro',
            'role_label' => 'Internal Auditor',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
        'approved_by' => [
            'name' => 'Dir. Arturo Villanueva',
            'role_label' => 'General Manager',
            'signature_data_url' => null,
            'signed_at' => null,
            'status' => 'pending',
        ],
    ];

    foreach ($overrides as $slotKey => $patch) {
        if (isset($base[$slotKey]) && is_array($patch)) {
            $base[$slotKey] = array_merge($base[$slotKey], $patch);
        }
    }
    return $base;
}

function seedInitialDataIfEmpty(PDO $pdo): void
{
    // 1. Seed Users if empty
    $userCount = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    if ($userCount === 0) {
        $hash = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'; // "password"
        $users = [
            ['System Administrator', 'admin@leyeco.com', 'Administration', 'male', 'Admin', 'active'],
            ['Juan Dela Cruz', 'juan@leyeco.com', 'Engineering', 'male', 'Requestor', 'active'],
            ['Engr. Roberto Mendoza', 'depthead@leyeco.com', 'Engineering', 'male', 'Department Head', 'active'],
            ['Ramonito Villanueva (Check)', 'warehousecheck@leyeco.com', 'Warehouse', 'male', 'Warehouse Section Head', 'active'],
            ['Elena Bautista', 'budget@leyeco.com', 'Finance', 'female', 'Budget Officer', 'active'],
            ['Atty. Marco Navarro', 'auditor@leyeco.com', 'Finance', 'male', 'Auditor', 'active'],
            ['Dir. Arturo Villanueva', 'gm@leyeco.com', 'Administration', 'male', 'General Manager', 'active'],
            ['Clarissa Lim', 'bac@leyeco.com', 'BAC', 'female', 'BAC Secretary', 'active'],
            ['Engr. Dennis Ramos', 'bacmember@leyeco.com', 'BAC', 'male', 'BAC Member', 'active'],
            ['Atty. Sofia Gomez', 'bacchair@leyeco.com', 'BAC', 'female', 'BAC Chairperson', 'active'],
            ['Lorna Mercado', 'purchaser@leyeco.com', 'Procurement', 'female', 'Purchaser', 'active'],
            ['Ramonito Villanueva', 'warehouse@leyeco.com', 'Warehouse', 'male', 'Warehouse Head', 'active'],
            ['Approvals Queue Supervisor', 'queue@leyeco.com', 'Administration', 'female', 'Approvals Queue', 'active'],
            ['Maria Santos', 'maria@leyeco.com', 'Finance', 'female', '', 'pending'],
        ];
        $ins = $pdo->prepare(
            'INSERT INTO users (full_name, email, password_hash, department, gender, role, status)
             VALUES (:name, :email, :hash, :dept, :gender, :role, :status)'
        );
        foreach ($users as $u) {
            $ins->execute([
                ':name' => $u[0],
                ':email' => $u[1],
                ':hash' => $hash,
                ':dept' => $u[2],
                ':gender' => $u[3],
                ':role' => $u[4],
                ':status' => $u[5],
            ]);
        }
    }

    $sigs = getDefaultSampleSignatures();

    // 2. Seed Role Specimen Signatures if empty
    $roleSigCount = (int) $pdo->query('SELECT COUNT(*) FROM role_signatures')->fetchColumn();
    if ($roleSigCount === 0) {
        $roles = [
            ['Department Head', 'Engr. Roberto Mendoza', 'Section Head/ Div. Head/Department Head', 'Engineering', 'male', 'depthead@leyeco.com', null, null],
            ['Warehouse Section Head', 'Ramonito Villanueva', 'Warehouse Section Head', 'Warehouse', 'male', 'warehousecheck@leyeco.com', $sigs['warehouse'], 'Nov 14, 2026, 09:45 AM'],
            ['Budget Officer', 'Elena Bautista', 'Acctg. Div. Supervisor/Budget Officer', 'Finance', 'female', 'budget@leyeco.com', $sigs['budgetOfficer'], 'Nov 15, 2026, 09:10 AM'],
            ['Auditor', 'Atty. Marco Navarro', 'Internal Auditor', 'Finance / Internal Audit', 'male', 'auditor@leyeco.com', $sigs['auditor'], 'Nov 16, 2026, 02:20 PM'],
            ['General Manager', 'Dir. Arturo Villanueva', 'General Manager', 'Administration', 'male', 'gm@leyeco.com', $sigs['gm'], 'Nov 14, 2026, 08:30 AM'],
            ['BAC Secretary', 'Clarissa Lim', 'BAC Secretary / TWG', 'BAC', 'female', 'bac@leyeco.com', $sigs['bacSec'], 'Nov 14, 2026, 08:40 AM'],
            ['BAC Member', 'Engr. Dennis Ramos', 'BAC Committee Member 1', 'BAC', 'male', 'bacmember@leyeco.com', $sigs['bacMem1'], 'Nov 14, 2026, 08:45 AM'],
            ['BAC Member 2', 'Engr. Raul Santos', 'BAC Committee Member 2', 'BAC', 'male', 'bacmember2@leyeco.com', $sigs['bacMem2'], 'Nov 14, 2026, 08:50 AM'],
            ['BAC Chairperson', 'Atty. Sofia Gomez', 'BAC Chairperson', 'BAC', 'female', 'bacchair@leyeco.com', $sigs['bacChair'], 'Nov 14, 2026, 08:55 AM'],
            ['Purchaser', 'Lorna Mercado', 'Procurement Officer', 'Procurement', 'female', 'purchaser@leyeco.com', $sigs['purchaser'], 'Nov 14, 2026, 08:58 AM'],
            ['Warehouse Head', 'Ramonito Villanueva', 'Warehouse Head', 'Warehouse', 'male', 'warehouse@leyeco.com', $sigs['warehouse'], 'Nov 14, 2026, 09:00 AM'],
        ];
        $insRole = $pdo->prepare(
            'INSERT INTO role_signatures (role_key, full_name, role_label, department, gender, email, specimen_signature, registered_at)
             VALUES (:key, :name, :label, :dept, :gender, :email, :sig, :reg)'
        );
        foreach ($roles as $r) {
            $insRole->execute([
                ':key' => $r[0],
                ':name' => $r[1],
                ':label' => $r[2],
                ':dept' => $r[3],
                ':gender' => $r[4],
                ':email' => $r[5],
                ':sig' => $r[6],
                ':reg' => $r[7],
            ]);
        }
    }

    // 3. Seed Signature Change Requests & Audit History if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM signature_change_requests')->fetchColumn() === 0) {
        $stmt = $pdo->prepare(
            'INSERT INTO signature_change_requests
             (role_key, approver_name, role_name, department, current_signature, proposed_name, proposed_signature, reason, status, submitted_at)
             VALUES (:role_key, :name, :role_name, :dept, :curr, :prop_name, :prop_sig, :reason, :status, :sub_at)'
        );
        $stmt->execute([
            ':role_key' => 'Budget Officer',
            ':name' => 'Elena Bautista',
            ':role_name' => 'Budget Officer',
            ':dept' => 'Finance',
            ':curr' => $sigs['budgetOfficer'],
            ':prop_name' => 'Elena Bautista-Cruz',
            ':prop_sig' => $sigs['budgetOfficerNew'],
            ':reason' => 'Updated legal surname following civil registry update.',
            ':status' => 'pending',
            ':sub_at' => 'Dec 07, 2026, 04:30 PM',
        ]);
    }

    if ((int) $pdo->query('SELECT COUNT(*) FROM signature_history')->fetchColumn() === 0) {
        $histRows = [
            ['General Manager', 'Dir. Arturo Villanueva', 'General Manager', 'Administration', $sigs['gm'], 'Active', 'Initial specimen registration upon onboarding', 'Nov 14, 2026, 08:30 AM'],
            ['Warehouse Section Head', 'Ramonito Villanueva', 'Warehouse Section Head', 'Warehouse', $sigs['warehouse'], 'Active', 'Initial specimen registration upon onboarding', 'Nov 14, 2026, 09:45 AM'],
            ['Budget Officer', 'Elena Bautista', 'Budget Officer', 'Finance', $sigs['budgetOfficer'], 'Active', 'Initial specimen registration upon onboarding', 'Nov 15, 2026, 09:10 AM'],
            ['Auditor', 'Atty. Marco Navarro', 'Auditor', 'Finance / Internal Audit', $sigs['auditor'], 'Active', 'Initial specimen registration upon onboarding', 'Nov 16, 2026, 02:20 PM'],
        ];
        $insHist = $pdo->prepare(
            'INSERT INTO signature_history (role_key, approver_name, role_name, department, signature_data_url, status, reason, recorded_at)
             VALUES (:key, :name, :role, :dept, :sig, :status, :reason, :rec)'
        );
        foreach ($histRows as $h) {
            $insHist->execute([
                ':key' => $h[0],
                ':name' => $h[1],
                ':role' => $h[2],
                ':dept' => $h[3],
                ':sig' => $h[4],
                ':status' => $h[5],
                ':reason' => $h[6],
                ':rec' => $h[7],
            ]);
        }
    }

    // 4. Seed Sample Requisitions if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM requisitions')->fetchColumn() === 0) {
        $seedReqs = [
            [
                'control_no' => 'RF-2026-001',
                'date' => 'Dec 07, 2026',
                'department' => 'Engineering',
                'requestor' => 'Engr. Carlo Reyes',
                'purpose' => 'Distribution line preventive maintenance and Feeder 3 conductor replacement',
                'current_stage' => 'Department Head',
                'status' => 'Pending Approval',
                'items' => [
                    ['qty' => 120, 'unit' => 'meter', 'description' => 'ACSR Conductor Wire #2 AWG', 'est_unit_cost' => 95, 'warehouse_inventory' => '', 'balance_for_purchase' => '', 'remarks' => 'Urgent line rehab'],
                    ['qty' => 20, 'unit' => 'pc', 'description' => 'Suspension Clamp Heavy Duty Aluminum', 'est_unit_cost' => 240, 'warehouse_inventory' => '', 'balance_for_purchase' => '', 'remarks' => 'Standard NEA spec'],
                    ['qty' => 15, 'unit' => 'pc', 'description' => 'Pin Insulator 15kV Porcelain', 'est_unit_cost' => 420, 'warehouse_inventory' => '', 'balance_for_purchase' => '', 'remarks' => 'Replacement spares'],
                ],
                'signatories' => buildEmptySignatoriesArray([
                    'requested_by' => [
                        'name' => 'Engr. Carlo Reyes',
                        'signature_data_url' => $sigs['requestor'],
                        'signed_at' => 'Dec 07, 2026, 09:15 AM',
                        'status' => 'signed',
                    ],
                ]),
                'logs' => [
                    ['approverName' => 'Engr. Carlo Reyes', 'role' => 'Requestor', 'slotKey' => 'requested_by', 'action' => 'Submitted & Signed', 'remarks' => 'Submitted official FM-PUR-05 requisition for Feeder 3 maintenance.', 'timestamp' => 'Dec 07, 2026, 09:15 AM', 'sig' => $sigs['requestor']],
                ],
            ],
            [
                'control_no' => 'RF-2026-002',
                'date' => 'Dec 06, 2026',
                'department' => 'Finance',
                'requestor' => 'Ana Mae Cruz',
                'purpose' => 'Monthly billing operations thermal receipt rolls and laser toner replenishment',
                'current_stage' => 'Warehouse Section Head',
                'status' => 'Pending Approval',
                'items' => [
                    ['qty' => 10, 'unit' => 'box', 'description' => 'Thermal Billing Roll 80mm x 70mm', 'est_unit_cost' => 850, 'warehouse_inventory' => '2 boxes', 'balance_for_purchase' => '8 boxes', 'remarks' => 'For main & area tellers'],
                    ['qty' => 2, 'unit' => 'pc', 'description' => 'Laser Toner Cartridge TN-2380', 'est_unit_cost' => 3400, 'warehouse_inventory' => '0 pc', 'balance_for_purchase' => '2 pcs', 'remarks' => 'Billing printer'],
                ],
                'signatories' => buildEmptySignatoriesArray([
                    'requested_by' => ['name' => 'Ana Mae Cruz', 'signature_data_url' => $sigs['requestor'], 'signed_at' => 'Dec 06, 2026, 08:40 AM', 'status' => 'signed'],
                    'recommending_approval' => ['name' => 'Engr. Roberto Mendoza', 'signature_data_url' => $sigs['deptHead'], 'signed_at' => 'Dec 06, 2026, 11:05 AM', 'status' => 'signed'],
                ]),
                'logs' => [
                    ['approverName' => 'Ana Mae Cruz', 'role' => 'Requestor', 'slotKey' => 'requested_by', 'action' => 'Submitted & Signed', 'remarks' => 'Submitted billing consumables request.', 'timestamp' => 'Dec 06, 2026, 08:40 AM', 'sig' => $sigs['requestor']],
                    ['approverName' => 'Engr. Roberto Mendoza', 'role' => 'Department Head', 'slotKey' => 'recommending_approval', 'action' => 'Approved', 'remarks' => 'Endorsed for warehouse stock check.', 'timestamp' => 'Dec 06, 2026, 11:05 AM', 'sig' => $sigs['deptHead']],
                ],
            ],
            [
                'control_no' => 'RF-2026-005',
                'date' => 'Dec 04, 2026',
                'department' => 'Engineering',
                'requestor' => 'Juan Dela Cruz',
                'purpose' => 'Substation safety PPE and high-voltage insulated linemen gloves',
                'current_stage' => 'General Manager',
                'status' => 'Pending Approval',
                'items' => [
                    ['qty' => 6, 'unit' => 'pair', 'description' => 'Class 2 Dielectric Rubber Gloves 17kV', 'est_unit_cost' => 4800, 'warehouse_inventory' => '0 pair', 'balance_for_purchase' => '6 pairs', 'remarks' => 'Linemen safety requirement'],
                ],
                'signatories' => buildEmptySignatoriesArray([
                    'requested_by' => ['name' => 'Juan Dela Cruz', 'signature_data_url' => $sigs['requestor'], 'signed_at' => 'Dec 04, 2026, 09:00 AM', 'status' => 'signed'],
                    'recommending_approval' => ['name' => 'Engr. Roberto Mendoza', 'signature_data_url' => $sigs['deptHead'], 'signed_at' => 'Dec 04, 2026, 10:30 AM', 'status' => 'signed'],
                    'inventory_checked' => ['name' => 'Ramonito Villanueva', 'signature_data_url' => $sigs['warehouse'], 'signed_at' => 'Dec 04, 2026, 01:45 PM', 'status' => 'signed'],
                    'budget_approved' => ['name' => 'Elena Bautista', 'signature_data_url' => $sigs['budgetOfficer'], 'signed_at' => 'Dec 05, 2026, 10:15 AM', 'status' => 'signed'],
                    'checked_by' => ['name' => 'Atty. Marco Navarro', 'signature_data_url' => $sigs['auditor'], 'signed_at' => 'Dec 05, 2026, 03:40 PM', 'status' => 'signed'],
                ]),
                'logs' => [
                    ['approverName' => 'Juan Dela Cruz', 'role' => 'Requestor', 'slotKey' => 'requested_by', 'action' => 'Submitted & Signed', 'remarks' => 'Urgent substation PPE requisition.', 'timestamp' => 'Dec 04, 2026, 09:00 AM', 'sig' => $sigs['requestor']],
                    ['approverName' => 'Atty. Marco Navarro', 'role' => 'Auditor', 'slotKey' => 'checked_by', 'action' => 'Approved', 'remarks' => 'Pre-audit cleared; forwarded to General Manager.', 'timestamp' => 'Dec 05, 2026, 03:40 PM', 'sig' => $sigs['auditor']],
                ],
            ],
            [
                'control_no' => 'RF-2026-006',
                'date' => 'Dec 02, 2026',
                'department' => 'Engineering',
                'requestor' => 'Juan Dela Cruz',
                'purpose' => 'Feeder 2 pole line hardware & primary distribution conductor expansion',
                'current_stage' => 'BAC Canvassing',
                'status' => 'Approved',
                'items' => [
                    ['qty' => 120, 'unit' => 'meter', 'description' => 'ACSR Conductor Wire #2 AWG', 'est_unit_cost' => 95, 'warehouse_inventory' => '0 meter', 'balance_for_purchase' => '120 meters', 'remarks' => 'Approved for BAC canvass'],
                    ['qty' => 20, 'unit' => 'pc', 'description' => 'Suspension Clamp Heavy Duty Aluminum', 'est_unit_cost' => 240, 'warehouse_inventory' => '0 pc', 'balance_for_purchase' => '20 pcs', 'remarks' => 'Standard NEA spec'],
                ],
                'signatories' => buildEmptySignatoriesArray([
                    'requested_by' => ['name' => 'Juan Dela Cruz', 'signature_data_url' => $sigs['requestor'], 'signed_at' => 'Dec 02, 2026, 08:30 AM', 'status' => 'signed'],
                    'recommending_approval' => ['name' => 'Engr. Roberto Mendoza', 'signature_data_url' => $sigs['deptHead'], 'signed_at' => 'Dec 02, 2026, 10:15 AM', 'status' => 'signed'],
                    'inventory_checked' => ['name' => 'Ramonito Villanueva', 'signature_data_url' => $sigs['warehouse'], 'signed_at' => 'Dec 02, 2026, 01:20 PM', 'status' => 'signed'],
                    'budget_approved' => ['name' => 'Elena Bautista', 'signature_data_url' => $sigs['budgetOfficer'], 'signed_at' => 'Dec 02, 2026, 03:40 PM', 'status' => 'signed'],
                    'checked_by' => ['name' => 'Atty. Marco Navarro', 'signature_data_url' => $sigs['auditor'], 'signed_at' => 'Dec 03, 2026, 09:05 AM', 'status' => 'signed'],
                    'approved_by' => ['name' => 'Dir. Arturo Villanueva', 'signature_data_url' => $sigs['gm'], 'signed_at' => 'Dec 03, 2026, 11:10 AM', 'status' => 'signed'],
                ]),
                'logs' => [
                    ['approverName' => 'Juan Dela Cruz', 'role' => 'Requestor', 'slotKey' => 'requested_by', 'action' => 'Submitted & Signed', 'remarks' => 'Submitted for Feeder 2 expansion.', 'timestamp' => 'Dec 02, 2026, 08:30 AM', 'sig' => $sigs['requestor']],
                    ['approverName' => 'Dir. Arturo Villanueva', 'role' => 'General Manager', 'slotKey' => 'approved_by', 'action' => 'Final Approved', 'remarks' => 'Approved for BAC canvassing & AOC processing.', 'timestamp' => 'Dec 03, 2026, 11:10 AM', 'sig' => $sigs['gm']],
                ],
            ],
        ];

        $insReq = $pdo->prepare(
            'INSERT INTO requisitions (control_no, req_date, requestor_name, department, recommended_approver, current_stage, purpose, total_amount, status, signatories_json)
             VALUES (:cno, :rdate, :rname, :dept, :rec_app, :stage, :purpose, :total, :status, :sigs)'
        );
        $insItem = $pdo->prepare(
            'INSERT INTO requisition_items (requisition_id, sort_order, description, unit, quantity, est_unit_cost, subtotal, warehouse_inventory, balance_for_purchase, remarks)
             VALUES (:rid, :ord, :desc, :unit, :qty, :cost, :sub, :wh, :bal, :rem)'
        );
        $insLog = $pdo->prepare(
            'INSERT INTO approval_logs (requisition_id, approver_name, role_name, slot_key, stage, action, remarks, signature_data_url, acted_at_display)
             VALUES (:rid, :aname, :role, :slot, :stage, :action, :rem, :sig, :disp)'
        );

        foreach ($seedReqs as $sr) {
            $total = 0.0;
            foreach ($sr['items'] as $it) {
                $total += (float) $it['qty'] * (float) $it['est_unit_cost'];
            }
            $insReq->execute([
                ':cno' => $sr['control_no'],
                ':rdate' => $sr['date'],
                ':rname' => $sr['requestor'],
                ':dept' => $sr['department'],
                ':rec_app' => 'Engr. Roberto Mendoza',
                ':stage' => $sr['current_stage'],
                ':purpose' => $sr['purpose'],
                ':total' => $total,
                ':status' => $sr['status'],
                ':sigs' => json_encode($sr['signatories'], JSON_UNESCAPED_UNICODE),
            ]);
            $rid = (int) $pdo->lastInsertId();
            foreach ($sr['items'] as $idx => $it) {
                $sub = (float) $it['qty'] * (float) $it['est_unit_cost'];
                $insItem->execute([
                    ':rid' => $rid,
                    ':ord' => $idx,
                    ':desc' => $it['description'],
                    ':unit' => $it['unit'],
                    ':qty' => $it['qty'],
                    ':cost' => $it['est_unit_cost'],
                    ':sub' => $sub,
                    ':wh' => $it['warehouse_inventory'],
                    ':bal' => $it['balance_for_purchase'],
                    ':rem' => $it['remarks'],
                ]);
            }
            foreach ($sr['logs'] as $lg) {
                $insLog->execute([
                    ':rid' => $rid,
                    ':aname' => $lg['approverName'],
                    ':role' => $lg['role'],
                    ':slot' => $lg['slotKey'],
                    ':stage' => $lg['role'],
                    ':action' => $lg['action'],
                    ':rem' => $lg['remarks'],
                    ':sig' => $lg['sig'],
                    ':disp' => $lg['timestamp'],
                ]);
            }
        }
    }

    // 5. Seed AOCs if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM aocs')->fetchColumn() === 0) {
        $insAoc = $pdo->prepare(
            'INSERT INTO aocs (req_no, department, requestor, purpose, status, return_remarks, required_signatures, suppliers_json, quotations_json, signatures_json, history_json, updated_display)
             VALUES (:req_no, :dept, :req, :purpose, :status, :ret, :req_sigs, :sup, :quot, :sigs, :hist, :upd)'
        );
        $insAoc->execute([
            ':req_no' => 'RF-2026-006',
            ':dept' => 'Engineering',
            ':req' => 'Juan Dela Cruz',
            ':purpose' => 'Feeder 2 pole line hardware & primary distribution conductor expansion',
            ':status' => 'For Committee Approval',
            ':ret' => '',
            ':req_sigs' => 4,
            ':sup' => json_encode([
                ['id' => 4001, 'name' => 'Leyte Power Supply Co.', 'contact' => 'Real St., Tacloban City • (053) 321-4410', 'terms' => '30 days price validity • Net 30'],
                ['id' => 4002, 'name' => 'Tacloban Electrical Depot', 'contact' => 'Marasbaras, Tacloban City • 0917-445-8890', 'terms' => '15 days price validity • Net 15'],
            ], JSON_UNESCAPED_UNICODE),
            ':quot' => json_encode([
                ['id' => 5001, 'itemIndex' => 0, 'itemDesc' => 'ACSR Conductor Wire #2 AWG', 'qty' => 120, 'unit' => 'meter', 'supplier' => 'Leyte Power Supply Co.', 'brand' => 'Phelps Dodge', 'unitPrice' => 92, 'terms' => '30 days price validity • Net 30', 'isWinner' => true],
                ['id' => 5002, 'itemIndex' => 0, 'itemDesc' => 'ACSR Conductor Wire #2 AWG', 'qty' => 120, 'unit' => 'meter', 'supplier' => 'Tacloban Electrical Depot', 'brand' => 'Standard Spec', 'unitPrice' => 98, 'terms' => '15 days price validity • Net 15', 'isWinner' => false],
                ['id' => 5003, 'itemIndex' => 1, 'itemDesc' => 'Suspension Clamp Heavy Duty Aluminum', 'qty' => 20, 'unit' => 'pc', 'supplier' => 'Leyte Power Supply Co.', 'brand' => 'MacLean Power', 'unitPrice' => 235, 'terms' => '30 days price validity • Net 30', 'isWinner' => true],
                ['id' => 5006, 'itemIndex' => 1, 'itemDesc' => 'Suspension Clamp Heavy Duty Aluminum', 'qty' => 20, 'unit' => 'pc', 'supplier' => 'Tacloban Electrical Depot', 'brand' => 'Local Foundry', 'unitPrice' => 260, 'terms' => '15 days price validity • Net 15', 'isWinner' => false],
            ], JSON_UNESCAPED_UNICODE),
            ':sigs' => json_encode([
                ['roleKey' => 'BAC Secretary', 'slotRole' => 'BAC Secretary / TWG', 'signerName' => 'Clarissa Lim', 'signatureDataUrl' => $sigs['bacSec'], 'signedAt' => 'Dec 04, 2026, 10:00 AM'],
            ], JSON_UNESCAPED_UNICODE),
            ':hist' => json_encode([
                ['action' => 'Submitted for Committee Approval', 'actor' => 'Clarissa Lim (BAC Secretary)', 'remarks' => '2 supplier quotations encoded and compared.', 'timestamp' => 'Dec 04, 2026, 10:00 AM'],
            ], JSON_UNESCAPED_UNICODE),
            ':upd' => 'Dec 04, 2026, 10:00 AM',
        ]);

        $insAoc->execute([
            ':req_no' => 'RF-2026-007',
            ':dept' => 'IT',
            ':req' => 'Kristine Salgado',
            ':purpose' => 'Field metering tablets & portable thermal printer kit',
            ':status' => 'Finalized / Ready for Procurement (PO)',
            ':ret' => '',
            ':req_sigs' => 4,
            ':sup' => json_encode([
                ['id' => 4003, 'name' => 'Visayas Tech Solutions Inc.', 'contact' => 'Palo, Leyte • (053) 323-9001', 'terms' => '30 days validity • Net 15'],
                ['id' => 4004, 'name' => 'Ormoc Digital Hub', 'contact' => 'Ormoc City • 0918-776-3321', 'terms' => '20 days validity • Check'],
            ], JSON_UNESCAPED_UNICODE),
            ':quot' => json_encode([
                ['id' => 5004, 'itemIndex' => 0, 'itemDesc' => 'Rugged Meter Reading Tablet 10"', 'qty' => 6, 'unit' => 'unit', 'supplier' => 'Visayas Tech Solutions Inc.', 'brand' => 'Samsung Galaxy Tab Active', 'unitPrice' => 21500, 'terms' => '30 days validity • Net 15', 'isWinner' => true],
                ['id' => 5005, 'itemIndex' => 0, 'itemDesc' => 'Rugged Meter Reading Tablet 10"', 'qty' => 6, 'unit' => 'unit', 'supplier' => 'Ormoc Digital Hub', 'brand' => 'Lenovo Tab M10', 'unitPrice' => 22900, 'terms' => '20 days validity • Check', 'isWinner' => false],
            ], JSON_UNESCAPED_UNICODE),
            ':sigs' => json_encode([
                ['roleKey' => 'BAC Secretary', 'slotRole' => 'BAC Secretary / TWG', 'signerName' => 'Clarissa Lim', 'signatureDataUrl' => $sigs['bacSec'], 'signedAt' => 'Dec 05, 2026, 09:00 AM'],
                ['roleKey' => 'BAC Member', 'slotRole' => 'BAC Committee Member 1', 'signerName' => 'Engr. Dennis Ramos', 'signatureDataUrl' => $sigs['bacMem1'], 'signedAt' => 'Dec 05, 2026, 11:30 AM'],
                ['roleKey' => 'BAC Member 2', 'slotRole' => 'BAC Committee Member 2', 'signerName' => 'Engr. Raul Santos', 'signatureDataUrl' => $sigs['bacMem2'], 'signedAt' => 'Dec 06, 2026, 09:45 AM'],
                ['roleKey' => 'BAC Chairperson', 'slotRole' => 'BAC Chairperson', 'signerName' => 'Atty. Sofia Gomez', 'signatureDataUrl' => $sigs['bacChair'], 'signedAt' => 'Dec 06, 2026, 02:15 PM'],
            ], JSON_UNESCAPED_UNICODE),
            ':hist' => json_encode([
                ['action' => 'Finalized / Ready for Procurement (PO)', 'actor' => 'Atty. Sofia Gomez (BAC Chairperson)', 'remarks' => 'All 4 committee signatures completed.', 'timestamp' => 'Dec 06, 2026, 02:15 PM'],
            ], JSON_UNESCAPED_UNICODE),
            ':upd' => 'Dec 06, 2026, 02:15 PM',
        ]);
    }

    // 6. Seed Purchase Orders if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM purchase_orders')->fetchColumn() === 0) {
        $insPo = $pdo->prepare(
            'INSERT INTO purchase_orders (req_no, po_no, supplier, supplier_contact, terms, delivery_place, department, purpose, status, items_json, prepared_by_name, prepared_by_signature, approved_by_name, approved_by_signature, created_display, issued_display)
             VALUES (:req_no, :po_no, :sup, :contact, :terms, :place, :dept, :purpose, :status, :items, :prep_name, :prep_sig, :app_name, :app_sig, :cdisp, :idisp)'
        );
        $insPo->execute([
            ':req_no' => 'RF-2026-007',
            ':po_no' => '',
            ':sup' => 'Visayas Tech Solutions Inc.',
            ':contact' => 'Palo, Leyte • (053) 323-9001',
            ':terms' => '14 days delivery • Net 15',
            ':place' => 'LEYECO III Central Warehouse, Tunga, Leyte',
            ':dept' => 'IT',
            ':purpose' => 'Field metering tablets & portable thermal printer kit',
            ':status' => 'Ready for PO',
            ':items' => json_encode([
                ['desc' => 'Rugged Meter Reading Tablet 10" (Samsung Galaxy Tab Active)', 'unit' => 'unit', 'qty' => 6, 'unitPrice' => 21500],
            ], JSON_UNESCAPED_UNICODE),
            ':prep_name' => null,
            ':prep_sig' => null,
            ':app_name' => null,
            ':app_sig' => null,
            ':cdisp' => 'Dec 06, 2026, 02:15 PM',
            ':idisp' => null,
        ]);

        $insPo->execute([
            ':req_no' => 'RF-2026-000',
            ':po_no' => 'PO-2026-001',
            ':sup' => 'Eastern Visayas Office Mart',
            ':contact' => 'Justice Romualdez St., Tacloban City • (053) 321-7710',
            ':terms' => '7 days delivery • Check',
            ':place' => 'LEYECO III Central Warehouse, Tunga, Leyte',
            ':dept' => 'Finance',
            ':purpose' => 'Billing office thermal receipt rolls and toner backup',
            ':status' => 'PO Issued',
            ':items' => json_encode([
                ['desc' => 'Thermal Billing Roll 80mm', 'unit' => 'box', 'qty' => 10, 'unitPrice' => 820],
                ['desc' => 'Laser Toner Cartridge TN-2380', 'unit' => 'pc', 'qty' => 2, 'unitPrice' => 3250],
            ], JSON_UNESCAPED_UNICODE),
            ':prep_name' => 'Lorna Mercado',
            ':prep_sig' => $sigs['purchaser'],
            ':app_name' => 'Dir. Arturo Villanueva',
            ':app_sig' => $sigs['gm'],
            ':cdisp' => 'Dec 05, 2026, 10:00 AM',
            ':idisp' => 'Dec 06, 2026, 04:00 PM',
        ]);
    }

    // 7. Seed Archive Records if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM archive_records')->fetchColumn() === 0) {
        $insArch = $pdo->prepare(
            'INSERT INTO archive_records (req_no, po_no, department, requestor, purpose, supplier, supplier_contact, terms, completed_date, amount, remarks, warehouse_by_name, warehouse_by_signature, received_items_json, status)
             VALUES (:req_no, :po_no, :dept, :req, :purpose, :sup, :contact, :terms, :cdate, :amt, :rem, :wh_name, :wh_sig, :items, :status)'
        );
        $insArch->execute([
            ':req_no' => 'RF-2025-089',
            ':po_no' => 'PO-2025-089',
            ':dept' => 'Finance',
            ':req' => 'Ana Mae Cruz',
            ':purpose' => 'Annual official receipt booklets & teller ribbon stock replenishment',
            ':sup' => 'Eastern Visayas Office Mart',
            ':contact' => 'Justice Romualdez St., Tacloban City',
            ':terms' => '7 days delivery • Check',
            ':cdate' => 'Nov 28, 2026',
            ':amt' => 9450,
            ':rem' => 'Complete delivery verified DR #3904.',
            ':wh_name' => 'Ramonito Villanueva',
            ':wh_sig' => $sigs['warehouse'],
            ':items' => json_encode([
                ['desc' => 'Official Thermal Receipt Roll 80mm', 'orderedQty' => 10, 'receivedQty' => 10, 'unit' => 'box', 'unitPrice' => 720, 'verified' => true],
                ['desc' => 'Teller Printer Ribbon FX-2190', 'orderedQty' => 5, 'receivedQty' => 5, 'unit' => 'pc', 'unitPrice' => 450, 'verified' => true],
            ], JSON_UNESCAPED_UNICODE),
            ':status' => 'Completed & Archived',
        ]);
        $insArch->execute([
            ':req_no' => 'RF-2025-092',
            ':po_no' => 'PO-2025-092',
            ':dept' => 'Engineering',
            ':req' => 'Engr. Carlo Reyes',
            ':purpose' => 'Feeder 1 Guy Anchor & Pole Bracket replacement hardware',
            ':sup' => 'Leyte Power Supply Co.',
            ':contact' => 'Real St., Tacloban City • (053) 321-4410',
            ':terms' => '15 days delivery • Net 30',
            ':cdate' => 'Dec 01, 2026',
            ':amt' => 46800,
            ':rem' => 'Delivered & inspected with zero variance.',
            ':wh_name' => 'Ramonito Villanueva',
            ':wh_sig' => $sigs['warehouse'],
            ':items' => json_encode([
                ['desc' => 'Galvanized Guy Anchor Rod 5/8"', 'orderedQty' => 30, 'receivedQty' => 30, 'unit' => 'pc', 'unitPrice' => 960, 'verified' => true],
                ['desc' => 'Pole Mount Crossarm Bracket', 'orderedQty' => 20, 'receivedQty' => 20, 'unit' => 'pc', 'unitPrice' => 900, 'verified' => true],
            ], JSON_UNESCAPED_UNICODE),
            ':status' => 'Completed & Archived',
        ]);
    }

    // 8. Seed Notifications if empty
    if ((int) $pdo->query('SELECT COUNT(*) FROM notifications')->fetchColumn() === 0) {
        $notifs = [
            ['Department Head', 'Pending Signature: RF-2026-001', 'Engr. Carlo Reyes submitted RF-2026-001 (Engineering) for your Recommending Approval signature.', 'signature', 'RF-2026-001', 'Dec 07, 2026, 09:15 AM', 0, null],
            ['General Manager', 'Final Sign-Off Required: RF-2026-005', 'Auditor Atty. Marco Navarro signed RF-2026-005. Ready for General Manager final signature.', 'signature', 'RF-2026-005', 'Dec 05, 2026, 03:40 PM', 0, null],
            ['Admin', 'Signature Change Request Pending', 'Elena Bautista (Budget Officer) submitted a specimen signature update request.', 'signature', '1', 'Dec 07, 2026, 04:30 PM', 0, null],
            ['BAC Secretary', 'Ready for Canvassing: RF-2026-006', 'RF-2026-006 (Feeder 2 hardware) was approved by the General Manager. Collect supplier quotations.', 'aoc', 'RF-2026-006', 'Dec 03, 2026, 11:10 AM', 0, null],
            ['Purchaser', 'AOC Ready for PO: RF-2026-007', 'AOC for RF-2026-007 received 4/4 BAC committee signatures. Ready to issue Purchase Order.', 'aoc', 'RF-2026-007', 'Dec 06, 2026, 02:15 PM', 0, null],
            ['Warehouse Head', 'Incoming Delivery: PO-2026-001', 'PO-2026-001 issued to Eastern Visayas Office Mart (Finance billing supplies). Ready for Log Deliveries.', 'delivery', 'PO-2026-001', 'Dec 06, 2026, 04:00 PM', 0, null],
            ['Warehouse Head', 'Delivery Completed: PO-2025-089', 'PO-2025-089 (RF-2025-089) was verified against PO and moved to Completed Archive.', 'delivery', 'PO-2025-089', 'Nov 28, 2026, 03:20 PM', 1, 'Nov 28, 2026, 03:25 PM'],
            ['Purchaser', 'PO Issued: PO-2026-001', 'PO-2026-001 (RF-2026-000) generated for Eastern Visayas Office Mart and forwarded to Warehouse.', 'delivery', 'PO-2026-001', 'Dec 06, 2026, 04:00 PM', 1, 'Dec 06, 2026, 04:05 PM'],
            ['BAC Secretary', 'AOC Finalized: RF-2026-007', 'All 4/4 BAC committee signatures completed on RF-2026-007. Ready for Procurement PO.', 'aoc', 'RF-2026-007', 'Dec 06, 2026, 02:15 PM', 1, 'Dec 06, 2026, 02:20 PM'],
            ['Requestor', 'RF-2026-006 Ready for BAC', 'Your requisition RF-2026-006 received General Manager final approval signature.', 'signature', 'RF-2026-006', 'Dec 03, 2026, 11:10 AM', 1, 'Dec 03, 2026, 11:30 AM'],
        ];
        $insNotif = $pdo->prepare(
            'INSERT INTO notifications (target_role, title, message, type, ref_code, timestamp_display, is_read, read_at_display)
             VALUES (:role, :title, :msg, :type, :ref, :ts, :read, :read_at)'
        );
        foreach ($notifs as $n) {
            $insNotif->execute([
                ':role' => $n[0],
                ':title' => $n[1],
                ':msg' => $n[2],
                ':type' => $n[3],
                ':ref' => $n[4],
                ':ts' => $n[5],
                ':read' => $n[6],
                ':read_at' => $n[7],
            ]);
        }
    }
}
