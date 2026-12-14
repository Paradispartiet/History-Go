# Civication: tre slags personer, samme sosiale livsverden

Revidert retning 7. desember 2026. Dette viderefører
[aktørgrunnlaget fra 12. oktober](CIVICATION_SHARED_ACTORS_MULTIPLAYER_FOUNDATION_V1.md),
men skiller mellom å **spille en tydelig simulert versjon** av en History Go-person
og å erstatte identiteten til en eksisterende karakter. Det siste er fortsatt
forbudt; førstnevnte har nå en avgrenset plass i aktørmodellen.

| Identitet | Eksisterende eier | Hva denne leveransen bruker |
| --- | --- | --- |
| En annen spiller | [History Go Social Meet](HG_SOCIAL_README.md) for opt-in profil, invitasjon og samtykke. [AHA](HG_SOCIAL_MEET_DIRECT_CHAT_EXTENSION_V1.md) for chat og særskilt akseptert vennskap. | Min dag åpner den eksisterende deltakerinnboksen over FastAPI. Ingen demokontakter eller klientstyrte spiller-ID-er. |
| En simulert History Go-person | Kanonisk People og den eksisterende [personbroen](../js/Civication/systems/civicationHistoryPeopleBridge.js). | En samlet person får en avledet spill-ID, for eksempel `hg-sim:edvard_munch`. «Byens skikkelser» bruker den sammen med den uendrede kilde-ID-en. Figuren er merket simulert. |
| En eksisterende fiktiv karakter | Civications kataloger, faseminne, meldingsmotor og relasjonsmotor. | Navn, eksisterende ID-er, valg, kvitteringer, lagrede relasjoner og Jonas-turen består. Fiktive profilkort sier tydelig hva de er. |

## Det som allerede finnes, og det som ikke er koblet

- [Personindeksen](../data/Civication/historyPeople_index.json) inneholder
  1 453 unike kilde-ID-er på kontrollert gren. Den leses, ikke kopieres inn i
  et nytt personregister. En ID må finnes både i samlingen og i indeksen for
  å bli projisert til kartet. Spillerkonto, rolle, bosted, meldingsrett og
  relasjonsstatus følger ikke med en kildehenvisning.
- `data/Civication/social/` har karakterer, rutiner, bolig, roller,
  klesstiler, transport, hendelser og stedsfaser. FriendsEngine leser én offentlig tidsblokk fra rutinekatalogen for
  forsøket nedenfor. De eksisterende demovennene bruker fremdeles `map/friends.json` og `map/friendPhaseSnapshots.json`.
  Jonas Berg og Jonas Eide skal ikke slås sammen ut fra fornavnet.
- [Invite-API-et](../backend/app/api/routes/social_meet_spotmeeting.py) har
  oppretting, innboks, synkronisering og tilstandsoverganger.
  Min dag gjenbruker [den eksisterende klienten](HG_SOCIAL_MEET_FASTAPI_CLIENT.md).
  Åpning, avslag og aksept her er History Go-møtestatus, ikke bekreftet
  vennskap, en fysisk innsjekk eller en booking i Civications spillkalender.
  Det legges ikke inn nye kontaktforespørsler automatisk, og solo fungerer
  fortsatt uten en møteserver.

## Første gjenbruk av en ukeplan

FriendsEngine kobler én samlet, kanonisk History Go-person (`edvard_munch`)
til den offentlige gåturen i den eksisterende kreative rutinen. Ukeplanens
ukedager og segmentet `looping_walk` bestemmer tilgjengelighet. Den opprinnelige
karakteren, øvrig hverdag, bolig, humør og dialog kopieres ikke. Stedsbindingen
peker på det eksisterende kartstedet St. Hanshaugen park.

