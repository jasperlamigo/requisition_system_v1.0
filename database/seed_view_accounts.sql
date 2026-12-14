-- ============================================================================
-- Seed Active Accounts for Every View in LEYECO III Requisition System
-- Password for all accounts: "password"
-- ============================================================================

USE `leyeco_requisition`;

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
  )
ON DUPLICATE KEY UPDATE
  `gender` = VALUES(`gender`),
  `role` = VALUES(`role`),
  `department` = VALUES(`department`),
  `status` = VALUES(`status`);
