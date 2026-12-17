"""Tests de l'endpoint /metrics et des métriques métier."""

import re

from tests.conftest import needs_ffmpeg


def metric_value(text: str, name: str, **labels: str) -> float:
    """Lit la valeur d'une série dans le texte Prometheus (0 si la série n'existe pas encore)."""
    wanted = ",".join(f'{k}="{v}"' for k, v in sorted(labels.items()))
    for line in text.splitlines():
        match = re.fullmatch(rf"{re.escape(name)}(?:\{{(.*)\}})? (\S+)", line)
        if match and ",".join(sorted((match.group(1) or "").split(","))) == (wanted or ""):
            return float(match.group(2))
    return 0.0


def test_metrics_endpoint_format(client):
    response = client.get("/metrics")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert "# TYPE meetingmind_http_requests_total counter" in response.text


def test_http_requests_are_counted_by_route(client):
    client.get("/health")
    client.get("/health")
    text = client.get("/metrics").text
    assert (
        metric_value(text, "meetingmind_http_requests_total", method="GET", route="/health", status="200")
        == 2
    )


def test_metrics_endpoint_does_not_count_itself(client):
    client.get("/metrics")
    text = client.get("/metrics").text
    assert 'route="/metrics"' not in text


def test_unknown_paths_share_one_label(client):
    client.get("/n-existe-pas-1")
    client.get("/n-existe-pas-2")
    text = client.get("/metrics").text
    assert "n-existe-pas" not in text
    assert (
        metric_value(text, "meetingmind_http_requests_total", method="GET", route="inconnue", status="404")
        == 2
    )


def test_text_analysis_is_measured(client, sample_transcript):
    response = client.post("/analyze/text", json={"transcription": sample_transcript})
    assert response.status_code == 200
    text = client.get("/metrics").text
    assert metric_value(text, "meetingmind_analyses_total", source="texte") == 1
    assert metric_value(text, "meetingmind_analysis_stage_seconds_count", stage="analyse") == 1
    # le texte n'a ni extraction audio ni transcription : ces étapes ne sont pas comptées
    assert metric_value(text, "meetingmind_analysis_stage_seconds_count", stage="extraction") == 0


def test_errors_are_counted_with_their_status(client):
    client.post("/analyze/text", json={"transcription": "trop court"})
    text = client.get("/metrics").text
    assert (
        metric_value(
            text, "meetingmind_http_requests_total", method="POST", route="/analyze/text", status="422"
        )
        == 1
    )
    assert metric_value(text, "meetingmind_analyses_total", source="texte") == 0


def test_guard_rejections_are_counted(client_factory):
    from app.llm import FakeLLM
    from app.schemas import Analyse, Decision

    class Inventing(FakeLLM):
        def analyze(self, transcript, meeting_date):
            return Analyse(
                resume="Résumé.",
                decisions=[
                    Decision(texte="Décision inventée", extrait="phrase qui n'existe pas du tout ici")
                ],
                taches=[],
            )

    with client_factory(llm=Inventing()) as client:
        client.post(
            "/analyze/text", json={"transcription": "Sara : on se voit lundi pour la démo du projet."}
        )
        text = client.get("/metrics").text
    assert metric_value(text, "meetingmind_guard_rejected_total") == 1
    assert metric_value(text, "meetingmind_guard_warnings_total") == 1


def test_metrics_can_be_disabled(client_factory):
    with client_factory(metrics_enabled=False) as client:
        assert client.get("/metrics").status_code == 404


def test_metrics_token_is_enforced(client_factory):
    with client_factory(metrics_token="secret") as client:
        assert client.get("/metrics").status_code == 401
        assert client.get("/metrics", headers={"Authorization": "Bearer faux"}).status_code == 401
        assert client.get("/metrics", headers={"Authorization": "Bearer secret"}).status_code == 200


@needs_ffmpeg
def test_media_analysis_counts_audio_and_stages(client, make_wav):
    wav = make_wav()
    response = client.post("/analyze", files={"file": ("son.wav", wav.read_bytes(), "audio/wav")})
    assert response.status_code == 200
    text = client.get("/metrics").text
    assert metric_value(text, "meetingmind_analyses_total", source="wav") == 1
    assert metric_value(text, "meetingmind_audio_seconds_processed_total") > 0
