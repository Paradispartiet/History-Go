# V66 – samlet register for kildeavvik

Bruk en eierbeskyttet, varig arkivkatalog utenfor repositoriet. Registeret er SQLite og binder journaler og vurderingshendelser til en verifisert SHA-256-kjede. Oppbevar siste register-head i en separat betrodd kvitteringsjournal; uten ekstern kvittering kan en gyldig eldre database ikke skilles fra dagens.

```sh
python3 scripts/register-fagverk-source-editorial.py "$ARCHIVE" init
python3 scripts/register-fagverk-source-editorial.py "$ARCHIVE" register "$HEAD" "$JOURNAL"
python3 scripts/register-fagverk-source-editorial.py "$ARCHIVE" inspect "$HEAD"
python3 scripts/register-fagverk-source-editorial.py "$ARCHIVE" decision "$HEAD" "$JOURNAL" mu-a1 needs-revision "$REVIEWER" "Begrunnelse" "$PREVIOUS_PRODUCT_EVENT"
```

Bruk returnert head etter hver vellykkede mutasjon. Første produktbeslutning forventer 64 nuller som tidligere produkthendelse. Senere beslutninger må peke på siste hendelse for det samme produktet og samme journal. Gjentakelse med gjeldende head er idempotent. Gamle head-verdier avvises, også ved gjentakelse.

Hver lesing verifiserer hele kjeden og alle registrerte V65-arbeidslister mot arkivet. Produktstatus og revisjonshistorikk avledes fra hendelsene. Ny kildejournal får ny arbeidsliste; eldre vurderinger overføres ikke automatisk. Avkortning kan oppdages mot ekstern head. Databasen må sikkerhetskopieres sammen med alle kildebevis, journaler og tilhørende kodeversjon.

V66 er et separat lokalt register; V65s frittstående beslutningsfiler importeres ikke automatisk. Autentisering, nettleserbasert redigering, drift, gjenopprettingsrutine og integrering med eksisterende produksjonsregister gjenstår. Ingen uavhengig godkjenning, runtime eller publisering er tillatt.
