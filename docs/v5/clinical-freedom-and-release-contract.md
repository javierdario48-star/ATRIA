# ATRIA 5.0 — contrato clínico y de publicación V2

## Regla no negociable
El médico decide libremente. El diagnóstico oculto, clinicalPolicy.conducts, keyStudies, keyInterventions y clinicalGraph no son listas de permisos. Son indicaciones, evidencia, objetivos y respuesta fisiopatológica. No añadir excepciones por enfermedad al catálogo para permitir acciones comunes. El juego debe permitir equivocarse.

Tres resultados de estudios y procedimientos:
1. Correcto: resultado/efecto nativo del caso, incluyendo las complicaciones ya modeladas.
2. Incorrecto inocuo: adquirir igual, mostrar referencia normal del catálogo cuando no hay alteración modelada; nunca copiar patología de otro caso. Sin XP negativo. Un control sin evolución propia conserva el informe de referencia; no inventar curación.
3. Incorrecto peligroso: adquirir/ejecutar si es técnicamente posible; al confirmar la acción, reprimenda visible de Dr. Vega con causa y -15 XP. Una sola sanción por recibo/autor/paciente/acción real; persistir y reconciliar tras reconectar. No sancionar sólo por abrir menú, solicitud pendiente o reintento. No duplicar el débito en la calidad de cierre.

Exámenes invasivos y procedimientos de alto riesgo se evalúan por indicación y contraindicaciones, no por el nombre del diagnóstico. Un estudio rutinario irrelevante no es iatrogenia. Los medicamentos permanecen en el motor fisiológico nativo: no añadir penalización automática nueva por medicamento. Las derivaciones, interconsultas, cirugía y actos de especialistas conservan aceptación independiente; aceptación no equivale a procedimiento realizado. Mantener requisitos técnicos reales y autorización del actor/paciente.

## Diseño y migración
Leer primero src/v5/content/packs/v2-revision-template.js y v2-graph-schema.js, clinical-graph-observer.js y v2-concrete-care.js. El flujo ejecutable es clinicalPolicy; clinicalGraph observa/verifica, no ejecuta ni bloquea. Cada migración conserva ID V1, referencia y catálogo anterior para guardias persistidas. Usar createV2Revision, E0–E4, T1–T6, estudios, anamnesis, examen, imágenes, complicaciones, rescates y cierre con receptor. Sólo V2 es puerta de calidad; arreglar V1 únicamente si rompe infraestructura compartida. Candidato aislado antes de activar. No modificar main.

## Puerta de QA
Por cada V2: recorrido correcto, incorrecto inocuo, incorrecto peligroso, controles repetidos, reenvío idempotente, visibilidad de reprimenda, cuenta y saldo XP, recuperación de checkpoint, muerte y cierres correctos/inseguros, medicamentos adversos ya modelados, receptor que acepta/rechaza. Pruebas cruzadas de modos, múltiples pacientes y actores; nunca aplicar sanción a un compañero que no realizó la acción. No usar un total de solicitudes aceptadas como sustituto de adquisiciones completadas. No alterar una prueba para ocultar una diferencia funcional. Regresión de los V2 certificados y compatibilidad con guardias anteriores.

## Una fuente, tres destinos
Fuente canónica: src/v5/ y código compartido versionado. Rama de integración atria-5.0-r10u-online-integration. Cloudflare: atria-5.0-cloudflare-beta, promoción fast-forward de SHA probado. Vercel: preview protegido del mismo SHA, verificar configuración privada/backend antes de habilitarlo; no eludir cuotas ni abrir registro. HTML único: generar del mismo SHA con módulos y recursos incrustados, adaptador offline sin red, sin secretos; no editar sólo el HTML como entrega final. Registrar SHA, manifest y resultado de pruebas por plataforma. No declarar publicado sin evidencia del despliegue servido. Diferencias admisibles: persistencia/auth/transporte y disponibilidad multijugador; no catálogo, fisiología ni reglas de juego. Cualquier nuevo tipo de recibo XP necesita soporte en autoridad, RPC de contabilidad, idempotencia SQL y UI antes de promoción online.

## Estado del traspaso
Base online certificada 44561d5; candidato de chat libre cf969f7 pasó regresión y pruebas específicas. El HTML local ATRIA-5-OFFLINE-V2-Vega-Riesgo.html contiene cambios posteriores de libertad clínica no presentes en esos SHA: portar y verificar diferencias de fuente. En particular clinical.dangerous-action requiere revisar ledger, proyección online y atria_v5_award_verified: no afirmar paridad ni aplicar migración a ciegas. Los controles sin evolución usan referencia previa y los resultados normales de respaldo no acreditan evidencia patológica. Próxima candidata propuesta: CARD-02 (SCASEST de alto riesgo), conservar V1 hasta certificación. No incorporar una enfermedad por un mero cambio de etiqueta.


### Verificación de continuidad 13/12/2026
El HEAD de partida `41bcd1e5ef22a58975f12a8211ffb2b33e4dc1fa` ya contiene el empaquetador HTML canónico; su CI de empaquetado pasó. La función y las dos restricciones SQL de recibos aún excluyen `clinical.dangerous-action` en el backend inspeccionado. CARD-02 sigue aislada. La certificación y promoción de los tres destinos no se deducen del empaquetado ni del estado READY del preview.
