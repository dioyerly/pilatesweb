# Ara Trainer · Pilates y Nutrición

Web pública (index.html, planes.html) + panel privado (admin-panel.html). PHP 8 + MySQL en Hostinger, sin servicios externos.

## Instalación en Hostinger (una sola vez)
1. hPanel > Bases de datos MySQL: crear una base y su usuario para pilates.estrategia.site.
2. Administrador de archivos > public_html: copiar `config.sample.php` como `config.php` y completar los datos de la base y una `setup_key` (clave temporal de 12+ caracteres). **`config.php` no se sube a GitHub.**
3. Abrir `https://pilates.estrategia.site/setup.php`, poner la clave de instalación y crear el email y la contraseña de Ara.
4. Entrar a `https://pilates.estrategia.site/admin-panel.html`.

## Cómo funciona
- La web guarda cada consulta del carrito en `api/consulta.php` (solo crea, nunca devuelve datos; límite por IP).
- El panel usa `api/admin.php` con sesión del servidor, contraseña cifrada y límite de intentos.
- El PDF de la propuesta se genera en el navegador (español, italiano o ambos).
- Para cambiar la contraseña de Ara: volver a abrir `setup.php` con la clave de instalación.
