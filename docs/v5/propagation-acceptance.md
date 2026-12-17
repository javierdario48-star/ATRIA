# Propagación de la beta privada

Base clínica y de presentación: `5cb046300a5e9b212e636ae39b1f75c955aee01d`.
La admisión residente general de la beta privada fue autorizada por el usuario.
Sigue protegida por invitación y cuenta. No requiere identificar cuatro cuentas
ni concertar horarios. Las guardias antiguas conservan su autoridad hasta terminar.

## Defectos reproducidos

1. El roster espera contactos/invitaciones. Su misma solicitud bloquea nuevos
   roster aunque la presencia haya llegado. Los slots de contactos conservan
   su frecuencia pero no ocupan la exclusión de lecturas de presencia; la
   primera presencia devuelve el directorio. Respuestas viejas no sustituyen
   un directorio más reciente. No se aumenta la frecuencia de polling.
2. El destino comparte el `inflight` clínico. Se transmite como intención
   independiente dentro del mismo WebSocket; sólo se retiene el destino más
   reciente. El mundo emite el destino/parada en la entrada, sin esperar al
   RAF de presentación; la suscripción se retira al salir o destruir el cliente.
   La autoridad nativa valida y persiste su recibo localmente.
3. `navigation.target()` tiene una ruta válida antes de que `moving` cambie.
   Publicar ese `false` retrasa el inicio hasta el siguiente quantum nativo;
   recorridos cortos pueden terminar antes y verse como saltos. El propietario
   de trayectorias presenta la ruta validada inmediatamente, sin adelantar
   simulación, posición clínica, enfermería ni reloj.
4. Una voz se evaluaba antes de aplicar la posición del mismo paquete. La
   autoridad ahora registra su audiencia con la misma regla acústica original
   (96 unidades, paredes/puertas), usando la ruta validada en ese instante.
   El muestreador de presentación existente no concede acceso clínico. La voz
   no requiere una proyección ni checkpoint clínico. La UI aplica posición
   antes de presentar una voz y no recalcula su audiencia con poses tardías.
5. Una caída breve podía enviar la voz al log HTTP; al volver el WebSocket,
   sus lectores dejaban de consultar ese log. La elección residente ahora es
   persistente durante reconexión. Un outbox acotado conserva ID/texto y orden;
   no crea una segunda ruta HTTP/RTC. Los comandos clínicos siguen separados.

## Invariantes

Se mantienen verificación remota de revocación para cada voz/acción clínica,
fence local del controlador, tickets de un solo uso, renovación y orígenes.
SQLite conserva idempotencia de voz y efectos/recibos clínicos atómicos.
La audiencia pertenece al mensaje; reintentar tras moverse no la cambia.
La cola de movimiento es reemplazable, las clínicas nunca se descartan.
La capacidad `motion` se negocia en el ticket para tolerar el orden de despliegue
entre destinos; sigue siendo un protocolo JSON y un solo WebSocket por cliente.

`ATRIA_RESIDENT_GUARDS_ENABLED` es configuración operativa conservada por
`keep_vars`. Se retira el valor fuente `0` que hubiera revertido inadvertidamente
la activación autorizada al desplegar. Ausente sigue significando deshabilitada.
Reversión: ponerla en `0` para nuevas admisiones, sin cambiar guardias existentes.

## Evidencia y reproducción

La basal usa el código de producción intacto en `5cb0463` y el arnés de
`5c423b8`, workflow `49952633832`: ambos clientes recibieron estado por sockets
reales. Se registraron 12/12 inicios animados no observados a 8 s con dos
jugadores; 69/72 con cuatro. No son latencias de ACK. Las voces próximas
no se perdieron en esa muestra normal; los defectos de reconexión y posición
se reproducen por separado en pruebas causales deterministas.

`qa/v5/propagation-browser.mjs` mide cada sentido de 2/4 participantes con
escritorio y móvil emulado, incluyendo presencia, submit a representación
remota y primer cuadro de marcha, estado real del socket y ausencia de sync
HTTP al jugar por socket. No usa red lenta ni certifica teléfonos físicos.
La frontera Auth/PostgREST del arnés es aislada: no atribuir sus milisegundos
a Internet/Cloudflare/Supabase reales. Se conserva autorización remota, cuyo
costo real puede seguir afectando la latencia de voz.

`node qa/v5/propagation-tests.mjs` verifica propietarios afectados. El smoke
de `room-workerd-smoke.mjs` usa el Worker y SQLite reales y comprueba movimiento,
voz, hibernación, reenvío y control de sesión. La aceptación dirigida reemplaza
la repetición de guardias clínicas completas sólo mientras el diff de producción
esté en la lista cerrada de `final-acceptance-scope.mjs`; otro cambio vuelve a
las puertas completas. No se cambia motor, contenido, estilos ni mecánicas.