Fra spilldag tre kan figuren foreslå å slå følge neste gang det er en tur
påfølgende dag. Invitasjonen dukker opp i de eksisterende Personlige meldinger
og Min dag. Spilleren velger selv om det blir en avtale. Kartet bruker den
samme rutinesløyfen; under møteblokken vises ikke figuren samtidig et annet sted.
En lagret avtale beholder tid og sted ved omlasting. Turen følger ordinær
reisetid og lager én kvittering og én relasjonseffekt ved gjennomføring.
Dette er en prøve med én figur og én offentlig aktivitet, ikke historiske
opplysninger om Munch, fri dialog, en full døgnplan eller kontakt med AHA.

## Neste integrasjon: spillavtaler mellom kontoer

Bruk den eksisterende autentiserte møteflyten. En avtale som skal vises på
spillklokka må være eksplisitt merket som *i spillet*, med sted, spilldag
og tidspunkt som begge har akseptert. Speil serverens ID og status ved visning;
ikke kopier en vanlig History Go-avtale som om den var en spillavtale.
Test to ekte pålogginger, avslag, blokkering, kansellering og gjenåpning
før publisering. Mot simulert server er det testet at den eksisterende
History Go-innboksen kan åpnes og brukes uten å flytte spillklokka.

### Første avgrensede prøve

Min dag har en egen inngang for **Avtaler i Civication**. Den gjenbruker
Social Meets publiserte profiler, medlemsbegrensede innboks, invitasjons-ID,
svar, avslag og avlysning. History Go-profilen som foreslås er ikke
nødvendigvis en aktiv Civication-spiller; deltakelse er et uttrykkelig ja
til den konkrete spillavtalen. Finn profiler bruker kun interessebasert
`match`, ikke History Gos fysiske stedsstatus.

Én avgrenset aktivitet kan foreslås: 30 minutter i St. Hanshaugen park på en
kommende spilldato. Serveren validerer egen `civication`-kontekst og kanonisk
sted, spilldato, tidsvindu og standardtekst. Samme server-ID projiseres
én gang i Min dag når avtalen er godtatt og datoen er relevant for spillerens
lagring. Kalenderne går uavhengig. Ingen simulert klokke, posisjon,
vennskap, melding eller opptjening endres. Akseptert betyr avtalt, ikke
gjennomført: ingen fysisk innsjekk eller påstand om to spillere på samme sted.

Rull ut `012_civication_spotmeeting_context.sql` før kode som kan skrive den
nye konteksten, deretter backend og oppdaterte klienter. Ikke rull tilbake
backend til en versjon uten konteksten etter at det er skrevet slike rader.
Ingen databaseendring kjøres som del av PR-en. Skal testes med to godkjente
testkontoer i staging, med samme spilldato og med ulike lagringer. Kontroller
særlig blokkering og avpublisering etter aksept og at neste innhenting
fjerner avtalen. Samtidig flerspillerbevegelse er ikke del av denne prøven.

### Kjørbar lokal prøve med to kontoer

Kjør i `backend/` etter at utviklingsavhengighetene og repoets vanlige
npm-avhengigheter er installert:

```sh
CIVICATION_TEST_POSTGRES_BIN=/sti/til/postgresql/bin \
CIVICATION_TEST_WITH_NODE=1 pytest tests/test_civication_spillavtale_postgres.py
```

Prøven oppretter en tom lokal PostgreSQL-instans, kjører migreringene og
bruker backendens begrensede databaserolle. Kontoene får kortlivede, lokalt
signerte JWT-er som valideres av den vanlige backendkoden. Ingen
produksjonsadresse, Supabase-nøkkel eller ekte konto brukes.

API-prøven verifiserer avsender, mottaker og en utenforstående, samt
avlysning, blokkering, samme ID ved nytt forsøk og fravær av fysisk
stedsstatus. En egen prøve kjører Min dag og den samme møteinnboksen i to
adskilte DOM-sesjoner mot den lokale HTTP-serveren. Den kontrollerer at
bare mottakeren kan svare, at begge ser avtalen etter aksept, at
ganganslaget vises på avtaledagen og at en avlysning fjerner avtalen hos
begge ved neste innhenting. Ingen av spillklokkene endres.

