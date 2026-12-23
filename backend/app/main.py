"""Encuestum API — plataforma de encuestas y evaluaciones con corrección por IA."""

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from starlette.responses import JSONResponse, Response

from app.config import get_settings
from app.db import engine
from app.logging_conf import configure_logging
from app.routers import (
    admin, ai, assets, auth, bank, evaluation, files, folders, lti, modapi, orgs, panel,
    comments_api, ext_api, invitees_api, mcp_api, privacy_api, public, sso_api, templates_api, translate_api, uploads, webhooks_api,
)

LOGGER = logging.getLogger("encuestum")


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    settings = get_settings()
    if settings.session_secret_is_ephemeral:
        LOGGER.warning(
            "ENCUESTUM_SESSION_SECRET no está seteado: se generó uno efímero. "
            "Las sesiones se invalidan en cada reinicio. Definilo en producción."
        )
    if os.getenv("ENCUESTUM_AUTO_MIGRATE", "true").strip().lower() in {"1", "true", "yes", "on"}:
        from app.migrate import run_migrations

        LOGGER.info("Aplicando migraciones de base de datos…")
        await run_migrations()
        LOGGER.info("Migraciones al día.")

    # Worker de la cola persistente (app/jobs.py), en el mismo proceso: no hay
    # una pieza más que operar. Con varias réplicas, cada una corre el suyo y
    # se reparten las tareas; ENCUESTUM_JOBS_WORKER=false lo apaga (p. ej. en
    # los tests, que vacían la cola a mano para ser determinísticos).
    import asyncio

    stop = asyncio.Event()
    worker = None
    if settings.jobs_worker_enabled:
        from app.jobs import worker_loop

        worker = asyncio.create_task(worker_loop(stop))
    try:
        yield
    finally:
        stop.set()
        if worker is not None:
            try:
                await asyncio.wait_for(worker, timeout=10)
            except (asyncio.TimeoutError, asyncio.CancelledError):
                worker.cancel()


APP_VERSION = "1.3.0"
app = FastAPI(title="Encuestum", version=APP_VERSION, lifespan=lifespan)

settings = get_settings()

# CORS: same-origin por defecto (no hace falta el middleware). Solo se activa si
# se configuran orígenes explícitos, y ahí sí con credenciales.
if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # Headers propios que el panel tiene que poder leer en cross-origin.
        expose_headers=["X-Total-Count", "X-Encuestum-SHA256", "ETag"],
    )


# AI errors → clean JSON responses (so they pass back through CORS with a helpful
# message instead of a raw 500 the browser mis-reports as a CORS failure).
from app.llm import LLMNotConfigured, LLMError


@app.exception_handler(LLMNotConfigured)
async def _llm_not_configured(request: Request, exc: LLMNotConfigured) -> Response:
    return JSONResponse(
        status_code=503,
        content={
            "detail": "La IA no está configurada: falta la API key del proveedor. "
            "Definí ENCUESTUM_LLM_API_KEY (OpenRouter/OpenAI) en el servidor.",
        },
    )


@app.exception_handler(LLMError)
async def _llm_error(request: Request, exc: LLMError) -> Response:
    return JSONResponse(
        status_code=502,
        content={"detail": f"El proveedor de IA falló: {exc}"},
    )


_MAX_BODY = 2 * 1024 * 1024  # 2 MB para JSON/formularios (los archivos van por presigned)


# Rutas que reciben archivos (subida local + assets de diseño): sin el tope JSON.
_UPLOAD_PATHS = ("/api/v1/uploads/local", "/api/v1/assets")


@app.middleware("http")
async def limit_body_size(request: Request, call_next) -> Response:
    # El material para generar preguntas (PDF, DOCX) tiene su propio tope de 15 MB.
    if request.url.path.startswith(_UPLOAD_PATHS) or request.url.path.endswith("/material"):
        return await call_next(request)
    cl = request.headers.get("content-length")
    if cl is not None:
        try:
            if int(cl) > _MAX_BODY:
                return JSONResponse(status_code=413, content={"detail": "Cuerpo demasiado grande"})
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Content-Length inválido"})
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("X-XSS-Protection", "0")
    if settings.enable_hsts and request.url.scheme == "https":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000"
        )
    return response


