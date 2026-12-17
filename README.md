# MeetingMind AI

Assistant intelligent de gestion des réunions (application SaaS) : à partir d'une vidéo ou d'une transcription de réunion, l'application génère un résumé, extrait les décisions, les tâches, les responsables et les échéances, puis permet de les valider et de les suivre.

> **État d'avancement** : étape 1 terminée (authentification, entreprises, invitations, isolation des données) ; service d'analyse FastAPI (`ai-service/`), CI GitHub Actions, Sonar, Docker et k6 prêts ; branchement de l'interface en cours. Voir la [feuille de route](#feuille-de-route).

## Fonctionnalités

| Fonctionnalité | État |
|---|---|
| Inscription / connexion (email + mot de passe) | ✅ |
| Le responsable crée son entreprise | ✅ |
| Le responsable ajoute les emails des salariés autorisés | ✅ |
| Un salarié ne peut s'inscrire que si son email figure dans la liste | ✅ |
| Isolation des données par entreprise (Row Level Security) | ✅ |
| Import vidéo / audio / .txt et transcription | ⏳ étape 2 |
| Résumé, décisions, tâches via l'API Gemini (JSON validé) | ⏳ étape 3 |
| Interface avec 2 boutons : **Résumé** et **Tâches**, édition des résultats | ⏳ étape 4 |
| Tableau de suivi des tâches et historique des réunions | ⏳ étape 5 |

## Stack technique

- **Frontend et backend** : Next.js 15 (App Router, Server Actions), React 19, TypeScript
- **Base de données et authentification** : Supabase (PostgreSQL, Auth, Row Level Security)
- **Validation** : Zod
- **IA** (étapes suivantes) : API Gemini pour la transcription et l'analyse
- **Déploiement** : Vercel

## Architecture de l'autorisation

```
Responsable ── crée l'entreprise ──► companies + profiles (role = admin)
     │
     └─ ajoute les emails ─────────► invitations (status = pending)

Salarié ── s'inscrit avec son email ─► trigger SQL handle_new_user()
                                          ├─ email dans invitations ?  oui → profil "member" rattaché à l'entreprise
                                          └─ non → exception, le compte n'est PAS créé
```

Le contrôle est fait **dans la base de données** (trigger), et non seulement dans l'interface : il ne peut donc pas être contourné en appelant l'API directement. Les politiques RLS garantissent qu'un utilisateur ne voit que les données de sa propre entreprise, et que seul le responsable peut gérer les invitations.

## Installation en local

### 1. Prérequis

- Node.js 20 ou plus
- Un compte [Supabase](https://supabase.com) (gratuit)

### 2. Cloner et installer

```bash
git clone <url-de-votre-depot>
cd meetingmind
npm install
```

### 3. Configurer Supabase

1. Créez un projet sur Supabase.
2. Ouvrez **SQL Editor > New query**, collez le contenu de [`supabase/schema.sql`](supabase/schema.sql) et cliquez sur **Run**.
3. Dans **Authentication > URL Configuration**, ajoutez `http://localhost:3000/auth/callback` aux *Redirect URLs*.
4. (Pour tester plus vite) dans **Authentication > Providers > Email**, vous pouvez désactiver *Confirm email*. En production, laissez-le activé.
5. Récupérez l'URL et la clé `anon` dans **Project Settings > API**.

### 4. Variables d'environnement

```bash
cp .env.example .env.local
```

Renseignez `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `NEXT_PUBLIC_SITE_URL`.

### 5. Lancer

```bash
npm run dev
```

Ouvrez http://localhost:3000.

### 6. Scénario de test

1. Créez un compte **responsable** avec un nom d'entreprise.
2. Allez dans **Équipe** et ajoutez l'email d'un salarié.
3. Déconnectez-vous, créez un compte **salarié** avec cet email : l'inscription réussit et il rejoint l'entreprise.
4. Essayez de créer un compte salarié avec un autre email : l'inscription est refusée.

## Déploiement sur Vercel

1. Poussez le code sur GitHub.
2. Sur [vercel.com](https://vercel.com), **Add New > Project** et importez le dépôt.
3. Ajoutez les variables d'environnement de `.env.example` (avec `NEXT_PUBLIC_SITE_URL` = l'URL Vercel du projet).
4. Dans Supabase, ajoutez `https://votre-site.vercel.app/auth/callback` aux *Redirect URLs* et définissez la *Site URL*.
5. Déployez.

## Structure du projet

```
supabase/schema.sql        Tables, trigger d'inscription, politiques RLS
src/middleware.ts          Rafraîchit la session et protège /dashboard
src/lib/supabase/          Clients Supabase (serveur et middleware)
src/lib/auth.ts            requireUser() / requireAdmin()
src/app/actions/auth.ts    Server Actions : inscription, connexion, invitations
src/app/login, signup      Pages d'authentification
src/app/dashboard          Espace privé (réunions, équipe)
```

## Feuille de route

1. ✅ Authentification, entreprises et invitations
2. Import de fichiers et transcription
3. Analyse par LLM (prompt strict, JSON validé, aucune invention)
4. Interface Résumé / Tâches avec validation et modification
5. Tableau de suivi des tâches et historique des réunions
6. Tests, déploiement et démonstration

## Captures d'écran

À ajouter ici (page d'accueil, inscription, équipe, résumé, tâches).


## Service d'analyse, qualité et DevOps
- `ai-service/` : API FastAPI (voir son README). 
- `.github/workflows/ci.yml` : typecheck + build Next.js, Ruff + pytest, image Docker + tests de charge k6 et JMeter, analyse SonarQube Cloud (secret `SONAR_TOKEN`).
- `.github/workflows/keep-supabase-alive.yml` : évite la mise en pause du projet Supabase gratuit (secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`).
- `docker-compose.yml` + `monitoring/` : service d'analyse, Prometheus et Grafana (tableau de bord « MeetingMind AI » préinstallé) en une commande : `docker compose up --build`.
- `supabase/step2_meetings.sql` : tables `meetings`, `decisions`, `tasks` avec RLS par entreprise.
