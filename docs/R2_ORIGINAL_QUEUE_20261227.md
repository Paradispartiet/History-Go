# R2 – one protected run for 402 reviewed original images

The owner requested staged original-image migration, not compression. This queue
combines three exact, separately validated groups under the existing protected
`r2-media` environment and the same serialized create-only mirror write lane.
Run once on main; already identical R2 objects are kept, not overwritten.

| Group | Original paths | Unique objects | Original object bytes |
| --- | ---: | ---: | ---: |
| Previously reviewed nature original art | 100 | 91 | 49,662,932 |
| Previously reviewed licensed place images | 91 | 91 | 42,826,224 |
| Additional Commons-reviewed place images | 220 | 220 | 56,383,636 |
| **Total** | **411** | **402** | **148,872,792** |

The 220 additional originals have current canonical credit/source/CC or
public-domain metadata with documented transformation, independently confirmed
against exact Wikimedia Commons File records, Artist, license and original
file identity. Some lacked a previously recorded asset SHA, so the exact
current Git blob and its full SHA-256 were independently computed and bound to
the canonical record. All 220 actual current Pages URLs and all 220 pinned
GitHub raw originals matched byte-for-byte; actual compiled Kilder rendering
contained the existing credit, license and source links for all 220. Ambiguous
license/author/provenance records are excluded. Existing attributions are not
edited or replaced. No image was resized, recompressed or regenerated.

The queue pins all three exact manifests and fetches only the 675 reviewed
source/evidence paths in addition to its small control files. PRs run a
read-only inventory and tests; manual main is the only upload path. Before
writing, all 402 objects are probed; unexpected public data is a hard failure.
The atomic create-only PUT and public SHA/length/MIME verification use the
already-reviewed shared original-image helper.

This is not production activation or a Pages exclusion. Git originals remain.
A reliable permanent approved origin and exact original fallback, runtime,
rights/credits and physical iPad acceptance are separate release gates.
