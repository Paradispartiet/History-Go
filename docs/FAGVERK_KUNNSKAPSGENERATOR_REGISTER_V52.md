# Fagverk V52 – transport og varig registergrense

V51 er merget og systemtestet. Før ekstern drift må eksisterende mottaks- og
vurderingshistorikk kunne flyttes uten tap eller duplikater. V52 eksporterer
begge kjedene i én konsistent SQLite-lesetransaksjon med SHA-256, bevarer
original JSON som tekst og gjenoppretter bare til en ny, eksklusivt opprettet fil.
Begge kjedehodene og den rekonstruerte arbeidslisten verifiseres.

`node scripts/portable-fagverk-register.mjs export /absolute/register.sqlite /absolute/archive.json`
`node scripts/portable-fagverk-register.mjs restore /absolute/archive.json /absolute/new.sqlite`

Arkivet inneholder kildeutdrag og redaksjonell historikk: lagres privat, aldri
i et offentlig repo eller CI-artefakt. En digest er integritetskontroll, ikke
autentisering av avsender. Operatøren må beskytte og verifisere arkivets opphav.

## Ekstern drift

Bruk eksisterende History GO FastAPI-grense, PostgreSQL og verifiserte
serverkontrollerte roller, ikke en ny offentlig Node-prosess eller flyktig
Render-disk. Det porterte registeret må bevare original JSON-tekst, kjedehoder
og append-only semantikk. Innfør eksplisitt redaksjonsrolle/administratortilgang,
serverbundet vurdereridentitet og transaksjonell kontroll av foreldede
beslutninger. Behold lokal V51 for operatørarbeid og migrering.

Denne PR-en aktiverer ingen ekstern tjeneste, kjører ingen live-migrasjon
og gir ingen publiseringsgodkjenning. Postgres-repository, autorisert API,
nettklient og produksjonsverifisering gjenstår.
