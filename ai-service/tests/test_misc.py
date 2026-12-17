import os

import pytest
from fastapi.testclient import TestClient

from app.errors import ApiError, MediaError
from app.main import create_app
from app.media import extract_audio, probe_audio_duration
from app.pipeline import read_text_file
from app.ratelimit import SlidingWindowLimiter
from tests.conftest import make_settings, needs_ffmpeg


def test_rate_limiter_window_expires():
    now = [0.0]
    limiter = SlidingWindowLimiter(2, 60, clock=lambda: now[0])

    limiter.check("a")
    limiter.check("a")
    with pytest.raises(ApiError) as error:
        limiter.check("a")
    assert error.value.status_code == 429

    limiter.check("b")  # un autre utilisateur n'est pas bloqué
    now[0] = 61.0
    limiter.check("a")  # la fenêtre est passée


def test_rate_limiter_disabled_when_limit_is_zero():
    limiter = SlidingWindowLimiter(0, 60)
    for _ in range(100):
        limiter.check("a")


def test_read_text_file_handles_bom_and_latin1(tmp_path):
    utf8 = tmp_path / "a.txt"
    utf8.write_bytes("﻿bonjour é".encode())
    latin = tmp_path / "b.txt"
    latin.write_bytes("café".encode("latin-1"))

    assert read_text_file(utf8) == "bonjour é"
    assert read_text_file(latin) == "café"


@needs_ffmpeg
def test_probe_and_extract_audio(tmp_path, make_wav):
    source = make_wav()
    assert probe_audio_duration(source) == pytest.approx(1.0, abs=0.1)

    target = tmp_path / "sortie.mp3"
    extract_audio(source, target, timeout=60)
    assert target.stat().st_size > 0


@needs_ffmpeg
def test_probe_rejects_garbage(tmp_path):
    garbage = tmp_path / "x.mp3"
    garbage.write_bytes(b"pas de l'audio" * 20)
    with pytest.raises(MediaError):
        probe_audio_duration(garbage)


@needs_ffmpeg
def test_extract_fails_on_garbage(tmp_path):
    garbage = tmp_path / "x.mp3"
    garbage.write_bytes(b"pas de l'audio" * 20)
    with pytest.raises(MediaError):
        extract_audio(garbage, tmp_path / "out.mp3", timeout=60)


def test_missing_ffmpeg_gives_clear_error(tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path))
    with pytest.raises(MediaError, match="ffmpeg"):
        probe_audio_duration(tmp_path / "x.mp3")


def test_startup_requires_auth_configuration():
    app = create_app(make_settings(require_auth=True))
    with pytest.raises(RuntimeError, match="SUPABASE_URL"), TestClient(app):
        pass


def test_startup_requires_gemini_key():
    app = create_app(make_settings(llm_backend="gemini", gemini_api_key=""))
    with pytest.raises(RuntimeError, match="GEMINI_API_KEY"), TestClient(app):
        pass


def test_ensure_ffmpeg_uses_configured_dir(tmp_path, monkeypatch):
    import shutil

    from app import media

    suffix = ".exe" if os.name == "nt" else ""  # sous Windows, un programme doit finir par .exe
    for name in ("ffmpeg", "ffprobe"):
        exe = tmp_path / f"{name}{suffix}"
        exe.write_text("#!/bin/sh\n")
        exe.chmod(0o755)
    monkeypatch.setenv("PATH", "/nonexistent")
    monkeypatch.delenv("LOCALAPPDATA", raising=False)  # ignore un vrai ffmpeg installé avec winget
    assert not media.ffmpeg_available()
    assert media.ensure_ffmpeg(str(tmp_path)) == str(tmp_path)
    assert shutil.which("ffmpeg") is not None
    assert media.ensure_ffmpeg(str(tmp_path)) is None  # déjà disponible


def test_ensure_ffmpeg_returns_none_when_nothing_found(tmp_path, monkeypatch):
    from app import media

    monkeypatch.setenv("PATH", "/nonexistent")
    monkeypatch.delenv("LOCALAPPDATA", raising=False)
    assert media.ensure_ffmpeg(str(tmp_path / "absent")) is None
    assert not media.ffmpeg_available()


def test_health_reports_ffmpeg_status(client):
    assert isinstance(client.get("/health").json()["ffmpeg"], bool)


def test_winget_install_is_detected(tmp_path, monkeypatch):
    from app import media

    bin_dir = (
        tmp_path / "Microsoft" / "WinGet" / "Packages" / "Gyan.FFmpeg_x" / "ffmpeg-9.1-full_build" / "bin"
    )
    bin_dir.mkdir(parents=True)
    (bin_dir / "ffmpeg.exe").write_text("")
    (bin_dir / "ffprobe.exe").write_text("")
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert media._winget_ffmpeg_dir() == str(bin_dir)
