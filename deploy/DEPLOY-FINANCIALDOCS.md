# Workdesk — VPS deploy (workdesk.myhe.in)

Workdesk is a financial document manager (a green sibling of TenderDocs). It runs as its **own**
stack behind the **shared myHE Caddy** edge, exactly like Workdesk — separate containers, its
own database, its own Google Drive. Internal .NET namespaces stay `Workdesk.*` (invisible; no
collision because containers + DB are separate).

Server path: `/root/workdesk/deploy`. Compose file: `docker-compose.server.yml` (project `workdesk`).

## Prerequisites (one-time)
1. **DNS:** add an `A` record `workdesk.myhe.in → <VPS_IP>` (GoDaddy).
2. **MyHE Caddy route + SSO app** are added on the myHE side (this repo's sibling changes):
   - `workdesk.myhe.in` site block in `MyHE/deploy/Caddyfile`
   - `WORKDESK_CLIENT_SECRET` in `MyHE/deploy/.env` (and `Apps__Workdesk__ClientSecret` wired in myHE compose)
   - the `workdesk` app is registered by the myHE DbSeeder on boot
3. **Google OAuth client** for Workdesk (its own client id/secret), with
   `https://workdesk.myhe.in` as an Authorized JavaScript origin and
   `https://workdesk.myhe.in/api/google-drive/callback` as an Authorized redirect URI.
4. **Google Drive folders** for Workdesk: a staging folder, a master folder, and a
   recycle-bin folder — put their ids in `.env` (`GOOGLE_DRIVE_*`).

## Deploy
```bash
cd /root/workdesk/deploy
docker network create myhe-edge   # no-op if the myHE compose already created it
cp .env.server.example .env       # then fill in REAL values (see below)
docker compose -f docker-compose.server.yml up -d --build
```

## Secrets to set in `.env` (all fresh — Workdesk has no prior data)
- `POSTGRES_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY` — generate fresh (`openssl rand`). **Never
  rotate `ENCRYPTION_KEY` after first deploy** — it encrypts this app's stored Drive credentials.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `VITE_GOOGLE_CLIENT_ID` — Workdesk' OAuth client.
- `GOOGLE_DRIVE_FOLDER_ID` / `_MASTER_FOLDER_ID` / `_RECYCLE_FOLDER_ID` — its own Drive folders.
- `MYHE_CLIENT_SECRET` — **must equal** myHE's `WORKDESK_CLIENT_SECRET` (mismatch → SSO `403 bad_client`).
- `MYHE_SYNC_API_KEY` — from myHE Admin → Apps → Workdesk → directory sync.

## After first boot
- Migrations auto-apply on api start (same as Workdesk).
- Sign in via myHE SSO, then in **Settings → Storage providers → Connect** to authorize Google Drive.
- Verify: `docker compose -f docker-compose.server.yml ps` shows all three healthy;
  `https://workdesk.myhe.in/health` returns OK.

## Rollback
`docker compose -f docker-compose.server.yml down` (WITHOUT `-v` — never delete the volume) then
redeploy the previous source. Never `down -v` / `docker volume rm` in production.
