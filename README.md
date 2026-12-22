# Jaivorg – Food Forest Management

> 🎓 **Internship project.** This repository was built as an internship project: a full-stack app (Django API + React Native/Expo app) for Jaivorg, an NGO in Kerala, India, that helps farmers and families grow food forests.

## About Jaivorg and food forests

A **food forest** is a way of growing food that copies the layers of a natural forest. Instead of one crop in rows, many plants grow together at different heights: tall fruit and timber trees, medium trees, small trees and shrubs, and fast-growing "nurse" plants (banana, papaya) that shade and protect the young trees while they establish. Once it matures, a food forest needs little outside input. It produces food all year, holds water in the soil, cools the land and brings back biodiversity, even on small plots of a few cents.

**Jaivorg** promotes this model across Kerala using natural farming methods such as **Jeevamrutham** (a fermented microbial soil tonic). Its volunteers and experts guide farmers from land preparation to a running forest, which takes many years.

## What this app does

- **Farmers** register their food forest step by step (plot, land and slope, water source, soil, climate, and the trees planted in each layer), using a registration token issued by Jaivorg. They then track it for years: photos at fixed stages from planting up to year 10, soil test results, water use and Jeevamrutham applications. They also get alerts for irrigation, pruning before the monsoon, fire risk in summer, water logging and filter cleaning, can see food forests nearby, read a knowledge base and FAQ, and ask experts questions in a community forum.
- **Jaivorg staff** (on phone or desktop web) can see every food forest on a list or a map, filter them and export them to PDF/Excel, view analytics, send notifications, answer community questions, and manage tokens, FAQs, knowledge-base content and the Kerala season dates that drive the automatic alerts.
- It is built for rural use: English and Malayalam, large touch targets, and offline-first drafts and photo uploads that sync when the network returns.

**Tech:** Django 5 · Django REST Framework · MySQL 8 · Celery + Redis · S3-compatible storage · JWT auth with roles · Expo (React Native, TypeScript) · TanStack Query · Firebase push · Docker · Render.

## Repository layout

```
backend/   Django 5 + DRF API, Celery worker and beat (MySQL 8, Redis, S3-compatible storage)
app/       Expo (React Native, TypeScript) app: Android, iOS and web from one codebase
docker/    MySQL init script
docker-compose.yml   mysql · redis · storage · api · worker · beat
```

> **Tip:** keep the project in a folder path without spaces. Native Android/iOS builds (Gradle, CocoaPods) often fail on paths with spaces.

> **Demo data:** `seed_demo` creates demo accounts that share a public password. Use it only on local or test setups, never in production.

---

## 1. Run it locally

Requirements: Docker Desktop, and Node 22.13+ for the app.

```bash
cp .env.example .env          # then change the secrets
docker compose up -d --build  # MySQL, Redis, storage, API, worker, beat
docker compose exec api python manage.py seed_demo   # optional demo data
```

- API: http://localhost:8000 (or `API_PORT` from `.env`)
- OpenAPI docs: http://localhost:8000/api/docs/ (Swagger) and `/api/redoc/`; the raw schema is at `/api/schema/`
- Django admin (a raw database view for super admins): http://localhost:8000/django-admin/
- Storage console: http://localhost:9000 (keys from `.env`)

On start-up the API container waits for MySQL, runs migrations and then `bootstrap`. `bootstrap` is idempotent: it creates the media bucket and its CORS rule, the default alert rules and the Kerala season dates.

### Demo accounts (`seed_demo`, password `Jaivorg@2026`)

| Role | Phone |
|---|---|
| Admin | 9000000001 |
| Super admin | 9000000002 |
| Expert (admin) | 9000000003 |
| Farmer (has forests) | 9876543210 |

`seed_demo` also prints six unused registration tokens (`JVG-XXXX-XXXX`). A farmer needs one to submit a registration.

To create the first real super admin:

```bash
docker compose exec api python manage.py createsuperuser   # asks for phone, name and password; role = super_admin
```

### Run the app

```bash
cd app
cp .env.example .env     # set EXPO_PUBLIC_API_URL
npm install
npx expo start           # press a (Android), i (iOS) or w (web)
```

`EXPO_PUBLIC_API_URL` must be an address the device can reach:

| Where the app runs | API URL | `S3_PUBLIC_ENDPOINT_URL` in root `.env` |
|---|---|---|
| Web browser on the same machine | `http://localhost:8000` | `http://localhost:9000` |
| Android emulator | `http://10.0.2.2:8000` | `http://10.0.2.2:9000` |
| Real phone on Wi-Fi | `http://<computer LAN IP>:8000` | `http://<computer LAN IP>:9000` |

