<?php
declare(strict_types=1);
define('ROOT', dirname(__DIR__));
$cfgFile = ROOT . '/config.php';
if (!is_file($cfgFile)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'Falta config.php en el servidor (copia config.sample.php y completa los datos).']);
    exit;
}
$CFG = require $cfgFile;
date_default_timezone_set($CFG['timezone'] ?? 'Europe/Rome');

function cfg(string $k, $d = null) { global $CFG; return $CFG[$k] ?? $d; }
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    if (cfg('db_driver', 'mysql') === 'sqlite') {
        $pdo = new PDO('sqlite:' . cfg('db_path', ROOT . '/data/test.sqlite'));
    } else {
        $pdo = new PDO('mysql:host=' . cfg('db_host', 'localhost') . ';dbname=' . cfg('db_name') . ';charset=utf8mb4', cfg('db_user'), cfg('db_pass'));
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    return $pdo;
}
function is_mysql(): bool { return cfg('db_driver', 'mysql') !== 'sqlite'; }
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function row(string $sql, array $p = []) { $r = q($sql, $p)->fetch(); return $r ?: null; }
function rows(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function client_ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45); }
function json_out(array $d, int $code = 200): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}
function json_in(int $max = 64000): array {
    $raw = file_get_contents('php://input', false, null, 0, $max);
    $d = json_decode((string)$raw, true);
    return is_array($d) ? $d : [];
}
function start_session(): void {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('ara_admin');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
}
function csrf(): string { if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24)); return $_SESSION['csrf']; }
function csrf_ok(): bool { $t = (string)($_SERVER['HTTP_X_CSRF'] ?? ($_POST['_csrf'] ?? '')); return $t !== '' && hash_equals(csrf(), $t); }
