# ATRIA V2 — guía operativa de incorporación y diagramas

Vigencia: checkpoint de reorganización. Leer primero AGENTS.md y el [contrato obligatorio](../ATRIA-5-CASE-INTEGRATION-CONTRACT.md). No es un nuevo motor ni una guía de prescripción. No activar V2, cambiar main, V1 certificado ni producción. Las propuestas históricas de orden de migración no sustituyen el inventario actual.

## Fuente única y módulos

- Definición: paquete de contenido con ID lógico original, revisión y fuente V1. Usar `createV2Revision` y `makeV2Graph` de `v2-revision-template.js`. No duplicar casos.
- `v2-graph-schema.js`: nodos/aristas observacionales reutilizables, seis destinos, validación de familias y estructura. `clinical-graph-observer.js`: predicados de evidencia nativa, no ejecuta nada.
- `clinicalPolicy`, registros de medicamentos/estudios, sesión nativa y `guard-runtime.js`: únicos propietarios clínicos. `guard-runtime` arbitra miembros y camas; `room-authority` autentica y deduplica; servidor persiste. UI y bots envían las mismas órdenes. No importar QA desde producción.
- `v2-staging-candidates.js`: inventario aislado, actualmente RESP-01, VARIX-001, CARD-08, NEUR-01. El inventario histórico de campaña de tres casos queda congelado para reproducibilidad. No crear otra lista de 55 ni considerar un registro una certificación.

## Diagrama común (observación, no secuencia obligatoria)

```mermaid
flowchart TD
 A[Ingreso y triaje] --> B[Anamnesis / examen / hipótesis]
 A --> C[Estudios pendientes]
 A --> D[Órdenes y enfermería pendiente]
 C --> E[Resultados reales]
 D --> F[Administración confirmada]
 A --> G[Evolución temporal nativa]
 F --> G
 G --> H{Deterioro demostrado}
 H -->|Sí| I[Complicación / iatrogenia / demora]
 I --> J[Rescate confirmado y reevaluación]
 H -->|No| K[Reevaluación]
 J --> K
 K --> L{Destino clínico seguro}
 L -->|Inseguro| M[Rechazo y atención recuperable]
 M --> G
 L -->|Receptor requerido| N{Servicio acepta}
 N -->|No| M
 N -->|Sí| O[Cierre nativo y XP una vez]
 L -->|Sin receptor requerido| O
 G -->|Muerte nativa| P[Muerte sin XP de cierre]
```
Las flechas describen hechos verificables, no un bloqueo de órdenes. Urgencias pueden actuar antes de completar anamnesis o estudios. El reloj, cuidado y deterioro continúan en paralelo. Vega lee el estado; no prescribe ni modifica permisos. Aceptación de servicio no equivale a cirugía o procedimiento ejecutado. Guardado/reconexión es transversal, no un paso clínico.

## Ficha que se completa antes de codificar una candidata

| Campo | Evidencia exigida |
|---|---|
| Identidad y revisión | ID, fuente V1 y SHA, diferencias justificadas, rollback, fuentes médicas vigentes con fecha |
| Capa 1 | Basal, dinámica temporal, efecto tras entrega, deterioro, reversibilidad y muerte |
| Capa 2 | Motivo, anamnesis, examen, diferencial, estudios y latencias, tratamiento, reevaluación, destinos y receptor |
| Capa 3 | Semillas, variantes, identidad persistente, severidad, comorbilidades |
| Capa 4 | Medicamento, dosis/vía, capacidad técnica, pertinencia, contraindicación, alergia/intolerancia, exposición y recibo |
| Capa 5 | Persona, memoria por médico, voz directa/indirecta, capacidad comunicativa, hechos conservados |
| T1–T6 | Cada familia tiene aplicabilidad y significado o motivo de no aplicabilidad |
| E0–E4 | Basal, respuesta, progresión sin atención, complicación, iatrogenia/rescate |
| O1–O5 | Espontánea, error/exceso, contraindicación, alergia, demora; pueden coexistir. Indicar pruebas o justificación de no aplicabilidad |
| Destinos | Alta, observación, sala, UTI, procedimiento, quirófano: declarar todos, cerrar sólo los autorizados por política y recibo |
| Rescate | `rescueAllOf` todos; `rescueAnyOf` alternativa; orden pendiente no es entrega; traslado no es intervención realizada |
| Puntuación | Recibo único, pistas, sanciones, muerte atribuible sólo con causalidad real |

