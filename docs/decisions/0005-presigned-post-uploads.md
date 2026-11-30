# 0005: Presigned POST for uploads

- Status: accepted
- Date: 2026-11-27

## Context

Browsers should upload JSON files straight to S3, without passing them through the app, with a 500 KB limit. A presigned PUT URL cannot limit the size of the upload.

## Decision

`POST /uploads/presign` returns a presigned POST policy that S3 enforces itself:
- a size of 1 to 512,000 bytes (`content-length-range`);
- a fixed `Content-Type: application/json`;
- one exact key under `uploads/` with a random prefix;
- a 5-minute expiry.

The call needs an API key, compared in constant time, and a file name matching `^[A-Za-z0-9._-]{1,100}\.json$`. The bucket blocks public access, its CORS rule allows POST only from the site's origin (`https://sonics.dev`), and the pod role may only `s3:PutObject` under `uploads/`.

## Consequences

- S3 rejects oversized or wrong-type uploads, so the app never handles file bodies.
- The feature is off unless both `UPLOAD_BUCKET` and `UPLOAD_API_KEY` are set, which today is dev only.
- The API key lives in a Kubernetes secret that is not in Terraform, so it must be recreated after each rebuild (see [rotate-upload-api-key](../runbooks/rotate-upload-api-key.md)).
