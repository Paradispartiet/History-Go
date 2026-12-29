# Criciúma – CEDOC, dokumentasjon av vertsbygningen

Kontrollert 29. desember 2026. Omfang: kun kildebevis for digital stedsidentitet. Ingen koordinat, visning, GPS, besøksregel eller runtime endres.

| Belegg | Kontroll |
| --- | --- |
| [UNESCs offisielle sektoroversikt](https://files.unesc.net/portal/capa/index/220/) | CEDOC er oppført i Bloco Administrativo, sala 5. |
| [UNESCs offentlige omtale av innsamlingskampanjen](https://www.propex.unesc.net/noticias/categoria/extensao/cedoc-unesc-lanca-campanha-para-arrecadacao-de-midias-e-equipamentos-antigos) | Bekrefter samme rom. |
| [Offisielt campusskjema fra 2018](https://www.unesc.net/portal/resources/files/213/20181/Mapasalas2018.pdf) | Bygg 02 er navngitt Bloco Administrativo. Skjemaet er ikke georeferert. |
| [OSM way 165665604](https://www.openstreetmap.org/way/165665604) | Navngitt lukket bygningsomriss stemmer visuelt med campusskjemaet og et mosaikk av ni faktiske flyfotofliser. |

Det gamle campuspunktet ligger omtrent 81,77 meter utenfor det kartlagte takomrisset. Det nye kildebeviset dokumenterer en vertsbygning, ikke rommets beliggenhet inne i bygget eller en bekreftet besøksinngang. Det er heller ikke en landmåling. Arkivkonsultasjon må avtales; opplysninger om åpningstid og adkomst er ikke endret.

Beslutningen er fortsatt `candidate_sources_collected / needs_geometry_source`. PlaceCard beholder ugyldig markør og fysisk besøk sperret. Ingen aktiv GPS-innsjekk. Ingen kildefotografier eller rå kartfliser legges i GitHub.

**Test:** Den eksisterende `tools/audit-coordinate-evidence.mts` kjørt mot den uendrede, eksakte kanoniske CEDOC-oppføringen og den nye bevisfilen i en avgrenset lokal test: 1/1 kontrollert, 0 feil. Dette er ikke en full-repository audit.
