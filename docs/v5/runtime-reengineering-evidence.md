# Runtime residente: evidencia y límites de la candidata

## Comparación reproducible ya completada

Base: `826ffa2e6740cacbe53f2d414e5eba295e328081`. Candidata medida: `1e46aa23bf6f220089fa237115f74e6ebbc6442f`. [Actions y artefactos](https://github.com/javierdario48-star/ATRIA/actions/runs/49489858282), [resultados conservados](../../qa/evidence/runtime-comparison-1e46aa2.json), reproducción: `qa/v5/runtime-comparison.mjs`.

Las cuatro etapas usan el mismo guion y guardia nativa de 1.440 segundos virtuales, sin reducir la velocidad de red. Cada comparación corre secuencialmente en un runner. La etapa de cliente incluye las proyecciones compartidas optimizadas. La base sólo recibe instrumentación en un worktree aislado. No equivale a 24 minutos físicos, una captura de paquetes ni facturación de proveedores.

| Jugadores | Payload basal, bytes | Payload integral, bytes | Reducción HTTP + WS, ambas direcciones |
| --- | ---: | ---: | ---: |
| 1 | 24.908.598 | 2.295.147 | 90,79 % |
| 2 | 49.582.805 | 4.649.772 | 90,62 % |
| 3 | 73.314.597 | 7.046.263 | 90,39 % |
| 4 | 99.180.161 | 9.525.463 | 90,40 % |

| Cuatro jugadores | Base | Cliente y proyecciones | Residente con HTTP | Integral |
| --- | ---: | ---: | ---: | ---: |
| Construcciones nativas | 1.716 | 1.716 | 1 | 1 |
| CPU del proceso, ms | 70.194 | 56.443 | 42.266 | 43.441 |
| Pico RSS, KiB | 407.960 | 340.576 | 366.172 | 369.320 |
| Bytes serializados en persistencia | 496.029.527 | 496.029.527 | 713.202.914 | 14.259.658 |
| Confirmación clínica p50, ms | 70,76 | 67,73 | 39,85 | 35,83 |
| Confirmación clínica p95, ms | 374,76 | 352,24 | 195,06 | 367,42 |
| Confirmación clínica p99, ms | 523,58 | 523,15 | 278,78 | 396,86 |

La CPU incluye bots y servidor. Los percentiles clínicos miden envío a acuse en el fixture, no latencia de teclado. El diario escribe con más frecuencia que CAS; la reducción de bytes no significa reducción del número de escrituras. Los resultados clínicos son iguales en las cuatro etapas: seis pacientes cerrados, 18 estudios completados y 24 recibos de cierre con cuatro participantes. Los fixtures de transporte no acreditan XP real.

## Integridad y defecto de admisión corregido

La regresión de `06cabe8` pasó 3.435/3.435. Sus pruebas separadas de PostgreSQL WASM verificaron reserva única, rechazo de escritores antiguos, permisos del controlador, reintento de proyección y denegación a roles públicos. Workerd real verificó SQLite, hibernación forzada, ticket de un solo uso, origen y una orden repetida sin duplicación. Son pruebas de ese SHA, no certificación implícita de revisiones posteriores.

El navegador descubrió una carrera que el recorrido secuencial no ejercitaba: un invitado podía consultar una guardia antes de su creación y construir el objeto con su propia autorización de reserva. El anfitrión heredaba esa autorización y fallaba con 403. `resident()` ahora carece de identidad; el bootstrap ordenado recibe la reserva de su propia petición autenticada. La reproducción `room-workerd-cooperative.mjs` adelanta expresamente la consulta del invitado: falló antes de la corrección y pasó después. El propietario clínico y el intérprete no cambian.

El mismo recorrido también prueba el puente firmado sin cookies de Cloudflare. La invitación se lee dentro del propietario social usando la identidad del servidor autenticado, y la reserva/admisión SQL comprueba actor y sesión. La prueba falló antes de esa corrección y pasó después, sin abrir CORS ni aceptar identidad del cuerpo del navegador.

Los bots competitivos usan el mismo destino transitable de navegación que la interfaz y cancelan un reclamo que perdió vigencia. Para garantizar trabajo real de todos los participantes, siguen una estrategia sobre los índices públicos de recepción; la autoridad sigue decidiendo propiedad por proximidad. Las guardias locales completas de tres y cuatro bots terminaron con seis cierres y 12 estudios completos, con distribución de pedidos `[2,2,2]` y `[2,2,1,1]`. No se cambiaron ni se eliminaron las aserciones clínicas; las carreras de propiedad conservan sus pruebas concurrentes dedicadas.

La matriz de cuatro WebKit también alcanzó el límite preventivo del lobby antes del ingreso. Se conservan los límites y las vías independientes de movimiento/directorio. Las poses inmóviles usan heartbeat y los contactos propios viajan en la respuesta de directorio ya autenticada. El contrato de cuatro cuentas inactivas registró 820 solicitudes durante un minuto (825 incluyendo las pruebas posteriores de interacción), con límite global sin cambios de 1.000; también verificó movimiento inmediato al cambiar la pose e invitación recibida. Esto no acredita consumo de la cuenta Cloudflare ni garantiza un presupuesto para cuatro usuarios en movimiento continuo.

La matriz de [aceptación residente](https://github.com/javierdario48-star/ATRIA/actions/workflows/atria-resident-runtime.yml) conserva resultados y capturas por SHA, cantidad de jugadores, navegador y anfitrión. Incluye guardias completas competitivas y cooperativas. La [puerta nativa de diez casos](https://github.com/javierdario48-star/ATRIA/actions/workflows/atria-r10u-ten-native.yml) sigue separada.

## Puertas que impiden declararla estable

La jugabilidad y el presupuesto de ejecución se registran por separado. En la matriz anterior, WebKit funcionó en algunos recorridos pero incumplió 30 FPS y entrada p95 de 50 ms: con cuatro contextos compartiendo runner se midieron aproximadamente 1–6 FPS. Incluso su lobby quedó por debajo del objetivo. No atribuir esa diferencia a una red lenta ni certificar iOS/Android físicos con estos datos. La nueva instrumentación distingue CPU de operaciones Canvas y lecturas de layout; no mide por sí sola el trabajo asíncrono del compositor. WebKit no expone Long Tasks: un dato ausente se registra como tal, nunca como cero bloqueos.

La migración Supabase se aplicó el 15/12/2026 después de la continuación autorizada. Se verificaron RLS, trigger, cinco RPC invoker sólo para `service_role` y cero guardias residentes previas. Sondas reales con rollback comprobaron CAS legado, revisión obsoleta, rechazo de marcador residente por CAS y capacidad incorrecta. La continuación operativa desplegó `f7c4a42` en Cloudflare y Vercel, instaló el puente privado, comprobó cuotas Free y realizó Auth, WebSocket y cierres nativos con XP real en cuatro cuentas QA. Su [informe operativo](resident-live-deployment.md) distingue estos resultados del fixture y registra el estado de admisión. Continúan las limitaciones de presentación y verificación física; un preview READY no las resuelve.

En `3aa09fc8ef0f7239b0fd135d3a08350729705129`, [regresión integral](https://github.com/javierdario48-star/ATRIA/actions/runs/49553979532): 3.436/3.436, cero omisiones. La [aceptación residente](https://github.com/javierdario48-star/ATRIA/actions/runs/49553980089) pasó workerd, siete guardias completas y ocho combinaciones navegador/jugadores, con anfitrión intercambiado en los grupos. Se conservan [métricas por recorrido](../../qa/evidence/runtime-browser-3aa09fc.json). Chromium con 1–3 contextos alcanzó el presupuesto; cuatro contextos midieron 21–29 FPS y una muestra de entrada p95 de 61 ms. WebKit completó las interacciones pero incumplió el presupuesto. Estas cifras no se atribuyen a otro SHA.

`render-cost-probe.mjs` compara, en la misma sesión y con fuentes de producción intactas, presentación original, retiro temporal del desenfoque, composición de Canvas, Canvas oculto y original restaurado. Es una sonda de costo, no una variante entregable ni certificación visual; conserva autoridad y controles y no ralentiza la red.

La [sonda de presentación](https://github.com/javierdario48-star/ATRIA/actions/runs/49562027013) de `3097d9f` terminó 4/4; [datos conservados](../../qa/evidence/render-cost-3097d9f.json). En Chromium con cuatro contextos, la guardia original midió 17,5–18 FPS; retirar temporalmente el desenfoque produjo 39,4–41,7 FPS y restaurarlo devolvió 17,8–18,2 FPS. La capa Canvas por sí sola no resolvió el costo. En WebKit estas variantes siguieron fuera del presupuesto, incluso con Canvas oculto. No se retira el desenfoque del producto ni se presenta esa variante como paridad o como solución general. La causa de los intervalos restantes de WebKit no queda determinada por esta sonda.

La [sonda SQL operativa](../../qa/v5/persistence/resident-room-deployed-probe.sql) pasó contra Supabase instalado, incluyendo reintento de proyección sin sesión y un recibo contable sintético exactamente una vez. Toda la transacción se revirtió y se verificó ausencia de sus cuentas y guardias. [Resultado](../../qa/evidence/resident-supabase-contract-20261215.json). El recibo es un fixture SQL: no equivale a XP obtenido en juego ni a certificación de Auth o del despliegue Cloudflare.

La documentación oficial de [precios](https://developers.cloudflare.com/durable-objects/platform/pricing/) y [límites](https://developers.cloudflare.com/durable-objects/platform/limits/) fue consultada el 15/12/2026. La cuota publicada incluye mensajes entrantes y alarmas, y las escrituras incluyen `setAlarm()` y eliminaciones. Las operaciones lógicas del fixture no se presentan como filas facturadas. El dashboard autenticado confirmó el plan Free y sus cuotas; se registran en el informe operativo, sin convertir el benchmark en facturación real.

HTML, Worker y Vercel comparten fuente. La candidata no se promociona como estable mientras esas limitaciones sigan abiertas. Las guardias existentes conservan su autoridad CAS; no hay migración automática ni dos escritores para una misma partida.

## Continuación operativa y correcciones comprobadas

El [piloto real de f7c4a42](../../qa/evidence/resident-live-f7c4a42.json) confirmó
Auth, puente, SQLite, seis cierres y 24 recibos en Supabase, con reenvío de 24
órdenes sin cambiar los efectos. También detectó una transición terminal no
publicada y una denegación de controlador informada como 503. `8315d2f` incluye
ambas correcciones en sus propietarios; clínica e interfaz no cambiaron.

Su regresión pasó 3.440/3.440 (49629902338). Workerd y las siete guardias nativas
pasaron en 49629902168. La [medición integral](../../qa/evidence/resident-native-8315d2f.json)
registra 9.524.855 bytes frente a los 99.180.161 basales ya conservados, una
construcción, seis cierres y 18 estudios. Los nuevos [recorridos de navegador](../../qa/evidence/runtime-browser-8315d2f.json)
se conservan por navegador, contexto y anfitrión. Chromium cumplió en los grupos
1–4 de esta ejecución; WebKit continúa fuera del presupuesto. No se atribuye la
variación entre runners a una mejora visual que no se hizo.

La [guardia real corregida](../../qa/evidence/resident-live-d06e81e.json) completó
1.440 segundos nativos con cuatro deltas terminales, seis cierres y 24 recibos.
Se verificaron reenvío de 24 comandos sin efectos/XP nuevos, cambio de
controlador, ticket de un solo uso, recuperación tras despliegue y liberación
de las cuentas QA. La admisión se activó por autorización expresa durante
58 segundos y volvió a cero antes de terminar. El
[registro operativo](resident-live-deployment.md) distingue las sesiones
interrumpidas y los SHA con fuentes de producción idénticas.

La [investigación específica de WebKit](webkit-runtime-evidence.md) conserva
mediciones de callbacks y copias exactas de la presentación sin motor ni
transporte, seguidas de ablaciones de filtros sólo en copias. El juego no
cambió su CSS ni calidad visual. WebKit y los dispositivos físicos permanecen
fuera de una declaración de estabilidad definitiva.
