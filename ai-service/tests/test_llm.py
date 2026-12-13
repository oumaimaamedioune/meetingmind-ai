import json
from types import SimpleNamespace

import pytest
from google.genai import errors as genai_errors

import app.llm as llm_module
from app.config import Settings
from app.errors import LLMError
from app.llm import FakeLLM, GeminiLLM, build_llm, with_retry
from app.schemas import Analyse

ANALYSE = Analyse(resume="Résumé", decisions=[], taches=[])


class FakeModels:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


class FakeFiles:
    def __init__(self):
        self.uploaded = []
        self.deleted = []

    def upload(self, **kwargs):
        self.uploaded.append(kwargs)
        return SimpleNamespace(name="files/abc")

    def delete(self, name):
        self.deleted.append(name)


def make_gemini(responses):
    client = SimpleNamespace(models=FakeModels(responses), files=FakeFiles())
    return GeminiLLM(api_key="x", model="modele-test", client=client), client


def api_error(code: int) -> genai_errors.APIError:
    return genai_errors.APIError(code, {"error": {"message": "erreur"}})


def test_analyze_uses_structured_output():
    gemini, client = make_gemini([SimpleNamespace(parsed=ANALYSE, text="")])
    assert gemini.analyze("transcription", "2026-12-03") == ANALYSE

    call = client.models.calls[0]
    assert call["model"] == "modele-test"
    assert "2026-12-03" in call["contents"]
    assert call["config"].response_mime_type == "application/json"
    assert call["config"].temperature == 0


def test_analyze_falls_back_to_json_text():
    gemini, _ = make_gemini([SimpleNamespace(parsed=None, text=json.dumps(ANALYSE.model_dump()))])
    assert gemini.analyze("transcription", None) == ANALYSE


def test_analyze_invalid_json_raises_llm_error():
    gemini, _ = make_gemini([SimpleNamespace(parsed=None, text="pas du json")])
    with pytest.raises(LLMError):
        gemini.analyze("transcription", None)


def test_transcribe_small_file_is_sent_inline(tmp_path):
    audio = tmp_path / "audio.mp3"
    audio.write_bytes(b"ID3fake")
    gemini, client = make_gemini([SimpleNamespace(text="  Sara : Bonjour.  ")])

    assert gemini.transcribe(audio) == "Sara : Bonjour."
    assert client.files.uploaded == []


def test_transcribe_large_file_uses_files_api_and_cleans_up(tmp_path, monkeypatch):
    monkeypatch.setattr(llm_module, "INLINE_AUDIO_LIMIT", 0)
    audio = tmp_path / "audio.mp3"
    audio.write_bytes(b"ID3fake")
    gemini, client = make_gemini([SimpleNamespace(text="Texte")])

    assert gemini.transcribe(audio) == "Texte"
    assert len(client.files.uploaded) == 1
    assert client.files.deleted == ["files/abc"]


def test_transcribe_cleanup_failure_does_not_break_result(tmp_path, monkeypatch):
    monkeypatch.setattr(llm_module, "INLINE_AUDIO_LIMIT", 0)
    audio = tmp_path / "audio.mp3"
    audio.write_bytes(b"ID3fake")
    gemini, client = make_gemini([SimpleNamespace(text="Texte")])

    def failing_delete(name):
        raise RuntimeError("suppression impossible")

    client.files.delete = failing_delete
    assert gemini.transcribe(audio) == "Texte"


def test_retry_on_temporary_errors_then_success():
    sleeps = []
    answers = [api_error(429), api_error(503), "ok"]

    def call():
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    assert with_retry(call, sleep=sleeps.append) == "ok"
    assert sleeps == [1.0, 2.0]  # attente croissante


def test_retry_gives_up_after_all_attempts():
    def call():
        raise api_error(503)

    with pytest.raises(LLMError):
        with_retry(call, attempts=2, sleep=lambda _: None)


def test_no_retry_on_permanent_error():
    sleeps = []

    def call():
        raise api_error(400)

    with pytest.raises(LLMError):
        with_retry(call, sleep=sleeps.append)
    assert sleeps == []


def test_fake_llm_dates_use_meeting_year_when_missing():
    llm = FakeLLM()
    transcript = "Salma : Je dois finir le rapport avant le 5 mars."
    assert llm.analyze(transcript, "2027-01-10").taches[0].echeance == "2027-03-05"
    assert llm.analyze(transcript, None).taches[0].echeance is None


def test_fake_llm_ignores_lines_without_speaker():
    assert FakeLLM().analyze("Il faudrait tout refaire.\n", None).taches == []


def test_build_llm_selects_backend():
    assert isinstance(build_llm(Settings(_env_file=None, llm_backend="fake")), FakeLLM)
    gemini = build_llm(Settings(_env_file=None, llm_backend="gemini", gemini_api_key="x"))
    assert isinstance(gemini, GeminiLLM)