Dette erstatter ikke en prøverunde med to egne kontoer i staging. Der
må Supabase-innlogging, det publiserte klientbygget og konfigurasjonen
verifiseres før aktivering.

### Resultat med lokal Supabase Auth, 7. desember 2026

Den samme avtaleprøven bestod med to kontoer opprettet i en isolert
Supabase Auth-instans (GoTrue 2.199.0). Begge logget ut etter opprettelse
og logget inn igjen med e-post og passord via Supabase SDK. De fikk
sine egne sesjoner fra Auth, ikke fra testens tokenutsteder. Prøven bestod
både med HS256 verifisert via Auths brukerendepunkt og med ES256 verifisert
via Auths publiserte nøkkel. Den brukte en tom lokal PostgreSQL-database
med migreringene, FastAPI og to separate klientkontekster for Min dag.

Dette dekker ikke innlogging på det vertsbaserte testmiljøet, e-postlevering,
produksjonskonfigurasjon eller fysisk iPhone. Før aktivering: verifiser at
testklient, API og Auth peker på et separat miljø, og prøv samme avtale med
to dedikerte testkontoer. Ikke bruk spillernes produksjonskontoer til testen.

## Felles arbeidsgren, 7. desember 2026

Fortsett spillarbeidet i utkast #7740. Grunnlaget fra #7709 bevares;
de tre personcommittene frem til `2858e9a` er tatt med her. Ikke bygg en
parallell identitetsmodell eller kjør en ny manuell kontrollrunde på #7709.

- Samme `projectHistoryGoSimulation` gir ID for Munch og Vigeland. Den nye
  kandidatvisningen er metadata fra samme oppslag, ikke en egen ID-regel.
  Gamle venner, relasjoner, samlingen og fagreferansene beholdes.
- Vigeland bruker et kuratert fasebesøk i Vigelandsparken. Personkortet
  peker til stedets «Se hvem som er der». Bekreftet ankomst og riktig fase
  kreves før henvendelsen kan legges i Personlige meldinger. Det kan skje
  én gang per spilldag. Svar går til eksisterende samtale og relasjonsmotor.
  Vigeland vises ikke også som en generell kartfigur. Ingen bolig,
  generelle direktemeldinger eller aktivitetstilbud opprettes for ham.
- Munch beholder den rutinedrevne gåturen, egen invitasjons-ID og eksisterende
  aksept, avslag, frist og fullføring. Spilleravtalene er fortsatt et separat,
  kontoautorisert løp; denne samordningen endrer ikke klientens spilleravtaler,
  server, database eller innloggingsflyt.

Kontroll på samordnet kandidat: i mobil Chromium åpnet jeg det kanoniske
Vigelandsparken-kortet med et lokalt, simulert fase- og ankomstscenario.
En nettopp innsamlet Vigeland dukket opp uten omlasting, henvendelsen ble
lagt i Personlige meldinger, den ordinære svarmotoren opprettet samtalen,
og stedskortet skjulte et nytt forsøk samme dag. Den samme sesjonen fant
Munchs separate rutine. Node-testene dekker i tillegg fjerning/nyinnsamling,
dobbeltmarkør, gjenåpning, relasjonslagring, gjentatte svar og Munchs avslag,
aksept og utløp. De nye testfilene plukkes opp av den eksisterende runneren.

Avgrenset K3-kontroll: bredt utvalg (history/friend/social/travel/player-meet)
40 av 45 lokalt; før samordningen 37 av 42. Samme fem filer feilet begge
steder: friend-action-router, friend-phase-snapshots, social-conversations,
social-encounter-responses og social-encounters. Dette er ikke godkjenning
av hele regresjonssuiten eller av produksjon. Lokalt nettleserbevis er ikke
det samme som full innlogget spillerreise.

Integrasjonsvurdering: korrekthet 5 (felles ID og todelt pilot), dekning 4
(ingen innlogget helspilling), design 4 (tydelige handlinger i stedskortet),
integritet 4 (nye tester grønne, fem kjente feil i kontrollutvalget),
ansvarlighet 5 (simulert og kontobasert atskilt), vedlikehold 5 (gjenbruk
av eksisterende eiere). 27/30 for samordningskandidaten; ingen
merge- eller produksjonsgodkjenning.

