FROM alpine:3.21
RUN apk add --no-cache mongodb-tools rclone tzdata
ENV TZ=Asia/Qatar
COPY backup.sh restore.sh entrypoint.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/backup.sh /usr/local/bin/restore.sh /usr/local/bin/entrypoint.sh
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
