# R2 capacity recovery — stage 1 implementation plan

> **For agentic workers:** use a verified final-head review and preserve all existing quality gates.

**Goal:** measurable, fail-closed migration queue and capacity gate for all repository image originals, without changing the production origin or any published paths.

**Architecture:** extend the existing exact-byte badge evidence model to a read-only repository-wide ledger. Keep historic transfer, explicit upload approval, and production exclusion as distinct states. Use the measured Pages artifact size as the release budget input, not the sum of compressed source files.

**Tech stack:** Python 3 standard library, Git index, Actions PR validations.

**Spec:** existing `docs/R2_ACTIVE_BADGE_ROLLOUT.md`, `infra/r2-media/README.md`, the four exact transfer/approval documents and the 2026-12-27 owner-approved staged migration. Current Pages build 1,398,683,847 bytes; conservative release budget 900,000,000 bytes.

## Constraints
- GitHub Originals preserved; no domain, plan, purchase, runtime, credential, protected environment or production setting changes.
- No exclusion from Pages in this phase. Historical transfer is not current live proof, and R2 test origin is not a production origin.
- Rights not assumed from a filename, directory, existing public GitHub path, or similarity.
- Existing exact-batch upload guard remains untouched.

## Tasks
- [x] Implement `scripts/r2-capacity-preflight.py` and `tests/test_r2_capacity_preflight.py`: inventory current tracked images under bilder, verify blob and SHA-256, reconcile exact historic/approved paths, reject malformed/overlapping/stale evidence, report bytes by state and group and ranked review queue. Report measured budget and fail with exit code 2 on `--require-capacity` if above target.
- [x] Add PR-only read-only capacity CI; test independent of credentials or external requests. Record current actual head, exact count and measured budget in PR. No deployment on merge until artifact has a valid capacity remedy.
- [x] Run existing upload authorization regression tests plus new tests; review counts and exact diffs.
- [ ] Subsequent stages: rights review of large groups, run existing batch15 exact approved mirror, verify permanent distribution origin and tested fallback, then separately enable only verified exact paths and measure actual build. Do not turn a historic report into authorization.

- [x] Add `scripts/pages-built-capacity-report.py` with archive safety tests and the separate PR-only pinned Jekyll build audit workflow. Measure real tar and local ZIP, never upload full Pages artifact. Only report JSON is retained; no claim of live publication.
- [x] Prototype exact source/display fallbacks for 319 archival badge candidates and 60 portrait images; 319/319 and 60/60 simulated failures recover in actual Chromium; source art preserved. Compare full generated Pages copy with the verified baseline tar in the read-only audit. Report actual local-equivalent sizes only. No production path or distribution change.