Separar `eligibility`, `keyStudies`, `closure.relevantStudies` y `closure.requiredStudies`. No convertir acciones abstractas en barreras de cierre ni omisiones pasadas en requisitos retroactivos. Mantener 55 IDs en laboratorio combinado; cuatro V2 aisladas en laboratorio de red; el siguiente caso necesita su ciclo de aprobación propio.

## Puertas de calidad y registro

1. Compilar candidato aislado; ejecutar `node --test src/v5/content/packs/v2-graph-schema.test.js src/v5/clinical/clinical-graph-observer.test.js`. Comprueba nodos, predicados, terminales únicos, T/E, razones y destinos, no validez médica por sí sola.
2. Revisar referencias médicas antes de implementar nuevas decisiones. Contrastar capacidad técnica con pertinencia, latencia, efectos, seguridad, O1–O5, rescate temprano/tardío y transferencia. No inventar toxicidad o rescate no implementado.
3. Ejecutar bots nativos en cuatro modos: competente, lento, omitido, adversarial, abandono, rescate; verificar trazas, muerte/cierre/XP, autoría y recuperación, personalidad sin alteración de hechos. Usar matriz de admisión específica; no repetir las 10.000 históricas sin causa.
4. Validar juego real: lobby, amistad, invitación, 2–4 clientes, recepción, conversación, cuidado simultáneo, propiedad/privacidad, score, cierre, recuperación y nueva partida. Referencias QA: `v2-multiplayer-combinations.mjs`, `v2-multiplayer-clinical-paths.mjs`, `local-v2-platform-browser.mjs`, `v2-experience-browser.mjs`. Los pilotos masivos no sustituyen clics reales ni cada cierre clínico.
5. Registrar en el índice único: SHA, artefactos, perfiles, ramas alcanzadas, brechas y aprobación. No confundir un resultado clínico malo intencional con bug ni una brecha con aprobado. No activar candidato sin autorización. No prometer estabilidad WAN, seguridad o escalabilidad de carga por CI local.

## Ficha reutilizable de trazabilidad para la próxima candidata

Copiar [ficha de revisión V2](ATRIA-V2-CASE-REVIEW-TEMPLATE.md) antes de modificar un caso. Es un registro de autoría y aceptación, no un segundo catálogo. Completar O1–O5 por separado: la forma común del grafo no garantiza cobertura de los cinco orígenes. Registrar para cada episodio la evidencia de exposición o demora, el estado nativo, los recibos de rescate, el resultado y la rama alcanzada; si no aplica, justificarlo con la política y el modelo implementado.

La validación de estructura exige que cada uno de los seis destinos declare una clase coherente con la política (permitido, alta/observación insegura o no soportado); la plantilla genera las tres etiquetas canónicas y el validador conserva las equivalencias textuales históricas explícitas, que sólo exista una arista de cierre por destino autorizado y que su origen descriptivo corresponda a reevaluación o receptor aceptado. El observador sigue siendo independiente y no concede permisos. La aceptación médica exige trazas nativas: una marca de tratamiento, una solicitud, un rótulo de rescate o un rechazo de destino no bastan para afirmar administración, recuperación ni que el destino sea inexistente.

## Capa 6: representación diagnóstica visual
Aplicar [contrato visual](ATRIA-V2-DIAGNOSTIC-VISUAL.md) a cada nueva candidata. La representación es observacional, ligada a adquisición y evento; nunca permite un cierre ni inventa una normalidad ante un hallazgo patológico no ilustrado.
