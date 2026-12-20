"""Service FastAPI de MeetingMind AI : transforme une réunion en compte rendu structuré."""

import secrets
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import anyio
import httpx
from fastapi import APIRouter, Depends, FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from app.auth import AuthUser, current_user
from app.config import Settings
from app.errors import ApiError
from app.guards import valid_iso_date
from app.llm import LLM, build_llm
from app.media import ensure_ffmpeg, ffmpeg_available
from app.metrics import Metrics
from app.pipeline import analyze_media, analyze_text, read_text_file
from app.ratelimit import SlidingWindowLimiter
from app.schemas import AnalysisResponse, TextRequest

__version__ = "0.1.0"

ALLOWED_EXTENSIONS = {".txt", ".mp3", ".wav", ".mp4"}
CHUNK = 1024 * 1024

router = APIRouter()


def _check_date(value: str | None) -> str | None:
    value = (value or "").strip() or None
    if value and not valid_iso_date(value):
        raise ApiError(422, "La date de la réunion doit avoir le format AAAA-MM-JJ.")
    return value


async def _save_upload(upload: UploadFile, dest: Path, max_bytes: int) -> None:
    size = 0
    async with await anyio.open_file(dest, "wb") as out:
        while chunk := await upload.read(CHUNK):
            size += len(chunk)
            if size > max_bytes:
                raise ApiError(413, f"Fichier trop volumineux (maximum {max_bytes // CHUNK} Mo).")
            await out.write(chunk)
    if size == 0:
        raise ApiError(422, "Le fichier est vide.")


@router.get("/health")
async def health() -> dict[str, str | bool]:
    # « ffmpeg » indique si l'extraction audio des vidéos est possible sur ce serveur.
    return {"status": "ok", "version": __version__, "ffmpeg": ffmpeg_available()}


@router.get("/metrics", include_in_schema=False)
async def metrics_endpoint(request: Request) -> Response:
    """Métriques au format Prometheus (lues par Prometheus, affichées par Grafana)."""
    settings: Settings = request.app.state.settings
    if not settings.metrics_enabled:
        raise ApiError(404, "Not Found")
    if settings.metrics_token:
        expected = f"Bearer {settings.metrics_token}"
        given = request.headers.get("authorization", "")
        if not secrets.compare_digest(given.encode(), expected.encode()):
            raise ApiError(401, "Jeton de métriques invalide.")
    body, content_type = request.app.state.metrics.render()
    return Response(content=body, media_type=content_type)


@router.post("/analyze/text", response_model=AnalysisResponse)
async def analyze_from_text(
    body: TextRequest, request: Request, user: Annotated[AuthUser, Depends(current_user)]
) -> AnalysisResponse:
    request.app.state.limiter.check(user.id)
    response = await analyze_text(
        body.transcription,
        request.app.state.llm,
        request.app.state.settings,
        _check_date(body.date_reunion),
    )
    request.app.state.metrics.observe_analysis("texte", response)
    return response


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_from_file(
    request: Request,
    file: Annotated[UploadFile, File()],
    user: Annotated[AuthUser, Depends(current_user)],
    date_reunion: Annotated[str | None, Form()] = None,
) -> AnalysisResponse:
    settings: Settings = request.app.state.settings
    llm: LLM = request.app.state.llm

    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ApiError(415, "Format non accepté. Utilisez MP4, MP3, WAV ou TXT.")
    meeting_date = _check_date(date_reunion)

    request.app.state.limiter.check(user.id)

    with tempfile.TemporaryDirectory(prefix="meetingmind-") as tmp:
        workdir = Path(tmp)
        source = workdir / f"upload{extension}"  # nom généré par le serveur, jamais celui du client
        await _save_upload(file, source, settings.max_upload_bytes)

        if extension == ".txt":
            response = await analyze_text(read_text_file(source), llm, settings, meeting_date)
        else:
            response = await analyze_media(source, workdir, llm, settings, meeting_date)
        request.app.state.metrics.observe_analysis(extension.lstrip("."), response)
        return response


def create_app(settings: Settings | None = None, llm: LLM | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.require_auth and not (settings.supabase_url and settings.supabase_anon_key):
            raise RuntimeError("SUPABASE_URL et SUPABASE_ANON_KEY sont obligatoires (REQUIRE_AUTH=true).")
        if llm is None and settings.llm_backend == "gemini" and not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY est obligatoire (ou LLM_BACKEND=fake pour la démonstration).")
        ensure_ffmpeg(settings.ffmpeg_dir)
        app.state.llm = llm or build_llm(settings)
        async with httpx.AsyncClient(timeout=10) as client:
            app.state.http = client
            yield

    app = FastAPI(title="MeetingMind AI service", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.limiter = SlidingWindowLimiter(settings.rate_limit_per_hour, 3600)
    app.state.metrics = metrics = Metrics()

    @app.middleware("http")
    async def instrument(request: Request, call_next):
        if request.url.path == "/metrics":  # on ne mesure pas la lecture des métriques elles-mêmes
            return await call_next(request)
        metrics.in_progress.inc()
        started = time.perf_counter()
        status = 500  # si une exception non gérée remonte
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            route = request.scope.get("route")
            path = route.path if route else "inconnue"  # jamais l'adresse brute : peu de séries
            metrics.http_requests.labels(request.method, path, str(status)).inc()
            metrics.http_duration.labels(request.method, path).observe(time.perf_counter() - started)
            metrics.in_progress.dec()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(ApiError)
    async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    app.include_router(router)
    return app


app = create_app()
