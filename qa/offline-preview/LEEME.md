# ATRIA — prueba local aislada
Este paquete conserva los archivos del juego de un commit exacto. No es una réplica de la infraestructura real: el adaptador de QA sustituye autenticación, datos sociales y persistencia de Supabase por cuentas sintéticas y SQLite temporal. No concede XP verificado de cuenta; no prueba facturación, permisos reales de Supabase ni Cloudflare. El motor clínico y los archivos cliente son los del commit indicado en OFFLINE-SOURCE.json.

## Uso en PC
1. Instalar Node.js 22.13+ (preferentemente 22 LTS) una sola vez.
2. Extraer todo el ZIP. Ejecutar INICIAR-WINDOWS.cmd o, desde esta carpeta, node iniciar-local.mjs.
3. Abrir http://127.0.0.1:8787 en Chrome/Edge. Crear un personaje de prueba nuevo, contraseña exacta safe-test-password-123. No usar credenciales reales.
4. Para multijugador, usar perfiles de navegador independientes (no pestañas del mismo perfil) y crear 2–4 cuentas distintas. Invitar como en el juego online. Solo escucha en loopback, no está abierto a la LAN.
5. Para garantizar cero tráfico externo, desconectar Internet durante las pruebas. El cliente original puede intentar STUN de WebRTC; el transporte HTTP local funciona sin él. El servidor local rechaza fetch externos.
6. Ctrl+C termina la sesión. Cuentas y guardias de prueba se conservan solo mientras el servidor esté abierto; cerrar la pestaña no reinicia el servidor. No es servidor de producción ni copia de tus cuentas reales.

No necesitas npm install para ejecutar este paquete. No incluye credenciales de producción. Los dos paquetes se ejecutan de forma independiente: usa ATRIA_LOCAL_PORT=8788 si quieres ambos servidores a la vez.
