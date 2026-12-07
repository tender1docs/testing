# WorkDesk — Project Guide

Payment Desk is the HE Group accounts team's **payables & receivables desk** (`paydesk.myhe.in`) — the
live replacement for the Excel "Monthly Payment Schedule" workbook. It is a **child app of the MyHE SSO
hub** (`myhe.in`; separate repo), registered there as a NEW app **`paydesk`** (roles Admin / Uploader /
Approver / Viewer), separate from and alongside the existing `workdesk` app. Internal code/folders are
still named `Workdesk*` (isolated per container); the deployed identity is `paydesk`.

## Repository map
- `Workdesk-Backend/` — .NET 8 Clean Architecture (`src/Workdesk.{Domain,Application,Infrastructure,Api}`), `Dockerfile`.
- `Workdesk-Frontend/frontend/` — React 18 + Vite + TypeScript + Tailwind SPA (`src/`).
- `deploy/` — `docker-compose.server.yml` (build-from-source, behind the shared MyHE Caddy — **current prod**), `Caddyfile`, `.env.server.example`, runbooks.
- `README.md` — authoritative run/deploy guide.

## Architecture (the important bit)
**All money logic runs in the browser**, lifted verbatim from the original single-file workbook app into
`Workdesk-Frontend/frontend/src/workdesk/workdesk-app.ts` (an island mounted inside the MyHE React chrome;
`@ts-nocheck` on purpose — do not rewrite it, edit the source of truth and re-port). The six views
(Dashboard · Calendar · Fund planner · Daily register · Schedule master · Holidays & settings), every
category question and every dropdown value are **unchanged** — treat them as the source of truth.

So the **backend is a thin per-org document store**: three `jsonb` tables (`workdesk_items`,
`workdesk_logs`, `workdesk_settings`) each holding an opaque JSON document, CRUD via MediatR, scoped to the
caller's organization. The server never queries into the JSON. Writes require Admin/Uploader (enforced in
`Features/Workdesk/Workdesk.cs` → `WorkdeskAccess`); Viewer/Approver are read-only.

## Verified stack (do not invent beyond this)
Backend: .NET 8 · MediatR 12.4.1 · FluentValidation 11.9.2 · EF Core 8.0.8 + Npgsql · Serilog · JwtBearer ·
Swashbuckle · prometheus-net · AspNetCore.HealthChecks.NpgSql. **No test project.** No Google/Drive/storage/AI.
Frontend: React 18.3 · TypeScript 5.6 · Vite 5.4 · Tailwind 3.4 (monochrome graphite `brand` scale) ·
@tanstack/react-query 5 · react-router-dom 6 · lucide-react. The six views are plain DOM, not React components.
Infra: PostgreSQL 16 · Docker Compose · joins MyHE's shared Caddy via external network `myhe-edge`.

## Conventions
- Backend: CQRS via MediatR; thin controllers over `ApiControllerBase`; `IAppDbContext` (no repository layer);
  typed exceptions → `ExceptionHandlingMiddleware`. **No permission catalog** — the gate is the MyHE role.
- Frontend: `config/api.ts` is the token/refresh client (storage keys are `td_*`, legacy); `services/WorkdeskApi.ts`
  is the REST layer; `pages/WorkdeskPage.tsx` wires it to the island's store contract.
- **DB: table names are snake_case (explicit `ToTable`), but COLUMN names are PascalCase (EF default).**
  Quote columns in raw SQL: `SELECT "Id" FROM users`.

## Build / run
- Backend: `dotnet build -c Release` (from `Workdesk-Backend`). Migrations + the 124-row seed run on startup.
- Frontend: `npm run build` (`tsc -b` then `vite build`); dev `npm run dev` (port 5173, proxies `/api` → `:8080`).
- Local DB: `postgresql@16` (brew) or Docker; dev conn string + SSO in `appsettings.Development.json`.
- **Signing in needs MyHE running** (SSO-only). The seed is one-time (never touches an org that already has entries).

## Deployment safety invariants
- Current prod = build-from-source behind the shared MyHE Caddy: `cd /root/workdesk/deploy && docker compose -f docker-compose.server.yml up -d --build` (wait for the build). Code at `/root/workdesk`.
- Reuse `POSTGRES_PASSWORD` + DB creds with the existing `pgdata` volume; reuse `JWT_SECRET` to keep sessions.
- **NEVER** `docker compose down -v`, `docker volume rm/prune`, or `docker system prune --volumes` in prod. `down` (no `-v`) for rollback.
- **NEVER** overwrite/print prod `.env`; back it up first. Never log/return secrets or tokens.

## Integration contract (MyHE SSO — this app is the consumer)
- `MyHe__ClientSecret` (env `MYHE_CLIENT_SECRET`) **must equal** MyHE's `WORKDESK_CLIENT_SECRET` — mismatch → SSO `403`.
- Assertions verified against `MyHe__JwksUrl` / `MyHe__Issuer` (`https://myhe.in`) / `MyHe__Audience` (`workdesk`), RS256-only, single-use `jti`. See `Infrastructure/Identity/MyHeSsoBroker.cs`.
- The SPA posts the one-time code to `POST /api/auth/sso`; the API issues WorkDesk's own HS256 session JWT. MyHE is the source of truth for the user's role.
- The MyHE side also needs a `workdesk.myhe.in` block in its Caddyfile (snippet in `README.md`).
