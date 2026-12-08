# Research demo deployment checklist

DermAI is an experimental research prototype. This guide is for a restricted, non-clinical demonstration only. Do not upload real patient images or use model outputs for care decisions. Online hosting is not complete until an owner selects a provider, configures the secrets and persistent storage there, and verifies the deployed service.

## What this project now supports

- Development API default matches the documented local FastAPI port: `http://127.0.0.1:8000`.
- Production frontend builds default to same-origin `/api`; a reverse proxy can forward that route to FastAPI. For separately hosted frontend and API services, set `VITE_API_BASE_URL` to the API's HTTPS URL at frontend build time.
- Production mode requires an explicit `DERMAI_CORS_ORIGINS` allowlist and `DERMAI_AUTH_SECRET`; the permissive localhost development-origin regex is disabled.
- `DERMAI_STORAGE_DIR` can point to the hosting provider's persistent disk for SQLite and uploaded/generated files. Production authentication signing uses the externally configured `DERMAI_AUTH_SECRET`.

## Hosting setup

Use a static frontend host and a Python application host, or a single host with an HTTPS reverse proxy. Configure these environment settings in the API host's secret/settings panel:

| Setting | Value |
| --- | --- |
| `DERMAI_ENV` | `production` |
| `DERMAI_AUTH_SECRET` | Generate a random value of at least 32 characters. Keep it stable across restarts and out of source control. |
| `DERMAI_CORS_ORIGINS` | Exact HTTPS origin of the frontend, for example `https://dermai-demo.example` (no path or trailing slash). |
| `DERMAI_STORAGE_DIR` | Path on a persistent disk, for example `/var/lib/dermai`. |

For a separate API host, configure the frontend build setting `VITE_API_BASE_URL` to the API HTTPS origin, such as `https://dermai-api.example`. For a same-origin reverse proxy, leave it unset so the production build uses `/api`; forward `/api/*` to FastAPI and strip the `/api` prefix before proxying.

Build and serve the frontend from `frontend/`:

```sh
npm ci
npm run build
```

Publish the generated `frontend/dist/` directory as the static site. Vite reads `VITE_API_BASE_URL` during the build, so set it before `npm run build`.

Start the API from the project root (or set the provider's working directory to `backend/` and adjust the module path accordingly):

```sh
python -m pip install -r backend/requirements.txt
python -m pip install -r backend/requirements-ml.txt
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

The ML requirements enable the bundled classifier but make the service larger and slower to start. Keep the API at one worker for this prototype. The host must retain the configured storage directory across deploys and restarts, allow image uploads up to 10 MB, and provide HTTPS at the public edge. Configure `/health` and `/health/database` as health checks.

## Verify a hosted research demo

1. Check `/health`; confirm `api_contract` is `dermai-auth-cases-v1` and note whether the classifier loaded.
2. Check `/health/database` and confirm it reports connected.
3. Create a demo account and use only a synthetic or explicitly approved non-sensitive image.
4. Verify registration/login, upload, case history, report download, and logout.
5. Restart or redeploy the API and confirm the test case remains. This checks that the host's persistent disk is mounted correctly.
6. Confirm the frontend uses HTTPS and the API rejects requests from unlisted origins.

## Still required before sharing publicly

This work configures deployment behavior; it does not deploy the app or make it clinically ready. A public service still needs an owner-approved hosting provider/domain, secret values entered through that provider, persistent disk configuration, HTTPS, backup and deletion procedures, abuse/rate limiting, logging/audit review, and a privacy/security review. The current SQLite/local-file design is a prototype storage layer. Do not store real patient data. Independent external and clinical model validation, subgroup evaluation, calibration assessment and applicable regulatory review are separate prerequisites for any clinical use.
