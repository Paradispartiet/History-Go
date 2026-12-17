# Kunnskapsgenerator – måleusikkerhet, kandidat 2

K1, isolert redaksjonell kandidat, ingen runtime-endringer. Eksisterende fagmodul vit1-metoder-2 er gjennomgått. Ny fordypning konkretiserer type A/B og utvidet usikkerhet, uten å erstatte eksisterende kalibreringstekst. Kildegrunnlaget er NIST TN 1297 (fire kildesider, én institusjon). Alle fem påstander har kilde-ID, alle tolv produkter har claim-ID. To tydelig hypotetiske undervisningsscenarioer.

Kandidat: [JSON](../reports/fagverk/kunnskapsgenerator-maleusikkerhet-candidate.json).

Kontroll: statisk medlemskapskontroll av ID-er, kilde- og påstandsreferanser og fire svaralternativer per quiz. Ingen endringer i eksisterende fagdata, runtime, database eller publiseringsport. Full innholdsgjennomgang, kildebytes med ankere, duplikatkontroll og utvidet mottaker gjenstår. Ingen ferdigstatus.

Foreløpig kvalitetsvurdering (ikke godkjenning): korrekthet/evidens 3/5 (kildesider lest, råkildeanker gjenstår); dekning 3/5 (avgrenset utkast); faglig kvalitet 3/5 (to scenarioer, uavhengig gjennomgang gjenstår); teknisk integritet 3/5 (statisk referansevalidering, ingen V44-import); sikkerhet 5/5 (ingen nye runtime-flater); vedlikehold 4/5 (stabile ID-er, baseblob og avgrensede kilder). 21/30, ikke høy-kvalitetsgodkjent. Eksisterende 17 produkter beholdes.

## Kildeetterkontroll 16. desember 2026

Fem påstander er lest mot NISTs nettutgave: §§ 2.2–2.6, 4.1, 6.1–6.2, 7.1–7.4 og D.1.3. Rettet D.1.2 til D.1.3 og supplert med § 7. Alle 12 produkt-ID-er er bevart. Statisk kilde-/claim-referansevalidering PASS. Målfila ved main 22649637ccf086c2e4ab7b38e565bcd514540050 har blob 3450559312ac73f9190ba16470607e6421b473b1 (identisk med opprinnelig base). Eksakte overskrift-/begreps-/spørsmålstreff i målseksjonen: 0; dette er ikke full semantisk duplikatkontroll. Råkildehash, uavhengig godkjenning og generell mottaker gjenstår; ingen publisering.

## Generell mottaker – trinn 1

K3: separat lesende preflight for `hg-fagverk-editorial-candidate-v1`. Validerer kilde-/claimreferanser, ID-er, quiz, hypotetiske scenarioer, medlemstall, avgrenset målfil, Git-blob og eksakte teksttreff. Beregner SHA-256 av eksakte kandidatbytes og mottakskvittering. Ingen nettverksoppslag, databasewrites, import eller godkjenning. V44–V58 forblir uendret. Testene legges i eksisterende receiver-suite, som allerede trigges av testfilendring. Kjør `node --test tests/fagverk-knowledge-extension-receiver.test.mjs` og `node scripts/inspect-fagverk-editorial-candidate.mjs reports/fagverk/kunnskapsgenerator-maleusikkerhet-candidate.json`. CI og faktisk CLI-kjøring gjenstår; syntetiske negative tester dokumenterer ikke faglig kvalitet. Kildebytes, full semantisk duplikatkontroll, uavhengig vurdering og migrasjon av mottaksformat til register gjenstår. Foreløpig kvalitet 3/3/3/3/5/4 = 21/30, ikke godkjent.

## V60 – isolert mottaksregister

