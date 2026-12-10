# R2 read-only Worker pilot — V1 and staged V2

## Verified scope and release state

- V1 default export: ten Music images, 4,665,278 bytes. The deployed V1 Worker was independently checked on December 1, 2026 ([PR #7635](https://github.com/Paradispartiet/History-Go/pull/7635)).
- V2 candidate: the same ten Music images plus eight Literature underbadges, 18 unique keys, 8,734,594 bytes. Direct Literature R2 verification passed December 10, 2026 ([PR #7836](https://github.com/Paradispartiet/History-Go/pull/7836)).
- V2 is staged, not enabled. The default export remains `createWorker()` (V1). No request, query, environment flag or runtime setting can enable V2.
- Literature parent badge is explicitly excluded. Other categories, masters, user data and arbitrary objects are not allowed.
- Local artwork, app URLs, service worker and existing pilot pages are untouched. The production app continues to use local images.
- Cloudflare workers.dev is a test route, not an approved permanent production origin. No domain purchase, plan change, credential or automated Cloudflare deployment is authorized.

## Read-only behavior

Worker name: history-go-media; module: worker.mjs. R2 binding MEDIA points to history-go-media. GET and HEAD only, exact allowlist, no arbitrary proxy or write access. Size and MIME are checked at runtime; SHA-256 is checked in tests and live diagnostics, not on each Worker request. CORS is public; browser cache is one day. No edge-cache savings claimed.

Wrangler configuration remains closed by default (workers.dev and preview URLs disabled, no routes). Tests independently verify all 18 source files, exact active paths, approval records, bytes and hashes, mock GET and HEAD, malformed and unlisted keys, denied methods, invalid object responses and default V1 isolation.

## Live diagnostics from iPad

After this package is merged, open [R2 read-only Worker pilot](https://github.com/Paradispartiet/History-Go/actions/workflows/r2-media-worker.yml) on GitHub, select Run workflow on main, and choose a target:

| Target | Expected GET | Expected HEAD | Expected rejection probes |
| --- | ---: | ---: | ---: |
| direct | 18 | 18 | 0 |
| worker-v1 | 10 | 10 | 11 |
| worker-v2 | 18 | 18 | 3 |

The manual job makes only read-only public requests, rejects redirects and checks status, MIME, lengths, SHA-256 of GET bodies and known rejection paths. V1 additionally verifies the eight Literature keys remain denied through the Worker. No credentials or bucket writes. Normal PR CI has no external network dependency for image verification.

CLI equivalent: `node infra/r2-media/verify-live.mjs direct` (or `worker-v1`, `worker-v2`). An unexpected response exits nonzero. Do not use a V2 success claim before actual V2 deployment.

## Acceptance and rollback

1. Before V2 deployment, confirm the real iPad Music pilot: local 10, remote 10, simulated failure local 10, all zero final errors. Confirm the isolated Literature pilot: local 8, direct R2 8, simulated failure local 8. Test portrait/landscape and rapid mode changes. Record actual date, browser/device and results; automated Linux WebKit is not a substitute.
2. Run direct and worker-v1 live checks. Verify all 18 direct objects, V1 music and the eight V1 Literature denials. Record links to jobs.
3. Only after those acceptance gates and authorization for the V2 pilot deployment, prepare the standalone Worker module by changing its final export from `export default createWorker();` to `export default createWorker(ALLOWED_V2);`. The source change must be reviewed/tested as a separate release step. Existing binding and route must be confirmed; no new domain is required for the pilot. Keep the old deployed version available for rollback.
4. Run worker-v2 live verification (18 GET, 18 HEAD, three rejection probes), then test Worker delivery and fallback on the physical iPad. Do not claim a pass based on mocks or direct R2 alone.
5. Production application activation is a separate decision: permanent origin, actual UI and offline checks, usage limits, safe rollback, and verified fallback before any Pages exclusion. Repository originals stay untouched.
6. If any verification fails, keep local application paths unchanged and revert the deployed Worker to the last verified V1 version. Re-run worker-v1 diagnostics and confirm the Music pilot. Do not disable the direct R2 test endpoint or delete objects as a troubleshooting step.

References:
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
