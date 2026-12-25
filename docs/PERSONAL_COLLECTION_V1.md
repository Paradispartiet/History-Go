# History Go — Min samling v1

Status: canonical personlig samlingsflate  
Hovedflate: `profile.html`  
Kunnskapsflate: `knowledge.html`  
Designlag: `css/personal-collection-v1.css`

## Formål

`profile.html` er brukerens **Min samling**. Det er ikke en ny database eller et nytt domene. Flaten samler eksisterende personlige History Go-signaler i én brukerrettet opplevelse:

- besøkte/låste Places;
- canonical Knowledge V2;
- innsamlede personer;
- merker/meritter;
- egne notater og refleksjoner;
- etablerte sekundærlag som Spill og Social Meet.

## Canonical eierskap

Min samling oppretter ingen ny localStorage-key eller collection-store.

| Innhold | Canonical kilde |
| --- | --- |
| Steder | `visited_places` + canonical Place-data |
| Kunnskap | `HGKnowledgeV2` / `hg_knowledge_entries_v2` |
| Personer | `people_collected` + canonical People-data |
| Merker | eksisterende badges/`merits_by_category` |
| Egne bidrag | eksisterende notatsystem / `hg_user_notes_v1` |
| Next Up | eksisterende Next Up-runtime og lagrede Next Up-signaler |
| AHA | eksisterende `aha_import_payload_v1` |

Presentasjonslaget kan telle, gruppere og vise relasjoner som allerede finnes i canonical data. Det skal ikke konstruere nye faglige påstander.

## Min samling som evidens i Civications livsverden (2026-10-21)

Samlingen skal ikke bare vises på profilen. Den er en **kanonisk kilde til interesser, tidligere opplevelser og relevante kunnskapsbevis** som Civication kan bruke gjennom `js/Civication/systems/civicationProfileSignalBridge.js` og eksisterende History Go/task-/kunnskapsbroer.

- **Steder:** `visited_places` viser faktisk registrerte besøk, `places_collected` quiz-/samleprogresjon. De er ulike akser. Besøk kan gi nye samtaleemner, invitasjoner, stedsminner og byrelaterte Life Stories; aldri automatisk en fullført fagquiz.
- **Kunnskap:** Knowledge V2, learning log, quizhistorikk og `merits_by_category` kan støtte dokumentert innsikt, mer kvalifiserte dialogvalg og frivillige livsposisjoner. Det må kontrolleres *hvilket* emne spilleren behersker, ikke bare totalsummen i samlingen.
- **People:** `people_collected` dokumenterer en del av History Go-samlingen; en historisk person må ikke bli en fiktiv relasjon eller en NPC som spilleren automatisk kjenner. Fiktive vennskap i Civication krever ekte opplevde scener og separat lagret relasjon.
- **Notater, observasjoner og bidrag:** kan gi sporbar historie for refleksjoner, formidling eller senere dialog når aktivitetstypen har riktig proveniens. Et enkelt lagret notat gir ikke automatisk «visdom».
- **Streetkred/miljøer:** kan bare bygges gjennom konkrete handlinger og omdømme i et bestemt fiktivt miljø. Samling av gatekunst eller musikksteder gir tematisk interesse, ikke automatisk respekt fra alle miljøer.
- **Frivillige roller:** tilstrekkelige fagmeritter kan låse opp *valgbare* livsposisjoner. Verken besøket, toasten, profilen eller merket aktiverer identiteten på spillerens vegne; ingen jobb eller lønn tildeles.

Planlagte, langsiktige ferdighetsmål (visdom/dømmekraft, sosial teft, kreativitet, praktisk mestring, formidling og handlekraft) spesifiseres i [CIVICATION_PLAYER_GROWTH_AND_HISTORY_GO_CONTRACT.md](CIVICATION_PLAYER_GROWTH_AND_HISTORY_GO_CONTRACT.md) og følges opp i [CIVICATION_INTEGRATED_LIFE_ROADMAP_2026_10_20.md](CIVICATION_INTEGRATED_LIFE_ROADMAP_2026_10_20.md). De er ikke implementert som ferdige skillpoints. Ingen ny samlingsstore, dobbel XP-opptjening eller UI-eid fullføring skal introduseres.

## Personlig spillerprofil – integrert i Min samling (V21–V27)

Det finnes én profilside, `profile.html`. Det skal ikke opprettes en konkurrerende «Meg»-fane, profilside eller samlingsdatabase. Toppbaren beholder global navigasjon; spilleridentiteten ligger i eksisterende oversiktsfelt. Kartets miniprofil beholder lenken til den samme profilsiden.

