#!/bin/sh
# Installs the schedule (busybox crond, TZ=Asia/Qatar) and stays in the foreground. BACKUP_ON_START=1 runs one backup first.
set -eu
echo "${BACKUP_CRON:-0 2 * * *} /usr/local/bin/backup.sh >/proc/1/fd/1 2>&1" > /etc/crontabs/root
if [ "${BACKUP_ON_START:-0}" = 1 ]; then /usr/local/bin/backup.sh || true; fi
exec crond -f -l 8