### Regresjonsoppfølging 8. desember 2026

De fem eldre testfilene over forventet ferske møte-snapshots ved
generiske «Park» og «fotball», eller at Jonas manglet snapshot. Det
gjeldende datasettet har Vigelandsparken, Deichman Bjørvika og et eget
snapshot for Jonas. Testene laster kanoniske stedsobjekter gjennom
`CivicationSocialPlaceResolver`, ikke en liste av ubekreftede scene-ID-er.
Også daterte snapshots sjekkes. Fallback testes ved eksplisitt å fjerne
Jonas’ snapshot fra testinngangen. Møte, privatsvar, stabile tråder og
relasjonsendring kontrolleres fortsatt. Ingen spilldata er endret.

- 45/45 målrettede Civication-testfiler (history/friend/social/travel/player-meet).
- 3/3 tester for PlaceCard-merketøyet. En ytre cacheversjon var foreldet i
  testen; figurklasse, aktiv stedsmerke, bildefiler og særskilt loader
  kontrolleres fortsatt.
- Backend: fem eksplisitte skalartyper for eksisterende `EXISTS`- og
  `COUNT`-spørringer. Mypy 1.20.2 / SQLAlchemy 2.1.10, Ruff og
  backendens ordinære Pytest-kjøring bestod lokalt (Python 3.12).
  Ingen spørringer, serverregler eller migreringer endret.

Dette gjør ikke utkastet publiseringsklart. Den brede nettleserprøven
ble hoppet over på GitHub-utkastet, og samordnet innlogget spillflyt i
publisert miljø er fortsatt ikke verifisert.

### Munch i parken, ikke på kafépunktet (8. desember 2026)

Mobilprøven fant et reelt avvik: Java Kaffebar og St. Hanshaugen park
deler en stedsreferanse. Kartfiguren valgte første treff, slik at
Munchs gåtur ble plassert på kafépunktet. Den planlagte turen krever nå
parkens egen node og viser aldri en erstatningsfigur på kaféen.
Munch vises ikke som en tilfeldig byfigur utenfor det offentlige
tidsvinduet. «Se hvem som er der» på parkkortet viser den samme
simulerte figuren som kartlaget. Dette oppretter ingen ny dialog eller
avtale. En godtatt avtale håndteres fortsatt fra Min dag.

Lokal Chromium, 390 × 844: én allerede samlet Munch ble lagt inn
i testlagringen. Kortets opptjening, ekte innlogging og fysisk
History Go-besøk inngikk ikke i prøven. Spilldagene ble spilt via
de vanlige knappene, uten injisert klokke eller avtale. På dag 3 kom
privat invitasjon merket som simulert. Ja endret ikke klokka. På
dag 4 ga avreise kl. 15:00 ankomst kl. 15:22. Omlasting beholdt
stedet og avtalen. Kl. 16:20 viste parkkortet Munch, og kartmodellen
hadde bare én forekomst på parkpunktet. Turen sluttet kl. 16:50.
Dag 5 startet kl. 08:00 med én bevart kvittering, én relasjonsendring
og uendret saldo og samling.

Åtte målrettede testfiler bestod. Regresjonstesten dekker kafé før
park i modellen, manglende parkpunkt, én figur i tidsvinduet, ingen
tilfeldig gjenopptreden før eller etter og at Munch går selv om
spilleren takker nei. Avgrenset kvalitetsvurdering: korrekthet 5,
dekning 4, design 4, teknisk 5, ansvarlighet 5 og vedlikehold 4.
27/30 for denne piloten, ikke en publiseringsgodkjenning.

### Fra opptjent personkort til Civication (8. desember 2026)

I lokal mobil Chromium (390 × 844), med tom samling og ordinær
digital quiz, åpnet jeg Karl Johans gate → Personer → Edvard Munch.
Personquizens knapp var synlig, men gjorde ingenting. Personkortet
bruker nå den ordinære quizruten direkte, med index-lenke fra flater
uten en router. Det er ingen egen quizmotor eller utvidet tilgang.

