# WebKit: diagnóstico de ejecución con la presentación conservada

La investigación usa el mismo cliente certificado, sin cambios en `src/v5`,
Canvas de producción, CSS, contenido o reglas. No se aplicó limitación de red.
Es WebKit 26.0 de Playwright 1.58.2 en Ubuntu 24.04 headless, con escritorio y
Pixel 5 emulado, en secuencia y con un solo contexto activo. No es Safari de
un dispositivo físico. Las fuentes de Playwright y WebKit distinguen los
puertos y sus mecanismos de composición:

- https://playwright.dev/docs/browsers
- https://docs.webkit.org/Ports/WebKitGTK%20and%20WPE%20WebKit/Graphics.html

## Separación de JavaScript y presentación

[Medición conservada](../../qa/evidence/webkit-frame-20d461d.json),
[ejecución 49665517817](https://github.com/javierdario48-star/ATRIA/actions/runs/49665517817),
SHA `20d461db28132a7c225d868ca3fe8428f86c5e67`.

| Medida de 8 segundos | Escritorio | Pixel 5 emulado |
| --- | ---: | ---: |
| Documento vacío | 60,90 FPS | 61,67 FPS |
| Lobby original | 11,85 FPS | 10,15 FPS |
| Guardia original | 5,23 FPS | 3,14 FPS |
| Callback de la aplicación en guardia, p95 | 7 ms | 12 ms |
| Copia estática de la presentación, sin motor/transporte | 13,49 FPS | 4,41 FPS |
| Copia de la presentación con repintado del mismo bitmap | 13,53 FPS | 4,64 FPS |

Las copias conservan el DOM, CSS y bitmap PNG sin pérdida del Canvas observado.
No tienen scripts de aplicación ni autoridad clínica. El documento vacío y
las copias se miden con RAF. La lentitud de estas copias demuestra un costo de
presentación independiente de la simulación y del transporte. Los tiempos de
Canvas instrumentados sólo capturan llamadas síncronas, no todo el trabajo de
rasterización/composición posterior. No se atribuye cada intervalo a una causa
que la sonda no mida.

## Aislamiento de propiedades visuales en copias

[Medición conservada](../../qa/evidence/webkit-filters-421cad9.json),
[ejecución 49666726661](https://github.com/javierdario48-star/ATRIA/actions/runs/49666726661),
SHA `421cad908bc60b28075e8d0df033d3b891162e5e`.

| Copia de la misma presentación | Escritorio | Pixel 5 emulado |
| --- | ---: | ---: |
| Original | 18,46 FPS | 8,30 FPS |
| Sin backdrop-filter, sólo durante la medición | 34,49 FPS | 14,93 FPS |
| Sin filter, sólo durante la medición | 43,03 FPS | 19,07 FPS |
| Sin sombras, sólo durante la medición | 23,47 FPS | 9,99 FPS |
| Sin máscaras, sólo durante la medición | 21,61 FPS | 9,16 FPS |
| Original restaurada | 21,71 FPS | 9,33 FPS |

Las variantes son sondas temporales en documentos de prueba, no alternativas
del producto. Cada estilo se retira antes de la siguiente medición. Los datos
identifican un costo importante de filtros y composición en este puerto; aun
retirándolos, el perfil móvil no cumple 30 FPS. No se retiran filtros, sombras,
desenfoques o máscaras del juego. No se atribuye la variación entre ejecuciones
a una optimización que no se implementó.

## Límite de certificación

WebKit sigue fuera del presupuesto y la validación física sigue pendiente.
No se certifica Safari/iOS a partir de este runner ni se cambia una mecánica
para que la prueba pase. La prueba funcional previa de 14 recorridos y sus
métricas se conservan; esta investigación no repite esa matriz. Se añade una
sonda de costo específica porque el criterio de rendimiento estaba incumplido.

Reproducción: el workflow `atria-webkit-diagnostic.yml` prepara el workerd y
el backend sintético existentes. `ATRIA_WEBKIT_DIAGNOSTIC_MODE=callbacks`
ejecuta los controles de JS/presentación; `copy-filters` ejecuta únicamente las
ablaciones sobre copias, sin volver a certificar el motor clínico.
