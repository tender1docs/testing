#!/usr/bin/env bash
#
# Push the local Workdesk source to the VPS. RUN THIS ON THE MAC, not on the server.
#
#   ./deploy/sync-to-vps.sh                    # dry run — prints exactly what would change
#   ./deploy/sync-to-vps.sh --apply            # do it
#   ./deploy/sync-to-vps.sh --frontend-only    # leave Workdesk-Backend/ on the box untouched
#
# Then, ON THE VPS (root SSH login is disabled; bharath is a passwordless sudoer):
#   sudo bash -c 'cd /root/paydesk/deploy && docker compose -f docker-compose.server.yml up -d --build'
#
# Never add --remove-orphans to that. The Caddy container belongs to the myHE compose project and
# fronts every site on the box; run from another app's compose, that flag deletes it and takes
# myhe.in, tenderdocs and every other app on the box down along with it.
#
# REMOTE IS /root/paydesk, NOT /root/workdesk. There is a separate, unrelated, currently-live app
# ("atlas-cfo-os", a Next.js project) deployed at /root/workdesk on this box — its own repo, its own
# containers (workdesk-frontend/-api/-postgres). Confirmed on 2026-12-02: this repo (paydesk) is the
# one already deployed at /root/paydesk (paydesk-frontend/-api/-postgres, running and healthy, same
# git remote tender1docs/paydesk.git). Pointing REMOTE at /root/workdesk would delete that other app's
# entire source tree via --delete. If this ever needs to change, verify the target with
# `sudo cat <path>/package.json` or `sudo git -C <path> remote -v` on the box first — don't guess.
#
# The api migrates itself on start (Program.cs runs MigrateAsync), so recreating workdesk-api
# applies whatever is pending — no separate migration step.
#
# THE EXCLUDES ARE THE SAFETY MECHANISM, NOT A TIDINESS PREFERENCE:
#
#   .env, .env.*        Prod secrets live only on the box: ENCRYPTION_KEY (copying a local one over
#                       it makes every encrypted DB row unreadable), the DB password, MyHe client
#                       secret, MASTER_EXPORT_KEY. NEVER overwrite them. The .env*.example templates
#                       carry no secrets and still ship.
#   storage             Uploaded documents (the LocalStorageProvider fallback path). It is a docker
#                       volume today, not a tree dir, but excluded anyway so a future bind mount is
#                       never wiped by --delete.
#   node_modules, dist, bin, obj   Build output. The server rebuilds it inside the image.
#
# Read the '*deleting' lines in the dry run before applying. If one names a file prod needs and this
# Mac does not have, stop and add an exclude — do not "just apply it".

set -euo pipefail

# Always the ssh alias, never bharath@97.74.80.220 — that form doesn't offer the key and dies with
# "Permission denied (publickey)". The alias in ~/.ssh/config pins the identity. Root SSH login is
# disabled on the box, so it logs in as `bharath` (passwordless sudoer) — rsync itself can't read/write
# under /root (0700, root-owned), hence --rsync-path="sudo rsync" below to run the remote side as root.
HOST="${WORKDESK_VPS_HOST:-myhe-vps}"
REMOTE="${WORKDESK_VPS_PATH:-/root/paydesk}"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

EXCLUDES=(
  # Ship the templates, drop every real env — .env, .env.local, .env.production, and the
  # .env.bak-* / .env.bak.* secret backups this tree carries. Order matters: include wins first.
  --include '.env*.example'
  --exclude '.env*'
  --exclude 'storage'
  --exclude 'node_modules'
  --exclude 'dist'
  --exclude '.next'
  --exclude 'out'
  --exclude 'bin'
  --exclude 'obj'
  --exclude '.git'
  --exclude '.vercel'
  --exclude '.claude'
  --exclude '.impeccable'
  --exclude 'scratchpad'
  --exclude 'graphify-out'
  --exclude '.deploy-lock-files.txt'
  --exclude '*.log'
  --exclude '*.tsbuildinfo'
  --exclude '.DS_Store'
)

MODE="-azn"                 # dry run by default
SCOPE="everything"
for arg in "$@"; do
  case "$arg" in
    --apply)         MODE="-az" ;;
    --frontend-only) SCOPE="frontend"; EXCLUDES+=(--exclude 'Workdesk-Backend') ;;
    *) echo "unknown flag: $arg" >&2; exit 2 ;;
  esac
done

echo "source : $SRC"
echo "target : $HOST:$REMOTE"
echo "scope  : $SCOPE"
echo "mode   : $([[ $MODE == *n* ]] && echo 'DRY RUN' || echo 'APPLYING')"
echo

rsync "$MODE" --delete --itemize-changes --rsync-path="sudo rsync" \
  "${EXCLUDES[@]}" "$SRC/" "$HOST:$REMOTE/"

if [[ $MODE == *n* ]]; then
  echo
  echo "Dry run only. Read the '*deleting' lines above — if any of them name a file that"
  echo "prod needs and this Mac doesn't have, stop and add an exclude before re-running."
  echo "Then: ./deploy/sync-to-vps.sh --apply"
else
  echo
  echo "Synced. Now, on the VPS:"
  echo "  ssh $HOST 'sudo bash -c \"cd $REMOTE/deploy && docker compose -f docker-compose.server.yml up -d --build\"'"
  echo "(never --remove-orphans; the api migrates itself on start)"
fi
