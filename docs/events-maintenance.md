# Events maintenance

One canonical register: data/events/events_manifest.json and its listed files. Runtime aggregate and per-place payloads are generated views. Never delete or cancel an event merely because a source is temporarily unavailable or an event disappears from a page. A cancellation requires an explicit organizer statement, with evidence. The audit is read-only; no automatic changes are made to the register.

Run `node scripts/audit-events.mjs` (optional `--as-of 2026-12-14T12:00:00+01:00`). The existing area portal workflow runs the audit on PRs, manual dispatch, and daily at 06:15 UTC once present on the default branch. Seven days is a provisional review threshold, not a claim that the event is invalid. Date-only entries are not confirmed all-day programs; missing end times are not invented. Potential duplicates are review candidates, not automatically merged. Historical events stay in the registry. Record updates with source URL and verification date; rebuild runtime and place payloads together.

## V14 structured source discovery

The MUNCH pilot uses seven allowlisted official pages, including the public calendar. `node scripts/discover-events.mjs` runs deterministic fixtures; `--live` fetches the pages and produces a review-only JSON artifact on the scheduled/manual workflow. Only explicit structured Event records with mapped venue, valid dates and a title are accepted. A same-title match at a different date is a review item, never a confirmed cancellation or reschedule. Missing structured data, redirects and fetch failures are recorded, not interpreted as absence of events. No publication or mutation occurs. Actual structured-data coverage must be measured in a live run before enabling imports.

## V15 multi-venue discovery

Fourteen source-to-place mappings (12 unique URLs) cover eight existing manifest places. The three concert venues share one request and require their own explicit venue aliases. The independent hostname allowlist and manifest membership are required; redirects remain disabled. Exact repeated observations are grouped; conflicting status or end time is routed to conflict review. The V15 branch PR runs a read-only live probe; successful CI is not evidence of structured coverage unless the report contains valid candidates. No canonical writes. Library calendars require a verified place identity and mapping before adding them. Future import must rebuild runtime and per-place payloads and preserve historical records.
