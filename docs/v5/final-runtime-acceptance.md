# Aceptación final del mantenimiento residente — 16/12/2026

Base aceptada: `bfeb0bc33cdeda064fb893b32236382b59b1a3b7`.
Fuentes de producción corregidas: `0d71713915f38edcc5e3cf1783a9c78d81c3351e`.
Las revisiones posteriores de documentación y QA deben comprobar igualdad de
los propietarios de producción antes de reutilizar estos resultados. No se
declara una versión estable ni una certificación de teléfonos físicos.

## Cambios comprobados y propietarios

| Propietario | Defecto o coste reproducido | Corrección |
| --- | --- | --- |
| `cloudflare/room-store.js` | La lectura caliente traía todo el JSON base desde SQLite antes de comprobar la revisión en memoria. | Leer primero la revisión; recuperar el JSON y su journal sólo al restaurar o cambiar la revisión. |
| `cloudflare/room-store.js` | Una proyección remota terminada con avances nativos más recientes podía dejar vencido el outbox y provocar exportaciones consecutivas. | Mantener el avance durable pendiente y renovar su plazo de exportación cuando no hay efectos contables nuevos. Los efectos nuevos conservan prioridad inmediata. |
| `cloudflare/room-store.js` | Un UPSERT de metadatos idénticos volvía a escribir la fila. | Condicionar la actualización a bytes JSON diferentes. |
| `cloudflare/room-projection.js` | El consumidor sólo pasaba la época exportada al almacenamiento. | Pasar también la captura exacta que acaba de proyectarse. |
| `src/v5/ui/presentation-properties.js` y los cuatro presentadores que lo usan | Posición y visibilidad repetían propiedades idénticas sobre controles filtrados en cada fotograma. | Comparar con el elemento real antes de escribir. Sin caché de geometría, reloj, transporte o reglas clínicas en el helper. |

Se conservan el formato SQLite, el journal, su revisión de cabecera, los
checkpoints, el paso nativo, los recibos atómicos y las comprobaciones de sesión.
No hay migración. No se cambió CSS, filtros, resolución, animaciones, teclado,
chat, mecánicas, contenidos, navegación ni motor clínico.

La alternativa de aplicar `will-change` a los controles mantuvo los píxeles,
pero no mejoró sostenidamente frente al original restaurado. Fue descartada;
no se añadieron capas o hints sin beneficio demostrado.

## Evidencia nueva, distinta de la certificación clínica previa

