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

## Private build-only preview comparison (no delivery or exclusion)

The candidate manifest `docs/R2_BUILD_PREVIEW_CANDIDATES_20261227.json` contains
379 exact paths / 305,899,602 source bytes: 319 archival badge candidates
(no direct literal in the inspected runtime/entrypoints or active canonical
badge data; dynamic references, review links and distribution rights remain
pending), plus 60 individually source-verified portrait JPEGs from the
separate credit review (one MPO is deliberately excluded).

The original source SHA-256, Git blob, byte count and exact built-source
bytes must match before any transformation. A separately copied
`r2-preview-site` is the only write destination; the current repository and
baseline Jekyll output are unchanged. Badges retain PNG/WebP format,
full-frame original aspect ratio, 768px display fallback and exact resized
alpha; portrait JPEGs use 1600px maximum display size, no crop. Lossless
alpha and both black/white display comparisons are required; if a visual
threshold fails or no savings are possible the exact original bytes are
retained. All rows and output remain release-unauthorized. No claim is made
that an archive path can be excluded, or that a test fallback is an
independently reachable permanent R2 delivery route.

The PR-only build audit compares the baseline actual Jekyll tar/ZIP
measurement against this privately generated candidate tar and uploads
reports only, not either large Pages artifact. Pillow 13.0.0 is pinned to
the official verified CPython3.12 manylinux x86_64 wheel hash. The
candidate report states measured local equivalent ZIP bytes, not a
service-upload receipt. A later release requires verified R2 original
delivery and exact rights, attribution/disclosure, dynamic reference
and old direct-link policy, independent fallback and full final CI.

Local separate-copy validation of all 379 exact candidate assets:
305,899,602 original bytes → 127,754,078 display-preview bytes, reduction
178,145,524 raw bytes. Of the 319 badge archive candidates, 313 are
smaller; six retain exact original bytes. The actual Chromium isolated
delivery test recovered 319/319 simulated remote failures to correctly
typed badge fallbacks, and 60/60 portrait failures to JPEG fallbacks.
This is **not** a live R2 transfer or a measured complete Pages artifact.
The dedicated read-only Jekyll audit is the next complete-package test.

### Nature build-copy measurement, R4

Separate private WebP display previews for 108 exact active project-art candidates and nine byte-identical archive aliases (117 paths; 65,331,860 source bytes). No rights approval is inferred from an original-art evidence match. Full-frame proportional maximum 1024 pixels, source format and RGB/RGBA mode preserved, exact resized alpha and ICC/EXIF/XMP metadata, black/white 500px display MAE <= 2.5/255 or original retained. No original Git blobs or public routes are touched. Actual private prototype: 21,693,616 bytes, 43,638,244 raw bytes saved; 117/117 browser simulated fallback loads passed and 3/3 simulated full originals loaded. Worst eight visually compared (maximum MAE 1.258). The new complete build-copy measurement is required before reporting an additional compressed archive saving. Explicit rights/credit review, verified original R2 delivery, independent fallback and actual public test remain mandatory before production. This workflow has no deployment rights.

### R5 same-format PNG display fallback measurement

91 disjoint large true PNG candidates (59 cards, 15 nature, 10 place pictures, 7 quizcards), exact original blob/hash; palette, text metadata, invalid or small files held. Full frame proportional 1280px, exact PNG resized RGB/RGBA pixels and ICC/EXIF/DPI/transparency, black/white 750px visual MAE <= 2.0/255 or original retained. Private prototype measured 257,740,584 -> 156,037,849 raw bytes, saving 101,702,735; worst MAE 0.730, worst eight original/preview visually compared including card text. Actual Chromium 91/91 local PNG fallbacks after simulated remote 404 + 3/3 simulated full originals passed. No source path or MIME changes, no original deletion or license/distribution authority. Full read-only build-copy measurement required for actual archive savings.

### R6 additional same-format WebP/JPEG display preview

