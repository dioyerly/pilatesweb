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
        db()->exec("CREATE TABLE IF NOT EXISTS settings (
            k VARCHAR(64) NOT NULL PRIMARY KEY,
            v MEDIUMTEXT NOT NULL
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
        db()->exec("CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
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

/* ── ajustes de Ara (tarifas, contacto, textos) ── */
function default_settings(): array {
    return [
        'currency' => 'EUR', 'rate' => 50, 'nutrition' => 60, 'discount' => 0,
        'lang' => 'auto', 'routine' => true,
        'signature' => 'Aranirca Marcano', 'whatsapp' => '+39 389 1131525', 'email' => 'aranircamar1@gmail.com', 'web' => 'pilates.estrategia.site',
        'intro_es' => '', 'intro_it' => '',
        'mail_subject_es' => 'Tu propuesta personalizada · Ara Trainer',
        'mail_subject_it' => 'La tua proposta personalizzata · Ara Trainer',
        'mail_body_es' => "Hola {nombre}:\n\nTe envío tu propuesta personalizada de Pilates en el PDF adjunto. El total mensual es de {total}.\n\nCualquier duda, responde este email o escríbeme por WhatsApp al {whatsapp}.\n\nUn abrazo,\n{firma}",
        'mail_body_it' => "Ciao {nombre},\n\nti invio la tua proposta personalizzata di Pilates nel PDF allegato. Il totale mensile è di {total}.\n\nPer qualsiasi dubbio rispondi a questa email o scrivimi su WhatsApp al {whatsapp}.\n\nUn abbraccio,\n{firma}",
        'wa_es' => "Hola {nombre}, te envío tu propuesta personalizada de Pilates. Total mensual: {total}. ¿Coordinamos los días y horarios?",
        'wa_it' => "Ciao {nombre}, ti invio la tua proposta personalizzata di Pilates. Totale mensile: {total}. Concordiamo giorni e orari?",
    ];
}
function get_settings(): array {
    $s = default_settings();
    foreach (rows('SELECT k, v FROM settings') as $r) { if (array_key_exists($r['k'], $s)) $s[$r['k']] = json_decode((string)$r['v'], true); }
    return $s;
}
function save_settings(array $in): array {
    $def = default_settings(); $out = [];
    foreach ($def as $k => $d) {
        if (!array_key_exists($k, $in)) continue;
        $v = $in[$k];
        if (is_bool($d)) $v = (bool)$v;
        elseif (is_int($d) || is_float($d)) $v = max(0, min(1000000, (float)$v));
        else $v = mb_substr(trim((string)$v), 0, 3000);
        if ($k === 'currency' && !in_array($v, ['EUR', 'USD', 'ARS'], true)) $v = 'EUR';
        if ($k === 'lang' && !in_array($v, ['auto', 'es', 'it', 'both'], true)) $v = 'auto';
        if ($k === 'discount') $v = min(100, $v);
        if ($k === 'email' && $v !== '' && !filter_var($v, FILTER_VALIDATE_EMAIL)) continue;
        $j = json_encode($v, JSON_UNESCAPED_UNICODE);
        if (is_mysql()) q('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $j]);
        else q('INSERT OR REPLACE INTO settings (k, v) VALUES (?, ?)', [$k, $j]);
        $out[$k] = $v;
    }
    return get_settings();
}
/* ── email con PDF adjunto (mail() de Hostinger; responde a Ara) ── */
function send_pdf_mail(string $to, string $subject, string $body, array $files, string $replyTo, string $fromName): bool {
    $host = preg_replace('~^www\.~', '', strtolower((string)($_SERVER['HTTP_HOST'] ?? 'localhost')));
    $from = 'no-reply@' . preg_replace('~:\d+$~', '', $host);
    $b = 'ara_' . bin2hex(random_bytes(12));
    $enc = fn($t) => '=?UTF-8?B?' . base64_encode($t) . '?=';
    $h = 'From: ' . $enc($fromName) . " <$from>\r\n";
    if ($replyTo && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) $h .= "Reply-To: $replyTo\r\n";
    $h .= "MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=\"$b\"\r\n";
    $m = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($body));
    foreach ($files as [$filename, $pdf]) {
        $fn = preg_replace('/[^A-Za-z0-9._-]+/', '-', $filename);
        $m .= "--$b\r\nContent-Type: application/pdf; name=\"$fn\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"$fn\"\r\n\r\n" . chunk_split(base64_encode($pdf));
    }
    $m .= "--$b--";
    return @mail($to, $enc($subject), $m, $h, '-f' . $from);
}