| Eksisterende flate | Ansvar |
| --- | --- |
| Oversikt | Klikkbart profilbilde og navn, samlernivå, tilgang til eksisterende karrieredialog og samlingsstatistikk |
| Brukerpopup | Eget bilde, biografi, interesser og opptil fire selvvalgte opptjente merker |
| Samling | Favorittkart, planlegging, aktiv ekspedisjon og ekspedisjonsdagbok gjennom eksisterende samlerdialoger |
| Kunnskap / Merker | Eksisterende fag- og merkebibliotek |
| Mer / Profilvalg | Spill, Social Meet, profilinnstillinger og personvern |
| Kartets miniprofil | Samme valgte profilbilde når headerbredden tillater det, uten ny navigasjon |

### Identitet og personvern

- AHA eier kontonavnet. `js/profileIdentity.js` eier History Go-presentasjonen.
- Bilde, biografi, interesser og fremhevede merke-ID-er lagres i `personal_by_owner` under eksisterende `hg_user_profile_v1`, adskilt per lokal kontoidentifikator eller gjest. Dette er en lokal visningspreferanse, ikke en offentlig profil eller autentiseringsmekanisme.
- `js/aha.js` filtrerer profilfelter med eksplisitt tillatelsesliste ved eksport, innlesing og etter backupmerge. Enhetsprivate profilfelter skal ikke sendes videre eller gjeninnføres fra backup. Eksisterende private backup-poster må verifiseres separat før det kan hevdes at tidligere kopier er fjernet.
- Fremhevede merker er referanser til faktisk opptjente merker. Valg og fjerning skal aldri endre merkepoeng, quizhistorikk eller besøk.
- Lokale bilder behandles til kvadratisk JPEG opptil 512 × 512 uten oppskalering. Originalfilen og dens opprinnelige metadata beholdes ikke. Skylagring av disse profilfeltene krever separat autorisert og verifisert kontoløsning.

### Visuell sluttkontroll

