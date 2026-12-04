# Engangsworkflows – avviklingsregister, pulje 16 (K4)

Independent PR against main at 0f1e046ac8b591eb998d4bcad98ad50e3bf2017c; no file overlap with the preceding PlaceCard stack. The eight originals are byte-identical (GitHub blob SHA) on main and the head of #7693. Each is push-only, tied to a specific historic branch, with no PR, schedule, reusable or manual trigger. GitHub confirms each associated production PR was merged to main. All eight workflow registrations still show active, and all eight historical branch names still exist. This is a proposal to remove the files from the permanent main inventory, not to delete historical branches, delete workflow-run history, revoke permissions, or disable existing workflows on other refs. Existing scripts, tests, generated data, reports and assets remain unchanged.

| Workflow | Original branch | Merged PR | Merge date | Actions ID | Contents |
|---|---|---:|---|---:|---|
| `fotogalleriet-finalize-once.yml` | `research/fotogalleriet-v1-tekst-20261102` | [#6937](https://github.com/Paradispartiet/History-Go/pull/6937) | 2026-11-03 | 405286787 | write |
| `oslo-fiskehallen-final-photo-index-20261019.yml` | `content/oslo-fiskehallen-v1-source-photo-20261019` | [#6390](https://github.com/Paradispartiet/History-Go/pull/6390) | 2026-10-19 | 389400733 | write |
| `oslo-last-place-photo-20261019.yml` | `content/oslo-last-two-place-photos-20261019` | [#6387](https://github.com/Paradispartiet/History-Go/pull/6387) | 2026-10-19 | 389089020 | write |
| `oslo-place-photo-batch06-20261019.yml` | `content/oslo-eight-remaining-photos-20261019` | [#6386](https://github.com/Paradispartiet/History-Go/pull/6386) | 2026-10-19 | 389071179 | write |
| `oslo-twenty-photo-publication-20261019.yml` | `content/oslo-twenty-photo-publication-20261019` | [#6385](https://github.com/Paradispartiet/History-Go/pull/6385) | 2026-10-19 | 388917402 | write |
| `oslo-v1-four-photo-candidates.yml` | `content/oslo-four-photo-candidates-20261018` | [#6376](https://github.com/Paradispartiet/History-Go/pull/6376) | 2026-10-18 | 388626668 | read |
| `aker-brygge-v1-sync.yml` | `feature/aker-brygge-v1-scoped-20261118` | [#7432](https://github.com/Paradispartiet/History-Go/pull/7432) | 2026-11-18 | 422562786 | write |
| `oslo-bolk05-quiz-candidate-audit.yml` | `research/oslo-sentrum-bolk05-tekst-20261101` | [#6867](https://github.com/Paradispartiet/History-Go/pull/6867) | 2026-11-02 | 403892483 | read |

Exact original YAML remains available at parent commit 0f1e046ac8b591eb998d4bcad98ad50e3bf2017c in .github/workflows/ and can be restored from Git history if a reviewed repeat is necessary. No redundant copies are added to the active workflow directory.

Preserve Tinghuset TS09 integrate and Film/TV monotonicity repair pending manual-dispatch and dependency review. Preserve DNT C46 (main push trigger). Do not retire PR validation, reusable workflow, or scheduled controls on the basis of age.

Inventory measured from GitHub Contents API: main 324 entries; after this isolated proposal 316 entries. #7693 head 302 entries; applying this independent deletion after that stack would yield 294 entries if no intervening changes. Earlier program baseline of 410 was reported separately and cannot be reconciled with this measured main snapshot; do not confuse historical target arithmetic with the actual inventory. No automatic PR jobs are eliminated by deletion of push-only jobs; actual queue effect not measured.

Merge blockers: recent/in-flight run status and downstream workflow_run or other references and required checks need verification; the connector refused per-workflow run list endpoints. Verify branch tips and whether reuse is still planned before merge; old refs retain their workflow definitions until separately handled. Check canonical CI routing and final diff on latest main. No manual CI dispatch. No claims of runtime parity.