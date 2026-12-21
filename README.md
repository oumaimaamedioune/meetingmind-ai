# MeetingMind AI

Assistant intelligent de gestion des réunions (application SaaS). À partir d'une vidéo, d'un fichier audio ou d'une transcription, MeetingMind AI produit un compte rendu structuré : **résumé**, **décisions**, **tâches** avec responsables et échéances. L'utilisateur relit, corrige et valide le résultat, puis suit les tâches et retrouve l'historique de ses réunions.

Principe central : **l'IA n'invente rien**. Chaque décision et chaque tâche doit s'appuyer sur un extrait exact de la réunion ; sinon elle est rejetée avant d'être proposée.

## Fonctionnalités

**Comptes et entreprises**
- Inscription et connexion par email et mot de passe.
- Le responsable crée son entreprise et ajoute les emails des salariés autorisés.
- Un salarié ne peut créer son compte que si son email figure dans la liste du responsable.
- Les données de chaque entreprise sont isolées de celles des autres.

**Analyse d'une réunion**
- Import d'une vidéo (`.mp4`), d'un audio (`.mp3`, `.wav`) ou d'une transcription (`.txt`).
- Extraction de l'audio, transcription, puis analyse par l'API Gemini avec une sortie structurée et validée.
- Contrôle automatique des résultats : extraits vérifiés dans la transcription, responsables et dates vérifiés, doublons supprimés.

**Résultats**
- Deux vues : **Résumé** et **Tâches**.
- Modification, suppression et ajout d'éléments avant validation.
- Enregistrement de la réunion validée, avec son historique.

**Suivi**
- Tableau de suivi des tâches avec statut modifiable.
- Pages **Mes Réunions**, **Mes Tâches** et **Mon Entreprise** (équipe et invitations).

## Architecture

```
Navigateur (Next.js)
   │  1. connexion, pages, enregistrement des résultats validés
   ├──────────────► Supabase : Auth, PostgreSQL, Row Level Security
   │
   │  2. envoi du fichier + jeton de session
   └──────────────► Service d'analyse FastAPI (ai-service/)
                       ├─ vérifie le jeton auprès de Supabase
                       ├─ FFmpeg : extraction de l'audio
                       ├─ Gemini : transcription et analyse (JSON structuré)
                       └─ garde-fous : rejet de tout ce qui n'est pas dans la réunion
                    ◄── renvoie un brouillon (rien n'est stocké par le service)
```

- Le service FastAPI **ne stocke rien** : il renvoie un brouillon. C'est l'interface qui enregistre, après validation par l'utilisateur.
- Les vidéos ne sont pas conservées.
- La clé Gemini reste côté service et n'est jamais envoyée au navigateur.

### Autorisation

```
Responsable ── crée l'entreprise ──► companies + profiles (role = admin)
     │
     └─ ajoute les emails ─────────► invitations (status = pending)

Salarié ── s'inscrit avec son email ─► trigger SQL handle_new_user()
                                          ├─ email dans invitations ?  oui → profil "member" rattaché à l'entreprise
                                          └─ non → exception, le compte n'est PAS créé
```

Le contrôle est fait **dans la base de données** (trigger) et non seulement dans l'interface : il ne peut pas être contourné en appelant l'API directement. Les politiques RLS garantissent qu'un utilisateur ne voit que les données de sa propre entreprise. Le même jeton de session est vérifié par le service d'analyse.

## Stack technique

| Domaine | Technologies |
|---|---|
| Interface et serveur web | Next.js 15 (App Router, Server Actions), React 19, TypeScript, Zod |
| Base de données et authentification | Supabase (PostgreSQL, Auth, Row Level Security) |
| Service d'analyse | Python, FastAPI, Pydantic, FFmpeg |
| IA | API Gemini (sortie structurée, température 0) |
| Qualité | pytest, Ruff, SonarQube Cloud |
| Tests de charge | k6, JMeter |
| Monitoring | Prometheus, Grafana |
| Conteneurs et CI/CD | Docker, GitHub Actions, GitHub Container Registry |

## Installation en local