API = "/api/v1"
# Auth y organizaciones bajo /api/v1
app.include_router(auth.router, prefix=API)
app.include_router(orgs.router, prefix=API)
app.include_router(assets.router, prefix=API)
app.include_router(uploads.router, prefix=API)
app.include_router(webhooks_api.router, prefix=API)
app.include_router(panel.router, prefix=API)
app.include_router(ai.router, prefix=API)
app.include_router(lti.admin_router, prefix=API)
app.include_router(modapi.admin_router, prefix=API)
app.include_router(privacy_api.router, prefix=API)
app.include_router(sso_api.auth_router, prefix=API)
app.include_router(sso_api.admin_router, prefix=API)
app.include_router(comments_api.workflow_router, prefix=API)
app.include_router(ext_api.keys_router, prefix=API)
app.include_router(ext_api.router, prefix=API)
app.include_router(mcp_api.router, prefix=API)


# Especificación propia de la API pública: sólo las rutas de /ext, con el
# esquema de autenticación por clave. La general (/openapi.json) incluye las
# del panel, que no son un contrato para terceros.
_EXT_OPENAPI: dict | None = None


@app.get(f"{API}/ext/openapi.json", include_in_schema=False)
async def ext_openapi():
    global _EXT_OPENAPI
    if _EXT_OPENAPI is None:
        from fastapi.openapi.utils import get_openapi

        spec = get_openapi(
            title="Encuestum — API pública", version="1.0.0",
            description=(
                "Leé encuestas, respuestas y resúmenes, y cargá invitados.\n\n"
                "Autenticación: `Authorization: Bearer enc_…` (o `X-Api-Key`). Las claves se crean "
                "en Ajustes → API (sólo administradores). Límite: 120 pedidos por minuto por clave."
            ),
            routes=ext_api.router.routes,
            servers=[{"url": f"{settings.public_api_base_url}{API}"}],
        )
        spec.setdefault("components", {}).setdefault("securitySchemes", {})["ApiKey"] = {
            "type": "http", "scheme": "bearer", "bearerFormat": "enc_…",
        }
        spec["security"] = [{"ApiKey": []}]
        _EXT_OPENAPI = spec
    return _EXT_OPENAPI


@app.get(f"{API}/ext/docs", include_in_schema=False)
async def ext_docs():
    from fastapi.openapi.docs import get_swagger_ui_html

    return get_swagger_ui_html(openapi_url=f"{API}/ext/openapi.json", title="Encuestum — API pública")

# Archivos subidos, servidos same-origin en /assets (streaming con Range desde
# disco o el bucket privado; responses/* con control de acceso). Ver routers/files.py.
if not settings.use_s3:
    os.makedirs(settings.asset_dir, exist_ok=True)
app.include_router(files.router)
# LTI 1.3: sin prefijo de versión — las URLs las guarda el LMS y deben ser estables.
app.include_router(lti.router)
# mod_encuestum (actividad nativa de Moodle): mismo criterio que /lti/ — las
# URLs quedan guardadas en los ajustes del plugin.
app.include_router(modapi.router)
# Encuestas bajo /api/v1/survey (contrato existente)
SURVEY = "/api/v1/survey"
app.include_router(public.router, prefix=SURVEY)
app.include_router(admin.router, prefix=SURVEY)
app.include_router(evaluation.router, prefix=SURVEY)
app.include_router(folders.router, prefix=SURVEY)
app.include_router(bank.router, prefix=SURVEY)
app.include_router(templates_api.router, prefix=SURVEY)
app.include_router(translate_api.router, prefix=SURVEY)
app.include_router(comments_api.router, prefix=SURVEY)
app.include_router(invitees_api.router, prefix=SURVEY)


@app.get("/api/health", tags=["ops"])
async def health():
    return {"status": "ok", "service": "encuestum", "version": APP_VERSION}


@app.get("/api/ready", tags=["ops"])
async def ready():
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception as exc:  # noqa: BLE001
        LOGGER.error("readiness check failed: %s", exc)
        return JSONResponse(status_code=503, content={"status": "not-ready"})
