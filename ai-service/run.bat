@echo off
rem Lance le service d'analyse MeetingMind (Windows). Double-clic ou : .\run.bat
cd /d "%~dp0"
if not exist ".venv\Scripts\activate.bat" (
  echo Environnement .venv introuvable. Creez-le avec : py -3.13 -m venv .venv
  pause
  exit /b 1
)
call .venv\Scripts\activate.bat
uvicorn app.main:app --port 8000
pause
