#!/bin/sh
# One-shot, idempotent: private bucket + an S3 user restricted to that bucket (the API never sees the root credentials).
set -eu
mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
mc mb --ignore-existing "local/$S3_BUCKET"
mc anonymous set none "local/$S3_BUCKET" # downloads only through short-lived signed URLs

cat > /tmp/vizo-api-policy.json <<POLICY
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject","s3:ListBucket","s3:GetBucketLocation"],"Resource":["arn:aws:s3:::$S3_BUCKET","arn:aws:s3:::$S3_BUCKET/*"]}]}
POLICY
mc admin policy create local vizo-api /tmp/vizo-api-policy.json 2>/dev/null || mc admin policy create local vizo-api /tmp/vizo-api-policy.json --overwrite 2>/dev/null || true
mc admin user add local "$S3_ACCESS_KEY" "$S3_SECRET_KEY" 2>/dev/null || true
mc admin policy attach local vizo-api --user "$S3_ACCESS_KEY" 2>/dev/null || true
echo "minio ready: bucket $S3_BUCKET, user $S3_ACCESS_KEY"
