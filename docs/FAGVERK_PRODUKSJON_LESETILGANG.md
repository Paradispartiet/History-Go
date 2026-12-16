# Første produksjonsaktivering – lesetilgang

Første kildebaserte arkiv ligger i produksjonsregisteret med 17 pending,
0 vurderinger og 0 publiseringsgodkjente. Snapshot er integritetskontrollert.
Denne PR-en setter eksplisitt leseflagg true og skriveflagg false i Render
Blueprint. Standardverdier i applikasjonen forblir false. Administrator-
kontrollen og database-RLS beholdes uendret. Ingen offentlig dataeksponering.

Preflight kjører mot eksisterende offentlige URL-er uten konto eller
hemmeligheter. Den verifiserer statisk nettredaksjon, bridge, backendens
readiness (database/auth) samt 401 for anonyme og ugyldige tokens.
Ingen privat arbeidsliste eller responsdata publiseres i CI.

Etter merge: verifiser om eksisterende Render-tjeneste er knyttet til en
Blueprint med auto-sync. Hvis ikke, må de samme to miljøvariablene settes
i Render Dashboard, og tjenesten redeployes. GitHub-merge alene er ikke
bevis på at miljøvariablene er aktive.

Åpne https://paradispartiet.github.io/History-Go/tools/fagverk-knowledge-review-online.html
på iPad, logg inn med reell History Go-administratorkonto og kontroller
17 produkter, 0 vurderinger. Ikke del JWT, passord eller privat arbeidsliste.
Skriving er av; ikke test ved å lagre en vurdering i produksjon.
Ved avvik settes leseflagget false. Skriveaktivering krever separat
verifisert kontotest og privat backup-/restore-prosedyre.
