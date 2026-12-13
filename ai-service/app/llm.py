"""Accès au modèle de langage : Gemini (réel) et FakeLLM (simulé, sans quota)."""

import logging
import re
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.config import Settings
from app.errors import LLMError
from app.prompts import ANALYSIS_SYSTEM, TRANSCRIBE_PROMPT, analysis_user_message
from app.schemas import Analyse, Decision, Tache

logger = logging.getLogger(__name__)

INLINE_AUDIO_LIMIT = 15 * 1024 * 1024  # au-delà, le fichier est envoyé via l'API Files
RETRYABLE_CODES = {429, 500, 502, 503, 504}


class LLM(Protocol):
    def transcribe(self, audio_path: Path) -> str: ...

    def analyze(self, transcript: str, meeting_date: str | None) -> Analyse: ...


def with_retry[T](
    call: Callable[[], T],
    attempts: int = 3,
    base_delay: float = 1.0,
    sleep: Callable[[float], None] = time.sleep,
) -> T:
    """Rejoue l'appel en cas d'erreur temporaire (quota, surcharge) avec une attente croissante."""
    for attempt in range(attempts):
        try:
            return call()
        except genai_errors.APIError as exc:
            if exc.code in RETRYABLE_CODES and attempt < attempts - 1:
                sleep(base_delay * 2**attempt)
                continue
            raise LLMError("Le service d'analyse est indisponible, réessayez dans un instant.") from exc
    raise LLMError("Le service d'analyse est indisponible.")  # pragma: no cover


class GeminiLLM:
    def __init__(self, api_key: str, model: str, client: Any | None = None) -> None:
        self.model = model
        self.client = client or genai.Client(api_key=api_key)

    def transcribe(self, audio_path: Path) -> str:
        uploaded = None
        if audio_path.stat().st_size <= INLINE_AUDIO_LIMIT:
            audio: Any = types.Part.from_bytes(data=audio_path.read_bytes(), mime_type="audio/mp3")
        else:
            uploaded = with_retry(
                lambda: self.client.files.upload(
                    file=str(audio_path), config=types.UploadFileConfig(mime_type="audio/mp3")
                )
            )
            audio = uploaded

        try:
            response = with_retry(
                lambda: self.client.models.generate_content(
                    model=self.model,
                    contents=[TRANSCRIBE_PROMPT, audio],
                    config=types.GenerateContentConfig(temperature=0),
                )
            )
        finally:
            if uploaded is not None and getattr(uploaded, "name", None):
                try:
                    self.client.files.delete(name=uploaded.name)
                except Exception:
                    # Nettoyage au mieux : l'échec ne doit pas bloquer la réponse.
                    logger.warning("Suppression du fichier temporaire Gemini impossible.")

        return (response.text or "").strip()

    def analyze(self, transcript: str, meeting_date: str | None) -> Analyse:
        response = with_retry(
            lambda: self.client.models.generate_content(
                model=self.model,
                contents=analysis_user_message(transcript, meeting_date),
                config=types.GenerateContentConfig(
                    system_instruction=ANALYSIS_SYSTEM,
                    response_mime_type="application/json",
                    response_schema=Analyse,
                    temperature=0,
                ),
            )
        )
        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, Analyse):
            return parsed
        try:
            return Analyse.model_validate_json(response.text or "")
        except ValidationError as exc:
            raise LLMError("La réponse de l'IA n'a pas le format attendu.") from exc


_MONTHS = {
    "janvier": 1, "février": 2, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6,
    "juillet": 7, "août": 8, "aout": 8, "septembre": 9, "octobre": 10, "novembre": 11,
    "décembre": 12, "decembre": 12,
}  # fmt: skip
_DATE_IN_TEXT = re.compile(r"(\d{1,2})\s+(" + "|".join(_MONTHS) + r")(?:\s+(\d{4}))?", re.IGNORECASE)
_SPEAKER = re.compile(r"^\s*([^:\n]{1,40}?)\s*:\s*(.+)$")


class FakeLLM:
    """IA simulée par des règles simples : démonstration, tests de charge et mesure de référence.

    Elle ne comprend pas le langage : elle repère quelques tournures (« nous avons décidé »,
    « je dois », « tu t'occupes de », « il faudrait ») et ne produit que des extraits exacts.
    """

    def __init__(self, audio_transcript: str = "Intervenant : Bonjour à tous.") -> None:
        self.audio_transcript = audio_transcript

    def transcribe(self, audio_path: Path) -> str:
        return self.audio_transcript

    @staticmethod
    def _due_date(text: str, meeting_date: str | None) -> str | None:
        match = _DATE_IN_TEXT.search(text)
        if not match:
            return None
        year = match.group(3) or (meeting_date or "")[:4]
        if not year.isdigit():
            return None
        month = _MONTHS[match.group(2).lower()]
        return f"{int(year):04d}-{month:02d}-{int(match.group(1)):02d}"

    def analyze(self, transcript: str, meeting_date: str | None) -> Analyse:
        decisions: list[Decision] = []
        tasks: list[Tache] = []

        for line in transcript.splitlines():
            speaker = _SPEAKER.match(line)
            if not speaker:
                continue
            who, text = speaker.group(1).strip(), speaker.group(2).strip()

            if re.search(r"\b(décidé|décidons|décidé)\b", text, re.IGNORECASE):
                decisions.append(Decision(texte=text.rstrip("."), extrait=text))

            own = re.search(r"\bje dois (.+?)(?: avant| d'ici|\.|$)", text, re.IGNORECASE)
            other = re.search(
                r"(\w+), tu t'occupes (?:du |de la |de l'|des |de )(.+?)(?: d'ici| avant|\.|$)",
                text,
                re.IGNORECASE,
            )
            maybe = re.search(
                r"\bil faudrait (?:aussi )?(?:penser à )?(.+?)(?:,| mais|\.|$)", text, re.IGNORECASE
            )

            if own:
                tasks.append(Tache(description=own.group(1).strip(), responsable=who,
                                   echeance=self._due_date(text, meeting_date), extrait=text))  # fmt: skip
            elif other:
                tasks.append(Tache(description=other.group(2).strip(), responsable=other.group(1),
                                   echeance=self._due_date(text, meeting_date), extrait=text))  # fmt: skip
            elif maybe:
                tasks.append(Tache(description=maybe.group(1).strip(), responsable=None,
                                   echeance=self._due_date(text, meeting_date), extrait=text))  # fmt: skip

        resume = "Résumé simulé : réunion analysée par des règles simples (mode démonstration)."
        return Analyse(resume=resume, decisions=decisions, taches=tasks)


def build_llm(settings: Settings) -> LLM:
    if settings.llm_backend == "fake":
        return FakeLLM()
    return GeminiLLM(api_key=settings.gemini_api_key, model=settings.gemini_model)
