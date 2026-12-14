# Events maintenance

One canonical register: data/events/events_manifest.json and its listed files. Runtime aggregate and per-place payloads are generated views. Never delete or cancel an event merely because a source is temporarily unavailable or an event disappears from a page. A cancellation requires an explicit organizer statement, with evidence. The audit is read-only; no automatic changes are made to the register.

Run `node scripts/audit-events.mjs` (optional `--as-of 2026-12-14T12:00:00+01:00`). The existing area portal workflow runs the audit on PRs, manual dispatch, and daily at 06:15 UTC once present on the default branch. Seven days is a provisional review threshold, not a claim that the event is invalid. Date-only entries are not confirmed all-day programs; missing end times are not invented. Potential duplicates are review candidates, not automatically merged. Historical events stay in the registry. Record updates with source URL and verification date; rebuild runtime and place payloads together.

## V14 structured source discovery

The MUNCH pilot uses seven allowlisted official pages, including the public calendar. `node scripts/discover-events.mjs` runs deterministic fixtures; `--live` fetches the pages and produces a review-only JSON artifact on the scheduled/manual workflow. Only explicit structured Event records with mapped venue, valid dates and a title are accepted. A same-title match at a different date is a review item, never a confirmed cancellation or reschedule. Missing structured data, redirects and fetch failures are recorded, not interpreted as absence of events. No publication or mutation occurs. Actual structured-data coverage must be measured in a live run before enabling imports.

## V15 multi-venue discovery

The same read-only extractor now routes 14 registered source entries across eight existing canonical venues. Host-to-place allowlisting and exact normalized venue aliases prevent the shared Rockefeller calendar from assigning an event to the wrong stage. Each source route must map to an existing manifest entity. Missing or ambiguous location data remains unimported. V15 still does not publish new events or infer venue from the listing URL alone. The independent live probe also runs on PRs whose head starts with feature/events-source-, so coverage can be measured before enabling any import. Deichman/library locations require explicit canonical place mapping and a verified program source before activation.
