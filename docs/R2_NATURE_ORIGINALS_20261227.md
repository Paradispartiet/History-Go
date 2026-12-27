# R2: exact nature-original mirror, 27 December 2026

This bounded transfer continues the owner's approved staged R2 migration and the
17:34 instruction to move original images, not compress them. It is an upload
batch only. No production resolver, site exclusions, new license, image
resizing/re-encoding, original deletion, domain purchase or account change.

| Reviewed scope | Quantity |
|---|---:|
| Existing Git/Pages paths | 100 |
| Unique content-addressed WebP objects | 91 |
| Original bytes of the paths (including aliases) | 59,643,442 |
| Unique bytes to mirror | 49,662,932 |
| Held because explicit original-art indication was insufficient | 17 |

The accompanying exact manifest pins the source Git tree and each original
artwork quality/evidence record. Every selected source is approved for existing
publication and has exact original-art provenance. All 100 actual current Pages
URLs returned the original bytes and SHA-256; all 91 unique original paths
pinned to the repository commit returned the exact same original bytes. No image
was written or modified. The raw GitHub check establishes original byte parity,
not production CDN suitability or offline acceptance.

The dedicated workflow uses the existing protected `r2-media` environment,
manual dispatch on `main` only, and shared serialized write group. PRs perform
read-only exact inventory, tests and an AWS CLI capability check. In a manual
mirror all objects are probed before any write: identical live objects are
retained, unexpected responses stop the batch, and only missing objects receive
atomic create-only PutObject requests with `If-None-Match: *`. The successful
receipt requires exact public response, content type, size and SHA-256 for every
unique object, with all original aliases accounted for. This follows
[Cloudflare's documented conditional writes](https://developers.cloudflare.com/r2/api/s3/conditional-operations/).

No Pages path can be excluded merely because inventory passes or an upload
finishes. A permanent approved origin, reliable original fallback, runtime,
rights/credits and actual physical iPad acceptance remain separate gates.
The manifest's raw path bytes are potential capacity relief, not present savings.
