#!/bin/sh
# Nightly: mongodump -> integrity check -> copy off-site -> mirror the MinIO bucket -> prune.
# Retention: 14 daily + 8 weekly archives (Sunday's dump is also kept as the weekly), locally and off-site.
# Off-site uses `rclone copy` only: nothing here ever deletes data that was not already past retention.
set -eu
: "${MONGO_BACKUP_URL:?}" "${OFFSITE_REMOTE:?}" "${S3_BUCKET:?}"

dir=/backups
stamp=$(date -u +%Y-%m-%dT%H%M%SZ)
file="$dir/daily/vizo-$stamp.archive.gz"
mkdir -p "$dir/daily" "$dir/weekly"

echo "[backup] $stamp mongodump"
mongodump --uri="$MONGO_BACKUP_URL" --archive="$file.part" --gzip --quiet
gzip -t "$file.part" # a dump that cannot be read back is worse than none
[ "$(wc -c < "$file.part")" -gt 512 ] || { echo "[backup] dump suspiciously small, aborting" >&2; rm -f "$file.part"; exit 1; }
mv "$file.part" "$file"
[ "$(date -u +%u)" = 7 ] && cp "$file" "$dir/weekly/"

echo "[backup] off-site copy"
rclone copy "$dir/daily" "$OFFSITE_REMOTE/mongo/daily" --quiet
rclone copy "$dir/weekly" "$OFFSITE_REMOTE/mongo/weekly" --quiet
echo "[backup] mirror files bucket"
rclone copy "minio:$S3_BUCKET" "$OFFSITE_REMOTE/files" --transfers 4 --quiet

echo "[backup] prune"
find "$dir/daily" -type f -mtime +14 -delete
find "$dir/weekly" -type f -mtime +56 -delete
rclone delete "$OFFSITE_REMOTE/mongo/daily" --min-age 15d --quiet || true
rclone delete "$OFFSITE_REMOTE/mongo/weekly" --min-age 57d --quiet || true
echo "[backup] done $file"
