<?php
declare(strict_types=1);

/**
 * Database configuration, auto-schema bootstrap, and JSON request/response helpers
 * for LEYECO III Requisition Management System v1.0.
 */

require_once __DIR__ . '/schema_bootstrap.php';

const DB_HOST = '127.0.0.1';
const DB_PORT = '3306';
const DB_NAME = 'leyeco_requisition';
const DB_USER = 'root';
const DB_PASS = '';
const DB_CHARSET = 'utf8mb4';

date_default_timezone_set('Asia/Manila');

/**
 * Returns a shared PDO instance connected to leyeco_requisition,
 * automatically creating the database and tables on first run if needed.
 */
function getDbConnection(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    } catch (PDOException $e) {
        // Auto-create database if MySQL is running and leyeco_requisition does not exist yet
        if ((int) $e->getCode() === 1049 || str_contains($e->getMessage(), 'Unknown database')) {
            $rootDsn = sprintf('mysql:host=%s;port=%s;charset=%s', DB_HOST, DB_PORT, DB_CHARSET);
            $rootPdo = new PDO($rootDsn, DB_USER, DB_PASS, $options);
            $dbSafe = str_replace('`', '``', DB_NAME);
            $rootPdo->exec("CREATE DATABASE IF NOT EXISTS `{$dbSafe}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            $rootPdo = null;
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } else {
            throw $e;
        }
    }

    ensureDatabaseSchema($pdo);
    return $pdo;
}

/**
 * Sends a JSON response and terminates execution.
 */
function jsonResponse(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Reads and decodes a JSON request body into an associative array.
 */
function readJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Formats current local date/time in readable UI format (e.g. "Dec 14, 2026, 08:10 AM").
 */
function formatDisplayNow(): string
{
    return (new DateTimeImmutable('now'))->format('M d, Y, h:i A');
}

/**
 * Formats current local date only (e.g. "Dec 14, 2026").
 */
function formatDisplayDate(): string
{
    return (new DateTimeImmutable('now'))->format('M d, Y');
}
