<?php
/* Crea (o cambia) el acceso de Ara al panel. Pide la setup_key de config.php, así solo quien tiene acceso al servidor puede usarla. */
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/schema.php';
start_session();
header('X-Robots-Tag: noindex, nofollow');
$err = ''; $done = false;
try { ensure_schema(); } catch (Throwable $e) { http_response_code(500); exit('No se pudo conectar a la base de datos. Revisa los datos de config.php.'); }
$key = (string)cfg('setup_key', '');
if (strlen($key) < 12) { exit('Antes de continuar, completa en config.php una setup_key de al menos 12 caracteres.'); }
$hasAdmin = (bool)row('SELECT id FROM admins LIMIT 1');
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!csrf_ok()) $err = 'La página venció. Recárgala.';
    elseif (too_many('setup', 5, 900)) $err = 'Demasiados intentos. Espera 15 minutos.';
    elseif (!hash_equals($key, (string)($_POST['key'] ?? ''))) { note_attempt('setup'); $err = 'La clave de instalación no es correcta.'; }
    else {
        $email = strtolower(trim((string)($_POST['email'] ?? ''))); $pw = (string)($_POST['password'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $err = 'Email inválido.';
        elseif (strlen($pw) < 10) $err = 'La contraseña debe tener al menos 10 caracteres.';
        else {
            $h = password_hash($pw, PASSWORD_DEFAULT);
            if (row('SELECT id FROM admins WHERE email = ?', [$email])) q('UPDATE admins SET pass_hash = ? WHERE email = ?', [$h, $email]);
            else q('INSERT INTO admins (email, pass_hash, created) VALUES (?,?,?)', [$email, $h, time()]);
            clear_attempts('setup'); $done = true;
        }
    }
}
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
?><!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Instalación · Ara Trainer</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Manrope:wght@400;600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="css/admin.css?v=3"></head>
<body><section class="login"><div class="login-art"><div class="login-brand">ARA <span>TRAINER</span></div><div class="login-arch"><img src="assets/video/hero-m.jpg" alt=""></div><p class="login-quote">Instalación del panel privado.</p></div>
<div class="login-box"><form class="login-form" method="post" autocomplete="off">
<input type="hidden" name="_csrf" value="<?= $h(csrf()) ?>">
<p class="kicker">Acceso al panel</p>
<?php if ($done): ?>
  <h1>Listo.</h1><p class="muted">El acceso quedó guardado. Ya puedes entrar al panel.</p><a class="btn btn-dark" href="admin-panel.html">Ir al panel</a>
<?php else: ?>
  <h1><?= $hasAdmin ? 'Cambiar <em>contraseña.</em>' : 'Crear <em>acceso.</em>' ?></h1>
  <p class="muted"><?= $hasAdmin ? 'Escribe el email de Ara y una contraseña nueva.' : 'Crea el email y la contraseña con los que Ara entrará al panel.' ?></p>
  <label class="field"><span>Clave de instalación (la de config.php)</span><input type="password" name="key" required></label>
  <label class="field"><span>Email</span><input type="email" name="email" required></label>
  <label class="field"><span>Contraseña (mínimo 10 caracteres)</span><input type="password" name="password" minlength="10" required autocomplete="new-password"></label>
  <p class="form-msg"><?= $h($err) ?></p>
  <button class="btn btn-dark" type="submit">Guardar acceso</button>
<?php endif; ?>
</form></div></section></body></html>
