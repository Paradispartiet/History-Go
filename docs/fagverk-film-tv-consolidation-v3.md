# Fagverk Film/TV – kapittel 11–13, konsolideringskandidat (K4)

Stacked on #7681 at 7e4db746f40cb46ac791a1d6bf36b4f3393222b3. Six workflows become three existing fulltext owner workflows. Preserve fulltext workflow and job names, Node 24, read-only permissions, manual dispatch, original paths (including removed-workflow paths) and all original ordered steps. Path routing uses PR three-dot diff, disables rename detection, supports the existing literal, directory /** and single-star JSON patterns; runs both on owner changes, manual dispatch, uncertain routing or unmatched events. When both sequences apply, checkout is cleaned between sequences to isolate deterministic writes; source failure fails the common gate before fulltext. Both sequences retain all git diff gates. No domain commands removed; no claim of runtime parity or measured savings. One runner rather than two for overlapping triggers, subject to CI verification. Existing source-brief check contexts will disappear on merge and may be required; do not merge before migration and dependency audit. No production data or test scripts changed.

Static inventory:

```json
[
  {
    "chapter": "reception-participation-audience-methods",
    "sourcePaths": 9,
    "fullPaths": 13,
    "unionPaths": 17,
    "sourceCommands": 23,
    "fullCommands": 28,
    "retained": 51,
    "sourceSteps": 11,
    "fullSteps": 14
  },
  {
    "chapter": "screen-places-identity-circulation",
    "sourcePaths": 14,
    "fullPaths": 19,
    "unionPaths": 21,
    "sourceCommands": 32,
    "fullCommands": 37,
    "retained": 69,
    "sourceSteps": 14,
    "fullSteps": 14
  },
  {
    "chapter": "location-production-place-ethics",
    "sourcePaths": 13,
    "fullPaths": 19,
    "unionPaths": 20,
    "sourceCommands": 36,
    "fullCommands": 38,
    "retained": 74,
    "sourceSteps": 14,
    "fullSteps": 7
  }
]
```

Merge blockers: validate YAML and actual GitHub routing (source-only, full-only, overlapping, owner change, manual dispatch, rename, diff failure), positive/negative tests on final head, deterministic report parity, clean checkout equivalence, required status context and workflow_run dependency audit, reconcile #7670/#7679/#7681. Measure runner minutes and queue delay before claiming savings. No manual duplicate CI.
