-- ============================================================================
-- LEYECO III Requisition Management System v1.0 - Full MySQL / MariaDB Schema
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `leyeco_requisition`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `leyeco_requisition`;

-- ----------------------------------------------------------------------------
-- 1. Users & Role Access Control
-- ----------------------------------------------------------------------------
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
  `decided_at` DATETIME NULL DEFAULT NULL,
  `decided_by` VARCHAR(150) NULL DEFAULT NULL,
  `decision_note` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_status` (`status`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_department` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 1b. One-time Approve / Reject links emailed to Administrators
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Login History (for Quick View Accounts Hover Card & Security Audit)
-- ----------------------------------------------------------------------------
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
  KEY `idx_login_history_email` (`email`, `logged_in_at`),
  CONSTRAINT `fk_login_history_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Password Reset Codes (for forgot_pass.html)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `code` VARCHAR(12) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_password_resets_email_code` (`email`, `code`),
  CONSTRAINT `fk_password_resets_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Official Role Specimen Signatures Registry
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Signature & Legal Name Change Requests
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Specimen Signature Immutable Audit History
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Requisitions Header (Official FM-PUR-05)
-- ----------------------------------------------------------------------------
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
  KEY `idx_requisitions_requestor` (`requestor_id`),
  KEY `idx_requisitions_stage_status` (`current_stage`, `status`),
  CONSTRAINT `fk_requisitions_requestor`
    FOREIGN KEY (`requestor_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Requisition Line Items (with Warehouse Inventory Verification Columns)
-- ----------------------------------------------------------------------------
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
  KEY `idx_requisition_items_req` (`requisition_id`),
  CONSTRAINT `fk_requisition_items_requisition`
    FOREIGN KEY (`requisition_id`) REFERENCES `requisitions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Approval Chain & Live Signatory Audit Logs
-- ----------------------------------------------------------------------------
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
  KEY `idx_approval_logs_req` (`requisition_id`),
  KEY `idx_approval_logs_approver` (`approver_id`),
  CONSTRAINT `fk_approval_logs_requisition`
    FOREIGN KEY (`requisition_id`) REFERENCES `requisitions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_approval_logs_approver`
    FOREIGN KEY (`approver_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. BAC Abstract of Canvass (AOC), Suppliers, Matrix Quotations & Committee Sigs
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Procurement Purchase Orders (Ready Awards & Issued POs)
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. Warehouse Completed Deliveries & IAR Archive
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. Role-Targeted Notifications & Notification History
-- ----------------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. Seed Data (Accounts for All System Views + 1 Pending Sample Account)
--     Default password for all seeded accounts: "password"
-- ----------------------------------------------------------------------------
INSERT INTO `users` (`full_name`, `email`, `password_hash`, `department`, `gender`, `role`, `status`)
VALUES
  (
    'System Administrator',
    'admin@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'male',
    'Admin',
    'active'
  ),
  (
    'Juan Dela Cruz',
    'juan@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Engineering',
    'male',
    'Requestor',
    'active'
  ),
  (
    'Engr. Roberto Mendoza',
    'depthead@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Engineering',
    'male',
    'Department Head',
    'active'
  ),
  (
    'Ramonito Villanueva (Check)',
    'warehousecheck@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Warehouse',
    'male',
    'Warehouse Section Head',
    'active'
  ),
  (
    'Elena Bautista',
    'budget@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'female',
    'Budget Officer',
    'active'
  ),
  (
    'Atty. Marco Navarro',
    'auditor@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'male',
    'Auditor',
    'active'
  ),
  (
    'Dir. Arturo Villanueva',
    'gm@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'male',
    'General Manager',
    'active'
  ),
  (
    'Clarissa Lim',
    'bac@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'BAC',
    'female',
    'BAC Secretary',
    'active'
  ),
  (
    'Engr. Dennis Ramos',
    'bacmember@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'BAC',
    'male',
    'BAC Member',
    'active'
  ),
  (
    'Atty. Sofia Gomez',
    'bacchair@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'BAC',
    'female',
    'BAC Chairperson',
    'active'
  ),
  (
    'Lorna Mercado',
    'purchaser@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Procurement',
    'female',
    'Purchaser',
    'active'
  ),
  (
    'Ramonito Villanueva',
    'warehouse@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Warehouse',
    'male',
    'Warehouse Head',
    'active'
  ),
  (
    'Approvals Queue Supervisor',
    'queue@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'female',
    'Approvals Queue',
    'active'
  ),
  (
    'Maria Santos',
    'maria@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'female',
    '',
    'pending'
  )
ON DUPLICATE KEY UPDATE
  `gender` = VALUES(`gender`),
  `role` = VALUES(`role`),
  `department` = VALUES(`department`),
  `status` = VALUES(`status`);