K4 (persistens og kontrollruting). Ny separat lokal SQLite-mottakskjede for generell kandidat, ikke erstatning for V47–V58 eller import til PostgreSQL. Eksakte kandidatbytes, kontrollkvittering, sekvens, forrige hash og kjedehash. Transaksjon, idempotens, append-only API, identitetskontroll av database, privat ekstern mappe 0700 og fil 0600. Ingen eksisterende tabeller migreres. Registrering krever grønn strukturell preflight; drift stoppes. Inspeksjon verifiserer historiske bytes og kvitteringer; den er ikke ny kilde-/målverifisering. Kjeden kan oppdage endringer, men trenger ekstern kjent head/backup for å påvise avkorting eller full omskriving. Ikke kryptografisk autentisering. Rollback: behold gamle register og ignorer den nye, separate mottaksfila; ingen produksjonsmigrasjon.

Kontrollplan: eksisterende receiver/panel-suite beholdes; ny negativ test for legacy-register, målfilavvik og repo-destinasjon, samt idempotens/revisjon/tamper-test. CI kjører i tillegg faktisk 12-produkters måleusikkerhetspakke i midlertidig register. Ingen produksjonsdata i CI. Kjørbar kontroll ny head gjenstår. Før ny import: kildebytes og ankere, uavhengig vurdering, semantisk duplikatkontroll, backup og kontrollert adapter til permanent register. Foreløpig 3/3/3/3/5/4 = 21/30; ingen ferdigstatus.

## V61 – portabel kandidatbackup (egen arbeidsgren)

K4: eksport av isolert V60-register under en lesetransaksjon, eksakte kandidatbytes i base64, originale kvitteringer og kjedehode. Gjenoppretting krever eksternt forventet SHA-256 for hele arkivet, privat ny database med eksklusiv opprettelse, transaksjonell replay og byteidentisk reeksport før commit. Ved feil fjernes bare nyopprettet mål. Bevarer eldre revisjoner og tillater ikke overskriving. Hash er integritetsbevis mot kjent ekstern verdi, ikke signatur. Gjenoppretting revaliderer historisk kjede, ikke kildeaktualitet. Ingen produksjonsregister eller PostgreSQL berøres. Test dekker to revisjoner, feil ekstern hash, eksisterende mål, manipulert kjede med ny arkivhash og gjenoppretting etter feil. Kjørbar V61-kontroll gjenstår; ingen ny CI startet mens V60 panel pågår. Foreløpig kandidatvurdering 3/3/3/3/5/4 = 21/30. Ingen publisering.

## Samordning av V60–V61

V60 final-head 4c79eb5d6e82aea110ba61905e877d9fbf0d8b77: 5/5 workflows PASS, inklusive faktisk 12-produkters staging og eksisterende panel/PostgreSQL-rehearsal. Samordning mot main a54a762b426769efa6620aa8523141d6dcf72617 kontrollerer at alle seks berørte stier, AGENTS, kontrollstandard og målfila er uendret fra felles base på main-siden. V61 legger i tillegg faktisk kandidatbackup/gjenoppretting til receiver-jobben, med byteidentisk reeksport, lik registerinventarliste og eksplisitt ingen produksjonsimport. Nye CI-resultater gjenstår. K4, ingen produksjonsdatabaseskriving; tidligere seksdimensjonale kandidatvurdering står uendret.

## V62 – reproducerbar kildeinnhenting (separat arbeidsgren)

K3: fem fast tillatte offentlige NIST-URL-er; ingen brukerstyrt nettadresse, ingen redirect, 2 MiB-grense per kilde, 20 sekunders nettverks-timeout, råbytes og SHA-256, normalisert tekst og ni claim–source-bindinger. Kildeplanen binder alle fem påstander til de tidligere leste avsnittene. Ankerposisjoner er teksttreff, ikke automatisk semantisk bevis for oppgitt avsnitt eller uavhengig godkjenning. Privat ekstern output med eksklusiv opprettelse, ingen register-/runtime-/publiseringsskriving. Testkommando `python tests/fagverk-measurement-source-acquisition.py`; live `python scripts/acquire-fagverk-measurement-sources.py /ABSOLUTT/PRIVAT_MAPPE/evidence.json`. Kjørbar test og faktisk råbyteinnhenting gjenstår; syntetiske fixtures skal ikke telles som kilder. Behold V61-kjøringen uendret. Foreløpig kvalitet 3/3/3/3/5/4 = 21/30; ikke publiseringsklar.
