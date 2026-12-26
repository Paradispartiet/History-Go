# Events V55 – Dansens Hus (source-review stage)

Official sources: https://www.dansenshus.com/program and https://www.dansenshus.com/kalender, checked 2026-12-26. The existing place is `dansens_hus_oslo` at Vulkan 1 (canonical place file `data/places/scenekunst/oslo/places_scenekunst/dansens_hus_oslo.json`). The previous event manifest contains no event file for this place. This branch registers the two pages for **review only**, with no automatic or canonical event imports.

## Mandatory intake gates

- Select an individual, dated performance from the official programme. Keep exact displayed show date and performance clock, including additional dates revealed by the detail page. Treat each separate performance as a separate event. Never infer missing clocks or end time.
- Verify the detail page's `Scene` (or equivalent) is an **in-house Dansens Hus stage**, not `Ekstern`. A calendar listing alone does not prove that a production plays at Vulkan 1.
- Exclude collaborations that take place elsewhere, including `Oslofjorden Danser 2027` (official detail says `Scene: Ekstern`, starting at Tøyenbekken 5), and `FALL` unless a separate in-house occurrence is documented. Festival spans (`Soul Sessions Encounters`, `Dansens Dager`, `DiGGfest`) and midnight `00:00` placeholders do not establish a timed in-house event.
- Source candidates must include an official detail URL, exact title, date, Oslo time zone, venue evidence, and verification date. Keep existing IDs when matching and send changes/duplicates to review. Do not cancel anything because a page disappears.
- When approved, write `data/events/scenekunst/events_dansens_hus_oslo.json`, append to `data/events/events_manifest.json`, rebuild runtime and per-place payloads using the existing generator and independently check parity before merge. Confirm the baseline 1,091 records and 19 places are preserved.

## Source observations

The official /kalender page exposes individual 2027 performance dates (e.g. 21–23 January for *Highly Melanated*), plus workshops, talks, festivals, and external productions. These must not all be treated as equivalent performance rows. The source pages have been rechecked, but a full verified per-detail programme extraction and regeneration have **not** been completed in this stage. No new event count or CI success is claimed.
