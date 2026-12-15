# Validación de la autoridad desplegada — 15/12/2026

La candidata operativa es `8315d2f5f72acaffd62520142b901c2308be583d`.
Incluye las correcciones observadas durante el piloto `f7c4a42`. Los propietarios
de clínica, contenido, navegación, presentación e interfaz conservan exactamente
las fuentes de la certificación anterior; cambian la publicación de eventos y
la admisión HTTP de sockets. No se atribuyen pruebas de un SHA a otro. Las limitaciones de FPS
permanecen en [el informe comparativo](runtime-reengineering-evidence.md).

## Accesos y configuración comprobada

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

## Estado de aceptación

El runtime residente y el puente están instalados. La admisión de nuevas salas
se mantiene deshabilitada. La revisión automática rechazó cambiar
`ATRIA_RESIDENT_GUARDS_ENABLED` a `1` por habilitar admisión general en producción
durante una validación anunciada con esa admisión apagada. Se solicitó
autorización explícita para activarla temporalmente y volver a desactivarla al
terminar; la guardia real corregida está pendiente de esa decisión. No se
reintentó por otra ruta ni se cambió el valor. Las salas ya
creadas conservan su propietario. No hay un segundo motor ni una migración
automática de guardias activas.

La candidata no se declara estable: siguen pendientes el presupuesto de
WebKit, cuatro contextos Chromium en un mismo runner y la prueba física. La
evidencia de presentación muestra un costo de composición relevante sin
autorizar cambiar el aspecto offline. No se retiró el desenfoque ni se alteró
el juego para mejorar artificialmente el resultado.

La [regresión de 8315d2f](https://github.com/javierdario48-star/ATRIA/actions/runs/49629902338)
pasó 3.440/3.440, sin fallos ni omisiones. Las siete guardias nativas y workerd
pasaron en [49629902168](https://github.com/javierdario48-star/ATRIA/actions/runs/49629902168).
Las diez trayectorias de `7403a17` pasaron en
[49628198632](https://github.com/javierdario48-star/ATRIA/actions/runs/49628198632);
la corrección HTTP posterior no modifica sus propietarios nativos. La
[medición integral actual](../../qa/evidence/resident-native-8315d2f.json) registra
9.524.855 bytes totales HTTP+WS frente a 99.180.161 basales registrados: 90,40 %
menos, una construcción y 18 estudios completos. No se repitió la línea basal.

Los recorridos Chromium actuales de 1–4 jugadores cumplieron sus presupuestos
de entrada y FPS; la muestra mínima con cuatro contextos fue 30,48 FPS. Las
fuentes visuales no cambiaron, por lo que esa variación respecto del runner
anterior no se presenta como una mejora de renderizado causada por estas dos
correcciones de servidor. WebKit sigue fuera del presupuesto. Los
[datos por recorrido](../../qa/evidence/runtime-browser-8315d2f.json) distinguen
colección completa, funcionalidad y rendimiento. La
[aceptación operativa](../../qa/evidence/resident-live-8315d2f.json) registra la
prueba real pendiente; un job de procedencia verde no la acredita.
