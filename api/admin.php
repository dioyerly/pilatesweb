<?php
/* API privada del panel de Ara: sesión con contraseña cifrada, lista de consultas y guardado de propuestas. */
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/schema.php';
start_session();
try { ensure_schema(); } catch (Throwable $e) { json_out(['ok' => false, 'error' => 'No se pudo conectar a la base de datos. Revisa config.php.'], 500); }

$a = (string)($_GET['a'] ?? '');
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$me = $_SESSION['admin'] ?? null;

if ($a === 'me') json_out(['ok' => true, 'auth' => (bool)$me, 'email' => $me['email'] ?? null, 'csrf' => csrf(), 'setup' => !row('SELECT id FROM admins LIMIT 1')]);

if ($a === 'login' && $post) {
    if (too_many('login', 6, 900)) json_out(['ok' => false, 'error' => 'Demasiados intentos. Espera 15 minutos y vuelve a probar.'], 429);
    $in = json_in();
    $email = strtolower(trim((string)($in['email'] ?? '')));
    $adm = row('SELECT * FROM admins WHERE email = ?', [$email]);
    if (!$adm || !password_verify((string)($in['password'] ?? ''), $adm['pass_hash'])) {
        note_attempt('login'); usleep(400000);
        json_out(['ok' => false, 'error' => 'Email o contraseña incorrectos.'], 401);
    }
    clear_attempts('login');
    session_regenerate_id(true);
    $_SESSION['admin'] = ['id' => (int)$adm['id'], 'email' => $adm['email']];
    unset($_SESSION['csrf']);
    json_out(['ok' => true, 'email' => $adm['email'], 'csrf' => csrf()]);
}

if (!$me) json_out(['ok' => false, 'error' => 'Sesión vencida. Vuelve a entrar.'], 401);
if ($post && !csrf_ok()) json_out(['ok' => false, 'error' => 'Sesión vencida. Recarga la página.'], 419);

if ($a === 'logout' && $post) { $_SESSION = []; session_destroy(); json_out(['ok' => true]); }

if ($a === 'list') {
    $out = [];
    foreach (rows('SELECT * FROM consultations ORDER BY created DESC LIMIT 1000') as $r) {
        $p = json_decode((string)$r['payload'], true) ?: [];
        $out[] = $p + [
            'id' => (string)$r['id'], 'consultationId' => $r['code'], 'status' => $r['status'], 'language' => $r['lang'],
            'createdAt' => (int)$r['created'] * 1000, 'updatedAt' => (int)$r['updated'] * 1000,
            'proposal' => $r['proposal'] ? json_decode((string)$r['proposal'], true) : null,
        ];
    }
    json_out(['ok' => true, 'items' => $out]);
}

if ($a === 'save' && $post) {
    $in = json_in();
    $id = (int)($in['id'] ?? 0);
    if (!row('SELECT id FROM consultations WHERE id = ?', [$id])) json_out(['ok' => false, 'error' => 'No existe esa consulta.'], 404);
    $sets = ['updated = ?']; $vals = [time()];
    if (isset($in['status'])) {
        if (!in_array($in['status'], ['pending', 'in_progress', 'completed'], true)) json_out(['ok' => false, 'error' => 'Estado inválido.'], 422);
        $sets[] = 'status = ?'; $vals[] = $in['status'];
    }
    if (isset($in['proposal']) && is_array($in['proposal'])) {
        $old = json_decode((string)(row('SELECT proposal FROM consultations WHERE id = ?', [$id])['proposal'] ?? ''), true) ?: [];
        $in['proposal']['sent'] = $old['sent'] ?? [];
        $j = json_encode($in['proposal'], JSON_UNESCAPED_UNICODE);
        if (strlen($j) > 20000) json_out(['ok' => false, 'error' => 'Propuesta demasiado larga.'], 422);
        $sets[] = 'proposal = ?'; $vals[] = $j;
    }
    $vals[] = $id;
    q('UPDATE consultations SET ' . implode(', ', $sets) . ' WHERE id = ?', $vals);
    json_out(['ok' => true]);
}

if ($a === 'settings') json_out(['ok' => true, 'settings' => get_settings()]);
if ($a === 'settings_save' && $post) json_out(['ok' => true, 'settings' => save_settings((array)(json_in()['settings'] ?? []))]);