Photo uploads go straight from the phone to storage through pre-signed URLs. For that reason the storage address in the table must also be reachable from the device. Add that host to `DJANGO_ALLOWED_HOSTS` too.

Maps use Google Maps on Android. They need a key (see §3) in a development or release build; Expo Go works without one on many devices. On web, maps are OpenStreetMap embeds.

---

## 2. Environment variables (root `.env`)

| Variable | Purpose |
|---|---|
| `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` | Long random strings; different for each environment |
| `DJANGO_DEBUG` | `0` in production |
| `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | API host names, and the web admin origin(s) |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`, `DB_HOST`, `DB_PORT` | MySQL 8 |
| `REDIS_URL` | Celery broker and cache |
| `S3_ENDPOINT_URL` | Storage address as seen by the API (leave **empty** for AWS S3) |
| `S3_PUBLIC_ENDPOINT_URL` | Storage address as seen by phones and browsers (used in pre-signed URLs) |
| `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Bucket and credentials |
| `MEDIA_CDN_URL` | Optional CDN in front of the bucket, e.g. `https://cdn.jaivorg.com`; when set, media URLs use it instead of signed links |
| `FCM_ENABLED`, `FCM_CREDENTIALS_FILE` | Push notifications (see below) |
| `JAIVORG_WEBSITE_URL`, `JAIVORG_WHATSAPP_URL`, `JAIVORG_YOUTUBE_URL` | Links on the Knowledge Base page |
| `API_PORT` | Host port for the API container |

Optional tuning (defaults in `backend/jaivorg/settings.py`): `LOGIN_MAX_FAILED_ATTEMPTS` (5), `LOGIN_LOCKOUT_MINUTES` (15), `LOGIN_THROTTLE_RATE`, `JWT_ACCESS_MINUTES` (30), `JWT_REFRESH_DAYS` (30).

### Firebase push (FCM)

1. Create a Firebase project and add an Android app with package `org.jaivorg.app`.
2. Download `google-services.json` into `app/`. The app config picks it up; it is git-ignored.
3. Firebase console → Project settings → Service accounts → generate a private key. Save it as `secrets/firebase-service-account.json` (the folder is mounted read-only into the containers at `/run/secrets/jaivorg`).
4. In `.env`: `FCM_ENABLED=1` and `FCM_CREDENTIALS_FILE=/run/secrets/jaivorg/firebase-service-account.json`, then run `docker compose up -d`.
5. Upload the same service account to EAS so Expo can issue FCM tokens: `eas credentials` → Android → Google Service Account → FCM V1.

Critical alerts (fire, water logging) use the high-priority `critical_alerts` Android channel. All other alerts use `general_alerts`.

### Storage note: MinIO → RustFS

The brief names MinIO. The official MinIO Docker images are no longer published, so the local stack uses **RustFS**, an S3-compatible server with the same API, on the same port 9000. Nothing in the code depends on it: point the `S3_*` variables at AWS S3, Cloudflare R2, Backblaze B2 or a self-hosted MinIO in production. Browser uploads from the web admin need a CORS rule on the bucket. `bootstrap` sets one, but some stores ignore it, so configure CORS in the provider's console if web uploads fail.

---

## 3. Build the mobile app

The app ID is `org.jaivorg.app`. Build-time settings live in `app/.env` (see `app/.env.example`) and `app/app.config.ts`.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | API base URL baked into the build |
| `GOOGLE_MAPS_ANDROID_API_KEY` / `GOOGLE_MAPS_IOS_API_KEY` | Google Maps SDK keys (Google Cloud console; enable "Maps SDK for Android/iOS") |
| `GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICES_PLIST` | Paths to the Firebase files (default `./google-services.json`) |
| `EAS_PROJECT_ID` | Set by `eas init` |

### Android APK (EAS, recommended)

```bash
npm i -g eas-cli && eas login
cd app && eas init
# edit eas.json → build.preview.env.EXPO_PUBLIC_API_URL (and production)
eas build -p android --profile preview      # installable .apk for testers
eas build -p android --profile production   # .aab for Google Play
```

Store the Maps key and other secrets as EAS environment variables (`eas env:create`) rather than in `eas.json`.

### Android APK (local, without EAS)

Needs Android Studio, JDK 17, and a folder path **without spaces**.

```bash
cd app
npx expo prebuild -p android
cd android && ./gradlew assembleRelease     # app/android/app/build/outputs/apk/release/
```

Before you distribute it, configure a release keystore (`android/app/build.gradle` → `signingConfigs`).

### iOS

```bash
eas build -p ios --profile production   # needs an Apple Developer account
eas submit -p ios
```

For iOS push, upload an APNs key in Firebase, add `GoogleService-Info.plist`, and run `eas credentials` for the push key.

