# Første kildebaserte mottakskandidat

Produksjonsregisteret er opprettet i PostgreSQL 17.6 med RLS og verifiserte
rettigheter etter #8069. Ingen kunnskap eller vurderinger er importert.

Denne arbeidsflyten henter kilder på nytt med AHA f68c2fd56bc1af1c5fbb127de95428fc1c434016, bygger
det eksisterende V44-forslaget og mottar det i et tomt, lokalt register.
Ingen modellkall, syntetiske pakkerevisjoner, testvurderinger eller
personidentiteter. Dette er en kildebasert redaksjonell kandidat fra
den eksisterende metodepiloten, ikke ny uavhengig faglig godkjenning.
Kandidatens påstander og kildeaktualitet må vurderes av redaksjonen.

Eksporten inneholder kildebelegg, kvittering, arbeidsliste, komplett
V52-arkiv og verifisert V53-projeksjon. Alle produkter skal være
uavklart/pending. Publiseringsporten er fortsatt stengt.
Kun offentlig kildebasert kandidatinnhold og ingen private vurderinger
i GitHub-artefakten. Ikke bruk denne arbeidsflyten til produksjonsbackup.

Import skjer separat via eksisterende operator-verktøy som
rekonstruerer arkivet og sjekker digest og historikk på nytt.
Ingen databasehemmelighet eller produksjonsskriving i CI.
Artefakten oppbevares i 30 dager; sikre permanent privat lagring
før den utløper. Render-leseflagg/skriveflagg forblir uendret.
