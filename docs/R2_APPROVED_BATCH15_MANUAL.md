# R2: one-click exact approved batch

The owner already approved precisely the 15 assets in
`docs/R2_BATCH15_PUBLIC_DISTRIBUTION_APPROVAL_20261217.json` and the
staged R2 migration. The existing general media workflow defaults to
music inventory with upload off; a manual run with those defaults does
not upload the approved 15 files.

The separate **R2 – upload 15 previously approved badge images** workflow
reduces input mistakes: select the main branch and Run workflow, with
no category or upload input. It first checks the exact approval record
and inventory (15 files, 7,798,688 bytes), then invokes the same exact
mirror script under the existing protected `r2-media` environment and
shared serialized write group. No pull request, non-main branch,
or other category can trigger the mirror. All existing protected
environment approval requirements remain unchanged. The general
media pilot workflow stays unchanged.

The run is only verified when the actual mirror job finishes and
the verified output reports the exact approved file count, byte size,
public URL and SHA-256 for each object. A successful inventory-only
job is not an upload. The workflow does not enable production,
change any origin, remove Git originals, or approve Pages exclusions.
