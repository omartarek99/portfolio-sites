#!/bin/sh
# Usage: restore.sh /backups/daily/vizo-<stamp>.archive.gz   (or a path you copied in with rclone)
# DROPS the existing collections in the target database, then loads the archive. Stop api + worker first.
set -eu
[ $# -eq 1 ] && [ -f "$1" ] || { echo "usage: restore.sh <archive.gz>" >&2; exit 2; }
gzip -t "$1"
mongorestore --uri="$MONGO_BACKUP_URL" --archive="$1" --gzip --drop
echo "restored $1"
