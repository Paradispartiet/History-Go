# V63 – privat råkildearkiv

Arkivet er et lokalt, innholdsadressert lager utenfor Git-arbeidstreet. Ingen råkilde eller kildebevis skal lastes opp som artefakt i det offentlige repositoriet.

## Bruk (Linux, privat varig disk)

Opprett en katalog med tilgang 0700. Bruk V62 til å hente bevisfilen i en annen eierbeskyttet katalog. Behold SHA-256-kvitteringen fra innhentingen i en uavhengig betrodd journal.

```sh
python3 scripts/archive-fagverk-source-evidence.py archive "$ARCHIVE" "$EVIDENCE" "$EXPECTED_SHA"
python3 scripts/archive-fagverk-source-evidence.py verify "$ARCHIVE" "$EXPECTED_SHA"
python3 scripts/archive-fagverk-source-evidence.py compare "$ARCHIVE" "$OLD_SHA" "$NEW_SHA"
```

Arkivfilen bevarer nøyaktige bevisbytes og kan verifiseres offline mot kandidat og kildeplan fra samme kodeversjon. Gjentatt arkivering er idempotent; eksisterende innhold overskrives ikke. En ny innhenting med endrede kildebytes krever redaksjonell kontroll, også hvis normalisert tekst er uendret. Endrede eller manglende ankere blokkerer godkjent innhenting i V62. Disse hendelsene må håndteres som avvik, ikke som vellykkede arkivversjoner.

SHA-256 påviser endring mot en betrodd kvittering, ikke opphav eller uavhengig faglig godkjenning. Arkivet verifiserer mot den aktive kandidatversjonen; behold derfor tilhørende Git-commit. Eierbeskyttelse er ikke kryptering eller vern mot eierens sletting. Varig lagring, separat sikkerhetskopi, tilgangsstyring og ekstern kvitteringsjournal må etableres i driftsmiljøet. CI bruker kun midlertidig lagring.

Alle publiserings-, runtime- og importporter forblir stengt.
