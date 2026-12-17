"""Métriques Prometheus : ce que le service expose sur /metrics pour le monitoring (Grafana).

Un registre est créé pour chaque application, ce qui garde les tests indépendants.
Les étiquettes (labels) restent peu nombreuses pour ne pas faire exploser le nombre de séries :
la route est le modèle d'adresse (/analyze), jamais l'adresse réelle.
"""

from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)

from app.schemas import AnalysisResponse

# Durées HTTP : de 5 ms (texte, IA simulée) à 2 min (vidéo + Gemini).
_HTTP_BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120)
_STAGE_BUCKETS = (0.01, 0.05, 0.1, 0.5, 1, 2.5, 5, 10, 20, 40, 60, 120)


class Metrics:
    def __init__(self) -> None:
        self.registry = CollectorRegistry()
        self.http_requests = Counter(
            "meetingmind_http_requests_total",
            "Requêtes HTTP reçues",
            ["method", "route", "status"],
            registry=self.registry,
        )
        self.http_duration = Histogram(
            "meetingmind_http_request_duration_seconds",
            "Durée de traitement des requêtes HTTP",
            ["method", "route"],
            buckets=_HTTP_BUCKETS,
            registry=self.registry,
        )
        self.in_progress = Gauge(
            "meetingmind_http_requests_in_progress",
            "Requêtes en cours de traitement",
            registry=self.registry,
        )
        self.analyses = Counter(
            "meetingmind_analyses_total",
            "Réunions analysées avec succès, par type de source",
            ["source"],
            registry=self.registry,
        )
        self.stage_duration = Histogram(
            "meetingmind_analysis_stage_seconds",
            "Durée de chaque étape de l'analyse (extraction audio, transcription, analyse IA)",
            ["stage"],
            buckets=_STAGE_BUCKETS,
            registry=self.registry,
        )
        self.audio_seconds = Counter(
            "meetingmind_audio_seconds_processed_total",
            "Secondes d'audio traitées",
            registry=self.registry,
        )
        self.guard_rejected = Counter(
            "meetingmind_guard_rejected_total",
            "Éléments (décisions, tâches) rejetés par les garde-fous anti-invention",
            registry=self.registry,
        )
        self.guard_warnings = Counter(
            "meetingmind_guard_warnings_total",
            "Avertissements émis par les garde-fous (rejets et corrections)",
            registry=self.registry,
        )

    def observe_analysis(self, source: str, response: AnalysisResponse) -> None:
        """Enregistre une analyse réussie : type de source, durée des étapes, rejets des garde-fous."""
        m = response.metriques
        self.analyses.labels(source=source).inc()
        self.stage_duration.labels(stage="analyse").observe(m.duree_analyse_ms / 1000)
        if m.duree_audio_s is not None:  # fichier audio ou vidéo : extraction et transcription ont eu lieu
            self.stage_duration.labels(stage="extraction").observe(m.duree_extraction_ms / 1000)
            self.stage_duration.labels(stage="transcription").observe(m.duree_transcription_ms / 1000)
        if m.duree_audio_s:
            self.audio_seconds.inc(m.duree_audio_s)
        self.guard_rejected.inc(response.elements_rejetes)
        self.guard_warnings.inc(len(response.avertissements))

    def render(self) -> tuple[bytes, str]:
        return generate_latest(self.registry), CONTENT_TYPE_LATEST
