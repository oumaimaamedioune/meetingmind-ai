"""Traitement des fichiers audio et vidéo avec ffmpeg (aucun shell, arguments en liste)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

from app.errors import MediaError


def ffmpeg_available() -> bool:
    return bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))


def _winget_ffmpeg_dir() -> str | None:
    """Retrouve le dossier d'un ffmpeg installé avec winget (Windows), même hors du PATH."""
    local = os.environ.get("LOCALAPPDATA")
    if not local:
        return None
    packages = Path(local) / "Microsoft" / "WinGet" / "Packages"
    if not packages.is_dir():
        return None
    for exe in packages.glob("*FFmpeg*/**/bin/ffmpeg.exe"):
        if (exe.parent / "ffprobe.exe").exists():
            return str(exe.parent)
    return None


def ensure_ffmpeg(configured_dir: str = "") -> str | None:
    """Rend ffmpeg et ffprobe utilisables par le service, sans dépendre du PATH du terminal.

    Ordre : déjà dans le PATH, puis FFMPEG_DIR, puis installation winget détectée.
    Retourne le dossier ajouté au PATH, ou None.
    """
    if ffmpeg_available():
        return None
    for folder in (configured_dir.strip(), _winget_ffmpeg_dir()):
        if folder and Path(folder).is_dir():
            os.environ["PATH"] = folder + os.pathsep + os.environ.get("PATH", "")
            if ffmpeg_available():
                return folder
    return None


def _run(cmd: list[str], timeout: int) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(  # noqa: S603 - arguments en liste, chemins générés par le serveur
            cmd, capture_output=True, text=True, timeout=timeout, check=False
        )
    except subprocess.TimeoutExpired:
        raise MediaError("Le traitement du fichier a pris trop de temps.") from None
    except FileNotFoundError:
        raise MediaError("ffmpeg n'est pas installé sur le serveur.") from None


def probe_audio_duration(path: Path, timeout: int = 60) -> float:
    """Durée en secondes ; lève MediaError si le fichier est illisible ou sans piste audio."""
    result = _run(
        [
            "ffprobe", "-v", "error", "-print_format", "json",
            "-show_format", "-show_streams", str(path),
        ],
        timeout,
    )  # fmt: skip
    if result.returncode != 0:
        raise MediaError("Fichier illisible ou format non pris en charge.")

    try:
        info = json.loads(result.stdout or "{}")
    except json.JSONDecodeError:
        raise MediaError("Fichier illisible ou format non pris en charge.") from None

    if not any(s.get("codec_type") == "audio" for s in info.get("streams", [])):
        raise MediaError("Aucune piste audio trouvée dans ce fichier.")

    try:
        return float(info["format"]["duration"])
    except (KeyError, TypeError, ValueError):
        raise MediaError("Durée du fichier introuvable.") from None


def extract_audio(src: Path, dst: Path, timeout: int) -> None:
    """Extrait la piste audio en mono 16 kHz, MP3 32 kb/s (environ 14 Mo par heure)."""
    result = _run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(src), "-vn", "-map", "0:a:0",
            "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k", str(dst),
        ],
        timeout,
    )  # fmt: skip
    if result.returncode != 0 or not dst.exists() or dst.stat().st_size == 0:
        raise MediaError("Impossible d'extraire l'audio de ce fichier.")
