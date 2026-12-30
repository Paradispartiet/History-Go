# R2 stage 2 — verified original portrait candidates and visible credits

This is a separate, read-only release candidate from the exact current source
`4e240ed7b572d9c35ef5c9b3929bd4cd48a71e8d`. Original Git assets are preserved.
There is no upload, exclusion, new public origin or production activation in
this package; the 61-file manifest explicitly denies upload and Pages exclusion.

## Source checks
- 189 candidate paths from the canonical attribution registers: 107,249,733 bytes.
- 164 Commons source pages checked using Commons ImageInfo (public original SHA-1,
  size, license URL/label, attribution/artist and recorded restrictions).
- 69 original byte-and-license matches: 76,527,272 bytes; 95 mismatches remain
  held (derivative, different revision or license discrepancy). 25 non-Commons
  sources require separate review.
- 64 of the 69 have identified artists and no recorded Commons restriction.
  Five recorded personality restrictions remain held. Three additional holds:
  exact Oftebro attribution wording, Fischer's immediate-vicinity credit statement,
  and Altair Guidi canonical image identity.
- 61 remaining paths: **59,608,072 bytes**. Current original SHA-1, SHA-256,
  Git blob, canonical exact image, source and license URL and visible credit
  are independently checked by the attached test manifest, including both
global People and PlaceCard generated runtime projection metadata.

## Rendering correction
PersonPopup previously dropped the required author/credit if the source URL
was already a human-named link. It also ignored the creator when the credit
was a generic source label (e.g. mynewsdesk). The renderer now preserves both
the named link and the required credit and license while deduplicating links.
No change to user-facing navigation, the original asset paths, privacy or GPS.
The regression tests render all 61 exact candidates; the browser fixture
renders the actual generated PlaceCard Petter Northug portrait and its attribution at
five viewport widths.

## Required before a separate actual R2 transfer
Verify each current local blob still matches; maintain the required credit and
license in all presentation surfaces, confirm independent fallbacks and a
permanent approved distribution origin, enforce exact allowed key/hash with
supported MIME and no generic directory uploads, and verify bytes through
the real delivery route. The evidence list does not release or enable any
asset. Subsequent production capacity must be measured from a complete
actual build artifact. Existing GitHub Pages deployment exceeds the 1 GB
limit; do not trigger another identical oversized publication.
