# Guardia residente: implementación y puerta de publicación

Rama canónica: `atria-5.0-r10u-online-integration`. No activar como estable por compilar. No modificar `main`.

## Propietarios

| Módulo | Responsabilidad |
| --- | --- |
| `server/guard-transaction.js` | Único intérprete de un lote contra el runtime clínico existente. Compartido por CAS y residente. |
| `server/resident-guard-authority.js` | Una instancia clínica por guardia; cola ordenada y acotada, recuperación, barrera durable antes de ACK. |
| `cloudflare/room-store.js` | SQLite: checkpoint compacto, diario diferencial, recibos y marca de outbox en una transacción. Tickets y nonces acotados. |
| `cloudflare/room-projection.js` | Consumidor de outbox: exportación CAS e imputación mediante el RPC de XP existente. Reintentos durables. |
| `cloudflare/guard-room.js` | Adaptador de sala, autenticación de sesión/controlador, WebSocket Hibernation API y alarmas. |
| `server/guard-publication.js` | Frecuencia de publicación independiente del paso clínico. Eventos inmediatos y trayectorias por cambios. |
| `core/guard-protocol.js` | Protocolo JSON v1, estados iniciales, revisiones por conexión y diferencias. Tuplas `[ruta,valor]`, borrado `[ruta]`. |
| `social/room-socket-transport.js` | Correlación, renovación de autenticación, reconexión y control de sobrecarga; sin nuevos temporizadores. |
| `engine/trajectory.js` | Presentación del recorrido validado, incluidas enfermeras; nunca concede proximidad ni ejecuta tratamientos. |
| `core/immutable-read-model.js` | Compartición de ramas inmutables; selectores de monitor y progreso sin proyección clínica completa. |

No se cambian catálogo, fórmulas, diez V2, paso de 1/60 s, reloj nativo ni reglas de puntuación. La simulación sigue siendo del runtime original. Las alarmas agrupan pasos, el render continúa en RAF y las vistas pasivas se publican cada tres segundos; eventos clínicos y nuevas intenciones se transmiten inmediatamente. No se espera un round trip para mover al médico local.

## Transición y seguridad

`ATRIA_GUARDS` identifica cada DO como `guard:<roomId>`. Un registro PostgreSQL existente conserva la vía CAS hasta terminar: no se migra una guardia activa automáticamente. Los registros nuevos residentes reservan primero un marcador durable `authority.kind=room-do`; la autoridad CAS rechaza ese marcador. La reserva no se hace sobre una guardia existente ni sobre una lease activa. SQLite es el escritor de efectos y recibos; PostgreSQL es una proyección para las cuentas, nunca el ciclo de juego.

La activación de nuevas guardias reside en `ATRIA_RESIDENT_GUARDS_ENABLED`, desactivada por defecto. Desactivarla detiene nuevas admisiones residentes, pero las ya creadas mantienen su dueño y continúan recuperándose. Un rollback debe conservar el enrutador y el rechazo del marcador; no restaurar una versión anterior a esa barrera mientras existan salas residentes.

Las conexiones usan tickets de un solo uso, vencimiento de 30 s y origen exacto. La sesión se renueva con autenticación HTTP y sin reiniciar la vista. Actor, paciente, controlador, generación, idempotencia y proximidad se validan en sus propietarios. Un traspaso de dispositivo primero cerca al controlador en el DO, luego cambia la cuenta y finalmente habilita la nueva generación. Un fallo intermedio mantiene la barrera, no dos controladores. Los estados de transporte permanecen fuera del chat clínico.

Vercel requiere `ATRIA_CLOUDFLARE_AUTHORITY_URL`, `ATRIA_GUARD_BRIDGE_SECRET` y `ATRIA_GUARD_BRIDGE_ORIGIN`. Cloudflare requiere el mismo secreto y `ATRIA_GUARD_BRIDGE_ORIGINS` con orígenes exactos. Usar un secreto aleatorio de al menos 32 caracteres, exclusivamente servidor. La firma HMAC liga cuerpo, destino, origen, tiempo y nonce; los reenvíos se rechazan. No abrir CORS, registro ni protección de preview. Nunca incrustar claves en HTML.

## Reproducción y evidencia

