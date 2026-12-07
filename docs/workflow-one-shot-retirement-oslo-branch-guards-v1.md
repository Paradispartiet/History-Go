# Historic Oslo production workflows — branch containment and retirement, batch 18 (K4)

Parent 67f1f7fcb3a874cb94b4b05196223af637bbe2b5, #7696. Twelve historically merged production jobs reviewed. Every associated PR below is verified merged to main. All workflows have contents: write and branch-specific push triggers. Eleven have parameterless workflow_dispatch; seven Tøyen jobs push to the selected ref, the other four target historical branches. Preserve manual repeatability on the original branch by adding an exact job-level github.ref check (not github.ref_name, which could also match a tag). A manual dispatch from main, another branch or tag skips the writer before checkout. No change to commands, test steps, permissions, source data or artifacts for these eleven. This is a deliberately tighter manual dispatch policy; users can no longer launch those jobs on main or alternate refs using the updated definitions. The exact old files remain in Git history; old branch definitions are not modified and may still run under their old policy. No change to existing GitHub workflow registrations yet.

| Workflow | Original branch | Merged PR | Proposed action |
|---|---|---|---|
| `toyen-trafo-front-portrait.yml` | `content/toyen-trafo-front-portrait-audit-20261105` | [#7069](https://github.com/Paradispartiet/History-Go/pull/7069) | Guard integrate |
| `toyen-trafo-hero-2010.yml` | `content/toyen-trafo-hero-focus-20261105` | [#7073](https://github.com/Paradispartiet/History-Go/pull/7073) | Guard integrate |
| `toyen-trafo-ots-brand-logo.yml` | `content/toyen-trafo-oslo-teatersenter-brand-logo-20261105` | [#7064](https://github.com/Paradispartiet/History-Go/pull/7064) | Guard integrate |
| `toyen-trafo-uks-brand-logo.yml` | `content/toyen-trafo-uks-authentic-brand-logo-20261105` | [#7065](https://github.com/Paradispartiet/History-Go/pull/7065) | Guard integrate |
| `toyen-trafo-ots-news.yml` | `content/toyen-trafo-ots-news-20261106` | [#7089](https://github.com/Paradispartiet/History-Go/pull/7089) | Guard integrate |
| `toyen-trafo-objects-archive.yml` | `content/toyen-trafo-objects-apparatpult-kjerne-20261105` | [#7062](https://github.com/Paradispartiet/History-Go/pull/7062) | Guard integrate |
| `toyen-trafo-people-illustrations.yml` | `content/toyen-trafo-people-illustrations-20261105` | [#7061](https://github.com/Paradispartiet/History-Go/pull/7061) | Guard generate |
| `tinghuset-ts09-integrate.yml` | `content/oslo-ts-09-tinghuset-vferdig-20261111` | [#7222](https://github.com/Paradispartiet/History-Go/pull/7222) | Guard build |
| `oslo-tinghuset-portrait.yml` | `production/oslo-sentrum-tinghuset-fagverk-20261022` | [#6573](https://github.com/Paradispartiet/History-Go/pull/6573) | Guard make-portrait |
| `oslo-sentrum-telegraf-photo.yml` | `production/oslo-sentrum-v1-separate-20261022` | [#6571](https://github.com/Paradispartiet/History-Go/pull/6571) | Guard materialize |
| `oslo-prosjektrom-licensed-photos.yml` | `place/oslo-prosjektrom-v1-20261103` | [#6964](https://github.com/Paradispartiet/History-Go/pull/6964) | Guard integrate |
| `oslo-v1-photo-batch04.yml` | `content/oslo-remaining-photo-batch04-20261018` | [#6378](https://github.com/Paradispartiet/History-Go/pull/6378) | Remove push-only file |

Only Oslo photo batch04 is retired from main inventory: no manual, reusable, scheduled or PR trigger. Its scripts, tests, reports and assets remain intact. Existing Tøyen, Tinghuset, Prosjektrom, Telegraf and Place-open validation/acceptance workflows stay unchanged. Do not claim that the remaining permanent workflows cover every historical producer command. Further retirement of the eleven manually runnable jobs depends on consumer and reuse review.

Static verification: each edited workflow has exactly one job, no existing job-level if, and the only textual change is the exact original-branch if line. Trigger branches and original commands preserved. Main and other refs are rejected by exact string equality; no actual GitHub dispatch exercised. Verify GitHub syntax, expected-branch dispatch, wrong-branch/tag skip, consumers and required contexts, no active runs and historical branch policy before merge. Prior per-workflow run-history access was denied. No manual CI, no branch deletion, no permission revocation.

Inventory projection: retirement stack 308 -> 307; combined with #7693 285 if all changes merge unchanged. No direct reduction in normal PR-run count from this batch.