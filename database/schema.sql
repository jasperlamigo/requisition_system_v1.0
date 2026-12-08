-- ============================================================================
-- LEYECO III Requisition Management System v1.0 - MySQL / MariaDB Schema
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
  `role` VARCHAR(50) NOT NULL DEFAULT 'Requestor',
  `status` ENUM('pending', 'active', 'deactivated', 'rejected', 'inactive') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_status` (`status`),
  KEY `idx_users_department` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Password Reset Codes (for forgot_pass.html)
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
-- 3. Requisitions Header
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `requisitions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `control_no` VARCHAR(30) NOT NULL,
  `requestor_id` INT UNSIGNED NOT NULL,
  `department` VARCHAR(100) NOT NULL,
  `recommended_approver` VARCHAR(100) NOT NULL,
  `current_stage` VARCHAR(100) NOT NULL DEFAULT 'Department Head',
  `purpose` TEXT NOT NULL,
  `total_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `status` ENUM(
    'Pending Approval',
    'Approved',
    'Disapproved',
    'Returned',
    'In Procurement',
    'Completed',
    'Cancelled'
  ) NOT NULL DEFAULT 'Pending Approval',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_requisitions_control_no` (`control_no`),
  KEY `idx_requisitions_requestor` (`requestor_id`),
  KEY `idx_requisitions_stage_status` (`current_stage`, `status`),
  CONSTRAINT `fk_requisitions_requestor`
    FOREIGN KEY (`requestor_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Requisition Line Items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `requisition_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `requisition_id` INT UNSIGNED NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `unit` VARCHAR(50) NOT NULL,
  `quantity` DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
  `est_unit_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  KEY `idx_requisition_items_req` (`requisition_id`),
  CONSTRAINT `fk_requisition_items_requisition`
    FOREIGN KEY (`requisition_id`) REFERENCES `requisitions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Approval Chain Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `approval_logs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `requisition_id` INT UNSIGNED NOT NULL,
  `approver_id` INT UNSIGNED NULL DEFAULT NULL,
  `stage` VARCHAR(100) NOT NULL,
  `action` ENUM('Approved', 'Disapproved', 'Returned', 'Forwarded') NOT NULL,
  `remarks` TEXT NULL,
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
-- 6. Seed Data (Accounts for All System Views + 1 Pending Sample Account)
--    Default password for all seeded accounts: "password"
-- ----------------------------------------------------------------------------
INSERT INTO `users` (`full_name`, `email`, `password_hash`, `department`, `role`, `status`)
VALUES
  (
    'System Administrator',
    'admin@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'Admin',
    'active'
  ),
  (
    'Juan Dela Cruz',
    'juan@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Engineering',
    'Requestor',
    'active'
  ),
  (
    'Engr. Roberto Mendoza',
    'depthead@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Engineering',
    'Department Head',
    'active'
  ),
  (
    'Ramonito Villanueva (Check)',
    'warehousecheck@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Warehouse',
    'Warehouse Section Head',
    'active'
  ),
  (
    'Elena Bautista',
    'budget@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'Budget Officer',
    'active'
  ),
  (
    'Atty. Marco Navarro',
    'auditor@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'Auditor',
    'active'
  ),
  (
    'Dir. Arturo Villanueva',
    'gm@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'General Manager',
    'active'
  ),
  (
    'Clarissa Lim',
    'bac@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'BAC',
    'BAC Secretary',
    'active'
  ),
  (
    'Engr. Dennis Ramos',
    'bacmember@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'BAC',
    'BAC Member',
    'active'
  ),
  (
    'Lorna Mercado',
    'purchaser@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Procurement',
    'Purchaser',
    'active'
  ),
  (
    'Ramonito Villanueva',
    'warehouse@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Warehouse',
    'Warehouse Head',
    'active'
  ),
  (
    'Approvals Queue Supervisor',
    'queue@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Administration',
    'Approvals Queue',
    'active'
  ),
  (
    'Maria Santos',
    'maria@leyeco.com',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'Finance',
    'Budget Officer',
    'pending'
  )
ON DUPLICATE KEY UPDATE
  `role` = VALUES(`role`),
  `department` = VALUES(`department`),
  `status` = VALUES(`status`);