Exact built-member inventory after R5: 323 residual high-resolution single-frame RGB/RGBA images, 210,760,820 bytes. Review-only scope selects 286 exact Git-tree files (268 WebP, 18 JPEG, 150,532,002 bytes), holding 36 metadata-sensitive EXIF/XMP/Photoshop files and one named original source file. Full frame proportional 1024px WebP, 1280px JPEG, quality 90, exact resized alpha and ICC / DPI and static WebP background/loop. Never replace an original Git file; if display MAE at 600px on black/white backgrounds exceeds 2.5/255 or metadata differs, retain the original. This experiment does not establish upload or distribution authority for these candidates. Actual private preview output: 77,657,051 bytes, 72,874,951 raw bytes saved; 281 reduced, five quality-held. Worst MAE 2.480; inspected worst-eight original vs preview. Actual Chromium 286/286 simulated remote 404 -> local exact preview bytes, three original primary responses; no live R2 writes. Nine unit checks, including metadata hold; generated archive must be measured by the read-only Jekyll job. Existing credited originals and all public routes preserved. Release requires separately verified rights, original R2 bytes and independent fallback, and the actual archive under 900 MB.

### R7 medium WebP/JPEG fallback measurement

From 748 disjoint residual built entries above 150kB, 616 initially passed exact source and single-frame/metadata checks. Five named original badge master files were additionally held after inspection: final 611 source files, 180,368,502 bytes. Private generated-copy same-format 900px proportional full-frame previews, exact resized alpha, static WebP and ICC/DPI preserved, EXIF/XMP/Photoshop and original paths rejected. At 600px display MAE <= 2.5/255 or retain original. Of 611, 524 smaller (87 exact originals retained); measured raw 122,158,937 bytes, saving 58,209,565. Worst MAE 2.465; inspected worst eight including actual badge letters and Criciúma hero illustrations. Actual local Chromium intercepted remote failures exercised all 616 initial candidates (including all 611 final candidates), plus 3/3 simulated original successes; nothing uploaded to R2. 10 local unit checks, archive report tests 3/3. Production remains unchanged; require actual archive below 900MB and independent original delivery and rights/credits before any release.

### R8 supplemental true PNG medium preview

23 disjoint exact single-frame RGB/RGBA PNG candidates, 53,427,291 bytes; named sources, palette and text metadata held. Full-frame proportional 900px same-format preview, exact resized pixels and alpha, preserved ICC/DPI/EXIF/transparency, MAE at 750px <=2/255. 23/23 reduced to 32,503,424 bytes, raw saving20,923,867; maxMAE1.129, actual worst-eight comparison shows legible badge lettering. 11 unit checks, 3 archive tests, exact local browser23/23 simulated404 fallback + 3/3 simulated originals. No original source or public path mutated, no upload authority. R7 and R8 actual read-only build measurements passed. R8 run 52123387927, artifact 17982112157, SHA-256 81d1f36cb35fdb0913ce3fd25b02f51df7dfb005b72f7c3ba5029a4eb4f8fec6: 1,401,367,393 -> 928,837,439 equivalent ZIP bytes, 472,529,954 reduction; all 28,225 member paths preserved, 1,507 manifest rows matched exact source/fallback sizes. Still 28,837,439 bytes above 900MB. No production release until actual under900MB plus rights/verified original delivery and fallback.

### R9 map display fallback measurement