V26 (PR #8093) er merget. Popupen viser spillerkortet først, med egen handling for redigering. Integrert kildekode og CI er kontrollert; full visuell og publisert sluttgodkjenning er fortsatt separat.

Før samlet profilsluttgodkjenning kontrolleres faktiske nettlesere ved 320, 375, 768, 1024 og 1440 CSS-piksler: header uten overlapp, profilidentitet og navigasjon, popupens fokus/lukking, mobilrulling, bildevalg med ekte fotografi, lagring etter reload, sletting, kontobytte, firemerkegrensen, samt direkte tilgang til karriere og ekspedisjoner. Registrer faktisk resultat og head/deploy-SHA; DOM-stubber og grønn CI alene dokumenterer ikke visuell eller live-godkjenning.

Unødvendige slagord og forklaringer av selvforklarende funksjoner skal ikke innføres. Behold nødvendige personvern-, feil-, tilgjengelighets- og konsekvensopplysninger.

## Next Up — hard produktregel

Den autoritative Next Up-handlingsflaten er fortsatt footer-popupen på hovedkartet:

- runtime: `js/nextUpRuntime.js`;
- knapp: `#pcNextUpBtn` / `➜`;
- panel: `#footerNextUpPanel`;
- forslag og handlinger rendres av `renderNextUpV2()`.

Profilsiden skal **ikke** ha en konkurrerende forslagsliste. `Fortsett reisen` på Min samling er bare en kompakt status/returflate. `index.html?nextup=1` behandles av `js/ui/personal-collection-map-bridge.js`, som åpner den eksisterende footer-popupen når hovedruntime er klar.

## Kunnskap

`knowledge.html` er den ene canonical brukerrettede Knowledge V2-flaten. Den klassiske `knowledge-profile.html` beholdes kun som kompatibilitets-redirect.

Knowledge skal fortsatt kunne browses etter:

- fag;
- emner;
- begreper;
- samlingsfasetter, som `collection_kind: "language"`;
- søk.

En Knowledge-enhet viser tilgjengelig provenance, blant annet:

- faktisk `subject_id` / fag;
- Place-ID;
- canonical kildefil;
- atlasprofil og `feature_evidence` når enheten kommer fra Språkatlas;
- tids-/verifiseringsdata når de finnes;
- HTTPS-kilder.

`index.html?collectionPlace=<place_id>` går gjennom det samme kart-bridge-laget og åpner canonical Place via `HGMapView.openPlace()` når tilgjengelig.

## Sammenhenger

Oversikten fremhever klikkbare, faktiske relasjonsstier i brukerens samling. Den bruker konservativt eksplisitte Place-/Person-ID-er, Knowledge V2-fagkobling og et opptjent merit med samme canonical fag-/kategori-ID. Dette er en presentasjon av provenance, ikke en ny relasjonsdatabase.

En sti kan derfor vise deler av:

- sted;
- eksplisitt relatert person;
- kunnskapsenhet;
- fag;
- opptjent merke.

Manglende ledd skjules. Flaten fyller aldri et hull med nærhet, navnelikhet eller geografisk/faglig gjetning. Alle synlige noder kan åpnes i den eksisterende Place-, Person-, Knowledge- eller merkevisningen.

Knowledge-enheter viser alle eksplisitte Place-ID-er og Person-ID-er som finnes i enhetens canonical felter. `Utforsk sammenhenger` returnerer til den filtrerte stien på Min samling.

## Nylig samlet og biblioteker

`Nylig samlet` viser siste tilgjengelige objekt fra hver av de fire canonical delene: sted, person, kunnskap og merke. Når lagret tid finnes brukes den; ellers brukes den eksisterende, stabile rekkefølgen i eierens datastruktur. Det opprettes ingen aktivitetslogg for å drive seksjonen.

Personer og merker har søkbare bibliotekflater. Objektklikk gjenbruker eksisterende Person-popup og merke-modal. Stedssamlingen viser geografiske delsummer bare fra eksplisitt by-, kommune-, region- eller landsmetadata på canonical Place.

## AHA

`Utforsk samlingen min med AHA` gjenbruker eksisterende:

- `exportHistoryGoData()`;
- `HistoryGoAHAAuth`;
- `aha_import_payload_v1`.

Det finnes ingen separat `personal_collection`-, `profile_collection`- eller Språkatlas→AHA-eksport.

## Design

Min samling og Knowledge bruker samme personlige designspråk:

- mørk, rolig bakgrunn;
- nøytrale flater og diskrete borders;
- lys typografi;
- dempet, varm History Go-gull som generell interaksjonsaccent;
- fagfarger kan fortsatt brukes når fargen har semantisk betydning;
- gull brukes konsentrert på handling, fokus og progresjon, ikke som et sterkt flatebelegg;
- turkis/mint og den gamle neon-gule behandlingen er ikke globale accenter på disse flatene.

Profilkartets samlingsmarkør og alle legacy-detaljer som fortsatt kan vises inne på profilflaten overstyres til samme dempede gull-/graphite-språk. Fanelinjen ligger direkte og kant-i-kant under toppbaren, uten en konkurrerende flytende pille. Den kompakte gamle identitetsheaderen er fjernet; den klikkbare spilleridentiteten, samlingstall, kart og AHA ligger i collection-heroen, mens toppbaren håndterer global navigasjon og kontovalg.

Spill, Social Meet og profil/personvern beholdes, men ligger sekundært under `Mer` i den brukerrettede navigasjonen.

## Regresjonskrav

Permanent test skal låse at:

1. `profile.html` er `Min samling`;
2. ingen ny personlig collection-store opprettes;
3. Knowledge V2 forblir canonical kunnskapskilde;
4. `knowledge-profile.html` leder til `knowledge.html`;
5. Knowledge støtter både `language_lexicon` og `language_atlas` provenance;
6. Next Up-forslag eies av footer-popupen, ikke profilsiden;
7. retur til Next Up bruker den eksisterende `#pcNextUpBtn` / `#footerNextUpPanel`;
8. AHA-grensen gjenbrukes uten ny eksportkontrakt;
9. Social Meet/personvernkontraktene bevares;
10. den nye personlige designflaten bruker dempet History Go-gull uten turkis eller neon-gul flatebehandling.
11. `Nylig samlet` leser de fire eksisterende canonical eierne;
12. relasjonsstier bruker bare eksplisitte ID-er;
13. Person- og merkebibliotek åpner eksisterende objektvisninger;
14. profilkartets markør bruker Min samling-accenten.
15. Spill-fanen og panelet bruker samme canonical `spill`-nøkkel og viser spillregisteret.


### V29 – visuell oppfølging

CI-runde 483 bestod alle fem skjermbredder og leverte 15 skjermbilder (artifact 16932540343). Manuell gjennomgang viste at fokus på biografien rullet bort starten av redigeringsdialogen og at handlingsknappene delvis ble avskåret. V29 flytter startfokus til lukkeknappen, gir synlig handlingsrad og enhetlig knappestil. Chromium-testen krever synlig lukkeknapp og lagreknapp, start ved toppen og fokusretur, og tar også skjermbilde av nedre redigeringsområde. Ny visuell kontroll og produksjonsinnlogging gjenstår.
