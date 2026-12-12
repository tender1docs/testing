# Payment Desk

Payables & receivables for the HE Group accounts team — the live replacement for the Excel
"Monthly Payment Schedule" workbook. It tracks fixed monthly pay-outs and rent receipts across the
group's firms, yearly payments (insurance, property & vehicle tax), and the accounts team's monthly
follow-up tasks, and answers the daily questions: what's due and overdue, which cheques/transfers to
prepare today, how much each bank account must hold, and what was actually paid or received.

It is a **standalone myHE app** served at `paydesk.myhe.in`: its own database and containers, logging
in through **myHE SSO** (the TenderDocs / FinancialDocs pattern). It is registered in myHE as the
**`paydesk`** app — a *new* app, separate from and alongside the existing `workdesk` app, which it
never touches.

> Note: the repo folders and internal code are still named `Workdesk*` (namespaces, container build
> contexts, DB table names). That's purely internal and isolated per container — the *deployed
> identity* (myHE app key, subdomain, container names, compose project) is `paydesk`, which is what
> keeps it separate from the old `workdesk`.

## Stack

- **Backend** — .NET 8 Clean Architecture (`Workdesk-Backend/src/Workdesk.{Domain,Application,Infrastructure,Api}`),
  MediatR + EF Core 8 + PostgreSQL 16, Serilog, JWT. The schedule, register and settings are stored as
  `jsonb` documents (`workdesk_items`, `workdesk_logs`, `workdesk_settings`) — **all money logic runs in
  the browser**, exactly as the original workbook app did, so the API is a thin per-org document store.
- **Frontend** — React 18 + Vite + TypeScript + Tailwind (`Workdesk-Frontend/frontend`), monochrome
  graphite theme matching the myHE identity. The six views (Dashboard · Calendar · Fund planner · Daily
  register · Schedule master · Holidays & settings) are the original app's logic lifted **verbatim** and
  mounted inside the myHE chrome — every label, category question and dropdown value is unchanged.
- **Deploy** — `deploy/` (docker-compose + runbooks), behind the shared myHE Caddy edge.

## The data

`Workdesk-Backend/src/Workdesk.Infrastructure/Persistence/workdesk-seed.json` is a one-time export of
the Excel workbook (124 records: 100 active, 21 "Needs review", 2 closed). On first run the seeder
creates the HE Group org and loads those rows; after that the data is live and editable in the app. The
seed never touches an org that already has schedule entries.

## Register it in myHE (once, no myHE code change)

In **myHE → Admin → Apps → New app** create a *new* app (do not edit `workdesk`):

- **Key** `paydesk` · **Name** "Payment Desk" · **URL** `https://paydesk.myhe.in` · **Audience** `paydesk`
- Roles: Admin / Uploader / Approver / Viewer
- Then **Regenerate secret** and keep the value for `MYHE_CLIENT_SECRET` below.

## Production deploy (GoDaddy VPS, behind the shared myHE Caddy)

```bash
cd deploy
cp .env.server.example .env            # fill POSTGRES_PASSWORD, JWT_SECRET, MYHE_CLIENT_SECRET
docker network create myhe-edge || true   # already created by the myHE compose
docker compose -f docker-compose.server.yml build   # wait for it to finish
docker compose -f docker-compose.server.yml up -d
```

Then, on the **myHE** side, add a route to its `deploy/Caddyfile` and recreate only Caddy:

```
paydesk.myhe.in {
    encode gzip zstd
    import secure
    import devices_only          # device-locked (mTLS): a client/device cert is mandatory
    @api path /api/* /swagger /swagger/* /health
    handle @api {
        reverse_proxy paydesk-api:8080
    }
    handle {
        reverse_proxy paydesk-frontend:80
    }
}
```

```bash
cd /root/myhe/deploy && docker compose up -d --force-recreate caddy
```

Needs DNS `paydesk.myhe.in → 97.74.80.220` (for the TLS cert) and the `paydesk` app created in myHE
Admin (above). Grant users in **myHE → Admin → Grants**; writes are allowed for Admin/Uploader,
Viewer/Approver are read-only.

**Verify.** paydesk is **device-locked** (`import devices_only` = a client/device TLS cert is
mandatory), so a plain `curl https://paydesk.myhe.in` aborts the TLS handshake with
`certificate required` and `%{http_code}` is `000` — that is the lock working, **not** a broken
deploy. Do not use `curl -sI … 200` to check it. Instead:

```bash
# 1. containers healthy
cd /root/paydesk/deploy && docker compose -f docker-compose.server.yml ps   # api, postgres, frontend all (healthy)
# 2. API + SPA behind the lock, from the box (the docker network bypasses the device cert)
docker exec caddy wget -q -O - -T 8 http://paydesk-api:8080/health                       # -> Healthy
docker exec caddy wget -q -O - -T 8 http://paydesk-frontend:80/ | grep -o '<title>[^<]*' # -> Payment Desk · myHE
```

End-to-end: open `https://paydesk.myhe.in` in a browser on a machine that has the **device
certificate** installed — the browser presents it automatically and the app loads.

## Local development

```bash
# 1. Postgres (Docker)
docker run -d --name paydesk-pg -e POSTGRES_DB=paydesk -e POSTGRES_USER=paydesk \
  -e POSTGRES_PASSWORD=paydesk -p 5432:5432 postgres:16-alpine
# (or use a local postgres and create a `paydesk` role + db)

# 2. API (migrations + seed run on startup)  -> http://localhost:8080, Swagger at /swagger
cd Workdesk-Backend && dotnet run --project src/Workdesk.Api

# 3. Frontend  -> http://localhost:5173 (proxies /api to the API on :8080)
cd Workdesk-Frontend/frontend && npm install && npm run dev
```

Signing in needs myHE running locally (the frontend sends you to it; it returns to `/sso/callback`).
Dev SSO config is in `appsettings.Development.json` (myHE API on `:5080`, app key `paydesk`).

## SSO flow

User clicks **Payment Desk** on the myHE dashboard → myHE mints a one-time code → browser lands at
`paydesk.myhe.in/sso/callback?code=…` → the SPA posts it to `/api/auth/sso` → the API exchanges it
server-to-server (with the client secret), verifies the RS256 assertion against myHE's JWKS
(audience `paydesk`, single-use `jti`), finds-or-creates the user by email, and issues Payment Desk's
own JWT. myHE is the source of truth for the user's role.
