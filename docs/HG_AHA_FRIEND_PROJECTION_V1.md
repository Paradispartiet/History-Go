# AHA Venner → Møtes: avgrenset venneliste og møteforslag (V2)

**Status:** staging/kandidat. Produksjonsporten er AV. Ingen database er endret eller nye brukere aktivert av denne pakken.

## Eierskap og konfidensialitet

AHA er autoritativ for vennskap: `aha_friend_requests` med `source=friend`, `status=accepted`, og frivillig brukernavn for begge. En akseptert Social Meet-kontakt med `source=social_meet` er ikke en venn. AHA-blokkering begge veier, fjerning av vennskap eller brukernavn, slettet/privat/pauset HG-profil og utløpt/feil samtykke gir avslag. Møtes beholder sin egen eksisterende sikkerhet, blokkering, moderasjon, rapporter, invitasjonskvote og preset-/kontekstregler.

`backend/sql/aha_friends_projection_v1.sql` er en eksplisitt, gjennomgangskrevende SQL-fil, ikke en automatisk migrasjon. Den oppretter kun en ikke-eksponert privat funksjon som returnerer bool for én offentlig HG-profil-ID. Ingen nye vennskapstabeller, ingen SELECT-grant til `history_go_backend` på AHA-relasjonene, ingen klient-RPC. SECURITY DEFINER (nødvendig for smal cross-schema-relasjonskontroll) har tom search_path, kvalifiserte tabeller, eksplisitt session_user = history_go_backend og auth.uid()-binding til eksakt requester, og EXECUTE kun for backendrollen. Ingen liste eller auth UUID returneres. Backend binder kun auth-UUID fra allerede validerte AuthPrincipal som transaction-local request.jwt.claim.sub via set_config(..., true). Ikke godta klientens requester-ID. Test av rollesikkerhet, manglende identitet og transaksjonell reset må alltid passere.

## Discovery og invitasjon

- Ny eksplisitt mode `friends`. Den vanlige kunnskapsdiscoveryen beholder samme kandidatfilter og scoring og refererer ikke den private funksjonen hvis friends ikke er valgt. Vennevisning er en egen brukerinitiert liste, ikke sosial graf-rangering. Alle venner får score 1 med deterministisk profil-ID-sortering.
- Begge må være innenfor eksisterende `spotmeeting_discovery` rollout og ny, separat `spotmeeting_friends` rollout. `SPOTMEETING_FRIENDS_ENABLED=false` som standard. Manglende/avslått gate eller manglende funksjon gir utilgjengelig friends-resultat, ikke fallback til fremmede. Ingen aktivering av flagg, ingen nye allowlist-ID-er.
- Før ny invitasjon med sourceSurface `aha_friends` er aktivert, revalideres begge eksisterende gates og faktisk gjensidig AHA-vennskap på samme SERIALIZABLE transaksjon som den eksisterende kanoniske invitasjonsinsert. Eksisterende idempotent replay kan lese sin tidligere invitasjon, men oppretter aldri ny etter fjerning. Rate-/modererings-/blokkeringsportene beholdes. Åpner ikke fri chat mot fremmede.
- UI sender friends mode uten GPS/posisjon/visit eller learning-signals, viser bare respons med faktisk aha_friend reason, og feil/mangel på korrekt mode gir ingen kandidater eller demofallback. Eksisterende «Folk her nå» er uendret. Et fremtidig «Venner her og nå»-filter krever separat test/implementasjon av eksisterende selvdeklarerte, tidsavgrensede place-status; ikke del automatisk.

## Sikker test og utrulling

1. Kjør full eksisterende backend- og Social Meet-suite, type/lint; krev grønn final-head CI.
2. Isolert Postgres-rehearsal (ingen ekstern DB): installer PGlite 0.3.14 i midlertidig katalog og sett PGLITE_MODULE til full fil-URL til den installerte pakken. Kjør `node backend/tests/aha_friends_projection_rehearsal.mjs`. Testen oppretter en frikoblet in-memory Postgres med fire syntetiske brukere, autentiseringsfunksjon og RLS; lukker hele databasen, inkluderer positiv gjensidig relasjon, kontakter/pending, tredje bruker, blokkering begge veier, revokert samtykke, slettet profil/brukernavn/relasjon, manglende auth og rollegrants. Denne verifikasjonen er ikke live Supabase.
3. Review av migration owner, private schema-exposure og faktiske rollegrants, samt staging Auth/REST isolasjon med tre separate syntetiske konti og rollback. Bekreft at backend session_user er nøyaktig history_go_backend og at auth.uid() er transaksjonelt bundet. Ingen bred grant eller service-role-nøkkel i frontend.
4. Krev eksplisitt native produksjonsgodkjenning før eventuell kjøring av SQL. Hold runtime feature-gate OFF inntil alle porter. Ved godkjent pilot: begrens begge gates til samme to allerede godkjente profil-ID-er, rollout 0. Ingen automatisk aktivering. Ingen faktiske venneforespørsler eller møter på vegne av brukeren under test.
5. Rollback: deaktiver friends-flagget og env-switch, ingen gammel funksjonalitet endres. Eventuell fjerning av kun den nye funksjonen og nytt schema krever egen gjennomgang; behold all AHA-data.
