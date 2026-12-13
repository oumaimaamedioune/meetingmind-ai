"""Formats d'échange. `Analyse` est aussi le schéma JSON imposé à Gemini."""

from pydantic import BaseModel


class Decision(BaseModel):
    texte: str
    extrait: str


class Tache(BaseModel):
    description: str
    responsable: str | None
    echeance: str | None  # AAAA-MM-JJ
    extrait: str


class Analyse(BaseModel):
    resume: str
    decisions: list[Decision]
    taches: list[Tache]


class TextRequest(BaseModel):
    transcription: str
    date_reunion: str | None = None


class Metriques(BaseModel):
    duree_audio_s: float | None
    duree_extraction_ms: int
    duree_transcription_ms: int
    duree_analyse_ms: int
    duree_totale_ms: int


class AnalysisResponse(BaseModel):
    transcription: str
    analyse: Analyse
    avertissements: list[str]
    elements_rejetes: int
    metriques: Metriques
