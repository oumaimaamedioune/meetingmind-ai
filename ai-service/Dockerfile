FROM python:3.13-slim

# ffmpeg : extraction de l'audio des vidéos
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Le service ne tourne pas en administrateur
RUN useradd --create-home appuser
USER appuser

# Port par défaut ; les hébergeurs peuvent le changer avec la variable PORT
# (ex. 7860 sur Hugging Face Spaces).
ENV PORT=8000
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/health')" || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
