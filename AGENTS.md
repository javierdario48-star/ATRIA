# ATRIA 5.0 — Instrucciones de desarrollo (rama canónica de integración)

Al implementar, importar o modificar un caso clínico en ATRIA 5.0, **leer y aplicar** `docs/ATRIA-5-CASE-INTEGRATION-CONTRACT.md` antes de editar código. Las cinco capas obligatorias son fisiología causal/temporal, contenido clínico y cierre, variabilidad clínica, alergias/seguridad farmacológica y personalidad/anamnesis. Validar con bots reales y regresión. No dar por terminado un caso por tener solo síntomas y tratamiento.

Trabajar únicamente en `atria-5.0-r10u-online-integration`; no tocar `main` ni ATRIA 4.8.7. Respetar la autoridad clínica existente, evitar motores paralelos y publicar checkpoints pequeños con CI verificable.

## Continuidad obligatoria
Leer también [docs/ATRIA-V2-CONTINUIDAD.md](docs/ATRIA-V2-CONTINUIDAD.md) para alcance, versiones, decisiones, pruebas y bloqueos. No confundir evidencia de un SHA con otro. No desplegar ni activar candidatos sin autorización y puertas de calidad. Para nuevas revisiones reutilizar `src/v5/content/packs/v2-revision-template.js`; las reglas clínicas se declaran en datos, nunca en una bifurcación por ID del motor.


Para toda nueva candidata, aplicar [guía operativa V2 de diagramas](docs/clinical/ATRIA-V2-GRAPH-AUTHORING.md). La plantilla y el validador de estructura son obligatorios; una ilustración o una compilación no constituyen evidencia clínica. Mantener límites de arquitectura en [docs/v5/architecture-boundaries.md](docs/v5/architecture-boundaries.md).


Antes de modificar el motor clínico V2 o publicar, leer [contrato de libertad clínica y publicación](docs/v5/clinical-freedom-and-release-contract.md). El médico puede decidir libremente; las indicaciones determinan consecuencias, no permisos. No tocar main ni activar una V2 no certificada. Mantener una única fuente para HTML offline, Cloudflare y Vercel.

Para cualquier intervención de interfaz, transporte o rendimiento, aplicar el apartado «Paridad y presupuesto de ejecución» de [límites de arquitectura](docs/v5/architecture-boundaries.md). Conservar la presentación de solitario en los modos online y medir la experiencia antes de promover un SHA a los tres destinos. Una compilación o una prueba unitaria no certifica fluidez.
