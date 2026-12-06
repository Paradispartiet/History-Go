# PlaceCard – felles elverutegate, pulje 14 (K4)

Parent 6860850a294c89562fbf64cf070d517aa7238405 (#7688). Six original lightweight PlaceCard curation workflows become one Node 22 read-only workflow. All 42 unique original path filters retained, including historical workflow paths, plus new owner path. All six exact Node test invocations remain separate subprocesses; failure in one does not suppress the others, but final exit fails on any failed test. Same checkout/setup actions, manual dispatch and stale-run cancellation. New shared timeout 15 minutes instead of six individual 5-minute job ceilings; verify actual timing. On a single site edit, all six tests now execute; on shared Brands changes, six separate jobs become one. No npm install or browser work added. No domain/test files changed. Existing desktop/mobile/tablet and rights/illustration/browser gates unchanged.

Original workflows:
- .github/workflows/alna-bryn-placecard-curation.yml: node --test tests/alna-bryn-placecard-collections-v2.test.mjs
- .github/workflows/alnaparken-placecard-curation.yml: node --test tests/alnaparken-placecard-collections-v2.test.mjs
- .github/workflows/svartdalen-placecard-curation.yml: node --test tests/svartdalen-placecard-collections-v2.test.mjs
- .github/workflows/myralokka-placecard-curation.yml: node --test tests/myralokka-placecard-collections-v2.test.mjs
- .github/workflows/voienfossen-placecard-curation.yml: node --test tests/voienfossen-placecard-collections-v2.test.mjs
- .github/workflows/vulkan-industriomrade-placecard-curation.yml: node --test tests/vulkan-industriomrade-placecard-collections-v2.test.mjs

Before merge: verify actual six-test runtime and negative failure propagation, clean-tree behavior, required check context migration and workflow_run references, path-routing scenarios, final head. Static coverage only; no measured capacity savings. New job/workflow names replace old contexts. Keep browser-heavy Aker Brygge, Tjuvholmen and Akerselva gates separate pending isolation and dependency review. Coordinate upstream PRs. No manual duplicate CI.
