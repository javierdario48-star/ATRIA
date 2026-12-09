# Modularización ATRIA 5.0 — checkpoint 1
## Alcance
Extracción sin recalibración de parámetros de sepsis/peritonitis (estado basal, progresión, signos vitales, convalecencia) y respuesta al oxígeno a `src/v5/content/model-parameters/physiology-v1.js`. No se cambian fórmulas, catálogo, reloj, transporte, UI, autoridad ni destinos. El archivo versionado e inmutable se importa en los dueños existentes: no agrega peticiones HTTP por tick. No son recomendaciones terapéuticas reales.
## Mapa existente
| Dominio | Ubicación |
|---|---|
| Presentación, movimiento | src/v5/app, engine, render, ui |
| Multijugador | src/v5/social, server |
| Autoridad clínica | src/v5/clinical, core, adapters |
| Casos y variaciones | src/v5/content, content/packs |
| Calibración extraída | src/v5/content/model-parameters |
| Laboratorio y pruebas | qa/v5 |
## Privacidad: aún no implementada
El repositorio sigue público. Los módulos nuevos y antiguos siguen accesibles; separar archivos NO protege el código ni borra copias históricas. El build offline incorpora la lógica y datos necesarios; un usuario con el archivo puede inspeccionarlos. La composición online actual aún entrega catálogo y código clínico al navegador. No afirmar separación pública/privada completada. Antes de publicar una interfaz independiente: respaldar, pasar código propietario a un repositorio privado bajo control del dueño, auditar historial y secretos, definir una API con proyecciones mínimas y autorización real, validar que el servidor no exponga casos/verdad clínica. No abrir automáticamente el repositorio ni cambiar visibilidad en este checkpoint. Nunca consultar una API por cada fórmula/tick; cargar calibración en la autoridad al inicio y fijar versión/huella por guardia antes de introducir cambios dinámicos.
## Próximos pasos
Inventariar otros dueños fisiológicos y farmacológicos; extraer sus parámetros en lotes pequeños con paridad antes/después. Mantener parámetros específicos del caso en su paquete declarativo. Evaluar protección de builds públicos, offline privado y CI local; no alterar producción ni activar V2 online. El checkpoint no certifica la totalidad del motor.
## Verificación
Pruebas existentes sepsis-physiology-487-core.test.js (paridad histórica) y oxygen-physiology.test.js, nueva prueba de parámetros inmutables y build, seguidas de regresión clínica y multijugador del mismo SHA. No considerar una ejecución pendiente como aprobación.

## Checkpoint 2 — tratamiento y constantes de proyección
Se extraen las calibraciones de morfina, soporte (albúmina/transfusión/vasopresor), sobrecarga de cristaloides, respuesta a fluidos declarativa y límites/suavizado de APP/CIRR a `treatment-response-v1.js`. Las fórmulas, recibos, elegibilidad, catálogo y reloj permanecen en sus dueños. No se recalibra. Pendientes: parámetros de los restantes modelos históricos y registro de farmacología V4 compartido (preservar V4), políticas de cierre/XP que no son fisiología, y frontera privada real. No introducir configuración dinámica hasta fijar versión de parámetros por guardia y validar migración. Primera etapa: paridad y build, lab, lobby, cooperativo/competitivo de 2–4 jugadores y guardia autenticada aprobados en run 46728184665; cinco jobs generales fallidos (tres por sprites 23 vs 22, uno por anamnesis NEUR-06, uno por contrato general con fallos adicionales). No atribuir ese resultado a este nuevo SHA ni declarar aprobación integral.

## Checkpoint 3
Modelos nativos APP, PANC, CHOLE, peritonitis y proyección de casos adicionales: constantes de respuesta extraídas sin recalibración, límites y suavizado compartidos, trayectoria adicional declarada separada. Se incorpora auditoría de exposición (no certifica privacidad) y [entrega técnica](ATRIA-5-ENTREGA-TECNICA-JESSE.md). Corregidas tres expectativas de cantidad de sprites por el acompañante civil confirmado en render/hospital.js. Pendiente certificación de este SHA. No tocar V4 ni confundir módulos con seguridad.


## Checkpoint 4 — composición y diagramas
Extraídos de application.js los propietarios de perfil persistente, construcción del menú de guardia, presentación de conversación y caché de marcador. La aplicación mantiene ciclo de vida, transiciones, autoridades y recibos; las proyecciones no calculan XP ni escriben fisiología. Extraída la forma declarativa V2 y añadida validación de estructura completa para las cuatro candidatas sin cambiar sus políticas ni bytes de grafos. La [guía operativa](clinical/ATRIA-V2-GRAPH-AUTHORING.md) enlaza el contrato histórico y las pruebas reales. No significa una reescritura completa: quedan coordinación de conexión/recuperación, orquestación de cierre y guard-session como futuros cortes si hay necesidad. No cambiar persistencia ni producción. Baseline anterior: 2304/2304 interacciones, 8/8 recorridos de botones, 2/2 experiencias completas (RESP-01 y segunda admisión VARIX); 80 trayectorias en ocho tareas exitosas. Certificación del nuevo SHA pendiente de CI.

## Checkpoint 5 — proyecciones sociales/reloj y contrato de autoría
Sobre el checkpoint 4 `97d17a63e1e29f8c7216908b9e0c50b009a54e2f`: núcleo 30/30 en run 48224002648, 3294/3294 en contrato general, matriz transversal 5/5 en run 48224002839; HTML y admisiones CARD/NEUR exitosas. Preview real 48224002714 falló antes de jugar por no servir los assets del SHA esperado; audio cancelado. La campaña anterior 48221452118 completó ocho trabajos de trayectorias de diez perfiles, 2304 combinaciones y ocho recorridos UI; 48222544726 dos experiencias RESP completas. No trasladar estas aprobaciones al nuevo SHA.
Se extrae exclusivamente presentación de notificaciones, estados de amistad y reloj/HUD de application.js; la autoridad, el reloj y las transiciones permanecen iguales. Se refuerza el validador de autoría de grafos con metadatos de destinos, unicidad de aristas y origen descriptivo según receptor; no se alteran los datos clínicos ni grafos publicados. Nueva ficha V2 cubre O1–O5 explícitamente. Pendiente CI de este checkpoint. No reescribir guard-session o transporte de forma especulativa. El tamaño de archivo no es criterio único; los bancos de datos no son deuda de coordinación.

Corrección de compatibilidad del checkpoint 5: la CI de `450d1951a0902aa47f129876e2c340ddc002c039` rechazó descripciones históricas de destino (quirofano) durante importación de candidatas, antes de jugar. Se conserva el contenido histórico mediante una tabla cerrada de equivalencias semánticas del validador, sin condiciones por ID y sin alterar aristas, políticas ni recibos. Las nuevas declaraciones se generan con la plantilla canónica. No dar por aprobada esta corrección hasta comprobar CI del nuevo SHA.
