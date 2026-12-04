# Browser production routing – batch 19 (K4)

Parent aca67ad6f1fb29c00cba4e185aa3d5feffab9900 (#7693). Four workflow definitions updated, not deleted. Original path patterns, browser commands, matrix entries, artifacts, Node versions and ready PR checks retained. Drafts get static contracts; transition ready_for_review triggers original full browser suite, subsequent ready commits do likewise; converted_to_draft cancels stale executions via existing concurrency. Existing manual dispatch preserved where present; no new manual trigger for workflows that lacked one.

| Workflow | Original ordinary matching draft jobs | Candidate draft jobs | Ready jobs |
|---|---:|---:|---:|
| Regional By03+04 | 8 | 1 | 8 |
| Oslo Fagverk rapid batch | 2 | 1 | 2 |
| Oslo bolk05 | 7 | 1 | 7 |
| Oslo sentrum six | 7 | 1 | 7 |
| Sum (only if all match) | 24 | 4 | 24 |

Regional draft job runs both existing source-contract files once on Node 24 using only built-in Node modules; no npm install in that draft job. Original eight browser shards still each run those checks before native browser on ready PR/manual dispatch. Oslo rapid batch adds existing five-place quiz/Knowledge parity to its existing static job for drafts; original browser sequence unchanged. Other two already have static gates. Added missing regional bolk03 test path. Broad triggers are retained conservatively rather than narrowing coverage without a complete dependency map. Audit guards added for readiness events, browser job conditions and static contract presence. No workflow files or domain tests removed.

Estimated 20 fewer scheduled jobs per matching draft iteration only when all four workflows match; individual reduction varies. Actual runner minutes/queue effect not measured. Do not accept a skipped browser check as final evidence. Before merge verify YAML and audit, actual draft/ready transitions and cancellation, original matrices, manual dispatch behavior, required contexts and branch rules, and final-ready-head browser evidence. No manual duplicate CI requested.