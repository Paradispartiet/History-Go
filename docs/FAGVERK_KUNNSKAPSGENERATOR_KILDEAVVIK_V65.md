# V65 – redaksjonell behandling av kildeavvik

Bruk en privat V64-journal med en SHA-256-kvittering fra en betrodd separat journal. Verktøyet verifiserer kilde- og produktkoblinger mot den originale kandidaten og sammenligner de to arkivene når komplett ny bevisversjon foreligger.

```sh
python3 scripts/review-fagverk-source-deviations.py "$ARCHIVE" "$JOURNAL_SHA" worklist
python3 scripts/review-fagverk-source-deviations.py "$ARCHIVE" "$JOURNAL_SHA" panel
python3 scripts/review-fagverk-source-deviations.py "$ARCHIVE" "$JOURNAL_SHA" decision mu-a1 needs-revision "$REVIEWER" "Begrunnelse"
```

Panelet er en privat, statisk HTML-arbeidsliste som kan åpnes lokalt. Det er ikke koblet til produksjons-API-et. Beslutninger registreres separat med kommandolinjen, er innholdsadresserte og kan gjentas uten duplikat. Flere ulike beslutninger for samme produkt er separate hendelser; ingen av dem erstatter tidligere hendelser eller etablerer endelig status. Ved ufullstendig kildebevis kan produktet ikke anbefales til videre vurdering. En registrert vurderer-ID er egenrapportert og ikke autentisert.

Ved delvis innhenting kan arkiverte gamle bevis og avhengigheter verifiseres, men den ufullstendige nye kilden kan ikke reproduseres fra journalen alene. Journalens digest må derfor komme fra en betrodd kvittering. Ingen kildeendring utgjør automatisk en faglig tilbakevisning. Ingen uavhengig godkjenning, produksjonsimport eller publisering er aktivert.

CI-rettelsen i V64 behandler forventet kildeavvik som en journalført hendelse, ikke automatisk testfeil. Manglende ankere, utilgjengelige kilder, ugyldig journal eller mislykket verifisering feiler fortsatt den faktiske innhentingskontrollen.
