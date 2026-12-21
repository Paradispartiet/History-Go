# V67 – frakoblet kilderedaksjon

Generer en privat HTML-arbeidsflate fra en V66-registerversjon med kjent head:

```sh
python3 scripts/fagverk-source-panel.py "$ARCHIVE" "$HEAD" export
python3 scripts/fagverk-source-panel.py "$ARCHIVE" "$HEAD" import "$DECISION_FILE"
```

Åpne den genererte HTML-filen lokalt. Panelet har ingen nettverksforbindelse, ingen nettleserlagring og ingen automatisk registertilgang. Velg journal og produkt, se kildestatus og tidligere vurderinger, og eksporter en JSON-beslutning. På iPad kan tekstfeltet også kopieres manuelt dersom filnedlasting ikke fungerer. Overfør beslutningsfilen via en godkjent privat kanal til en eierbeskyttet katalog på driftsmaskinen (0700 katalog, 0600 fil).

Import krever gjeldende, eksternt betrodd head og korrekt tidligere produkthendelse. Etter import må panelet eksporteres på nytt. En fil eksportert fra et eldre panel kan ikke automatisk overskrive en nyere vurdering. Vurderer-ID er egenrapportert, ikke autentisert. Ingen publisering eller uavhengig godkjenning er tillatt.

CI tester en syntetisk kildeendring for den faktiske måleusikkerhetskandidaten, med Chromium og WebKit i desktop-, iPad- og mobilstørrelse. Browserfilen importeres i et midlertidig V66-register. Dette er ikke fysisk iPad-testing eller en offentlig tilgjengelig nettjeneste. Drift, sikker overføring, autentisering og integrering med produksjon gjenstår.
