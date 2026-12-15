# Fagverk V53 – permanent, beskyttet leseregister

V52 er merget. Denne pakken er en read-only innføringsfase for eksisterende
FastAPI/PostgreSQL. Ingen live databaseendring eller ny ekstern tjeneste.

1. Operatør vurderer og kjører `backend/sql/fagverk_editorial_v53.sql` mot
   riktig database etter kontroll av eksisterende 011-serverrolle.
2. Med Node 24, Python-backend og privat operatørforbindelse:
   `cd backend && python -m app.domains.fagverk_import /abs/archive.json /abs/repo`.
   Importeren rekonstruerer V52-arkivet i en midlertidig SQLite-fil, verifiserer
   begge historikkjedene og lager arbeidslisten på nytt. Original arkivtekst
   bevares; divergerende historikk og replay håndteres transaksjonelt.
3. Først etter SQL- og tilgangstest: aktiver HG_BACKEND_FAGVERK_EDITORIAL_READ_ENABLED.
   GET /api/v1/fagverk/editorial/worklist krever eksisterende serververifisert
   history_go_admin. Ingen tilgang for vanlige innloggede eller anonyme brukere.
   FastAPI-databaserollen har SELECT, ingen INSERT/UPDATE/DELETE.
4. V54 må innføre autoritative vurderingsskrivinger, verifisert vurderer-ID,
   klientbro og real database-/WebKit-test. Lokale V51-vurderinger er fortsatt
   egenrapporterte og gir ikke publiseringsrett.

Arkivet kan inneholde kildeutdrag og vurdereropplysninger; ikke publiser det.
SQL er staged i backend/sql (ingen Supabase CLI-generert migrasjon ennå).
Ikke bruk produksjonsdatabasen før separat kontroll. Bevar V51/V52 lokalt
som autoritativ kilde under innføringen.
