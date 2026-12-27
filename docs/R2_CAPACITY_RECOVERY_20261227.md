# R2 capacity recovery — measured stage 1 (2026-12-27)

Current deployed site is not the latest main. Two Pages deployments of
`4e240ed7b572d9c35ef5c9b3929bd4cd48a71e8d` timed out after warning
that the artifact is **1,398,683,847 bytes** (run 52103822571, attempts 1/2).
The published Pages limit is 1 GB. The conservative release target is
900,000,000 bytes, requiring at least 498,683,847 bytes of measured reduction
from this build. Source-image bytes and artifact bytes are different measures.

## Exact source ledger (all image formats under bilder/)
`python3 scripts/r2-capacity-preflight.py --report /tmp/r2-capacity.json --artifact-bytes 1398683847`

| Evidence status | Paths | Source bytes |
| --- | ---: | ---: |
| Prior verified R2 transfers (not live reverified) | 23 | 11,408,150 |
| Exact owner-approved upload, pending mirror | 15 | 7,798,688 |
| Not established by these transfer/approval registers | 3,682 | 1,289,575,601 |
| Total | 3,720 | 1,308,782,439 |

Each source row has its current Git blob, SHA-256, exact path and size.
Changes to a historically approved or transferred file invalidate that
evidence. Unknown rights do not mean no permission exists; they mean the
specific release record does not establish it. The report is not an upload
allowlist and never authorizes Pages exclusion. Review queues are sorted by
bytes (not assumed rights).

Highest-weight review groups: kort 392,048,367 bytes; merker 345,829,412
unreviewed bytes; places 259,123,630 bytes; natur 146,320,331 bytes. Start with
these groups, inspect exact project-owned art evidence and third-party
licensing/required credits, distinguish master archives from live references,
and prepare independently bounded batches. Do not copy rights from a
derivative to a master or infer from a filename. Do not omit paths solely
because a literal search does not find them.

## Stage gates

1. Existing exact 15-file mirror: in [R2 media pilot](https://github.com/Paradispartiet/History-Go/actions/workflows/r2-media-pilot.yml)
   run on main with category `godkjente-15-20261217` and `upload=true`.
   Preserve protected environment and exact digest restrictions. Confirm the
   actual run and verified report (15 files and 7,798,688 bytes).
2. Confirm all 38 exact objects using a credential-free live read with
   validated HTTP status, MIME, size and SHA-256. Historic receipts cannot
   replace current verification. Development origin is not production origin.
3. Prepare further exact-file approvals from verified provenance and credits.
   No blanket upload of a directory. Preserve existing canonical local paths.
4. Before any individual Pages exclusion, prove permanent production origin,
   correct runtime route and independently reachable permitted fallback,
   real image rendering and offline/pilot acceptance as required. Preserve
   original Git assets and rollback ability. Exclusions must be exact paths,
   never a broad directory glob.
5. Build the actual release artifact without publishing. The deterministic
   capacity check accepts the measured artifact only:
   `python3 scripts/r2-capacity-preflight.py --report /tmp/r2-release.json --artifact-bytes ACTUAL_BYTES --require-capacity`.
   Exit 2 means no release capacity proof. If under 900 MB, all independent
   route/quality and deployment gates still apply. After genuine deploy verify
   live routes, public file parity and the Her og nå release.
6. Rollback: original Git blobs are never removed. Restore the previous
   proven deployment/route; no batch delete or permissions change.

**State:** no new R2 writes, no Pages exclusions, no runtime activation,
app address or plan changes. No physical iPad acceptance is asserted.

## Actual build-package audit (read only)
The earlier Pages build log for run 52103822571 records the exact
`jekyll-build-pages@v1` revision 44a6e6beabd48582f863aeeb6cb2151cc1716697,
followed by `upload-pages-artifact@v3` creating a single uncompressed tar
(`--dereference --hard-dereference --exclude=.git --exclude=.github`),
and the artifact uploader applying ZIP DEFLATE level 6. Its service-uploaded
archive measured 1,398,683,847 bytes.

`.github/workflows/pages-built-capacity-audit.yml` uses that actual pinned
Jekyll builder on the PR checkout, creates a real tar from its generated
site (not a Git tree estimate), measures an equivalent local ZIP at level 6,
and uploads only the small JSON report listing each actual archive member,
byte size, groups and largest files. This measures the build byte count
without another huge service upload, and deliberately distinguishes local
equivalent compression from actual service-uploaded bytes. It never
calls deploy-pages, modifies repository settings, changes checking
permissions, buys capacity or excludes files. A capacity fail is a result
of the audit, **not** approval to publish or alter the quality gates.

Fresh source audit on descendant main `ba3107be794d7fda919064fba6159d50f6311948`
contains 3,722 tracked images / 1,311,102,131 bytes: the two newly merged
Holmenkollen portraits add 2,319,692 bytes. R2 receipt/approval counts are
unchanged. The 1,398,683,847-byte measurement remains the prior actual
service-uploaded archive, not a claim about the descendant's output.
