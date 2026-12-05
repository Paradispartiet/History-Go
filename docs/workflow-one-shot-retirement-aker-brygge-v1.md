# Aker Brygge one-shot retirement, batch 17 (K4)

Parent 3ed49887eddda546c4d0b2ec1b33df53f1e2782a, #7694. Eight branch-specific push-only production workflows proposed for removal; seven associated production PRs verified merged into main on 2026-11-19. All eight Actions registrations verified active at inspection. Each has contents:write; none has PR, reusable, manual, scheduled or workflow-run triggers.

| Workflow | Historical branch | Merged PR | Actions ID |
|---|---|---|---|
| `aker-brygge-brand-header-evidence.yml` | `feature/aker-brygge-remaining-brand-visual-review-20261119` | [#7442](https://github.com/Paradispartiet/History-Go/pull/7442) | 423497951 |
| `aker-brygge-brand-logo-candidates.yml` | `feature/aker-brygge-original-logo-candidates-20261118` | [#7439](https://github.com/Paradispartiet/History-Go/pull/7439) | 422659577 |
| `aker-brygge-official-logo-discovery.yml` | `feature/aker-brygge-original-logo-candidates-20261118` | [#7439](https://github.com/Paradispartiet/History-Go/pull/7439) | 423490076 |
| `aker-brygge-drydock-wilse-1929.yml` | `assets/aker-brygge-historic-drydock-wilse-1929-20261119` | [#7457](https://github.com/Paradispartiet/History-Go/pull/7457) | 423619974 |
| `aker-brygge-snekkerbygget-illustration.yml` | `assets/aker-brygge-snekkerbygget-illustration-20261119` | [#7461](https://github.com/Paradispartiet/History-Go/pull/7461) | 423676345 |
| `aker-brygge-structure-overview.yml` | `assets/aker-brygge-verkstedhallene-licensed-overview-20261119` | [#7451](https://github.com/Paradispartiet/History-Go/pull/7451) | 423610198 |
| `aker-brygge-tiger-press-wordmark.yml` | `feature/aker-brygge-tiger-official-press-logo-20261119` | [#7448](https://github.com/Paradispartiet/History-Go/pull/7448) | 423517889 |
| `aker-brygge-svw-pdf-wordmark.yml` | `feature/aker-brygge-last-two-brands-20261119` | [#7445](https://github.com/Paradispartiet/History-Go/pull/7445) | 423513852 |

No production scripts, tests, source records, reports, images, or permanent validation gates deleted. Original workflow YAML remains retrievable from parent commit. Removing from main does not disable historical refs or remove run history. No branch deletion, permission change or CI dispatch. Preserve the manual-dispatch and PR validation workflows inspected in this batch.

Inventory: #7694 candidate 316 entries; this candidate 308 entries. With the earlier #7693 stack (302 entries), both retirement batches would produce 286 entries if combined unchanged. These are inventory counts/projections, not measured runtime or queue savings. Push-only retirement does not directly reduce PR jobs.

Before merge: verify latest/in-flight runs, historical branch reuse, downstream workflow_run/required check dependencies, and final routing audit. Previous per-workflow run history access was denied; merged PR alone does not prove absence of active runs. Draft until dependencies verified.