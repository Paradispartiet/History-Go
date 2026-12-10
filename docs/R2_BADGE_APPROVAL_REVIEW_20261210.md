# R2: review of 41 active artwork selections

Source: `cf53d7bdf761feff6792769b46e0f7abdf1ee236`. Scope: Religion (9), Scenekunst (8), By (11), Film & TV (13). [Evidence snapshot](R2_BADGE_APPROVAL_EVIDENCE_20261210.json).

This review compares the exact current parent and subbadge paths with existing artwork registries. All 41 have a registered SHA-256. Registered hashes are not newly calculated from image bytes in this review. Existing `scripts/r2-media-pilot.py` remains the actual local byte validator. No new transfer, approval, app setting, or exclusion is inferred.

## Release blockers by group

- Religion: nine active images derived from the approved reference artwork; explicit source ownership or redistribution permission for the reference is not established here. Six other declared subcategories have no explicit image and are outside scope.
- Scenekunst: use the seven active replacement records, not the rejected original hashes. Four replacements (teater, sceneproduksjon, regi, dramaturgi) retain specific review caveats in notes, even though active flags are set. Do not silently interpret an activation flag as a fresh visual review.
- By: ten integrated top-level selections; for funksjonalisme and bolig_og_bomiljo the historical replacement metadata retains pending status. The top-level active paths and hashes control; keep those historical records unchanged.
- Film & TV: use active replacement records where present, otherwise integrated top-level selections. Some entries explicitly describe individually generated artwork; this alone does not establish the rights to every reference or the entire group.
- All four parent badges: verify provenance and distribution rights independently of the subbadges. No group newly authorized for R2 in this review.

## Next release steps

Check existing provenance records or actual original production evidence, document permission and unresolved caveats per image, recalculate source hashes against fresh main using the existing inventory workflow, and obtain any needed explicit approval. Only then consider separately enabling a narrowly scoped transfer in the protected main-only workflow. Keep existing local paths and originals. Require real live byte verification and physical Safari/fallback acceptance before any production routing or exclusion.

The 41 selections are part of the 95 remaining active references, not additional candidates outside that inventory. The historical 866-file migration list remains separate. This documentation does not change the V1 Worker default or the staged V2 scope.

## Control plan

K0 documentation snapshot; no runtime or build change. Source register reconciliation covers all 41 rows and verifies unique paths and registered hash syntax. Review this snapshot against the exact source commit. Documentation governance is required before merge. Fresh-main and six-dimension quality gate still apply. Actual source-byte recomputation, licensing review, iPad acceptance and external delivery are deliberately NOT_RUN here.
