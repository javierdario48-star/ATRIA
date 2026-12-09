# Ficha de revisión y aceptación de candidata ATRIA V2
Usar junto a [guía de diagramas](ATRIA-V2-GRAPH-AUTHORING.md) y [contrato](../ATRIA-5-CASE-INTEGRATION-CONTRACT.md). Copiar por ID y revisión. Campo vacío = pendiente; ninguna casilla implica aprobación por sí sola.
## Identidad y alcance
- ID lógico / revisión / fuente V1 y SHA:
- Diferencia clínica justificada / referencias médicas vigentes, fecha y límites del modelo:
- Reutilización de ejecutores, registro farmacológico, estudios y receptor existentes:
- Compatibilidad de guardados, inventario QA, rollback:
## Cinco capas
| Capa | Datos de la candidata / evidencia nativa requerida | Resultado / referencia |
|---|---|---|
| Fisiología causal temporal | basal, tiempo, efecto confirmado, demora, deterioro, reversibilidad, muerte | |
| Contenido | historia, examen, hipótesis, latencia de resultados, tratamiento, reevaluación y destino | |
| Variación | semillas, identidad y antecedentes, plausibilidad, persistencia | |
| Farmacología | dosis, vía, capacidad, pertinencia, contraindicaciones, alergia/intolerancia, exposición | |
| Comunicación | memoria por médico, capacidad verbal y acompañante, hechos invariables | |
## Familias de tratamiento y evolución
| Familia | Aplicabilidad y significado o justificación de no aplicabilidad | Evidencia |
|---|---|---|
| T1 Vigilancia y reevaluación | | |
| T2 Farmacología | | |
| T3 Soporte vital | | |
| T4 Procedimiento no quirúrgico | | |
| T5 Reperfusión/endovascular | | |
| T6 Cirugía/control del foco | | |
| E0 Basal | | |
| E1 Respuesta a entrega | | |
| E2 Progresión/demora | | |
| E3 Complicación | | |
| E4 Iatrogenia/rescate | | |
## Orígenes de deterioro (coexistentes)
| Origen | Desencadenante, tiempo, exposición/estado nativo, consecuencias | Rescate y evidencia o no aplicabilidad justificada |
|---|---|---|
| O1 Espontáneo | | |
| O2 Error/exceso/repetición | | |
| O3 Contraindicación | | |
| O4 Alergia/intolerancia | | |
| O5 Omisión/demora | | |
Distinguir episodio sorteado, incipiente, activo, recuperándose, recuperado. Identificar `rescueAllOf` y `rescueAnyOf`. No confundir orden con administración, efecto con resultado de estudio ni traslado con tratamiento definitivo.
## Destinos y evaluación
| Destino | Permitido / inseguro / no soportado | Requisitos nativos / receptor / recibo | Prueba positiva y negativa |
|---|---|---|---|
| Alta | | | |
| Observación | | | |
| Sala | | | |
| UTI | | | |
| Procedimiento | | | |
| Quirófano | | | |
Distinguir elegibilidad, keyStudies, estudios relevantes y obligatorios para cierre. Registrar XP bruto, descuento de pistas, sanción, XP neta, deuda y muerte atribuible; no inventar daño.
## Diagrama y pruebas
- [ ] Grafo generado por plantilla y validadores estructural y observacional. Flechas no bloquean órdenes urgentes.
- [ ] Trayectorias nativas competentes, omisiones, errores, rescate, abandono, cierre rechazado y recuperación, en los cuatro modos.
- [ ] Laboratorio V2: lobby/amistades/chat/invitaciones, asignación, 2–4 clientes, UI clínica, privacidad competitiva, cierre y XP, regreso y nueva guardia.
- [ ] Informe de variantes, ramas observadas y no alcanzadas, límites clínicos y resultados contradictorios.
- [ ] SHA definitivo y CI exacta; artefactos descargables comprobados; no atribuir resultados de otra revisión.
- [ ] Aprobación explícita antes de activar. Pruebas físicas, alojamiento, cuentas y seguridad son puertas separadas.
