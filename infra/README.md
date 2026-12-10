# Vizo backend: deploy and restore

Stack: Caddy (HTTPS) · API · worker · MongoDB · MinIO · nightly backup. Only Caddy publishes ports (80/443).
Mongo and MinIO are on an internal Docker network with no internet access. Full background: `docs/VIZO_ANDROID_PLAN.md` Appendix A.
API reference and environment variables: `docs/API.md`.

## Deploy (first time)

1. **VM**: Ubuntu 24.04, 2 vCPU / 4 GB, a region near Qatar. Harden SSH, `ufw allow OpenSSH 80 443`, install Docker (plan A3-A4).
2. **DNS**: A records for `api`, `files`, `admin` -> the VM IP (Caddy needs them before it can issue certificates).
3. **Config**: copy `infra/` to the VM (`~/vizo`), then `cp .env.example .env && chmod 600 .env` and fill it in:
   - `JWT_SECRET`: `openssl rand -base64 48`
   - `ADMIN_PASSWORD_HASH`: `docker compose run --rm api node dist/cli.js hash-password` after the first build, or `pnpm --filter @vizo/api cli hash-password` on your laptop
   - `ADMIN_TOTP_SECRET`: `... cli totp-secret`, scan the printed `otpauth://` URI in your authenticator app
   - Mongo/MinIO/S3 passwords: `openssl rand -hex 24` (URL-safe: they end up inside connection strings)
   - `FCM_SERVICE_ACCOUNT_JSON`: `base64 -w0 service-account.json` (Firebase console > Project settings > Service accounts)
   - `RESEND_API_KEY` + `ADMIN_EMAIL` (new-brief email), optional `TELEGRAM_*`, and the `OFFSITE_*` backup bucket
4. **Start**:
   ```bash
   docker compose up -d --build          # local build; or API_IMAGE=ghcr.io/<you>/vizo-api:<sha> docker compose pull && docker compose up -d
   docker compose ps                     # api, mongo, minio "healthy"; minio-init "exited (0)"
   curl https://api.vizo.qa/health       # {"ok":true}
   ```
5. **First project**: `docker compose exec api node dist/cli.js create-project --title "Al Fanar website" --client "Fatima" --kind website`
   prints the 6-character code to give the client. `list-projects` and `seed-demo` (demo code `BAKE24`) work the same way.
6. **Admin panel** (optional): copy the built static site to `infra/admin-dist/`. It must call `https://$API_DOMAIN` and be served from `ADMIN_ORIGIN`.

## Update / roll back

```bash
cd ~/vizo && docker compose pull && docker compose up -d && docker image prune -f
# roll back: set API_IMAGE to the previous :<git-sha> tag in .env, then `docker compose up -d`
```
After a deploy, check `curl -f https://api.vizo.qa/health`; if it fails, roll back.

## Backups (what runs by itself)

`backup` runs every night at 02:00 Asia/Qatar (`BACKUP_CRON`): `mongodump` (verified readable) -> copied to `OFFSITE_REMOTE` ->
the MinIO bucket is mirrored with `rclone copy` (never deletes off-site). Retention: 14 daily + 8 weekly, local and off-site.
Run one now: `docker compose exec backup /usr/local/bin/backup.sh`. Watch it: `docker compose logs backup`.

## Restore runbook (practise it monthly, on a laptop or a spare VM)

```bash
cd ~/vizo
docker compose stop api worker                                   # nobody writes during a restore
# 1. get the archive: the local volume has the last 14 days; otherwise pull it from off-site
docker compose run --rm --entrypoint sh backup -c 'ls -1 /backups/daily | tail -3'
docker compose run --rm --entrypoint sh backup -c 'rclone ls "$OFFSITE_REMOTE/mongo/daily" | tail -3'
# 2. database (DROPS the current collections, then loads the archive)
docker compose run --rm --entrypoint /usr/local/bin/restore.sh backup /backups/daily/vizo-<stamp>.archive.gz
#    archive only off-site? copy it first:
#    docker compose run --rm --entrypoint sh backup -c 'rclone copy "$OFFSITE_REMOTE/mongo/daily/vizo-<stamp>.archive.gz" /backups/daily'
# 3. files (only if the MinIO volume is lost)
docker compose run --rm --entrypoint sh backup -c 'rclone copy "$OFFSITE_REMOTE/files" "minio:$S3_BUCKET" --transfers 4'
# 4. start and verify
docker compose up -d api worker
curl -f https://api.vizo.qa/health && docker compose exec api node dist/cli.js list-projects
```
Total loss of the VM: new VM -> steps 1-4 of "Deploy" with the same `.env` (keep a copy of it in your password manager),
then the restore above. Client tokens keep working because `JWT_SECRET` is unchanged.

## Operations notes

- Logs: json-file, 10 MB x 3 per container. Point an uptime monitor at `https://api.vizo.qa/health`.
- Rotate `JWT_SECRET` to sign every client out (they re-link with their code). Delete a client's access without rotating: `DELETE /v1/projects/:id/me` bumps that project's `tokenVersion`.
- Data deletion requests show up as `[DELETION REQUESTED]` in `list-projects` and as an email/Telegram alert. The data is flagged and unreachable immediately; purging is a manual step after your retention check.
- Unverified without Docker on the dev machine: the compose file, the MinIO init script and the backup image were written against the official docs but never started here. Run `docker compose config` first, then `docker compose up` locally before the first real deploy.