Det riktige svaret i det eksisterende settet ga ett Munch-kort.
Ingen fysisk besøksstatus ble registrert, og verken samling,
spillklokke eller avtale var injisert. Belønningskortet forklarer
nå forskjellen på Munch og den simulerte figuren og har en frivillig
«Åpne Civication»-lenke. Den starter ikke en avtale eller en
innsjekking. «Fortsett» beholder den vanlige personprofilen.

Jeg fulgte lenken i samme nettleser. Dag 3 kom invitasjonen; på
dag 4 ble kl. 15:22 og ankomsten i parken bevart etter omlasting.
Turen 16:20–16:50 ga én kvittering og én relasjonsendring.
Begge var registrert da dag 5 startet kl. 08:00, med kortet
fortsatt i History Go-samlingen. Ingen innlogget produksjonsprøve.

Fire målrettede Civication-testfiler, tre knappekontroller og
History Go-returtesten bestod lokalt. To uendrede tester av
Rådhus/Kirsten Sand feilet også på utgangspunktet fordi de
forventede profilene manglet i grenens persondata. De ble ikke
skjult eller endret. Avgrenset kvalitetsvurdering for koblingen:
korrekthet 5, dekning 4, design 4, teknisk 5, ansvarlighet 5 og
vedlikehold 4 (27/30, ikke en publiseringsgodkjenning).

### Bevar spilldagen når kortet opptjenes på en avstikker (8. desember)

Munch-belønningen skilte tidligere ikke på en vanlig History Go-økt og
en avstikker. «Åpne Civication» beholdt lagringen, men mistet det aktive
stedskortet. Når spilleren har en gyldig returbillett fra samme fane,
står det nå «Tilbake til Civication». Lenken bruker den eksisterende
returen til stedskortet. Et annet fanesett, en brukt/utløpt billett eller
et aktivt formelt oppdrag skal ikke overtas av denne lenken. Den vanlige
inngangen til Civication og den ordinære «Fortsett»-knappen beholdes.

Lokal Chromium 390 × 844: Jeg godtok Jonas-avtalen på dag 1, gikk til
Karl Johans gate og tok personquizen på avstikkeren. Før rettelsen
manglet stedskortet ved retur. Etter rettelsen åpnet samme kort igjen
kl. 08:46, samme spillposisjon, samme historiehandling og samme avtale.
Det nylig opptjente Munch-kortet var fortsatt samlet. Fem målrettede
Civication-testfiler og to testfiler for toast/belønning bestod lokalt.
Det verifiserer ikke fysisk iPhone eller innlogget produksjon.

### Fra en godtatt spillavtale til kartet

Når det er avtaledagen, åpner «Vis møtested på kartet» det eksisterende
stedskortet for St. Hanshaugen park. Min dag bruker samme ganganslag som
kartet, fra spillerens simulerte posisjon. Å se på kartet eller å gå tilbake
til Min dag bruker ikke spilletid. Bare et eksplisitt trykk på «Gå dit»
starter reisen. Når spilleren har kommet fram, viser Min dag at spilleren
er på møtestedet.

Kartet åpnes uten å opprette en lokal avtale. Ankomst bekrefter verken
den andres tilstedeværelse, gjennomføring, belønning eller et fysisk
History Go-besøk. Avtalen eies fortsatt av Møtes; en avlysning fjerner
den fra Min dag ved neste oppdatering uten å flytte spillfiguren.

Mobil Chromium lokalt (390 × 844, møte-API med testrespons): Avtale
kl. 16.20 viste siste avreise kl. 15.58. Stedskortet åpnet uten å endre
posisjon eller klokka. Faktisk avreise registrerte én gange på 22
spillminutter fra Sagene. Retur, omlasting og fjerning av avtalen lot
ankomsten stå. Dette tester kartkoblingen, ikke synkron flerspiller.
