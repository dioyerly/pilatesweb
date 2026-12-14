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
        $j = json_encode($in['proposal'], JSON_UNESCAPED_UNICODE);
        if (strlen($j) > 20000) json_out(['ok' => false, 'error' => 'Propuesta demasiado larga.'], 422);
        $sets[] = 'proposal = ?'; $vals[] = $j;
    }
    $vals[] = $id;
    q('UPDATE consultations SET ' . implode(', ', $sets) . ' WHERE id = ?', $vals);
    json_out(['ok' => true]);
}

if ($a === 'delete' && $post) {
    $id = (int)(json_in()['id'] ?? 0);
    q('DELETE FROM consultations WHERE id = ?', [$id]);
    json_out(['ok' => true]);
}

json_out(['ok' => false, 'error' => 'Acción desconocida.'], 404);
