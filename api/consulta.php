<?php
/* Recibe la consulta que envía la web pública (carrito "Mi consulta"). Solo crea; nunca devuelve datos guardados. */
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/schema.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['ok' => false], 405);
try { ensure_schema(); } catch (Throwable $e) { json_out(['ok' => false, 'error' => 'db'], 500); }
if (too_many('consulta', 8, 3600)) json_out(['ok' => false, 'error' => 'Demasiadas consultas seguidas. Prueba más tarde.'], 429);

$in = json_in();
$str = fn($k, $max = 200) => mb_substr(trim((string)($in[$k] ?? '')), 0, $max);
$num = fn($k) => is_numeric($in[$k] ?? null) ? (string)(0 + $in[$k]) : '';
$ITEMS = ['plan-principiante', 'plan-intermedio', 'plan-avanzado', 'servicio-pilates', 'servicio-nutricion', 'plan-combinado', 'clase-prueba'];
$items = array_values(array_unique(array_filter((array)($in['items'] ?? []), fn($i) => in_array($i, $ITEMS, true))));
if (!$items) json_out(['ok' => false, 'error' => 'Elige al menos un plan o servicio.'], 422);

$code = preg_match('/^CONS-[A-Za-z0-9-]{6,50}$/', (string)($in['consultationId'] ?? '')) ? (string)$in['consultationId'] : 'CONS-' . time() . '-' . strtoupper(bin2hex(random_bytes(4)));
$lang = ($in['language'] ?? '') === 'it' ? 'it' : 'es';
$payload = [
    'items' => $items,
    'presencial' => !empty($in['presencial']),
    'note' => $str('note', 1500),
    'plan' => $str('plan', 30),
    'dias' => $num('dias'),
    'duracion' => $num('duracion'),
    'ejercicios' => in_array($in['ejercicios'] ?? '', ['mat', 'reformer', 'mixto', 'mixed'], true) ? $in['ejercicios'] : '',
    'objetivo' => in_array($in['objetivo'] ?? '', ['weight-loss', 'strength', 'flexibility', 'posture', 'general'], true) ? $in['objetivo'] : '',
    'peso' => $num('peso'),
    'altura' => $num('altura'),
    'notasPersonalizacion' => $str('notasPersonalizacion', 1500),
    'clientMessage' => $str('clientMessage', 4000),
];
try {
    q('INSERT INTO consultations (code, created, updated, status, lang, payload, ip) VALUES (?,?,?,?,?,?,?)',
      [$code, time(), time(), 'pending', $lang, json_encode($payload, JSON_UNESCAPED_UNICODE), client_ip()]);
} catch (Throwable $e) {
    $code = 'CONS-' . time() . '-' . strtoupper(bin2hex(random_bytes(4)));
    q('INSERT INTO consultations (code, created, updated, status, lang, payload, ip) VALUES (?,?,?,?,?,?,?)',
      [$code, time(), time(), 'pending', $lang, json_encode($payload, JSON_UNESCAPED_UNICODE), client_ip()]);
}
note_attempt('consulta');
json_out(['ok' => true, 'id' => $code]);
