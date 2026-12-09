# ATRIA 5 · Laboratorio multijugador local
Solo QA; no publicar este servidor, no abrir puertos del router, no usar datos ni credenciales reales. No sustituye Supabase/Vercel ni activa producción. Conserva un único motor, la interfaz real y la autoridad HTTP de guardia sobre SQLite temporal. El laboratorio manual ahora selecciona únicamente las cuatro V2 en un catálogo aislado de QA; el servidor de producción conserva V1. La opción explícita --legacy-v1 recupera el laboratorio anterior. No activa las revisiones online.
## Inicio (Node.js 22)
Desde la raíz del repositorio, rama `atria-5.0-core-rebuild-experimental`:
```sh
node qa/v5/local-multiplayer-lab.mjs
```
Abre la URL impresa en dos perfiles de navegador independientes. El comando compila el juego; no instala Playwright ni requiere Vercel. Para teléfono físico y computadora en la misma red Wi-Fi de confianza, busca la IPv4 privada de tu computadora (por ejemplo con ipconfig o ip addr), y sustituye el ejemplo:
```sh
node qa/v5/local-multiplayer-lab.mjs --host 192.168.1.20 --allow-lan --port 8080 --latency 150
```
Abre la misma URL desde cada dispositivo. Permite el puerto en el firewall solo para red privada si hace falta. Sin túneles, port forwarding ni redes públicas. Usa nombres ficticios y almacenamiento de navegador separado. Ctrl+C finaliza y elimina el estado SQLite temporal. La demora configurada se añade por petición API; no equivale a RTT real ni simula pérdida de paquetes.
## Comprobación
1. Dos jugadores entran, se ven, caminan, chatean, forman equipo y entran a guardia.
2. Cooperativo: mismo paciente, anamnesis, órdenes, enfermería, resultados, cierre y XP.
3. Competitivo: pacientes asignados independientemente, privacidad, puntuación separada.
4. Repetir con tres/cuatro jugadores, 0/150/300 ms y pérdida de conexión manual, reconectar y verificar estado.
5. Medir FPS y velocidad en Android físico; registrar SHA, dispositivo, resultados y problemas.
## Automatización existente
```sh
npm run build:v5
node --test qa/v5/local-multiplayer-lab.test.mjs
```
La puerta de humo comprueba servidor y capacidad clínica, no certifica partidas completas. Las pruebas existentes `lobby-presence-browser.mjs`, `durable-cooperative-browser.mjs`, `durable-cooperative-team-browser.mjs`, `competitive-browser.mjs`, `shared-guard-auth-browser.mjs` usan Playwright y sus configuraciones del workflow `atria-v5-core.yml`. No declarar éxito sin resultados del mismo SHA. En el modo manual las cuentas reales están deshabilitadas; la fixture autenticada, PostgreSQL/Supabase, WebRTC entre redes, rendimiento WAN y V2 online se validan por separado. La red local HTTP no reproduce todos los permisos de navegador de HTTPS (p. ej. micrófono).

## Menú de inicio manual
Para una sesión sin opciones de línea de comandos: `node qa/v5/local-multiplayer-menu.mjs`. Elige computadora o red privada, interfaz y demora. El menú abre el navegador y muestra la dirección para otros dispositivos. El servidor permanece activo mientras la ventana esté abierta. El menú no certifica el juego ni instala Node.

## Laboratorio de cuatro V2
El inicio manual usa RESP-01, VARIX-001, CARD-08 y NEUR-01 exclusivamente, con el mismo contenido de candidatos en cliente y autoridad SQLite. El guardado de práctica tiene un espacio local distinto de V1. El bootstrap especial y el catálogo de QA se sirven solo desde el laboratorio; no se incluyen en el build público. Se conserva el límite de red privada, sin cuentas reales. En HTTP LAN algunas funciones de contexto seguro (micrófono, WebRTC según navegador) pueden estar limitadas. No confundir estas pruebas con publicación ni con una certificación de dispositivo físico.

### Navegación y experiencia
El perfil de otro médico que ocupa una baldosa en guardia conserva su acceso y ahora ofrece «Caminar hasta este punto». La prueba de movimiento debe confirmar el mismo destino y la llegada real de la autoridad. El HUD muestra el descuento acumulado de pistas del paciente activo sin volver a descontarlo del saldo de XP. Los guardados de práctica, identidad social y órdenes pendientes del laboratorio V2 se separan de V1. Las pruebas de navegador y el rendimiento emulado no sustituyen una partida física de 24 minutos.

