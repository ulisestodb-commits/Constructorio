# REGLAS DE INGENIERÍA Y ARQUITECTURA (OBLIGATORIAS)

Actuá como un Staff Software Engineer. Este repositorio será auditado por un ingeniero Senior externo antes de salir a producción. Seguí estas reglas sin excepciones.

## 1. Arquitectura (Monolito Modular / Vertical Slices)
- **Backend (FastAPI):** Organizar por módulos en `app/features/<nombre_feature>/` conteniendo solo `router.py`, `service.py` y `schemas.py`.
- **`router.py` es tonto:** Solo valida autenticación, recibe/devuelve esquemas Pydantic y llama a `service.py`. PROHIBIDO meter lógica de negocio, cálculos o queries a base de datos en el router.
- **`service.py` concentra la lógica:** Reglas de negocio, cálculos de materiales, dependencias de milestones y acceso a DB.
- **Aislamiento de externos:** Ningún módulo en `features/` puede importar SDKs externos (Google Gemini, librerías PDF, etc.). Todo vive aislado en `app/integrations/`.
- **Frontend delgado (Next.js):** El frontend NO calcula materiales, desperdicios ni desvíos de fechas. Solo comprime imágenes (WebP), llama a FastAPI y renderiza datos.

## 2. Límites de Código y Clean Code
- **Tamaño máximo:** Ningún archivo debe superar las **200 líneas** (excluyendo tests y migraciones SQL). Ninguna función debe superar las **40 líneas**. Si crece, refactorizar en funciones auxiliares claras.
- **Cero hardcoding y cero switch-cases:** Prohibido usar cadenas de `if/elif` o `switch` para etapas de obra, tipos de materiales o configuraciones. Todo debe resolverse dinámicamente desde la base de datos, diccionarios de configuración o patrones Strategy.
- **Idioma estricto:** Todo el código, variables, funciones, endpoints, tablas y columnas en **inglés**. Solo los textos visibles para el usuario (UI) y el contenido de los prompts de ingeniería civil van en **español**.
- **Tipado estricto:** Type hints obligatorios en todo Python (usar Pydantic v2, evitar `dict` genéricos y `Any`). En TypeScript, `strict: true` y prohibido usar `any`.

## 3. Seguridad y Base de Datos (Supabase)
- **Migraciones en código:** Toda creación o modificación de tablas, índices y políticas **Row Level Security (RLS)** debe quedar registrada en archivos `.sql` numerados dentro de `supabase/migrations/`.
- **Aislamiento Multi-Tenant:** Toda tabla con datos de clientes DEBE tener `user_id` (o `organization_id`) y política RLS activa.
- **Secretos:** Prohibido hardcodear API keys, URLs privadas o credenciales. Toda variable nueva debe agregarse sin valor en `.env.example`.
- **Protección de endpoints:** Validar tamaño y tipo MIME de imágenes antes de procesarlas. Aplicar rate limiting en endpoints que consuman la API de Gemini.
- **Manejo de errores:** Prohibido usar `except Exception: pass`. Capturar excepciones específicas, devolver códigos HTTP semánticos y loguear el error sin exponer stack traces ni datos sensibles al cliente.

## 4. Pruebas Automatizadas (QA)
- **Tests obligatorios:** Toda función de lógica crítica en `service.py` (cálculo de materiales, aplicación de coeficientes de desperdicio, proyección de fechas por milestones y validación de permisos) DEBE incluir tests unitarios en `tests/` usando `pytest`.
- **Mocking de IA:** Los tests nunca deben hacer llamadas reales a la API de Gemini ni a Supabase en producción; usar mocks/fixtures.
- **Verificación antes de terminar:** Antes de dar por cerrada una tarea, asegurar que el código pase linting (`ruff` en Python / `eslint` en TS) y que `pytest` corra en verde.

## 5. Checklist de Auto-Revisión de Seguridad
Al finalizar cada feature, revisá tu propio código y verificá:
1. ¿Este endpoint valida el JWT de Supabase?
2. ¿Un usuario autenticado podría acceder a datos de otro usuario cambiando un ID en la URL?
3. ¿Hay algún riesgo de bucle infinito o consumo descontrolado de tokens de IA?
