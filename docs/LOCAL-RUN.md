# Running paylocal locally

A full-stack .NET 8 + PostgreSQL app. It cannot run on GitHub Pages (static only) or native Vercel;
"check it live" = Docker locally, or any container host. This doc covers local Docker.

## Prerequisites
- Docker Desktop (Compose v2)

## Start the stack
```bash
cd Workdesk-Backend
cp .env.example .env    # already present in this repo's working copy; skip if it exists
docker compose up -d --build
```

Compose brings up four containers: `postgres`, `workdesk-api`, `workdesk-frontend`, `workdesk-nginx`.
The gateway (nginx) serves the app at **http://localhost:8081** and proxies `/api` to the API.

The API runs EF Core migrations and seeds the HE Group organization on startup (`SEED_ENABLED=true`).

## Signing in (no MyHE needed)
PayDesk is SSO-only in production (MyHE is the gate). For local/testing there is an **env-gated
dev-login**:

- Backend: `DEV_AUTH=true` exposes `POST /api/auth/dev-login { "role": "Admin" }`.
- Frontend: `VITE_DEV_AUTH=true` shows **Admin / Uploader / Approver / Viewer** buttons on the login
  screen. Click one to sign in as a fixed dev account (`dev-admin@local.test`, …) with that role.

Both default **false** and the endpoint returns **404** unless `DevAuth:Enabled` is true — it is inert
in production. This is a deliberate auth bypass for clicking through the app where no SSO exists; never
enable it on a production deployment.

Use the different roles to exercise maker-checker (e.g. Uploader records a payment, Approver approves it,
Viewer is read-only).

## Useful
- Swagger (when `SWAGGER_ENABLED=true`): http://localhost:8081/swagger
- Logs: `docker compose logs -f api`
- Reset data (drops the local DB volume): `docker compose down -v` — **local only**, never in prod.
- Stop: `docker compose down`
