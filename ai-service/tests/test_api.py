from pathlib import Path

from app.errors import LLMError
from app.llm import FakeLLM
from tests.conftest import needs_ffmpeg


def post_file(client, name: str, content: bytes, **data):
    return client.post("/analyze", files={"file": (name, content)}, data=data)


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_analyze_text_extracts_decisions_tasks_owners_and_dates(client, sample_transcript):
    response = client.post(
        "/analyze/text", json={"transcription": sample_transcript, "date_reunion": "2026-12-03"}
    )
    assert response.status_code == 200
    body = response.json()

    assert len(body["analyse"]["decisions"]) == 2
    tasks = {t["description"]: t for t in body["analyse"]["taches"]}
    assert len(tasks) == 3

    tests_task = tasks["écrire les tests automatiques de l'API"]
    assert tests_task["responsable"] == "Salma"
    assert tests_task["echeance"] == "2026-12-11"

    deploy_task = tasks["déploiement sur Vercel"]
    assert deploy_task["responsable"] == "Youssef"
    assert deploy_task["echeance"] == "2026-12-18"

    # Rien n'est inventé : sans responsable ni date cités, les champs restent vides.
    presentation = tasks["préparer la présentation"]
    assert presentation["responsable"] is None
    assert presentation["echeance"] is None

    assert body["elements_rejetes"] == 0
    assert body["metriques"]["duree_totale_ms"] >= 0


def test_analyze_text_rejects_short_transcript(client):
    response = client.post("/analyze/text", json={"transcription": "Bonjour"})
    assert response.status_code == 422


def test_analyze_text_rejects_invalid_meeting_date(client, sample_transcript):
    response = client.post(
        "/analyze/text", json={"transcription": sample_transcript, "date_reunion": "12/03/2026"}
    )
    assert response.status_code == 422


def test_analyze_text_rejects_too_long_transcript(client_factory, sample_transcript):
    with client_factory(max_transcript_chars=50) as client:
        response = client.post("/analyze/text", json={"transcription": sample_transcript})
    assert response.status_code == 413


def test_upload_txt_file(client, sample_transcript):
    response = post_file(client, "reunion.txt", sample_transcript.encode(), date_reunion="2026-12-03")
    assert response.status_code == 200
    assert len(response.json()["analyse"]["taches"]) == 3


def test_upload_txt_latin1_file(client):
    text = "Sara : Nous avons décidé de lancer la démo en janvier prochain."
    response = post_file(client, "reunion.txt", text.encode("latin-1"))
    assert response.status_code == 200
    assert len(response.json()["analyse"]["decisions"]) == 1


def test_upload_rejects_unknown_extension(client):
    assert post_file(client, "virus.exe", b"MZ....").status_code == 415
    assert post_file(client, "notes.pdf", b"%PDF").status_code == 415


def test_upload_rejects_empty_file(client):
    assert post_file(client, "vide.txt", b"").status_code == 422


def test_upload_rejects_oversized_file(client):
    response = post_file(client, "gros.txt", b"a" * (1024 * 1024 + 10))
    assert response.status_code == 413


def test_upload_rejects_invalid_meeting_date(client, sample_transcript):
    response = post_file(client, "reunion.txt", sample_transcript.encode(), date_reunion="demain")
    assert response.status_code == 422


@needs_ffmpeg
def test_upload_wav_runs_extraction_and_analysis(client, make_wav):
    response = post_file(client, "reunion.wav", Path(make_wav()).read_bytes(), date_reunion="2026-12-03")
    assert response.status_code == 200
    body = response.json()
    assert body["metriques"]["duree_audio_s"] == 1.0
    assert body["metriques"]["duree_extraction_ms"] >= 0
    assert len(body["analyse"]["decisions"]) == 1


@needs_ffmpeg
def test_upload_mp4_with_audio(client, make_mp4):
    response = post_file(client, "reunion.mp4", make_mp4(True).read_bytes())
    assert response.status_code == 200


@needs_ffmpeg
def test_upload_mp4_without_audio_track_is_rejected(client, make_mp4):
    response = post_file(client, "muet.mp4", make_mp4(False).read_bytes())
    assert response.status_code == 422
    assert "audio" in response.json()["detail"].lower()


@needs_ffmpeg
def test_upload_corrupted_media_is_rejected(client):
    response = post_file(client, "casse.mp3", b"ceci n'est pas un fichier audio" * 50)
    assert response.status_code == 422


@needs_ffmpeg
def test_upload_audio_longer_than_limit_is_rejected(client_factory, make_wav):
    with client_factory(max_audio_minutes=0) as client:
        response = post_file(client, "long.wav", make_wav().read_bytes())
    assert response.status_code == 413


def test_llm_failure_returns_502(client_factory, sample_transcript):
    class BrokenLLM(FakeLLM):
        def analyze(self, transcript, meeting_date):
            raise LLMError("Le service d'analyse est indisponible, réessayez dans un instant.")

    with client_factory(llm=BrokenLLM()) as client:
        response = client.post("/analyze/text", json={"transcription": sample_transcript})
    assert response.status_code == 502
    assert "indisponible" in response.json()["detail"]


@needs_ffmpeg
def test_transcription_failure_returns_502(client_factory, make_wav):
    class BrokenLLM(FakeLLM):
        def transcribe(self, audio_path):
            raise LLMError("Le service d'analyse est indisponible.")

    with client_factory(llm=BrokenLLM()) as client:
        response = post_file(client, "reunion.wav", make_wav().read_bytes())
    assert response.status_code == 502


def test_invented_items_are_rejected_by_guards(client_factory, sample_transcript):
    """Une IA qui invente une tâche et un responsable : les garde-fous les écartent."""
    from app.schemas import Analyse, Tache

    class InventiveLLM(FakeLLM):
        def analyze(self, transcript, meeting_date):
            return Analyse(
                resume="Résumé",
                decisions=[],
                taches=[
                    Tache(
                        description="Embaucher un développeur",
                        responsable="Karim",
                        echeance="2026-12-24",
                        extrait="Karim doit embaucher un développeur avant Noël.",
                    )
                ],
            )

    with client_factory(llm=InventiveLLM()) as client:
        body = client.post("/analyze/text", json={"transcription": sample_transcript}).json()
    assert body["analyse"]["taches"] == []
    assert body["elements_rejetes"] == 1
    assert body["avertissements"]


def test_rate_limit(client_factory, sample_transcript):
    with client_factory(rate_limit_per_hour=2) as client:
        statuses = [
            client.post("/analyze/text", json={"transcription": sample_transcript}).status_code
            for _ in range(3)
        ]
    assert statuses == [200, 200, 429]


def test_authentication_required(client_factory, sample_transcript):
    with client_factory(
        require_auth=True, supabase_url="https://exemple.supabase.co", supabase_anon_key="cle"
    ) as client:
        assert client.post("/analyze/text", json={"transcription": sample_transcript}).status_code == 401
        bad_scheme = client.post(
            "/analyze/text",
            json={"transcription": sample_transcript},
            headers={"Authorization": "Basic abc"},
        )
        assert bad_scheme.status_code == 401
        assert client.get("/health").status_code == 200  # la santé reste publique


def test_cors_allows_configured_origin_only(client_factory):
    with client_factory(allowed_origins="http://localhost:3000") as client:
        allowed = client.options(
            "/analyze",
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"},
        )
        denied = client.options(
            "/analyze",
            headers={"Origin": "http://autre-site.com", "Access-Control-Request-Method": "POST"},
        )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "access-control-allow-origin" not in denied.headers
