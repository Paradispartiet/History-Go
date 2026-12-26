# V64 – etterkontroll av kildebelegg

Kjør med en verifisert, eksternt registrert V63-baseline på privat, varig lagring:
```sh
python3 scripts/recheck-fagverk-source-evidence.py "$ARCHIVE" "$BASELINE_SHA"
```

Avvik klassifiseres som endrede råbytes, endret normalisert tekst, ankeravvik eller utilgjengelig kilde. Alle fem kildene sjekkes selv om én feiler. Kilde-ID knyttes til påstandene og deretter de tolv artikkel-, begreps- og quizproduktene. Hypotetiske undervisningsscenarier er ikke egne produkter i denne tellingen.

Journalen lagres atomisk med innholdsadressert filnavn. Ved fullstendig innhenting med gyldige ankere arkiveres også den nye bevisversjonen. Ved delvis innhenting eller ankeravvik journalføres status og tilgjengelige hasher, men ingen ny komplett bevisversjon arkiveres. Baseline beholdes alltid. Returkode 2 signaliserer registrert avvik; andre feil må også overvåkes. Ingen automatisk godkjenning eller publisering.

CI utfører en faktisk andre innhenting i midlertidig privat katalog. Vedvarende lagringsmiljø, ekstern kvitteringsjournal og regelmessig driftskjøring er ikke etablert av denne endringen. Kildeendring er ikke i seg selv en faglig tilbakevisning; den utløser redaksjonell vurdering.
