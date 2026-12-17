# MeetingMind AI : service d'analyse (FastAPI)

Reçoit un fichier (.mp4, .mp3, .wav, .txt) ou un texte, en tire l'audio avec FFmpeg, transcrit puis analyse avec Gemini, et renvoie un **brouillon** : résumé, décisions, tâches (responsable, échéance). Rien n'est inventé : chaque élément doit être appuyé par un extrait exact de la transcription, sinon il est rejeté (`app/guards.py`). Le service ne stocke rien : l'interface Next.js enregistre les résultats validés dans Supabase.

## Lancer en local
```bash
cd ai-service
python -m venv .venv && .venv\Scripts\activate        # Windows (Linux/Mac : source .venv/bin/activate)
pip install -r requirements-dev.txt
copy .env.example .env                                  # puis renseigner les valeurs
uvicorn app.main:app --reload --port 8000               # docs : http://localhost:8000/docs
```
FFmpeg doit être installé (`ffmpeg -version`). Sans clé Gemini, tester avec `LLM_BACKEND=fake REQUIRE_AUTH=false`.

## Routes
| Route | Rôle |
|---|---|
| `GET /health` | état du service |
| `GET /metrics` | métriques Prometheus (jeton optionnel : `METRICS_TOKEN`, coupable : `METRICS_ENABLED=false`) |
| `POST /analyze/text` | JSON `{transcription, date_reunion?}` |
| `POST /analyze` | fichier (multipart) + `date_reunion?` |

Authentification : en-tête `Authorization: Bearer <jeton Supabase>` ; seul un utilisateur rattaché à une entreprise est accepté.

## Qualité
```bash
ruff check . && ruff format --check .      # style
pytest                                       # tests + couverture (coverage.xml pour Sonar)
```
## Test de charge (k6)
```bash
LLM_BACKEND=fake REQUIRE_AUTH=false RATE_LIMIT_PER_HOUR=0 uvicorn app.main:app --port 8000
k6 run loadtest/k6-analyze-text.js
```
## Test de charge (JMeter)
Même scénario que k6, avec un rapport HTML (JMeter 5.6 et Java 17 requis) :
```bash
jmeter -n -t loadtest/jmeter-analyze-text.jmx -l results.jtl -e -o rapport-jmeter
python loadtest/check_jmeter.py results.jtl --max-error-rate 0.01 --max-p95-ms 500
```
Paramètres : `-Jhost=… -Jport=… -Jusers=20 -Jramp=20 -Jduration=60`. Le rapport s'ouvre avec `rapport-jmeter/index.html`.
La CI exécute ce test et conserve le rapport (artefact `rapport-jmeter`).

## Monitoring (Prometheus + Grafana)
Le service expose `/metrics` : requêtes et durées par route, requêtes en cours, analyses par type de fichier,
durée de chaque étape (extraction audio, transcription, analyse), éléments rejetés par les garde-fous.
Depuis la racine du projet : `docker compose up --build`, puis Grafana sur http://localhost:3001
(tableau de bord « MeetingMind AI »), Prometheus sur http://localhost:9090. Lancer un test de charge
pendant ce temps fait bouger les courbes.

## Évaluation et MLflow
```bash
python -m evaluation.evaluate                          # IA simulée
python -m evaluation.evaluate --backend gemini --mlflow
mlflow ui --backend-store-uri sqlite:///evaluation/mlflow.db
```
Mesures : précision / rappel / F1 des tâches et décisions, exactitude des responsables et échéances, taux d'éléments rejetés, latence. Le jeu annoté (`evaluation/dataset`) ne contient que 2 réunions : à enrichir avec de vraies réunions.

## Docker
```bash
docker build -t meetingmind-ai-service .
docker run -p 8000:8000 --env-file .env meetingmind-ai-service
```
Hugging Face Spaces (Docker) : définir `PORT=7860` et les variables du `.env` dans les secrets du Space.
