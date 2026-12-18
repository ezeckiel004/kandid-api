# Kandid API

API REST NestJS pour Kandid : comptes utilisateurs (JWT), candidatures, profil et préférences, stockés dans PostgreSQL (Neon).

## Endpoints

- `GET /api/health` : état du service et de la base.
- `POST /api/auth/register/code` : `{ name, email, password }` → envoie un code à 6 chiffres par email (Brevo), valable 10 minutes. Renvoi possible après 60 secondes.
- `POST /api/auth/register` : `{ email, code }` → `{ token, user }`. Le compte n'est créé qu'avec un code valide (5 tentatives maximum).
- `POST /api/auth/login` : `{ email, password }` → `{ token, user }`.
- `POST /api/auth/password/reset/code` : `{ email }` → envoie un code à 6 chiffres (valable 10 minutes) si un compte existe pour cet email. Réponse identique même si l'email est inconnu.
- `POST /api/auth/password/reset` : `{ email, code, password }` → remplace le mot de passe.
- `GET /api/auth/me` : utilisateur, profil et préférences.
- `GET /api/applications`, `POST /api/applications`, `PATCH /api/applications/:id`, `DELETE /api/applications/:id` (jeton Bearer requis).
- `GET /api/profile`, `PUT /api/profile`.
- `GET /api/preferences`, `PUT /api/preferences`.
- `POST /api/assistant/chat` (jeton Bearer requis) : `{ message, history?, image? }` → `{ reply, imageUrl? }`. L'assistant IA (Gemini) reçoit le profil et les candidatures de l'utilisateur comme contexte. `image` = `{ mimeType, data }` (JPEG, PNG ou WebP en base64, 5 Mo max) ; l'image est stockée sur Cloudflare R2 puis lue par Gemini.
- `POST /api/assistant/extract-offer` (jeton Bearer requis) : `{ text }` → `{ organisation, role, type, location, deadline }`. Préremplit le formulaire de candidature à partir d'une offre écrite.

## Variables d'environnement

- `DATABASE_URL` : chaîne de connexion PostgreSQL (Neon), par exemple `postgresql://user:password@host/dbname?sslmode=require`.
- `JWT_SECRET` : secret long et aléatoire pour signer les jetons.
- `FRONTEND_URL` : origines autorisées par CORS, séparées par des virgules.
- `PORT` : port d'écoute (Render fournit `PORT`).
- `BREVO_API_KEY` : clé API Brevo pour envoyer les codes de vérification.
- `BREVO_FROM_EMAIL` : adresse d'expéditeur vérifiée dans Brevo.
- `BREVO_FROM_NAME` : nom affiché de l'expéditeur (par défaut `Kandid`).
- `GEMINI_API_KEY` : clé API Google AI Studio pour l'assistant IA.
- `GEMINI_MODEL` : modèle Gemini à utiliser (par défaut `gemini-3.5-flash-lite` ; modèles de secours : `gemini-flash-lite-latest`, `gemini-3.1-flash-lite`).
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` : identifiants Cloudflare R2 (API S3) pour stocker les images d'offres.
- `R2_PUBLIC_URL` : URL publique du bucket R2 (par exemple `https://pub-xxxxxxxx.r2.dev`), sans slash final, pour afficher les images.

Les tables sont créées automatiquement au démarrage (`users`, `user_profiles`, `user_preferences`, `applications`, `email_verifications`, `password_resets`). Les codes de vérification sont stockés hachés.

## Développement local

```bash
npm install
cp .env.example .env
npm run start:dev
```

## Déploiement sur Render (offre gratuite)

1. Pousser ce dépôt sur GitHub (`ezeckiel004/kandid-api`).
2. Dans Render : **New → Blueprint**, choisir le dépôt `kandid-api`. Render lit `render.yaml`.
3. Renseigner `DATABASE_URL` (Neon). `JWT_SECRET` est généré automatiquement.
4. Après le déploiement, copier l'URL Render (`https://kandid-api.onrender.com`) dans la variable `NEXT_PUBLIC_API_URL` du projet Vercel `kandid`, puis redéployer le frontend.

Note : l'offre gratuite Render met le service en veille après 15 minutes sans trafic ; la première requête suivante peut prendre environ 30 à 50 secondes.
