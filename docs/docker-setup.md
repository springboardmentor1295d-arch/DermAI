# Docker setup for the DermAI demo

This runs the React frontend, FastAPI API and experimental classifier as containers on one computer. The named Docker volume stores SQLite data and uploaded files across container restarts. It is a local demo setup, not a clinical deployment configuration.

## Requirements

- Docker Desktop installed and running on Windows, with Docker Compose enabled.
- Several GB of free disk space for the TensorFlow image and model files.

## First run (PowerShell)

Run these commands from the project root:

```powershell
Copy-Item .env.example .env
notepad .env
```

Generate a private secret with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Paste the generated value after `DERMAI_AUTH_SECRET=` in `.env`, save it, and keep it private. Then build and start the containers:

```powershell
docker compose up --build -d
docker compose ps
```

Open <http://localhost:8080>. API health is at <http://localhost:8080/api/health>, database health at <http://localhost:8080/api/health/database>, and API docs at <http://localhost:8080/api/docs>.

## Stop and restart

```powershell
docker compose logs -f backend
docker compose down
docker compose up -d
```

`docker compose down` keeps the named data volume. Do not add `-v` when you want to keep test cases; `docker compose down -v` deletes the volume and its local cases/images.

## What the containers do

- `backend/Dockerfile` installs FastAPI dependencies plus CPU TensorFlow and copies the saved classifier models.
- `frontend/Dockerfile` builds the Vite application and serves it with Nginx.
- `frontend/nginx.conf` serves the single-page app and proxies `/api/*` to FastAPI.
- `compose.yaml` starts the API with one worker, checks its health, and mounts the `dermai-data` volume at `/var/lib/dermai`.
- `.env.example` is a template. The real `.env` is ignored by Git and Docker build context rules.

Docker Desktop/the `docker` command was unavailable in this workspace when this setup was prepared. Run the commands above on a machine with Docker Desktop, then check `docker compose ps` and the health URLs before marking Docker verification complete.
