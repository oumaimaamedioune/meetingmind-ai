"""Configuration du service, lue depuis les variables d'environnement ou le fichier .env."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Authentification : les jetons envoyés par l'interface sont vérifiés auprès de Supabase.
    supabase_url: str = ""
    supabase_anon_key: str = ""
    require_auth: bool = True

    # IA : "gemini" (réel) ou "fake" (simulé, sans quota : démonstration, tests de charge).
    llm_backend: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.6-flash"

    # CORS : origines autorisées à appeler le service depuis le navigateur (séparées par des virgules).
    allowed_origins: str = "http://localhost:3000"

    # Limites
    max_upload_mb: int = 100
    max_audio_minutes: int = 120
    max_transcript_chars: int = 400_000
    rate_limit_per_hour: int = 30  # analyses par utilisateur et par heure ; 0 = désactivé
    ffmpeg_timeout_s: int = 600
    # Dossier contenant ffmpeg et ffprobe, si ces programmes ne sont pas dans le PATH.
    # Sous Windows, le service retrouve tout seul une installation faite avec winget.
    ffmpeg_dir: str = ""

    # Monitoring : /metrics (Prometheus). Si METRICS_TOKEN est défini, il faut l'envoyer
    # dans l'en-tête « Authorization: Bearer <jeton> ». Mettre METRICS_ENABLED=false pour le couper.
    metrics_enabled: bool = True
    metrics_token: str = ""

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024
