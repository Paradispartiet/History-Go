# Historical People renderer fixtures

`kirsten-sand-20260828.json` is the unchanged historical JSON object from
[`9f8275d6a8e310c859002bb4fd4965df5d887199`](https://github.com/Paradispartiet/History-Go/commit/9f8275d6a8e310c859002bb4fd4965df5d887199),
`data/people/by/oslo/people_by_oslo.json`. It is test data, not a current
canonical record, portrait verification, or evidence for a place association.

- [#4121](https://github.com/Paradispartiet/History-Go/pull/4121) removed her
  undocumented Rådhus relationship and enriched her biography.
- [#5508](https://github.com/Paradispartiet/History-Go/pull/5508), merged
  [`16c691078eafd14a018ad6609fa76a353df3653c`](https://github.com/Paradispartiet/History-Go/commit/16c691078eafd14a018ad6609fa76a353df3653c),
  removed five generic associations at Universitetsplassen, leaving the
  direct, documented Grosch association. Kirsten had no remaining place link
  and her entry was removed from the canonical array. This is verified from
  the exact before/after diff, not inferred from a missing fixture.
- The Rådhus suite still checks the four active, unique political profiles.
  The historical object retains every previous Kirsten biography, works,
  source, and old image-reference assertion. A separate runtime and manifest
  assertion protects against accidental reintroduction of either unsupported
  place link. The renderer still exercises the historical full profile.

A future independently documented place association can be considered as
separate source-reviewed content, not as a way to make a test pass.
