# R2 – 96 reviewed original images in one protected queue

The owner requested staged original-image migration without compression. This
bounded inventory uses the existing protected create-only helper, never a
parallel upload lane.

| Group | Objects | Unchanged bytes |
|---|---:|---:|
| Active collection images with Commons source evidence | 68 | 12,013,143 |
| Approved project-owned map artwork | 28 | 3,360,084 |
| Total | 96 | 15,373,227 |

The collection audit found 97 canonical/runtime-matched images and independently
checked Commons File identity, creator and license metadata for 77. The
collection image-credit correction (PR #8618) was necessary before this queue:
73 of the 77 selected rows now render complete attribution, and three
previously mirrored paths and two missing candidate files were excluded.
All 68 remaining existing binary files match the pinned Git blob, length,
SHA-256 and current canonical and runtime metadata. The test exercises the
actual selected collection renderer and its author, credit, license, source
and required modification visibility. The queue must remain private until the
credit repair is merged, deployed and verified against actual current public
runtime.

All 28 map artworks are existing active, approved project-owned original
illustrations for digitally open places (24 Criciúma, four other places).
Exact active register entries, reviewed Git blobs, full SHA-256, original
artwork hash, existing Kilder source references, and explicit not-photograph
disclosure were verified. No Creative Commons license is inferred for
project-owned art; two closed science places remain excluded. The renderer
files are pinned by exact Git blob, and the active map credit resolver is
tested on the current register.

All 96 actual current Pages source images and 96 pinned GitHub raw images
matched byte-for-byte. Every content digest is unique and disjoint from
the 649 already independently verified R2 objects. The PR inventory is
read-only; the main-only manual protected transfer rechecks exact source
and renderer state before conditional creation. No compression, deletion,
overwrite, source or production route change, Pages exclusion, or physical
visit/GPS changes. Actual transfer and public receipt are separate.
