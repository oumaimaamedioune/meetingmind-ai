import shutil
import subprocess
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import LLM, FakeLLM
from app.main import create_app

DATA = Path(__file__).parent / "data"
AUDIO_TRANSCRIPT = "Sara : Nous avons décidé de lancer la démo le 15 janvier 2027."

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg non installé")


def make_settings(**overrides) -> Settings:
    base = {
        "_env_file": None,
        "require_auth": False,
        "llm_backend": "fake",
        "rate_limit_per_hour": 0,
        "max_upload_mb": 1,
    }
    return Settings(**{**base, **overrides})


@pytest.fixture
def sample_transcript() -> str:
    return (DATA / "reunion_exemple.txt").read_text(encoding="utf-8")


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
def client_factory() -> Callable[..., Iterator[TestClient]]:
    @contextmanager
    def factory(llm: LLM | None = None, **settings_overrides) -> Iterator[TestClient]:
        app = create_app(
            make_settings(**settings_overrides), llm=llm or FakeLLM(audio_transcript=AUDIO_TRANSCRIPT)
        )
        with TestClient(app) as test_client:
            yield test_client

    return factory


@pytest.fixture
def client(client_factory) -> Iterator[TestClient]:
    with client_factory() as test_client:
        yield test_client


def _ffmpeg(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-v", "error", *args], check=True)


@pytest.fixture
def make_wav(tmp_path: Path) -> Callable[[], Path]:
    def build() -> Path:
        target = tmp_path / "son.wav"
        _ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=1", str(target)])
        return target

    return build


@pytest.fixture
def make_mp4(tmp_path: Path) -> Callable[[bool], Path]:
    def build(with_audio: bool) -> Path:
        target = tmp_path / ("avec_audio.mp4" if with_audio else "sans_audio.mp4")
        args = ["-f", "lavfi", "-i", "testsrc=duration=1:size=64x64:rate=5"]
        if with_audio:
            args += ["-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest"]
        _ffmpeg([*args, "-pix_fmt", "yuv420p", str(target)])
        return target

    return build


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
