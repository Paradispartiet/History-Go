# R2: Kunst – dokumentert bildeopphav og avgrensning

Kontrollert 29.11.2026 mot main `d95516df26bba06d9065fb05bb24a1484140ee47`. Omfang: de elleve aktive WebP-bildene i `data/badges/kunst.json`. Dette er en kilde- og proveniensgjennomgang, ikke en juridisk garanti eller bekreftelse av R2-opplasting.

## Undermerker

Alle ti v2-kandidatregistre er aktive, dokumenterer visuell brukergodkjenning og oppgir SHA-256 for appfilen. GitHub-metadata for alle ti filer samsvarer med registrert byteantall og Git-blob. SHA-256 er hentet fra registrene, ikke nyberegnet i denne gjennomgangen.

| Undermerke | Byte | Git-blob | Kilde |
|---|---:|---|---|
| design_og_form | 414038 | `ac549d7c6dbcc44af67c2256c351c608633da081` | [Godkjenningsregister](../data/badges/kunst_design_og_form_v2_candidate_20261118.json) |
| fotokunst | 498476 | `e2186190e270fbc3f8b51b739f6044e32d535f5e` | [Godkjenningsregister](../data/badges/kunst_fotokunst_v2_candidate_20261119.json) |
| kunsthistorie | 585946 | `4ee91168370df55bf491a77565cd5f486f982cf4` | [Godkjenningsregister](../data/badges/kunst_kunsthistorie_v2_candidate_20261119.json) |
| kunstinstitusjoner | 512536 | `8814ce0d9264693907609e7d5d8c28752db02dc0` | [Godkjenningsregister](../data/badges/kunst_kunstinstitusjoner_v2_candidate_20261119.json) |
| maleri | 513110 | `881995746061ff6b992798fcde47631adda02802` | [Godkjenningsregister](../data/badges/kunst_maleri_v2_candidate_20261119.json) |
| offentlig_kunst | 514396 | `e2242cc2b06ea3bb03b9b4616fee5d00dd9752b5` | [Godkjenningsregister](../data/badges/kunst_offentlig_kunst_v2_candidate_20261119.json) |
| samtidskunst | 575672 | `115e15c4a92a57bf8934ca9bb638d330fec5467e` | [Godkjenningsregister](../data/badges/kunst_samtidskunst_v2_candidate_20261119.json) |
| skulptur | 452552 | `a1d20677985628549c7066bbcf2a6240ade003bf` | [Godkjenningsregister](../data/badges/kunst_skulptur_v2_candidate_20261119.json) |
| street_art | 599424 | `0d29995b7e8a0e648074023f9decf942dd13753a` | [Godkjenningsregister](../data/badges/kunst_street_art_v2_candidate_20261119.json) |
| tegning_og_grafikk | 511310 | `e360e3dee1c2e1026cada172c3db85fab19ac5cb` | [Godkjenningsregister](../data/badges/kunst_tegning_og_grafikk_v2_candidate_20261117.json) |

[PR #7430](https://github.com/Paradispartiet/History-Go/pull/7430) dokumenterer import av 30 original-, master- og appfiler. Tegning og grafikk og Design og form ble godkjent henholdsvis 17. og 18. november. De åtte øvrige v2-registrene dokumenterer samlet brukergodkjenning 20. november og fargebearbeiding av opprinnelig motiv. Design og form og flere v1-registre beskriver ChatGPT-genererte originaler. Tegning og grafikk dokumenterer en brukerlevert bildereferanse, men referansens eksterne rettighetsstatus er ikke uttrykkelig angitt. Maleri og Skulptur viser til den verifiserte originalpakken. Visuell godkjenning alene er ikke en tredjepartslisens.

## Hovedmerke

- Fil: `bilder/merker/kunst-brodert.webp`
- 6 896 byte, Git-blob `ce0bcb37bd50a53e01c96d02c3a6f50ef1a7d566`.
- [PR #6823](https://github.com/Paradispartiet/History-Go/pull/6823) dokumenterer innføring av det illustrerte broderte merket; gammel SVG bevart.
- Kilden angir ikke uttrykkelig opphav eller lisens. Ikke registrer det som rettighetsavklart på dette grunnlaget alene.

## Beslutningsgrunnlag

- Inventar-CI [46242821974](https://github.com/Paradispartiet/History-Go/actions/runs/46242821974) bestod med 11 Kunst-filer, totalt 5 184 356 byte; mirror ble hoppet over.
- Eksisterende publisering og godkjenning er dokumentert, men uavklart opphav til hovedmerket og den brukerleverte referansen må avklares før hele gruppen gis ny offentlig distribusjon. Ingen ny bildeproduksjon er nødvendig for denne kontrollen.
- Ingen overføring, sletting, omkoding, endring av appreferanser eller endring av produksjonsorigin i denne PR-en.
