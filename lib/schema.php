<?php
/* Crea las tablas si no existen (MySQL en Hostinger; SQLite solo para pruebas locales). */
function ensure_schema(): void {
    static $done = false; if ($done) return; $done = true;
    if (is_mysql()) {
        db()->exec("CREATE TABLE IF NOT EXISTS consultations (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(64) NOT NULL UNIQUE,
            created INT UNSIGNED NOT NULL,
            updated INT UNSIGNED NOT NULL DEFAULT 0,
            status VARCHAR(16) NOT NULL DEFAULT 'pending',
            lang VARCHAR(4) NOT NULL DEFAULT 'es',
            payload MEDIUMTEXT NOT NULL,
            proposal MEDIUMTEXT NULL,
            ip VARCHAR(45) NOT NULL DEFAULT '',
            INDEX (created), INDEX (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        db()->exec("CREATE TABLE IF NOT EXISTS admins (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(190) NOT NULL UNIQUE,
            pass_hash VARCHAR(255) NOT NULL,
            created INT UNSIGNED NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        db()->exec("CREATE TABLE IF NOT EXISTS attempts (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            kind VARCHAR(16) NOT NULL,
            ip VARCHAR(45) NOT NULL,
            t INT UNSIGNED NOT NULL,
            INDEX (kind, ip, t)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } else {
        db()->exec("CREATE TABLE IF NOT EXISTS consultations (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, updated INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', lang TEXT NOT NULL DEFAULT 'es', payload TEXT NOT NULL, proposal TEXT, ip TEXT NOT NULL DEFAULT '')");
        db()->exec("CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL, created INTEGER NOT NULL)");
        db()->exec("CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ip TEXT NOT NULL, t INTEGER NOT NULL)");
    }
}
/* Límite de intentos por IP (consultas públicas y logins). */
function too_many(string $kind, int $max, int $window): bool {
    $since = time() - $window;
    q('DELETE FROM attempts WHERE t < ?', [time() - 86400]);
    $n = (int)(row('SELECT COUNT(*) n FROM attempts WHERE kind = ? AND ip = ? AND t > ?', [$kind, client_ip(), $since])['n'] ?? 0);
    return $n >= $max;
}
function note_attempt(string $kind): void { q('INSERT INTO attempts (kind, ip, t) VALUES (?,?,?)', [$kind, client_ip(), time()]); }
function clear_attempts(string $kind): void { q('DELETE FROM attempts WHERE kind = ? AND ip = ?', [$kind, client_ip()]); }
