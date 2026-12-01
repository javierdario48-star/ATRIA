# ATRIA 5.0 — entrega técnica para colaboración (1 diciembre 2026)
## Punto de partida
Rama única autorizada: atria-5.0-core-rebuild-experimental. No tocar main/V4.8.7, activar V2 ni desplegar producción. Revisar AGENTS.md y ATRIA-V2-CONTINUIDAD.md. Base del checkpoint: 41c80a6; resultados de ese SHA en Actions 46735388743. Paridad de calibración, servidor local, guardia autenticada, lobby y cooperativo/competitivo 2–4 aprobados; 6 jobs generales fallidos. El nuevo checkpoint requiere resultados propios.
## Módulos y dependencias
- UI/movimiento: app, engine, render, ui; transporte y presencia: social.
- Autoridad: server/durable-guard-authority.js + clinical/guard-runtime.js; core y adapters. No crear un segundo reloj o escritor de signos vitales.
- Casos y políticas declarativas: content, content/packs. Calibraciones compartidas: content/model-parameters (physiology-v1, treatment-response-v1, disease-response-v1). No editar parámetros para cambiar dificultad sin versión y evidencia.
- Referencias puras de V4: src/clinical; conservar compatibilidad V4. Todavía existen constantes históricas, dosis/seguridad, reglas de cierre y demás contratos que no son calibraciones extraídas; no se certifica extracción exhaustiva de toda constante.
- QA: qa/v5, workflows. Laboratorio manual: docs/ATRIA-5-LOCAL-MULTIPLAYER-LAB.md. Compilación privada de prueba: npm run build:v5.
## API actual (mapa, no contrato nuevo)
| Ruta | Dueño | Observaciones |
|---|---|---|
| POST /api/clinical | api/clinical.js → src/v5/server/clinical-http.js | capability/start/observe/sync; identidad de cuenta o clientKey válido; start exige sala aceptada, salvo guardia individual autenticada. |
| /api/lobby-sync | api/lobby-sync.js → api/_core.js | presencia y señalización; no autoriza órdenes médicas. |
| /api/social y /api/:path* | api/social.js → api/_core.js | resolución de rutas sociales por rewrite; verificar contrato de cada endpoint en el código. |
| /api/me, /api/rooms/:id/messages | gateway social | comprobación de identidad y membresía en admisión clínica. |
No publicar tokens, cookies, claves de servicio ni estado interno. Variables servidor SUPABASE_URL/SUPABASE_SECRET_KEY se leen en api/clinical.js; no copiarlas al cliente. El almacenamiento SQLite de QA no certifica el backend alojado.
## Privacidad y despliegue
**Bloqueo:** repositorio público y build actual con módulos y casos clínicos descargables. La auditoría scripts/audit-v5-public-boundary.mjs enumera exposiciones conocidas del directorio compilado y rechaza el modo --require-public-safe por defecto. No es una autorización de release ni cambia el build existente. No publicar ese artefacto; el HTML offline es solo para pruebas privadas. No se modificó visibilidad ni Vercel.
1. Dueño: respaldo privado (incluido historial y ramas), revisión de colaboradores, cambiar visibilidad desde configuración; las copias previas no desaparecen.
2. Ingeniería: cliente público sin dependencias transitivas del motor/catálogo privado; servidor conserva autoridad y devuelve proyecciones mínimas por miembro. Adaptar Aprendiz/Solitario online a autoridad remota sin duplicar lógica, mantener offline privado.
3. Seguridad: inspeccionar bytes/bundles/mapas, pruebas negativas de endpoints y permisos, secretos y aislamiento; aprobar revisión humana antes de habilitar distribución. No declarar privacidad por el nombre de carpeta.
4. Staging: validar almacenamiento, WebRTC entre redes, concurrencia, FPS Android físico y desktop, reconexión y 24 min reales; no modificar producción sin autorización. Rollback al SHA previamente certificado, sin force push; preservar namespace de guardias.
## Revisión pendiente
NEUR-06 anamnesis, cierres y contrato general, continuous ward, NEUR-01 V2, matriz cross-disease, entrada de guardia en preview. Tres checks gráficos tenían el conteo anterior de sprites; el renderer incorpora el acompañante civil como recurso adicional. Se actualiza la expectativa de 22 a 23 sin eliminar el control. Repetir pruebas en este SHA. No dar por corregidos los fallos clínicos o de red por la refactorización. No activar candidatos online.