En Windows, doble clic en `qa/v5/start-atria-v2.cmd` desde la copia del repositorio (Node 22+ instalado). En macOS/Linux, abrir `qa/v5/start-atria-v2.sh` mediante el intérprete de shell. Ambos inician el menú privado; no instalan paquetes ni despliegan nada.

### Matriz V2 de interfaz y rendimiento local
Workflow ATRIA V2 Private Local Platform: cuatro casos por cuatro modos (16 recorridos de navegador), dispositivos emulados y 2/3/4 procesos independientes en modos compartidos. Verifica selección, recepción, monitor confirmado, chat cooperativo, propiedad competitiva, recuperación, cadencia de callbacks y ausencia de errores de frame. Mide demoras de API configuradas 0/150/300 ms y memoria de heap cuando Chromium la expone. El FPS físico y las pérdidas reales de Wi-Fi siguen pendientes; las cifras de callbacks no representan FPS de GPU. El oráculo V2 realiza 80 anamneses de 15 turnos en sesión nativa, con recuperaciones. Los informes son resúmenes de QA; no activan V2 en producción.

## Compañeros virtuales (QA privado)
Martín y Lucía son clientes Chromium independientes, identificados como bots. Usan la interfaz normal, sin modificar la autoridad clínica ni introducir demoras de red. Aceptan amistades/invitaciones, entran al lobby y realizan tareas complementarias. En Equipo, escribí por ejemplo «Martín, toma signos», «Lucía, preguntale cuándo empezaron los síntomas», «Lucía, pedí hemograma», «Martín, espera». Las órdenes a Enfermería y cierres explícitos pasan por el mismo servidor; no se garantiza que sean aceptados. No son médicos autónomos completos: no conocen diagnóstico oculto, no eligen tratamientos por sí solos y requieren instrucciones para decisiones complejas. El auditor compara estados cooperativos del mismo epoch, registra recibos y errores del navegador, y no confunde limitaciones del bot con bugs confirmados. No cubre por sí solo la autenticación real, HTTPS ni redes WAN.

Inicio Windows: doble clic en `qa/v5/start-atria-companions.cmd` (requiere Node 22+; primera vez descarga Playwright/Chromium, luego uso local). Otros sistemas: con Playwright instalado y PLAYWRIGHT_MODULE_PATH apuntando a su módulo, `node qa/v5/companion-lab.mjs`. Elegí uno o dos compañeros y, opcionalmente, red Wi-Fi privada. Abre el navegador humano, agrega los bots como amigos e invítalos por los controles existentes. El informe se actualiza en `qa/v5-companion-results/summary.json`. No pretende validar todas las funciones no ejercitadas. No abrir el laboratorio a internet.

## Prueba desde teléfono con Codespaces
Crear Codespace sobre la rama experimental; revisar cuota y presupuesto de GitHub antes de activarlo. En el terminal ejecutar `bash qa/v5/start-atria-codespace.sh`. El servidor sigue escuchando únicamente en 127.0.0.1:8080; los dos bots se conectan localmente. El puerto reenviado debe permanecer **Private**, nunca público. Abrir el enlace HTTPS impreso en el navegador autenticado con la misma cuenta GitHub. No compartir credenciales ni utilizar datos reales. Al terminar, Ctrl+C, conservar el informe QA si interesa y detener el Codespace desde github.com/codespaces. El entorno es temporal, no un servidor de producción; los datos de guardia se eliminan al parar el laboratorio. La prueba no certifica Supabase ni WebRTC entre redes. El iniciador requiere disponibilidad de Codespaces y Chromium; primera ejecución instala dependencias en el entorno remoto.

### Repetición de una prueba en el mismo servidor
Si un cliente QA nuevo no encuentra a Martín/Lucía en el lobby, el resultado no demuestra un fallo de sincronización: pueden estar atendiendo una guardia anterior. El comprobador registra la presencia y contactos visibles, sin expulsarlos ni borrar partidas. El auditor conserva las últimas 100 limitaciones por separado de las últimas 1500 observaciones, para no perder un error al acumular miles de comparaciones. Los informes anteriores no pueden recuperar eventos ya descartados. Antes de iniciar otra guardia de prueba, devolver los compañeros al lobby por controles normales o iniciar una nueva sesión privada cuando no se necesite conservar la guardia anterior. No confundir el resultado de una prueba ocupada con un error clínico.