### 1. Prérequis
- Node.js 20 ou plus
- Python 3.13 et FFmpeg (`ffmpeg -version`)
- Un projet [Supabase](https://supabase.com) (offre gratuite suffisante)
- Une clé API Gemini ([Google AI Studio](https://aistudio.google.com))

### 2. Base de données Supabase
1. Dans **SQL Editor**, exécutez [`supabase/schema.sql`](supabase/schema.sql), puis [`supabase/step2_meetings.sql`](supabase/step2_meetings.sql).
2. Dans **Authentication > URL Configuration**, ajoutez `http://localhost:3000/auth/callback` aux *Redirect URLs*.
3. Récupérez l'URL du projet et la clé publique (`sb_publishable_…`) dans **Project Settings > API Keys**.

### 3. Interface
```bash
npm install
cp .env.example .env.local     # puis renseigner les valeurs
npm run dev                    # http://localhost:3000
```

### 4. Service d'analyse
```bash
cd ai-service
python -m venv .venv && .venv\Scripts\activate     # Linux/Mac : source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                                # renseigner la clé Gemini et l'URL Supabase
uvicorn app.main:app --reload --port 8000           # docs : http://localhost:8000/docs
```
Sous Windows, `ai-service/run.bat` lance le service. Voir [`ai-service/README.md`](ai-service/README.md) pour le détail des routes et des variables.

### 5. Scénario de test
1. Créez un compte **responsable** avec un nom d'entreprise.
2. Dans **Mon Entreprise**, ajoutez l'email d'un salarié.
3. Créez un compte **salarié** avec cet email : l'inscription réussit. Avec un autre email, elle est refusée.
4. Sur **Accueil**, importez un fichier, lancez l'analyse, relisez les onglets **Résumé** et **Tâches**, puis validez. La réunion apparaît ensuite dans **Mes Réunions** et ses tâches dans **Mes Tâches**.

## Sécurité

- Les clés secrètes (clé Gemini, clé `sb_secret_…` de Supabase, jeton SonarQube) ne sont **jamais** committées ni préfixées par `NEXT_PUBLIC_`. Seule la clé publique Supabase est utilisée côté navigateur.
- Le service d'analyse limite la taille des fichiers, le nombre d'analyses par utilisateur et par heure, et n'exécute FFmpeg qu'avec des arguments passés en liste (sans shell) sur des noms de fichiers générés par le serveur.
- En production : garder la confirmation d'email activée dans Supabase, configurer un SMTP et ne pas définir `SUPABASE_SERVICE_ROLE_KEY` (réservée au développement).

## Qualité et tests

| Outil | Rôle |
|---|---|
| `pytest` + couverture | tests du service d'analyse (`ai-service/tests/`) |
| Ruff | style et erreurs courantes du code Python |
| `npm run typecheck` et `npm run build` | vérification TypeScript et compilation de l'interface |
| SonarQube Cloud | qualité, fiabilité, sécurité et couverture |
| k6 et JMeter | tests de charge du service, avec seuils (erreurs et temps de réponse) |
| `ai-service/evaluation/` | mesure de la qualité de l'analyse sur des réunions annotées (MLflow) |

Les tests de charge utilisent une IA simulée (`LLM_BACKEND=fake`) : ils mesurent le service lui-même, pas la vitesse de Gemini.

## Intégration continue (GitHub Actions)

- [`ci.yml`](.github/workflows/ci.yml) : à chaque push, vérifie l'interface, exécute Ruff et pytest, construit l'image Docker, lance les tests de charge k6 et JMeter, publie l'image sur GitHub Container Registry, puis lance l'analyse SonarQube Cloud (secret `SONAR_TOKEN`).
- [`keep-supabase-alive.yml`](.github/workflows/keep-supabase-alive.yml) : évite la mise en pause du projet Supabase gratuit (secrets `SUPABASE_URL` et `SUPABASE_ANON_KEY`).

## Monitoring

```bash
docker compose up --build
```
- Service d'analyse : http://localhost:8000
- Prometheus : http://localhost:9090
- Grafana : http://localhost:3001 (tableau de bord « MeetingMind AI » préinstallé)

Le service expose `/metrics` : requêtes, durées, erreurs, analyses par type de source, durée de chaque étape et éléments rejetés par les garde-fous.

## Déploiement

- **Service d'analyse** : image Docker publiée à chaque push sur `ghcr.io/oumaimaamedioune/meetingmind-ai-service`. Elle s'exécute sur tout hébergeur de conteneurs (par exemple Azure Container Apps) avec les variables décrites dans `ai-service/README.md`. L'adresse obtenue se renseigne dans `NEXT_PUBLIC_AI_SERVICE_URL`.
- **Interface** : déployable sur Vercel avec les variables de `.env.example` ; dans Supabase, ajouter l'URL du site aux *Redirect URLs* et définir la *Site URL*.

## Structure du projet

```
src/app/                  Pages Next.js (connexion, tableau de bord, réunions, tâches, équipe, paramètres)
src/app/actions/          Server Actions : authentification, invitations, réunions, tâches
src/components/           Composants d'interface (import, résultats, suivi des tâches)
src/lib/                  Clients Supabase, authentification, utilitaires
src/middleware.ts         Rafraîchit la session et protège /dashboard
supabase/                 Schéma SQL, politiques RLS, requête de maintien d'activité
ai-service/               Service FastAPI : API, pipeline, FFmpeg, Gemini, garde-fous
ai-service/tests/         Tests automatisés
ai-service/loadtest/      Scénarios k6 et JMeter
ai-service/evaluation/    Jeu de réunions annotées et métriques
monitoring/               Configuration Prometheus et Grafana
docker-compose.yml        Service d'analyse + Prometheus + Grafana
sonar-project.properties  Configuration SonarQube
```

## Limites connues

- Le **résumé** est produit par l'IA et n'est pas vérifié mot à mot ; seuls les décisions et les tâches passent par les garde-fous. L'utilisateur le relit avant validation.
- Les locuteurs d'un enregistrement ne sont pas identifiés par leur nom : les responsables sont retenus uniquement lorsqu'ils sont cités dans la phrase.
- La transcription peut mal entendre certains noms propres.
- L'analyse d'une réunion longue prend de quelques dizaines de secondes à plus d'une minute.
- Les vidéos ne sont pas conservées : seuls les résultats validés sont enregistrés.