[Aceptación acotada 49721235402](https://github.com/javierdario48-star/ATRIA/actions/runs/49721235402)
en `0d71713`: 23 comprobaciones de los propietarios modificados, recuperación
SQLite y una orden con reenvío único en workerd real. Auth/PostgREST de ese
workerd son sintéticos: no acredita un nuevo ensayo de cuotas reales.

La comparación de presentadores usa el DOM y CSS originales, los cuatro
propietarios antiguos servidos desde Git y sus versiones corregidas. Hay seis
perfiles (WebKit y Chromium; escritorio, retrato y paisaje), dos vistas por
perfil y **cero píxeles diferentes en las doce comparaciones**. Los filtros y
animaciones de producción siguen intactos; las capturas comparan el mismo
instante de animación. Son fixtures de presentación aislada, no partidas ni
teléfonos físicos.

| Presentación aislada | Antes: cuadro p95 | Después: cuadro p95 | Mutaciones antes/después |
| --- | ---: | ---: | ---: |
| WebKit escritorio | 72 ms | 45 ms | 274 / 0 |
| WebKit retrato emulado | 202 ms | 130 ms | 140 / 0 |
| WebKit paisaje emulado | 107 ms | 93 ms | 168 / 0 |
| Chromium escritorio | 16,7 ms | 16,8 ms | 960 / 0 |
| Chromium retrato emulado | 16,7 ms | 16,8 ms | 964 / 0 |
| Chromium paisaje emulado | 16,7 ms | 16,8 ms | 964 / 0 |

WebKit continúa fuera del objetivo móvil. La reducción de mutaciones no
certifica por sí sola 30–60 FPS en una guardia. El ensayo nativo acotado de
WebKit dio estos resultados:

| Guardia nativa corta, WebKit Linux | FPS | Cuadro p95 |
| --- | ---: | ---: |
| Escritorio, propiedades antiguas | 13,04 | 83 ms |
| Escritorio, propiedades corregidas | 19,30 | 58 ms |
| Escritorio, propiedades antiguas restauradas | 13,31 | 80 ms |
| Móvil emulado, propiedades antiguas | 5,82 | 188 ms |
| Móvil emulado, propiedades corregidas | 10,44 | 105 ms |
| Móvil emulado, repetición corregida en otro runner | 5,48 | 317 ms |

Las cinco primeras muestras proceden de la misma ejecución `49895183844`.
La sexta cuenta sintética encontró el límite original de cinco altas por hora
del servidor de prueba; no se cambió esa protección. `49896760692` conservó
las cinco muestras completas, verificó igualdad de producción y ejecutó sólo
la repetición pendiente con un gateway sintético nuevo. Ese cambio de runner
limita la comparación de la sexta muestra. **La mejora móvil no quedó
reproducida entre ejecuciones y el presupuesto de cuadros no está aprobado.**
Los resultados y sus SHA de captura se conservan en
`qa/evidence/webkit-incremental-91829a3.json`. El verde de esa sonda acredita
que terminó la captura funcional; no significa que WebKit cumpla 30 FPS.

El banco de almacenamiento recorre 1.441 commits sintéticos y doce
restauraciones de SQLite, sin ejecutar ni acelerar el motor clínico. Reproduce
el orden concurrente commit/exportación; no añade lentitud de red.

| Banco SQLite aislado | Base | Corregido |
| --- | ---: | ---: |
| Intentos de exportación bajo ese solapamiento | 1.441 | 49 |
| Filas SQLite modificadas | 11.545 | 5.857 |
| Bytes de JSON base devueltos a JavaScript | 2.272.141.817 | 1.575.761 |
| Filas de metadatos modificadas | 5.764 | 28 |
| CPU del banco | 2.252,746 ms | 322,820 ms |

Son filas modificadas del intérprete local, no las filas con índices que
factura Cloudflare. El guardado atómico de cada avance no se eliminó para
reducir el contador. La medición anterior real de aproximadamente 9.000 filas
escritas incluía guardia, recuperación, reenvíos, denegaciones y salida; no se
reemplaza por el resultado sintético ni se reclama ahorro real nuevo sin medirlo.

## Investigación de latencia y errores del proveedor

Los 79 ACK clínicos del ensayo real anterior tenían p50/p95/p99 de
349,4/705,4/852,1 ms. Miden desde `replica.post()` hasta el recibo; incluyen
espera en su cola, autorización remota, ejecución/commit y retorno. No son
latencia de entrada local ni de un teléfono físico.

Se consultaron los logs conservados de Supabase para 15/12/2026,
22:35–23:10 UTC. Esta ventana del proyecto también incluye observaciones,
recuperación y cierre: sus solicitudes no se corresponden una a una con los
79 ACK. Todos los RPC residentes observados respondieron HTTP 200.

| RPC | Solicitudes | Origen p50/p95/p99 | Upstream p50/p95/p99 |
| --- | ---: | --- | --- |
| `atria_v5_can_control_guard` | 168 | 122 / 587 / 4.304 ms | 4 / 401 / 3.518 ms |
| `atria_guard_resident_read` | 71 | 282 / 493 / 4.726 ms | 37 / 196 / 3.884 ms |
| `atria_guard_resident_project` | 71 | 475 / 2.096 / 3.180 ms | 96 / 724 / 2.441 ms |
| `atria_v5_award_verified` | 29 | 144 / 979 / 1.025 ms | 33 / 908 / 988 ms |

La demora dentro del proveedor en autorización es una contribución observada en una
dependencia del camino crítico. No se suman ni restan percentiles agregados
para adjudicarle una proporción exacta de los 705 ms. La autorización consulta
actor, guardia, controlador y sesión activa; el plan leído usa el índice único
existente por actor. No se demostró un índice ausente. No se cachean permisos
ni se relaja la revocación. El outbox corregido elimina trabajo remoto
redundante reproducible; su impacto real sobre el nuevo p95 está pendiente.

El dashboard del objeto de la guardia QA cerrada conserva **14 errores
agregados**. El gráfico por estado muestra cinco `Client disconnected` y cero
límites de CPU/memoria, internos o excepciones del Worker. **Nueve siguen sin
atribución histórica**. Los logs y traces del Worker estaban desactivados;
no es posible inventar los eventos faltantes ni equiparar los 14 a fallos
clínicos. Los RPC de Supabase de la ventana no registraron respuestas no 2xx.

La inspección SQL de sólo lectura del objeto cerrado encontró revisión 1.555,
base de 764.078 caracteres, 18 deltas (9.322 caracteres) y cero exportaciones
pendientes. Se conserva como comprobación de estado, no como medición nueva
de consumo del candidato.

## Prueba privada en Android y iPhone

No se crean cuentas ni se reinician contraseñas, XP o guardias. El roster y
el saldo previo quedan fuera de Git. Las cuentas habituales que tengan una
guardia anterior deben salir por el flujo normal del juego antes de crear
la nueva sala; no se migra ni se ejecuta una segunda autoridad sobre ella.

1. Abrir [Cloudflare](https://atria.javierdario4878.workers.dev) en Chrome de
   Android o Safari de iPhone y entrar con la cuenta habitual y la invitación
   existente. Evitar el visor interno de mensajería.
2. Con los participantes listos y sin otra guardia activa, abrir una ventana
   temporal de admisión, crear una sala nueva e invitar a los otros médicos.
   El operador comprueba `room-websocket` y la autoridad `room-do` de esa sala.
3. Restablecer `ATRIA_RESIDENT_GUARDS_ENABLED=0` inmediatamente después de
   admitir la sala, también ante un fallo. La guardia residente creada conserva
   su autoridad hasta salir; apagar la admisión no corta esa partida.
4. Jugar en ambos teléfonos: caminar, escribir, atender y cerrar pacientes;
   alternar recepción/anfitrión entre Android e iPhone en la siguiente sala.
   Anotar modelo, sistema y navegador. No confundir estos resultados físicos
   con los perfiles emulados de CI.

No existe actualmente una allowlist por cuenta. La bandera general permanece
en **0** hasta que el grupo esté listo; no se deja abierta esperando jugadores.
El HTML autónomo es la referencia local visual y funcional; los amigos
comparten la autoridad online desde Cloudflare o el alias Vercel autorizado.
Vercel conserva la protección de preview; no se publica su enlace temporal
privado ni se amplían los orígenes admitidos.

Registrar durante esa ventana el nuevo ACK clínico, cuadro/entrada en cada
teléfono y el delta del objeto en filas facturadas/errores. Si no hay captura
de instrumentación física, registrar la jugabilidad observada y mantener esos
percentiles pendientes. No presentar observaciones subjetivas como mediciones.

## Reproducción acotada

```sh
node --test cloudflare/room-store.test.js cloudflare/room-store-efficiency.test.js
node qa/v5/room-store-cost.mjs
# Playwright 1.58.2 + pngjs 7.0.0: ver atria-final-acceptance.yml.
# Workerd real: herramientas QA fijadas en ese mismo workflow.
```

Las puertas generales reutilizan las matrices clínicas ya aceptadas sólo si
el diff de producción desde `bfeb0bc` contiene exclusivamente estos
propietarios de presentación/journal. Cualquier otro cambio vuelve a exigir
las puertas completas. El workflow manual conserva la matriz completa.