if ($a === 'create' && $post) {
    /* presupuesto sin consulta previa: Ara carga los datos del cliente */
    $in = json_in();
    $name = mb_substr(trim((string)($in['name'] ?? '')), 0, 120);
    if ($name === '') json_out(['ok' => false, 'error' => 'Escribe el nombre del cliente.'], 422);
    $email = trim((string)($in['email'] ?? ''));
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) json_out(['ok' => false, 'error' => 'El email no es válido.'], 422);
    $phone = mb_substr(preg_replace('/[^0-9+ ]/', '', (string)($in['phone'] ?? '')), 0, 30);
    $lang = in_array($in['lang'] ?? '', ['es', 'it'], true) ? $in['lang'] : 'es';
    $code = 'MAN-' . time() . '-' . strtoupper(bin2hex(random_bytes(3)));
    $payload = ['items' => [], 'origin' => 'manual', 'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 1500)];
    $proposal = ['name' => $name, 'email' => $email, 'phone' => $phone, 'lang' => $lang];
    q('INSERT INTO consultations (code, created, updated, status, lang, payload, proposal, ip) VALUES (?,?,?,?,?,?,?,?)',
      [$code, time(), time(), 'in_progress', $lang, json_encode($payload, JSON_UNESCAPED_UNICODE), json_encode($proposal, JSON_UNESCAPED_UNICODE), client_ip()]);
    json_out(['ok' => true, 'id' => (string)db()->lastInsertId()]);
}

if ($a === 'mail' && $post) {
    $in = json_in(12000000);
    $id = (int)($in['id'] ?? 0);
    $c = row('SELECT * FROM consultations WHERE id = ?', [$id]);
    if (!$c) json_out(['ok' => false, 'error' => 'No existe esa consulta.'], 404);
    $to = trim((string)($in['to'] ?? ''));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) json_out(['ok' => false, 'error' => 'Escribe un email válido del cliente.'], 422);
    $files = [];
    foreach (array_slice((array)($in['files'] ?? []), 0, 2) as $f) {
        $pdf = base64_decode((string)($f['pdf'] ?? ''), true);
        if (!$pdf || strncmp($pdf, '%PDF', 4) !== 0 || strlen($pdf) > 4000000) json_out(['ok' => false, 'error' => 'No se pudo adjuntar el PDF.'], 422);
        $files[] = [mb_substr((string)($f['filename'] ?? 'propuesta.pdf'), 0, 120), $pdf];
    }
    if (!$files) json_out(['ok' => false, 'error' => 'Falta el PDF.'], 422);
    $st = get_settings();
    $subject = mb_substr(trim((string)($in['subject'] ?? '')), 0, 200) ?: 'Propuesta · Ara Trainer';
    $body = mb_substr((string)($in['body'] ?? ''), 0, 8000);
    $ok = send_pdf_mail($to, $subject, $body, $files, (string)$st['email'], 'Ara Trainer · ' . $st['signature']);
    if (!$ok) json_out(['ok' => false, 'error' => 'El servidor no pudo enviar el email. Prueba por WhatsApp o descarga el PDF.'], 502);
    $p = json_decode((string)$c['proposal'], true) ?: [];
    $p['sent'] = array_slice(array_merge($p['sent'] ?? [], [['via' => 'email', 'to' => $to, 'at' => time()]]), -20);
    q('UPDATE consultations SET proposal = ?, status = ?, updated = ? WHERE id = ?', [json_encode($p, JSON_UNESCAPED_UNICODE), 'completed', time(), $id]);
    json_out(['ok' => true]);
}

if ($a === 'sent' && $post) {
    /* registra un envío hecho fuera del servidor (WhatsApp) */
    $in = json_in(); $id = (int)($in['id'] ?? 0);
    $c = row('SELECT proposal FROM consultations WHERE id = ?', [$id]);
    if (!$c) json_out(['ok' => false, 'error' => 'No existe esa consulta.'], 404);
    $p = json_decode((string)$c['proposal'], true) ?: [];
    $p['sent'] = array_slice(array_merge($p['sent'] ?? [], [['via' => 'whatsapp', 'to' => mb_substr((string)($in['to'] ?? ''), 0, 40), 'at' => time()]]), -20);
    q('UPDATE consultations SET proposal = ?, status = ?, updated = ? WHERE id = ?', [json_encode($p, JSON_UNESCAPED_UNICODE), 'completed', time(), $id]);
    json_out(['ok' => true]);
}

if ($a === 'delete' && $post) {
    $id = (int)(json_in()['id'] ?? 0);
    q('DELETE FROM consultations WHERE id = ?', [$id]);
    json_out(['ok' => true]);
}

json_out(['ok' => false, 'error' => 'Acción desconocida.'], 404);
