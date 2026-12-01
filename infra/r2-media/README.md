# R2 read-only Worker pilot

Status: prepared only; not deployed. App URLs and local files remain unchanged.
Cloudflare's workers.dev is useful for a no-domain pilot, not its recommended business-critical production route. No domain purchase or plan change is authorized.

- Worker name: history-go-media; module: worker.mjs.
- R2 binding MEDIA -> existing history-go-media bucket.
- Only the ten exact keys in docs/R2_MEDIA_VERIFIED_PILOT.json may be served.
- GET and HEAD only. No list, upload, delete, secret, or arbitrary proxy.
- Size and MIME checked against manifest; no runtime cryptographic verification. CI compares all local source bytes against SHA-256 and mocks the bucket. Real deployed byte verification remains mandatory.
- Public assets only; CORS allows public image reads. One-day browser cache; no edge-cache implementation or savings claimed.
- wrangler.json disables public and preview routes by default. No automated deploy or Cloudflare credentials.
- Before enabling any pilot route: verify account/bucket binding; confirm public distribution scope; record the actual URL; check all ten GETs for byte count, MIME, SHA-256 and HEAD; verify 404 for unknown path and 405 for writes. Keep local fallback.
- For iPad: dashboard Workers & Pages, create a separate Worker, paste worker.mjs as module code, bind R2 MEDIA under Settings/Bindings. Confirm the exact route before enabling the public pilot. Do not modify the app or disable the existing r2.dev test endpoint yet.
- Production gate: real Safari, offline fallback, production origin, usage limits and rollback. Do not remove repository originals.

References:
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