496 disjoint exact 512px WebP files from bilder/kart/steder, 59,441,502 bytes, original sources preserved. Full-frame proportional 384px fallback preserves original RGB/RGBA mode and exact resized alpha, ICC/static WebP metadata; quality 92; threshold MAE <=2/255 on 250px black/white render or original retained. The existing active map imagery is not changed: this is a private build-copy fallback test only, requiring reliable original R2 delivery before any production use. 451 smaller, 45 exact originals retained; raw output25,098,542 bytes, saving34,342,960; worst MAE1.9999; inspected eight worst original/preview pairs. 12+3 local tests and actual Chromium496/496 simulated remote404 to exact local fallback plus3/3 primary. No original path, production art, registry, or rights/credit change. R9 passed all five actual CI workflows. Run 52124488222, artifact 17981818746 SHA-256 7bb6a7748863d31a536505b872612b454a033118c5f4967b6d41f5c773fe2d82. Actual 28,225-member build preserved all paths; all 2,003 manifest source/fallback byte counts matched. Equivalent ZIP 1,401,409,585 → 894,539,821 bytes, savings 506,869,764. Unpacked payload 1,828,434,041 → 1,318,596,195 bytes (509,837,846 reduction), still 318,596,195 above the [official GitHub Pages published-site 1GB limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Equivalent ZIP under 900MB is not proof of production capacity. Require safe actual unpacked payload, permanent verified R2 original delivery, permissions/credits/fallback, and final CI before any production change.

### R10 tighter same-format PNG display fallbacks (private build-copy candidate)

For the same 91 exact PNG display paths already admitted in R5/R9, try a 900px full-frame proportional fallback alongside the prior 1280px fallback. Select the smaller result only after both use the existing unchanged exact resized-pixel/alpha/ICC/EXIF/DPI/transparency and black/white 750px MAE <= 2/255 gates. If the tighter candidate fails quality or is not smaller, keep the previous accepted fallback, never replace it with larger original bytes. The prior fallback bytes and SHA are reported for exact comparison. No new manifest paths, no format, MIME, original source, credit, license, or distribution/exclusion policy changes.

Actual isolated measurement: 257,740,584 source bytes, R9 156,037,849 fallback bytes, R10 74,930,478 bytes, incremental 81,107,371 raw bytes saved (all 91 selected; 91/91 prior R9 fallback hashes and final wrapper outputs matched). Max display MAE 1.993207 at the same 750px; visual worst-eight comparison and Aker Brygge QuizCard fine text at 750px checked. Actual local Chromium with original resolver: 91/91 simulated remote 404 -> exact local PNG and 3/3 simulated original success. 13/13 unit checks including fine contrast pattern holding the previous 1280px fallback, 3 archive tests. Expected unpacked reduction is not an actual complete archive measurement; read-only Jekyll CI must confirm exact member paths and bytes. This is an experiment only; no upload, deletion, or release authorization.

R10 actual read-only Jekyll job 52132934816 passed all five workflows. Artifact 17986051105, SHA-256 4db72a1310a388071f74bcc4ab3f519e8be861fb763f443b85303f69e6b8218a. All 2,003 source SHA-256 hashes and sizes identical to R9; 1,912 unchanged fallback hashes and 91 smaller PNGs. All prior 28,225 paths preserved, three new coordinate-evidence files from main; exact generated-member/fallback size parity. Actual raw payload 1,237,523,899 bytes and equivalent ZIP 813,481,799 bytes; still 237,523,899 above the published-site 1GB limit. No live R2 delivery or production release.

### R11 tighter archived badge full-frame fallbacks (private build only)

Within the same 319 exact already admitted archive-only badge paths (22 PNG and 297 WebP), test proportional 512px, then 640px when the first candidate is not smaller or fails, preserving the previously accepted fallback when neither qualifies. Existing unchanged MAE <=3/255 at 384px on black and white backgrounds, exact resized alpha, plus exact decoded source metadata dictionary and lossless resized PNG pixels. No new paths or approvals; named original files remain unmodified in Git; no changes to live rendering/published art.

All 319 source SHA-256 hashes/sizes and prior R10 fallback byte counts/hashes verified against actual build artifact. Original 248,253,369 bytes; old fallback 105,827,295 bytes; new fallback 64,140,490 bytes, saving 41,686,805 raw bytes (256 smaller: 174 use 512px, 82 use 640px, 63 exact previous retained). Worst same-display MAE 2.997326; inspected worst eight badges with Portuguese, English, French and Spanish lettering and embroidery, retained all legibility. Chromium actual local image decoding 319/319 simulated remote 404 fallback and 3/3 simulated primary success. 15/15 candidate unit tests including metadata/pixel and fine-detail previous-768/640 preservation; 3/3 archive tests. A full actual Jekyll artifact is still required to confirm overall raw/ZIP figures; raw remains expected above the limit. No original writes, uploaded objects, delivery claims, path exclusions or production authorization.
