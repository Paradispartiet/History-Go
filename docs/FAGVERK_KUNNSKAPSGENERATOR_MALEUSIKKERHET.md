# Kunnskapsgenerator – måleusikkerhet, kandidat 2

K1, isolert redaksjonell kandidat, ingen runtime-endringer. Eksisterende fagmodul vit1-metoder-2 er gjennomgått. Ny fordypning konkretiserer type A/B og utvidet usikkerhet, uten å erstatte eksisterende kalibreringstekst. Kildegrunnlaget er NIST TN 1297 (fire kildesider, én institusjon). Alle fem påstander har kilde-ID, alle tolv produkter har claim-ID. To tydelig hypotetiske undervisningsscenarioer.

Kandidat: [JSON](../reports/fagverk/kunnskapsgenerator-maleusikkerhet-candidate.json).

Kontroll: statisk medlemskapskontroll av ID-er, kilde- og påstandsreferanser og fire svaralternativer per quiz. Ingen endringer i eksisterende fagdata, runtime, database eller publiseringsport. Full innholdsgjennomgang, kildebytes med ankere, duplikatkontroll og utvidet mottaker gjenstår. Ingen ferdigstatus.

Foreløpig kvalitetsvurdering (ikke godkjenning): korrekthet/evidens 3/5 (kildesider lest, råkildeanker gjenstår); dekning 3/5 (avgrenset utkast); faglig kvalitet 3/5 (to scenarioer, uavhengig gjennomgang gjenstår); teknisk integritet 3/5 (statisk referansevalidering, ingen V44-import); sikkerhet 5/5 (ingen nye runtime-flater); vedlikehold 4/5 (stabile ID-er, baseblob og avgrensede kilder). 21/30, ikke høy-kvalitetsgodkjent. Eksisterende 17 produkter beholdes.

## Kildeetterkontroll 16. desember 2026

Fem påstander er lest mot NISTs nettutgave: §§ 2.2–2.6, 4.1, 6.1–6.2, 7.1–7.4 og D.1.3. Rettet D.1.2 til D.1.3 og supplert med § 7. Alle 12 produkt-ID-er er bevart. Statisk kilde-/claim-referansevalidering PASS. Målfila ved main 22649637ccf086c2e4ab7b38e565bcd514540050 har blob 3450559312ac73f9190ba16470607e6421b473b1 (identisk med opprinnelig base). Eksakte overskrift-/begreps-/spørsmålstreff i målseksjonen: 0; dette er ikke full semantisk duplikatkontroll. Råkildehash, uavhengig godkjenning og generell mottaker gjenstår; ingen publisering.

## Generell mottaker – trinn 1

K3: separat lesende preflight for `hg-fagverk-editorial-candidate-v1`. Validerer kilde-/claimreferanser, ID-er, quiz, hypotetiske scenarioer, medlemstall, avgrenset målfil, Git-blob og eksakte teksttreff. Beregner SHA-256 av eksakte kandidatbytes og mottakskvittering. Ingen nettverksoppslag, databasewrites, import eller godkjenning. V44–V58 forblir uendret. Testene legges i eksisterende receiver-suite, som allerede trigges av testfilendring. Kjør `node --test tests/fagverk-knowledge-extension-receiver.test.mjs` og `node scripts/inspect-fagverk-editorial-candidate.mjs reports/fagverk/kunnskapsgenerator-maleusikkerhet-candidate.json`. CI og faktisk CLI-kjøring gjenstår; syntetiske negative tester dokumenterer ikke faglig kvalitet. Kildebytes, full semantisk duplikatkontroll, uavhengig vurdering og migrasjon av mottaksformat til register gjenstår. Foreløpig kvalitet 3/3/3/3/5/4 = 21/30, ikke godkjent.
