# Validación de la autoridad desplegada — 15/12/2026

La candidata operativa es `8315d2f5f72acaffd62520142b901c2308be583d`.
Incluye las correcciones observadas durante el piloto `f7c4a42`. Los propietarios
de clínica, contenido, navegación, presentación e interfaz conservan exactamente
las fuentes de la certificación anterior; cambian la publicación de eventos y
la admisión HTTP de sockets. No se atribuyen pruebas de un SHA a otro. Las limitaciones de FPS
permanecen en [el informe comparativo](runtime-reengineering-evidence.md).

## Registro de acceso previo al ensayo corregido (8315d2f)

| Destino | Resultado observado |
| --- | --- |
| Cloudflare | [URL existente](https://atria.javierdario4878.workers.dev), build `9e9d33a3-8e7f-496a-90c2-1dd26d29d00f` exitoso desde `8315d2f`; binding SQLite `ATRIA_GUARDS` instalado, 100 % de tráfico. |
| Vercel | [Alias de integración](https://night-shift-clinical-git-atria-50-r-62e8c4-javierdario4878-7324.vercel.app), despliegue `dpl_CLdpFZQhsF5hqm284c1CQsTpnnPy` READY desde el mismo SHA. Preview protegido. |
| Offline | HTML canónico de `8315d2f`, 16.410.397 bytes, SHA-256 `a7d12911bcd80b49d131d8e180eeabaa32127b82132585a521b3f3ec81570ea8`. Autoridad local y recursos incorporados. |

El puente usa un secreto aleatorio de 256 bits, sólo en ambos servidores. El
origen admitido es exactamente el alias de integración. El hostname único de
un despliegue Vercel no es un origen alternativo autorizado. No se desactivó
Deployment Protection ni se amplió CORS. La capacidad firmada correcta respondió
200; origen incorrecto, firma ausente y firma vencida respondieron 403.

## Ensayo con proveedores reales

`qa/v5/deployed-runtime-probe.mjs` usa el cliente de producción, Auth real,
Vercel, Cloudflare y Supabase con cuatro cuentas QA recién creadas y aisladas.
No cambia el motor, el tiempo nativo ni la red. No es una prueba de navegador
o dispositivo físico. La guardia fue recuperada después de interrupciones del
ejecutor; no se presenta como 24 minutos ininterrumpidos de interacción humana.

Las contraseñas, cookies y enlace temporal de acceso permanecen en un directorio
privado fuera del repositorio. Nunca subir ese directorio a Git ni a artefactos.
El registro `prepare` y la transición de autoridad se ejecutan una sola vez;
`guard` recupera la misma sala e identidades cuando existe un avance pendiente.

Etapas operativas: `prepare`, `legacy`, `transition`, `socket`, `guard`,
`replay`, `recovery`, `finish`. `verify-completed` permite recuperar el cierre
nativo de un ensayo fallido sin aprobar su transporte; `new-guard` reutiliza
las cuentas después de liberarlas para aceptar una corrección nueva. Las dos primeras comprueban una guardia CAS
creada con la bandera residente apagada. La transición verifica que esa guardia
conserva su autoridad después de activar la admisión residente; no la migra.
Después se crea una sala residente nueva. Apagar la bandera otra vez tampoco
transfiere esa sala a CAS.

Reproducción en Node 24.5 o posterior, usando las credenciales de una cuenta de
prueba autorizada y el acceso privado al preview:

```sh
ATRIA_LIVE_RUNTIME_PROBE=1 \
ATRIA_LIVE_DEPLOYMENT_SHA=f7c4a4299568a9ed9b8137a632cee731c4e1d4de \
ATRIA_LIVE_QA_DIRECTORY=/ruta/privada/fuera/del/repositorio \
ATRIA_WS_MODULE=/ruta/herramientas/node_modules/ws \
node qa/v5/deployed-runtime-probe.mjs socket
```

El SHA se verifica contra los proveedores antes de pasarlo a la sonda; no se
infiere de una rama ni de un build pendiente. `guard` exige que los cuatro
clientes reciban el fin como delta espontáneo, antes de hacer cualquier lectura
final. Un polling de recuperación no puede convertirlo en aprobado.

`ws@8.18.3` es una herramienta QA; no se agregó al cliente. El agente HTTPS de
Node utiliza la ruta de red ya configurada en el ejecutor. El primer intento
de `ws` usó DNS directo y produjo `EAI_AGAIN`; no fue un fallo del protocolo
ni una prueba con red lenta. El ensayo posterior abrió los cuatro sockets,
renovó tickets y recuperó la desconexión deliberada de un invitado.

El primer cierre nativo real se verificó también directamente en PostgreSQL:
cuatro recibos `clinical.closure`, uno por cuenta, 103 XP para cada médico.
Esto sí es crédito obtenido por el runtime desplegado; se distingue de la
sonda SQL sintética revertida anterior. Los resultados finales del ensayo,
reenvíos y traspaso de controlador se conservan junto a su evidencia, sin
credenciales.

El recorrido desplegado de `f7c4a42` alcanzó seis cierres, 18 estudios terminados,
siete administraciones con siete eventos únicos y 24 recibos de cierre: 620 XP
por cuenta, 2.480 XP en total. Reenviar seis órdenes de medicación y 18 de
estudios conservó tanto las proyecciones de paciente como el hash independiente
de efectos almacenados en PostgreSQL. [Evidencia previa a la corrección](../../qa/evidence/resident-live-f7c4a42.json).

Ese ensayo **no aprobó la publicación terminal**: los cuatro sockets abiertos
quedaron en 1.438,883 s mientras el checkpoint durable llegó a 1.440 s. La
última alarma podía detenerse dentro del intervalo pasivo sin enviar la fase de
decisión. `7403a17` incorpora fase terminal, duración y decisiones de turno a la
firma de eventos del propietario compartido; no cambia el reloj. Una prueba
falló antes y pasó después, y otra recorrió la guardia nativa completa y exigió
publicación en su última alarma, sin polling del cliente.

El traspaso real de controlador bloqueó al dispositivo anterior, pero el
endpoint de tickets devolvió 503 en lugar de 403. `8315d2f` encamina la admisión
del socket por el mismo propietario HTTP de autorización clínica. El workerd
real, con Auth/PostgREST de prueba, confirmó el cambio de controlador y el
403 del dispositivo anterior. Estas correcciones requieren su aceptación en
el despliegue; no convierten el ensayo fallido anterior en un aprobado.

## Plan gratuito de la cuenta

El dashboard autenticado confirmó **Workers Free** y estos límites el día de la
prueba: 100.000 peticiones Worker/día y 10 ms CPU por petición Worker; Durable
Objects, 100.000 peticiones/día, 13.000 GB-s/día, cinco millones de filas SQL
leídas/día, 100.000 escritas/día y 5 GB almacenados. Builds: 3.000 minutos/mes,
una compilación concurrente. No se cambió el plan ni se contrató otro servicio.

Los límites Worker y DO son distintos. Mensajes, alarmas y filas facturadas no
se deducen del número de operaciones lógicas del benchmark. La reducción del
90,40 % corresponde al payload combinado HTTP+WS del ensayo reproducible,
no a una medición de la factura o del tráfico físico del proveedor.

## Aceptación real corregida

La autorización explícita posterior permitió una ventana de admisión de
58 segundos, de 22:35:32 a 22:36:30 UTC del 15/12/2026. Se reutilizaron las cuatro
cuentas QA autorizadas. No hay allowlist de admisión residente en la
configuración existente: se creó una única sala QA y se restauró la bandera a
`0` antes de continuar. La sala conservó su autoridad; las guardias nuevas no
quedaron habilitadas permanentemente para el runtime residente.

[Resultados verificables](../../qa/evidence/resident-live-d06e81e.json): la sala
`4d7ad899-5f77-4511-b4dc-4793d7e0f947` llegó a 1.440 segundos nativos. Los cuatro
clientes recibieron el fin como delta espontáneo, sin lectura HTTP final que
pudiera ocultar un aviso perdido. Se observaron seis cierres, 18 estudios,
ocho administraciones con ocho eventos únicos y 24 recibos de cierre.

La guardia empezó sobre `d06e81e`; el despliegue de control de Cloudflare fue
`20d461d`. Los cambios entre esos commits y `421cad9` son exclusivamente QA.
Todos los propietarios de producción y configuración conservan exactamente
los blobs de `8315d2f`, cuya regresión aprobó 3.440/3.440. La puerta de
continuidad comprueba ahora todo `src`, incluidos los módulos puros reutilizados,
y los propietarios de API, Worker, SQL, build y configuración. No se repite la
regresión de código que no cambió ni se atribuye el ensayo a un SHA distinto.

El primer intento se detuvo al primer cierre inesperado del socket; la sonda
no permitía completar la reconexión que debía validar. Se conservó ese intento
y se recuperó la misma sala. El observador QA admite únicamente recuperación
acotada a 20 segundos y registra eventos de cierre. El posterior despliegue
cerró las cuatro conexiones y la producción las recuperó automáticamente. La
cota desde el evento de cierre hasta observar streaming fue 9.814–10.067 ms;
los 4.012–4.263 ms corresponden sólo al tramo posterior a detectar el corte.
No se modificó el transporte del producto para aprobar esta prueba.

Reenviar seis órdenes reales de medicación y 18 de estudios conservó los hashes
independientes de paciente y de efectos de PostgreSQL, las ocho administraciones,
los 18 estudios y el XP. El ledger acreditó 2.488 XP nuevos: 622 por cuenta.
Cada cuenta pasó de 620 a 1.242 XP y de seis a doce casos; no se confundió el
saldo acumulado con el resultado de esta sala. No hubo claves de recibo duplicadas.

El cambio de controlador autenticó la misma cuenta desde otro dispositivo:
el anterior recibió 403; el nuevo obtuvo por WebSocket el estado final
recuperado. Reutilizar el ticket consumido devolvió 403. Finalmente los cuatro
médicos abandonaron mediante la operación nativa, las guardias activas quedaron
en cero, se retiraron las membresías QA y se cerraron las cinco sesiones,
incluida la del dispositivo anterior. Los resultados clínicos y el XP se conservaron.

## Consumo y límites de la evidencia

El dashboard se filtró por el ID real del objeto de esta sala, no por todo el
namespace. Incluyendo intentos, reenvíos, denegaciones y limpieza, mostró
aproximadamente 23.000 filas leídas, 9.000 escritas y 38,84 GB-s. Los valores
redondeados y la posible demora de ingestión se conservan como tales. Memoria
p99: 89,91 MB del isolate completo que aloja el objeto, no memoria exclusiva de
la sala. CPU por invocación p50/p90/p99: 18,96/53,4/107 ms; estos límites de DO
no se confunden con los 10 ms del Worker de entrada. No hubo errores registrados
de límite de CPU/memoria, internos ni excepciones de Worker en ese desglose.

El bucket agregado de solicitudes mostró 14 errores y el desglose de estados
cinco desconexiones; los buckets difieren. Se conservaron ambos números y no
se atribuyó cada error sin trazas suficientes. El ensayo incluye cortes y
pruebas negativas deliberadas. La recepción de comandos medida en la sesión
recuperada (79 ACK) fue p50/p95/p99 de 349/705/852 ms. No mide entrada local ni
un dispositivo físico.

El primer intento no conservó sus bytes WS. Se conservan sus métricas HTTP y
los bytes WS de la sesión recuperada, sin afirmar un porcentaje completo de
reducción de tráfico real. El 90,40 % del banco de pruebas sigue siendo la
comparación equivalente ya aprobada, no una factura ni una medición física.

La candidata no se declara estable. [WebKit fue investigado](webkit-runtime-evidence.md)
sin cambios visuales: se acotó un costo importante de filtros y composición en
el puerto Linux, pero sigue fuera de presupuesto. La certificación física
continúa pendiente. Las fuentes de producción, los mecanismos y las diez V2
certificadas permanecen intactos.
