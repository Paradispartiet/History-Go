# Fagverk V50 – direkte lokal redaksjonskobling

Start med Node 24 og et eksisterende mottaksregister (absolutt sti):
`node scripts/serve-fagverk-knowledge-review.mjs /absolute/path/register.sqlite 8787`.
Åpne adressen som skrives ut. Tjenesten lytter bare på loopback, med tilfeldig
sesjonstoken, eksakt Host/Origin-kontroll og begrenset JSON-størrelse.
Den bruker V48s transaksjoner, produktkontroll, historikk og konfliktvern.
V49s frittstående eksport virker fortsatt uten tjenesten.

CI bruker Ubuntu 24.04 for Playwright 1.56.1, og tester både gammel eksport og
direkte lagring i den samme midlertidige databasen. En parallell foreldet
vurdering avvises. Ingen automatisk godkjenning, publisering eller runtime-endring.

Dette er en lokal tjeneste, ikke en offentlig iPad-tjeneste. Ekstern tilgang
krever separat autentisert HTTPS-tjeneste, autorisasjon og varig lagring.
