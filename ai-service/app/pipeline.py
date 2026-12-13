"""Chaîne de traitement : fichier ou texte, transcription, analyse, vérification."""

import asyncio
import time
from pathlib import Path

from app.config import Settings
from app.errors import ApiError, LLMError, MediaError
from app.guards import apply_guards
from app.llm import LLM
from app.media import extract_audio, probe_audio_duration
from app.schemas import AnalysisResponse, Metriques


def _ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)


def read_text_file(path: Path) -> str:
    raw = path.read_bytes()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("latin-1")


async def analyze_text(
    transcript: str,
    llm: LLM,
    settings: Settings,
    meeting_date: str | None,
    *,
    audio_seconds: float | None = None,
    extraction_ms: int = 0,
    transcription_ms: int = 0,
    started: float | None = None,
) -> AnalysisResponse:
    transcript = transcript.strip()
    if len(transcript) < 20:
        raise ApiError(422, "La transcription est vide ou trop courte pour être analysée.")
    if len(transcript) > settings.max_transcript_chars:
        raise ApiError(413, "La transcription est trop longue.")

    begin = time.perf_counter()
    try:
        analyse = await asyncio.to_thread(llm.analyze, transcript, meeting_date)
    except LLMError as exc:
        raise ApiError(502, str(exc)) from exc
    analysis_ms = _ms(begin)

    report = apply_guards(analyse, transcript)
    total_ms = _ms(started) if started is not None else extraction_ms + transcription_ms + analysis_ms

    return AnalysisResponse(
        transcription=transcript,
        analyse=report.analyse,
        avertissements=report.warnings,
        elements_rejetes=report.rejected,
        metriques=Metriques(
            duree_audio_s=audio_seconds,
            duree_extraction_ms=extraction_ms,
            duree_transcription_ms=transcription_ms,
            duree_analyse_ms=analysis_ms,
            duree_totale_ms=total_ms,
        ),
    )


async def analyze_media(
    source: Path,
    workdir: Path,
    llm: LLM,
    settings: Settings,
    meeting_date: str | None,
) -> AnalysisResponse:
    started = time.perf_counter()

    try:
        begin = time.perf_counter()
        duration = await asyncio.to_thread(probe_audio_duration, source)
        if duration > settings.max_audio_minutes * 60:
            raise ApiError(413, f"Enregistrement trop long (maximum {settings.max_audio_minutes} minutes).")
        audio_path = workdir / "audio.mp3"
        await asyncio.to_thread(extract_audio, source, audio_path, settings.ffmpeg_timeout_s)
        extraction_ms = _ms(begin)
    except MediaError as exc:
        raise ApiError(422, str(exc)) from exc

    begin = time.perf_counter()
    try:
        transcript = await asyncio.to_thread(llm.transcribe, audio_path)
    except LLMError as exc:
        raise ApiError(502, str(exc)) from exc
    transcription_ms = _ms(begin)

    return await analyze_text(
        transcript,
        llm,
        settings,
        meeting_date,
        audio_seconds=round(duration, 1),
        extraction_ms=extraction_ms,
        transcription_ms=transcription_ms,
        started=started,
    )