---

## Deploy the backend on Render

`render.yaml` is a Render Blueprint. It creates `jaivorg-api` (gunicorn), `jaivorg-worker` (Celery worker with the daily alert scheduler), `jaivorg-mysql` (MySQL 8.4 on a 10 GB disk) and `jaivorg-redis`, all in the Singapore region.

1. Render dashboard → **New → Blueprint** → connect this GitHub repository.
2. Fill in the values it asks for:
   - `S3_*`: a Cloudflare R2 bucket (`jaivorg-media`), using `https://<account-id>.r2.cloudflarestorage.com` as both endpoint values.
   - `CORS_ALLOWED_ORIGINS`: the web admin address, e.g. `https://jaivorg.netlify.app`.
   - `SUPERADMIN_PHONE` / `SUPERADMIN_PASSWORD`: the first super admin, created on the first deploy.
3. Deploy. Migrations run automatically, and the API is served at `https://jaivorg-api.onrender.com` (docs at `/api/docs/`).

Paid plans are needed for the worker, MySQL and its disk (about US$25/month in total).

## 4. Deploy the web admin

The admin console is the same Expo app exported as a static web site. Admins sign in through "Admin login" on the landing page, and wide screens get a sidebar and table layout.

```bash
cd app
EXPO_PUBLIC_API_URL=https://api.jaivorg.com npx expo export --platform web   # → app/dist
```

Host `app/dist` on any static host (Netlify, Vercel, S3 + CloudFront, Nginx) with a single-page-app fallback to `index.html`. Then:

- add the site origin to `CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS`;
- allow that origin for PUT/GET in the bucket's CORS rules.

### API in production

The compose file is set up for development (`runserver`, published ports). For production:

- run the API image with `gunicorn jaivorg.wsgi -b 0.0.0.0:8000 -w 4` behind HTTPS (Nginx, Caddy or a load balancer);
- set `DJANGO_DEBUG=0` and new secrets, and use managed MySQL/Redis if possible;
- run exactly **one** `beat` process and one or more `worker`s;
- run `python manage.py migrate && python manage.py bootstrap` on each deploy (the container does this when `RUN_MIGRATIONS=1`).

Scheduled jobs (Celery beat, Asia/Kolkata): alert rules daily at 07:00; old export files cleaned up at 03:30.

---

## 5. Tests

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements/dev.txt
pytest                                    # in-memory SQLite
```

To run the same suite against MySQL 8 inside Docker:

```bash
docker compose exec api pytest --ds=jaivorg.settings_mysqltest
```

The tests cover registration, login, lockout, role checks and the JWT role/token-version claims; registration tokens (single use, expiry); photo stage unlocking and the 4-photo limit; alert rule timing, season windows and de-duplication; filters, sorting and PDF/Excel exports; and FAQ, knowledge base, community, notifications and analytics.

App checks:

```bash
cd app
npm run typecheck
npm run build:web
```

---

## 6. How things fit together

- **Auth.** Access and refresh JWTs carry `role` and `tv` (token version). Changing a user's role or disabling them bumps `tv`, which cuts off existing tokens at once. Logout blacklists the refresh token. Five failed logins lock the account for 15 minutes. Login, registration and token checks are rate-limited.
- **Registration.** Drafts autosave on the phone after every page and sync to the server (`status=draft`) when online. Submitting needs an unused Jaivorg registration token, which is consumed under a row lock.
- **Photos.** Stages are fixed in `apps/forests/stages.py` and keyed to the starting date. The server refuses uploads to locked stages, and each stage holds 4 slots. Uploads queue on the phone, survive restarts, and retry when the network returns. The worker makes thumbnails.
- **Alerts.** Rules are in `apps/notifications/rules.py`; admins can edit wording, intervals and season dates in the app. Each farmer gets an alert at most once per rule per day.
- **Exports.** Exports run as background jobs (ReportLab PDF, openpyxl Excel) using the same filters as the list. The app polls for the download link.
- **Audit log.** Token issue, exports, deletes, role changes, lockouts, bulk notifications and forest edits by admins are recorded in `core.AuditLog` (viewable in Django admin).
- **Offline.** Lists and overviews are cached (TanStack Query, offline-first). Drafts and photo uploads sync in the background when the app returns to the foreground or the network comes back.

### Translations

English is complete. The Malayalam file (`app/src/i18n/ml.json`) covers the farmer screens and was machine-assisted, so **a native speaker should review it** before release. Admin screens fall back to English.

### Placeholder art

`app/assets/logo.png`, `icon.png`, `adaptive-icon.png`, `splash-icon.png` and `hero.jpg` are generated placeholders. Replace them with Jaivorg's real artwork at the same sizes.