Aceptación de ejecución: `a3f68f4add6e6acf903890be75750b1283bae283`, run
`49960648499`, cinco trabajos aprobados (workerd y las cuatro combinaciones).
Propietarios: `49960648653`, 139/139, sin fallos ni omisiones. La consolidación
posterior sólo incorpora evidencia y compara bytes de producción idénticos;
el HTML se vuelve a empaquetar con su SHA final.

| Clientes | Mensajes p50 / p95 / p99, ms | Movimiento p50 / p95 / p99, ms | Pérdidas |
| --- | --- | --- | --- |
| 2 Chromium | 13,1 / 36,8 / 36,8 | 20,4 / 72,1 / 72,1 | 0 |
| 4 Chromium | 37,6 / 82,4 / 100,5 | 23,5 / 40,8 / 47,0 | 0 |
| 2 WebKit | 95 / 213 / 213 | 58 / 259 / 259 | 0 |
| 4 WebKit | 203 / 549 / 646 | 150 / 385 / 480 | 0 |

Cada matriz comprende todos los sentidos, seis repeticiones: 168 entregas de
voz y 168 representaciones de movimiento en total. Cada cliente confirmó
`room-websocket` abierto, cero constructores RTC desde la admisión y cero sync
clínicos HTTP al jugar. El primer desplazamiento basal p95, observado con el
mismo criterio, fue 1.046,1 ms en Chromium de cuatro y 1.543 ms en WebKit de
cuatro. No confundir esa medición con el antiguo observador sólo de marcha.

La aparición bidireccional en lobby Chromium tardó 186–407 ms en cuatro; en
WebKit de cuatro llegó hasta 5.763 ms. Diez recorridos cortos de WebKit ya habían
terminado al representarse su primer cuadro; no se oculta este límite visual ni
se certifican dispositivos físicos. No se atribuyen estas demoras a Internet:
Auth/PostgREST son fixtures aislados y no hay red lenta inducida. La prueba causal
de contactos bloqueados verifica por separado que ya no retienen el roster.
Ver `qa/evidence/propagation-a3f68f4.json` para mediciones, artefactos y límites.

La primera revisión `139de60`, run `49955021233`, pasó Chromium de 2/4 y
WebKit de 2. WebKit de 4 entregó todas las voces, pero el observador basado
exclusivamente en `moving=true` no vio 11/72 inicios. Se conserva ese fallo.
Un recorrido puede finalizar entre cuadros: la observación posterior registra
también el primer desplazamiento y declara si ya había terminado, manteniendo
el primer cuadro de marcha como dato separado. No se elimina el límite visual.
La revisión de entrada detectó además que el envío seguía esperando el RAF;
su publicación ahora usa el evento de intención, sin cambiar navegación.
Las voces ya aprobadas no se repiten en las nuevas muestras basales de movimiento.

En `37b8480`, WebKit de cuatro detectó un error de RTC pese a recibir el estado
residente. Una lectura de sala iniciada antes de la admisión podía recrear el
enlace anterior; además, `durable.hello` seguía intentando ese enlace antes del
siguiente mantenimiento. La elección residente ahora cerca tanto las lecturas
en vuelo como todos los envíos del enlace anterior inmediatamente.
La negociación RTC sólo se permite después de confirmar una autoridad antigua;
la admisión por HTTP puede descubrir miembros sin construir enlaces provisionales.
El observador cuenta los constructores RTC y exige cero para cada residente.

La clasificación genérica de errores del socket marcaba un fallo 503 del
proveedor como `invalid`, que podía descartar una voz válida. El protocolo
distingue entrada inválida de indisponibilidad, y el outbox conserva la misma
identidad con reintento acotado al RAF existente, sin martillar el servidor.
El workerd prueba el fallo de autorización 503 y el reenvío de esa misma voz.

`20f8d8e` eliminó toda construcción RTC provisional. La muestra Chromium de
cuatro perdió seis voces del último médico hacia el primer invitado: éste
conservaba el roster de la invitación, anterior a las aceptaciones siguientes.
La UI descartaba a un miembro autorizado al aplicar su control de pertenencia.
El propietario social ahora reconcilia ese roster con los miembros del estado
nativo autenticado antes de presentar posiciones o voces; no retira el control
de pertenencia ni restaura consultas HTTP. Estados idénticos no escriben ni
notifican de nuevo. El fallo original queda conservado en la evidencia de CI.
