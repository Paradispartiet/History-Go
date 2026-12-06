# Film/TV – permanent regression consolidation, batch 11 (K4)

Parent 06b2fbf04cdae299f6bcb9d536d1ce1824f9a162 / #7684. Two existing owner workflows, five originals. Phase 4 retains Node 22, phase 3 retains Node 24. All original path triggers (including removed workflow paths), unique direct Node command strings, owner names/job keys, permissions and concurrency retained. Phase 4 stays PR-only; phase 3 manual dispatch retained. Shared checks are deduplicated within same Node version only. New owner workflows intentionally run the union of checks on all union paths; no path-level skipping. Only workflow files and this document change. No source data, test scripts, or editorial gates removed.

```json
[
  {
    "owner": "fagverk-film-tv-kinoer-visningssteder-publikum-phase4",
    "removed": [
      "fagverk-film-tv-produksjon-studio-filmarbeid-phase4"
    ],
    "paths": 11,
    "before": 16,
    "after": 11,
    "unique": 11
  },
  {
    "owner": "fagverk-film-tv-phase3",
    "removed": [
      "fagverk-film-tv-holistic-completion",
      "fagverk-film-tv-source-authority-quality"
    ],
    "paths": 41,
    "before": 63,
    "after": 52,
    "unique": 52
  }
]
```

Keep theory canon (Node 22), legacy equivalence (checkout/setup v5), chapters 9, 10, 14 with distinct materialization chains, repair workflow (write permission, branch-specific push and dispatch) and previous unit owners separate. Repair is a retirement candidate only after current usage and dependency verification. All source authority commands remain in Node 24 and the separate existing Node 22 theory workflow. No changes to required checks or branch rules in this PR. Static command/path coverage does not prove runtime equivalence; validate order, side effects, negative gates, old required contexts and workflow_run dependencies before merge. Measure queue and runner minutes after merge. Coordinate #7670, #7679, #7681, #7684. No manual duplicate CI.
