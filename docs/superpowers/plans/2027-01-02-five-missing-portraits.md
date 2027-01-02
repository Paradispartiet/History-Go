# Five missing People portraits implementation plan
> **For agentic workers:** Execute the plan task-by-task using TDD. Do not broaden this exact authorization.
**Goal:** Repair exactly five known missing references preserving original photos, source rights and watermark.
**Architecture:** A pinned, one-batch manifest and fail-closed helper shared by apply and scope verification; original bytes verified before mutation; ordinary workflow remains unchanged unless explicit exact repair mode. Canonical output and all generated views verified against unchanged preimage.
**Tech Stack:** Existing Node/TypeScript, sharp, GitHub Actions.
**Spec:** docs/superpowers/specs/2027-01-02-five-missing-portraits.md
## Tasks
- [ ] Test and implement exact guard: pin complete manifest hash, require exact 5 selections and candidate IDs, exact original canonical SHA, exact row ID/index/hash, missing old references and intended new paths in git index and filesystem casefold, reject stale/extra/working/symlink paths.
- [ ] Test and integrate one explicit repair mode into existing applyCandidates and scope prepare/audit. Keep ordinary nonempty guard. All 5 checked before writes, validate existing provider/license/identity/quality, verify exact downloaded original hash, byte count and dimensions against manifest. Preserve original JPEG; verify Joachim lossless padded card pixel equality. Exact source metadata and flags only, no unrelated mutation.
- [ ] Update controlled workflow native scope only for explicit exact repair, normal workflow unchanged. Use current reviewed selection, no broad source or write permission, no bypass of draft review. Validate attributions, global/place projections, Civication neutral fallback for protected portraits, old ordinary behavior.
- [ ] New candidate entries and exact reviewed request after guard tests; native full CI and fresh main, then actual five selected originals, output/audit and actual browser tests at 390/768/1440 including full watermark, Bugge immediate credit, other fields unchanged. Verify all production bytes, native gate and public login.