`qa/v5/r10u-full-guard-benchmark.mjs` conserva el mismo guion, pacientes y reloj para cliente HTTP, autoridad residente HTTP y arquitectura integral. `ATRIA_BENCHMARK_RESIDENT=1` selecciona la segunda autoridad y `ATRIA_BENCHMARK_STREAMING=1` prueba sockets reales y el diario SQLite. `ATRIA_PLAYERS=1..4`, `ATRIA_BENCHMARK_SECONDS=1440`; la matriz es tiempo clínico acelerado, no 24 minutos físicos. Contar juntos los bytes HTTP y WebSocket, no atribuir la reducción de HTTP a todo el tráfico. Las estimaciones antiguas de invocaciones del informe HTTP no incluyen mensajes WS ni alarmas: no son facturación de Cloudflare.

`qa/v5/room-workerd-smoke.mjs` ejecuta el Worker y la clase publicados en workerd real, con SQLite, hibernación forzada y reenvío de una orden, contra Auth/PostgREST sintéticos. `qa/v5/runtime-browser-benchmark.mjs` utiliza controles visibles, registra percentiles de cuadro/entrada, tareas largas y CPU/memoria cuando el navegador los expone. No reduce artificialmente la red. Escritorio/Pixel son emulados; no acreditan Android o iPhone físicos.

El workflow `atria-resident-runtime.yml` conserva informes por SHA, navegador y número de jugadores. La CI integral existente sigue siendo obligatoria. Antes de activar: cerrar sus fallos, aceptar Chromium/WebKit con anfitrión/invitado, confirmar recuperación/controlador/XP con el Supabase real y medir cuotas de la cuenta de Cloudflare. No equiparar los fixtures sin crédito de XP con el ledger real, ni los tests acelerados con una guardia física de 24 minutos.

Los tres destinos se empaquetan desde la misma fuente. `scripts/build-offline.mjs` crea la autoridad local autónoma. El build de Cloudflare incluye la clase SQLite mediante la migración `v2-guard-rooms`; Vercel puede compartir exactamente esa autoridad mediante el puente firmado. Promoción Cloudflare exclusivamente fast-forward desde un SHA con puertas aprobadas; preview Vercel privado del mismo SHA. No promover un candidato que todavía tenga pendientes sin declararlos.

## Contrato durable de proyección y controlador

La migración `20261215051448_resident_guard_projection.sql` añade reserva, lectura, proyección y admisión explícitas. La capacidad de 256 bits pertenece al SQLite de la sala; nunca al navegador ni al checkpoint compartido. PostgreSQL guarda su hash. La proyección se puede reintentar sin una sesión de navegador, pero requiere esa capacidad; así el cierre de sesión no pierde un resultado ya confirmado. El RPC CAS anterior, incluidas versiones ya desplegadas y memo, rechaza un registro residente.

Un trigger exige un permiso de un solo uso emitido después del cercado local del DO antes de cambiar el controlador de una cuenta residente. El commit SQLite vuelve a comprobar la generación después del trabajo asíncrono nativo. Las nuevas órdenes clínicas comprueban revocación de sesión; el movimiento, pings y reloj siguen fuera de PostgreSQL.

Estado operativo, 15/12/2026: tras la continuación autorizada se aplicó exactamente esta migración a `atria-clinical`. La lectura del backend confirmó tabla de propietarios con RLS, trigger de cercado y cinco RPC invoker accesibles sólo a `service_role`. Las sondas reales, dentro de una transacción revertida, comprobaron CAS legado, rechazo de cambio a marcador residente, revisión obsoleta y capacidad incorrecta. No existían guardias residentes al aplicar. Posteriormente se desplegaron el Worker y el puente Vercel desde `f7c4a42`: cuatro cuentas QA autenticadas abrieron WebSocket y obtuvieron XP nativo confirmado por Supabase. Ver [aceptación operativa](resident-live-deployment.md). La prueba `resident-room-sql.test.mjs` conserva por separado las verificaciones de reserva, proyección y controlador en PostgreSQL WASM; no se presenta como una partida real.

La sonda [resident-room-deployed-probe.sql](../../qa/v5/persistence/resident-room-deployed-probe.sql) pasó también en el PostgreSQL desplegado: reserva, invitado, controlador, permit consumido, proyección repetida y posterior al cierre de sesión, y recibo contable sintético acreditado una sola vez. El SQL completo se revirtió. La lectura posterior confirmó cero cuentas y guardias de la sonda. Esto comprueba el contrato SQL instalado; no acredita una partida real, inicio de sesión Auth ni XP de una trayectoria nativa. [Resultado](../../qa/evidence/resident-supabase-contract-20261215.json).
