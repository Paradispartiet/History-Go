# Civication: fra første morgen til neste dag

**Produktplan og akseptansekriterier · 4. desember 2026.** Denne planen utfyller [den integrerte livsplanen](CIVICATION_INTEGRATED_LIFE_ROADMAP_2026_10_20.md), [spillerutviklingskontrakten](CIVICATION_PLAYER_GROWTH_AND_HISTORY_GO_CONTRACT.md) og [kartets designplan](CIVICATION_MINIATURE_WORLD_DESIGN_PLAN_2026-11-04.md). De eier fortsatt sine respektive langsiktige krav. Her er leveransen én sammenhengende spillerreise i den faktiske appen, ikke flere fortellinger, flere undersider eller en ny spillmotor.

## Det spilleren skal kunne

Du våkner et sted. Du har noe du må gjøre, noe du kan gjøre, og tid til å ombestemme deg. Du drar til et sted fordi noe i livet ditt skjer der. Etter en avstikker skjønner du hvor du er og hva du fortsatt har å gjøre. Om kvelden ser du hva som faktisk skjedde og hva du tar med deg inn i neste morgen. Alt trenger ikke skje hver dag. Du må kunne leve uten jobb og ha en dag der du lar både History Go og Psykologirommet ligge.

**Min dag er inngangen, kartet er den romlige siden av samme dag.** På mobil skal begge svare på «hvor er jeg?», «hva er klokka?» og «hva kan jeg gjøre nå?». Prioriter én tydelig handling. Hold «Senere i dag» kort, la resten være tilgjengelig ved behov. Ikke gjem en obligatorisk handling i en toast, et kartlag eller under Personlig.

## Hele spillerreisen

| Fra → til | Opplevelse og spillerens valg | Gjenbruk og kontroll |
|---|---|---|
| Innlogging → første morgen / Fortsett | Fersk spiller lander i en konkret situasjon. Vis hjem/nabolag når det er valgt, og neste handling, ikke en oppramsing av moduler. Velg ikke jobb eller økonomimodus på spillerens vegne. Tilbakevendende spiller starter der livet står, ikke i en ny veiviser. | AHA, onboarding, hjem, rolle-/øktgjenoppretting. Test fersk, eksisterende, treg oppstart, nettfeil og lagringskonflikt. Ikke vis 0 kr eller en vilkårlig adresse mens data lastes. |
| Morgen hjemme → dagens valg | Min dag skiller det som skjer nå, en faktisk avtale senere og ting du bare kan gjøre. Innboks er stedet å lese og svare, ikke en annen dagsplan. Hjem, familie og gjøremål gir grunn til å bli eller dra. | Bruk valgt handling fra NextActionSelector og kilde for dagsfase. Ikke rykk et kommende kartpunkt fram til «Nå» bare fordi aktiv scene mangler et sted. Ev. kalenderavtale må identifiseres med spilldag og faktisk tidsvindu. |
| Min dag → kart → sted | «Kart» ved hendelsen åpner riktig sted hvis det finnes. Har appen bare bydel, vis bydelen uten å dikte opp en adresse. «Se» betyr ingen tid. «Dra dit» viser tidsbruk og ankomst før spilleren trykker. En bekreftet reise vises i begge visninger. | SpatialDayBridge, kartets stedskatalog og TravelState. Samme stedskort i Canvas/Three/fallback. Vis ukjent opphav eller standardreisetid ærlig; ingen presis geografipåstand. |
| Ankomst → avtale eller gjøremål | Hvis et konkret ærend venter her, vis riktig ærend, ikke bare «framme». Å ankomme åpner muligheten, ikke gjennomfører den. Har du kommet for sent, må spillet si om du kan møte likevel, gi beskjed eller gå videre. Ikke lås hele dagen. | Bruk original hendelse/oppgave og kun eksplisitt sted og tidsvindu. Der kilden bare har en fase, vis fasen og ikke finn på et klokkeslett. Spilleren velger eller svarer i eksisterende dialog; ankomst og åpning gir ingen belønning. |
| Jobb, utdanning eller fri formiddag | Et skift har riktig start og slutt; arbeidet gir utslag ved faktisk gjennomføring. Uten jobb er søknad/utdanning, omsorg, hjem, møte eller fritid muligheter, ikke en stengt dag. Et reelt jobbtilbud kan aksepteres eller avslås. | WorkdayRuntime, jobb- og tilbudssystem, kvalifikasjonskrav, økonomi og Life Story. Test med og uten stilling. Arbeid gir ikke ekstra betaling fra kart, innboks eller History Go. |
| Mat, ruter og penger | Mellom to ting kan du spise, handle eller la være. Pris, sted og eventuell tidsbruk er synlig før valg. Mangel på pris er ikke gratis mat. Måltid, handleliste og restaurant er ulike valg i samme budsjett. | Bruk måltidsplan, ruteforslag, butikk og Fysen der det er relevant. Skill fortellingspenger, PC og valgbar NOK. Ingen trekk på lesing, dobbeltkjøp, utilsiktet uketrekk eller villedende valutablanding. |
| Civication → History Go → samme dag | Spilleren kan ta en frivillig avstikker for å lese om det faktiske stedet. Ingen quiz er påkrevd. Skille å lese stedskort fra å gjennomføre et uttrykkelig History Go-oppdrag. Avstikkeren viser en vedvarende retur. | Bruk eksisterende stedsside og returstripe. Vanlig retur tar ingen spilltid og må ikke overstyre et ekte oppdrag. Simulert ankomst teller aldri som fysisk besøk. Samlingsobjekter, quiz, meritter og ferdighet går gjennom eksisterende, særskilte evidenskrav. |
| Min dag → Psykologirommet → samme dag | Åpne fra en relevant pause eller frivillig avslutning. Les fritt; bruk bare spilltid på et uttrykkelig, tidsatt valg i Civication. Etter retur venter den samme avtalen. Ingen straff for å hoppe over. | Gjenbruk det eksisterende rommet. Skill privat refleksjon fra fiktiv rolle og faglig progresjon. Ikke les, send eller belønn innhold i private øvelser via Civications retur, dagslogg eller toast. Gjør dette før bredere integrasjon. |
| Ettermiddag → mennesker, fritid og samfunn | Fra mennesker og steder: åpne en relevant samtale eller aktivitet, ikke en tom katalog. Vis hva du har tid til. Identitet, kapital, Skills, anseelse, offentlig liv og debatt ligger i bakgrunnen til de får betydning for et faktisk valg. | Gjenbruk People-/relasjonssystem, scenevalg, offentlig liv, kataloger og eksisterende meritter. Et konkret sosialt svar kan gi et senere etterspill; en visning eller måler gir det ikke. |
| Kveld → dagslutt → neste morgen | Kort oppsummering av det som faktisk ble gjort: reise, valgte handlinger, relevante penger og uavklarte ting. «Start ny dag» er et synlig valg, ikke automatisk ved retur eller innlogging. Morgenen viser minst én forståelig følge av dagen før. | DayProgression og eksisterende dagsoppsummering; carryover/enkel restitusjon én gang. Videre kontinuitet i relasjoner og økonomi. Ukeoppgjør bare på riktig spilldag; ukevalg og valg på tvers av enheter skal ikke produsere ny transaksjon. |
| Alle steg: navigasjon, varsler og lagring | Tilbake, lukk og refresh må føre til en forståelig posisjon. En kvittering kan forsvinne, men et ventende ærend eller en feil spilleren må løse skal fortsatt være synlig. | Toast for kort bekreftelse, feltmelding der feilen løses, vedvarende retur/oppgavestatus i riktig visning. Samme konto gjenoppretter spilldag, valg og faktisk sted, men ikke en midlertidig returbillett fra en annen nettleser. Fokushåndtering, trykkflater, tastatur, safe areas og redusert bevegelse på mobil og desktop. |

## Kontrakter mellom eksisterende funksjoner

- **Tid:** Kalenderen gir synlig spillklokke; eksisterende dagskontroll avgjør fase/dagskifte. Spillerhandling kan be om tid, men lukking og lesing ber aldri om tid. En tidsbruk som berører neste fase må håndteres av den eksisterende dagskontrollen, aldri ved å spole tilbake. Avklar spilldag kontra datokalender før avtaler brukes i første pilot: dagens DayPlan bruker allerede spilldag for gjentatt fullføring, men bruker JS-dato for datofilter og ukedag. Ikke legg et tredje system oppå dette.
- **Sted:** Reiseregisteret avgjør hvor spilleren sist kom fram. Kartutsnitt, markør, ønsket mål og historisk stedskort er ikke bevis på ankomst. Bolig, arbeidssted og avtalested kan være forskjellige. Hvis gjeldende sted ikke er kjent, vis det eller bruk hjem bare når dagslogikken faktisk plasserer spilleren der.
- **Neste handling:** Min dag, kart og innboks leser samme ventende handling. De kan peke til den, men ikke svare på den. Bruk faktisk sted-ID før du legger inn ankomstkrav. Avtalt tid og sen ankomst må være eksplisitt for akkurat denne handlingen. En fasehandling uten sted blokkeres ikke av kartet.
- **Konsekvens:** Original handling eier forhold, ferdighet, penger og sceneutfall; åpning, gjentatte trykk og refresh må ikke utløse dem. Det skal alltid være forskjell på «dro dit», «svarte» og «fullførte». Skille på spilltid og eventuell klokkedato, og på fiktive personer og virkelige History Go-personer.
- **Retur:** En avstikker kan ta med minimum for å finne tilbake: visning, katalogsted og eventuelt referanse til ventende handling. Aldri private romdata, ferdige svar eller meritter. Avstikkere har rolig fallback til Min dag hvis målet ikke lenger finnes. Bruk kampanjebilde/markør som dekor, ikke som eneste vei videre.

## Byggerekkefølge og godkjenning

1. **Få en rundtur til å fungere i eksisterende app (K3).** [#7702](https://github.com/Paradispartiet/History-Go/pull/7702) er utkastet: delt toast, gratis History Go-avstikker med retur til stedet, bekreftet 15-minutters reise med ankomst i Min dag. Neste bro i samme utkast: Min dag åpner det virkelige stedet fra dagsplanen når katalogen har en eksakt match. Stedskortet har «Til Min dag» også uten reise. Lokal returbillett holdes utenfor kontoens spillbackup. Stedet og klokka er fortsatt ikke koblet til utfallet av en avtale.
2. **Velg ett eksisterende ærend med sikkert sted og tidspunkt.** Begynn med ett ærend i dagens oppgaveflyt, ikke en hel ny fortelling. Hvis ingen egnet hendelse har eksplisitt tidspunkt, bruk en liten, avgrenset tidsplan i den eksisterende piloten før utrulling. Vis avreise og ankomst, og la samme hendelse håndtere i tide, for sent og ikke møtt. Samkjør faselogg og klokke der tidsvinduet krever det. Verken et karttrykk eller en History Go-retur teller som oppmøte. Behold det frie alternativet.
3. **Lukk en hel ordinær dag fra start til neste morgen.** Spill fersk rute uten administrativ testopplåsing og en rute uten jobb. Jobb/jobbvakt når relevant, mat/pause, én avtale, én frivillig avstikker og dagslutt. Test både History Go- og Psykologi-retur, men sluttfør også dagen uten dem. Fra avstikkeren skal spilleren kunne forklare hva som venter. Den faktiske dagsavslutningen, ikke prototypens, må føre til observérbart etterspill neste morgen.
4. **Først deretter bredde og polering.** Bruk de eksisterende 14-/21-dagerskontrollene til å utvide til ukeoppgjør, jobbskifte, fravær og relasjonelle følger. Feil ved innlogging/lokal lagring løses i samme brukerreise. Juster kartkvalitet og lesbarhet etter mobilobservasjoner; flere bygninger eller fortellingskort er ikke i seg selv bedre flyt.

**Fripassasje for pilot:** På mobil kan en ny spiller peke ut klokke, sted og neste steg på både Min dag og kartet uten instruksjon. Gjennomfør to ulike valgruter i faktisk app: én som rekker avtalen og én som kommer for sent eller velger den bort. På tvers av ruter: prøv refresh midt i reisen, tilbakeknapp fra History Go, romlukk, fasegrense, dagslutt og fortsettelse neste morgen. Kontroller samme spilldag/scene/klokke før og etter lesing, ryddig fallback ved ukjent sted, ingen duplisering og ingen fysisk History Go-progresjon. Gjør én samlet nettleserrunde per relevant head, med ny/eksisterende spiller, Chromium og WebKit eller fysisk mobil; merk simulert konto som simulert. Gjenbruk målrettede tester og vent på eksisterende CI framfor å starte identiske jobber. Uten gjennomspilling kan vi si at en overgang er implementert, ikke at livsverdenen er god nok.

## Hva som er observert

Den tidligere lokale gjennomgangen fant at kartknapper byttet visning uten å ta spilleren videre, og at en lagret scene kunne overleve History Go uten at spilleren ble tatt tilbake til den. Den private klikkprototypen demonstrerte en mulig rytme med avstikker, forsinkelse og valg om pause; den er ikke Civication-appen. Den gamle integrerte planen dokumenterer en organisk 21-dagers nettlesertest med simulert kontotransport; den beviser ikke denne nye kart- og romruta. Oppdatert vurdering på #7702: verifiser hvert overgangsledd for seg i test. Hele dagen, ordentlig tidsstyrt avtale og faktisk mobil-/kontogjennomgang står åpne.

### Avtalepilot: lunsj ved Deichman Bjørvika

Den eksisterende private lunsjhendelsen for spillere med sosial profil har nå et konkret sted og en siste møtetid i #7702. Min dag viser sted og frist. Kartet viser beregnet ankomst og sier fra før en reise som blir for sen. Den opprinnelige innboksen lar spilleren møte kjenningen hvis figuren faktisk er framme og klokka ikke har passert 12.30. Ved forsinkelse kan spilleren sende beskjed. Det ordinære alternativet om å ta pausen alene er alltid tilgjengelig. Ankomst og navigasjon er ikke svar; møtet og meldingen er to ulike, uttrykkelige utfall. Endringen bruker sjekk ved svar, ikke et nytt register for avtaler.

Avgrensning: den ordinære private fasemalen velges ut fra eksisterende profilsignaler når den brukes av dagskøen, og vil ikke dukke opp hos alle. Piloten legger ikke en ny hendelse i arbeidsledigløpet og påtvinger ingen en lunsj. DOM-prøven bruker den publiserte kildetypen med testprofil, appens markup, stedskort, spillklokke og faktiske svarmotor. Den beviser ikke en komplett, innlogget spilldag eller bred mobilakseptanse.

### Psykologrommet som frivillig avstikker

Min dag åpner det eksisterende Psykologrommet oppå den samme spillvisningen. «Til Min dag» er tilgjengelig også etter at du har bladd videre i rommet. Lukking og Escape går tilbake til knappen som åpnet rommet. Åpning, lesing og retur forskyver ikke klokka, endrer ikke reisested og svarer ikke på en ventende avtale. Bare knappen som skal få fokus igjen følger inn i rommet. Rommets egne private notater blir ikke del av Civications avtalestatus, reiselogg eller retur. Ingen nye ferdigheter, poeng eller tidsvirkninger gis av å åpne rommet. Ved en lastefeil kan spilleren fortsette dagen eller prøve igjen.

Lokal DOM-kontroll åpner rommet ved Deichman kl. 12.30, blar i faginnholdet og returnerer til den samme, fortsatt ubesvarte avtalen. Faktisk appoppsett for Min dag og rommets egne data er brukt med fiktivt notat og testprofil. Dette er fortsatt ikke en innlogget gjennomspilling til neste morgen.

### Gjennomspilling: klokke og rytme

Før rettelsen: Ekspeditørens innboks viste kl. 11.15. «Åpne» på neste melding i samme formiddagsfase satte klokka tilbake til 09.00. Enkelte vanlige svar ble automatisk priset til 45 spillminutter uten oppgitt varighet. Begge deler gjorde en tidsfrist på kartet upålitelig. Faseinnlasting flytter nå aldri en allerede startet dags klokke bakover; en ny melding i samme fase lar klokka være i fred. Bare aktiviteter med oppgitt eller registrert varighet bruker minutter via svarmotoren. Lunsjmøtet ved Deichman viser sine 20 spillminutter før spilleren velger. Svarmotoren ruller ikke over i en ny dag bare fordi en handling når midnatt.

To større rytmebrudd står fortsatt åpne, selv om dagen kan avsluttes:

1. Life Story og innboksen kan fortelle om forskjellige tider samtidig. I prøvespillet kunne Ekspeditørens formiddags- og kveldsscener spilles mens kalenderen viste 06.00 og «Gå til jobb» fortsatt ventet. Løs dette med én prioritert handling per del av dagen og ved å samordne rekkefølgen på eksisterende scener, ikke med en ny klokke eller flere tekster. En ren tidsport for alle scener nå kan låse spillere dersom rekkefølgen er feil.
2. Dagslutt viste fem runder med samme overskrift «Dag 1 er over». Samle de genererte delene i én oppsummering og én bekreftelse. Ikke fjern unike valg eller la en bekreftelse gjenutløse dags-/ukeoppgjør. Hold «Start ny dag» adskilt fra lesingen.

Prøven kjører lokalt i Chromium med mobilvisning og en isolert Ekspeditør-profil med sosial kapital. Konkrete klikk, ordinær kø og spillklokke: ingen simulert fysisk innsjekking eller skriving til en ekte spillkonto. Dette er ikke en verifikasjon av alle yrker eller en fysisk iPhone.

### Dagslutt: én oppsummering

De fem standardplassene for dagslutt kalte samme oppsummeringsgenerator. Dagskøen viser nå bare én generert oppsummering. De samme siste valgene, statusen og følgene for neste morgen kommer fortsatt fra den opprinnelige generatoren. En faktisk fortellingsscene eller oppgave på kvelden blir ikke filtrert ut.

For lagrede dager beholdes en oppsummering som allerede er åpnet eller lest. Like, ennå ikke leverte plassholdere blir ikke vist på rad etterpå. Ingen tidligere svar eller historikk opprettes, slettes eller besvares av denne forenklingen. «Lest oppsummeringen» flytter ikke datoen. «Start ny dag» håndterer overgangen og det eksisterende oppgjøret.

### Pilot: ett prisavvik, to innganger

Første arbeidsdag som Ekspeditør prøver det samme prisavviket i Min dag og innboksen. Du velger på den flaten du allerede er på. Arbeidsdagens opprinnelige sak registrerer utfallet én gang. Min dag henter kvitteringen fra den saken og viser den i dagens arkiv i stedet for å gi en ny versjon av det samme valget. «Åpne oppfølgingen» leder til den samme innbokshendelsen når det er prisavvikets tur.

De fem handlingene er fortsatt forskjellige. Å stå på kasseprisen er ikke å korrigere og melde avviket. Den kombinerte handlingen krever dokumentert praktisk mestring som før. Korrigert handel, sendt melding, bekreftet mottak og verifisert retting er fire forskjellige tilstander. Et svar på en annen jobboppgave kan ikke få prisavviket til å gå videre.

Piloten er avgrenset til nye dagskøer med den eksakte saken og riktig rolle. Tidligere spilte utfall blir ikke tolket på nytt; frittstående fortelling beholder sin opprinnelige løype. Dette er ikke en generell sammenslåing av alle jobbfortellinger.

### Pilot: hjemme, på jobb, lunsj og vaktslutt

På Ekspeditørens første dag spilles morgenvalgene før avreise. Innboksen viser «Til Min dag» når morgenen ikke er ferdig. Deretter bruker «Gå til jobb» i Min dag det samme hendelsessvaret som innboksen: kalenderen går til formiddag, og først da møter spilleren Lene og kan ta over kassa. Valget om stikkprøve fortsetter å gi dokumentert praktisk mestring. Det samme prisavviket venter til kassevalget er tatt. Ingen separat jobbstart eller ekstra belønning skrives av Min dag.

Lunsjpause, ettermiddagsscener og vaktslutt venter på riktig del av dagen. Ubesvarte eldre scener som er blitt forsinket kan fortsatt gjennomføres. Kjente klokkeslett kommer fra spillets klokke, ikke fra dialogtekst; frittstående Life Story beholder scenene og valgene uten å kreve en Civication-arbeidskø. Første arbeidsdag er piloten. Nye køer for denne første vakta trekker ikke butikkstenging inn som ekstra formiddagsoppgave: vaktslutten spilles i Min dag med alle tre eksisterende valg. Stengeøvelsene blir i katalogen for senere vakter; lagrede køer endres ikke. Piloten setter ikke kjøretid for jobbpendling og slår ikke sammen andre jobb- eller lunsjhendelser.

### Lunsj: én pause, avtalene forblir egne hendelser

I en ny dagskø for Ekspeditørens første vakt kan den generiske hvilemeldingen beskrive samme lunsjpause som Min dag. Akkurat den meldingen blir nå en inngang til lunsjvalget i Min dag. Spilleren velger ro og mat, en rask matbit eller å hoppe over. Life Story registrerer valget og konsekvensene. Dagskøen og innboksen avmerker samme valg etter at det er lagret, også etter en avbrutt gjeninnlasting. Innboksen betaler ikke, endrer ikke energien og stiller ikke spørsmålet en gang til.

Dette gjelder den identifiserte hvilemeldingen, ikke alle lunsjmailer. Møtet ved Deichman Bjørvika, matvalg og meldinger fra andre personer beholder sine egne svar og vilkår. Lagrede køer uten denne koblingen omskrives ikke. Kveldsmeldingen fra vennen viser heller ikke et fast klokkeslett som kan motsi spillklokka.

### Lager og retur: ikke legg generalprøven foran saken

Prøvespillet av den første Ekspeditør-vakta trakk «Varen finnes, men ingen finner den» og «Retur uten kvittering» inn i jobbinboksen før de fyldigere sakene i Min dag. Det ga to tomme hyller og to returer uten at spillet forklarte hva som var nytt. Samme tilfeldig sammensatte kø kunne også gi fredagens ukeoppsummering og antyde gjentatte lagervarsler allerede på første vakt.

Bare nye, koblede køer for denne første vakta velger nå bort disse navngitte ekstrameldingene og de tilsvarende dublettvariantene. Lageravvik og reklamasjon spilles i Min dag etter lunsj, med alle de opprinnelige valgene: den som teller eller tar etterkontrollen blir navngitt, og ordrebekreftelse, undersøkelse og utlevering betyr tre forskjellige ting. Innkjøpsfrist, feilplassering og å hjelpe en kollega kan fortsatt være selvstendige saker. De to variantene av kunden som kommer tilbake etter et godt råd, og meldinger merket private som ellers kunne plassere deg ved middagsbordet midt på jobb, kommer heller ikke som ekstrasaker på første vakt. De beholdes i katalogen. Planlagte hendelser, senere vakter, frittstående fortelling og lagrede køer endres ikke av filteret.

### Første dag uten jobb

Uten aktivt arbeidsforhold starter den lokale prøveruta i Min dag kl. 08. Svar om det korte oppdraget i innboksen hopper ikke lenger rett til lunsj. Søknad og dokumentasjon blir spillbare om formiddagen, lunsjpausen til lunsj, ettermiddagen til egne planer og kvelden til venner, middag og hvile. Scenevalgene fører ikke klokka videre på egen hånd. Spilleren bruker «Fortsett til …» når fasen er tom, og innboksen peker til Min dag i stedet for å kalle en pågående scene en tom fase. Ventende meldinger får fortsatt svar fra sin egen innboks.

På nye dager i denne avgrensede piloten trekker ikke den eldre livsinnboksen inn fire oppgaver Min dag allerede eier: meldekort, arbeidsdokumentasjon, CV-svar og å gi dagen retning. Det korte oppdraget er en egen mulighet. Endringen opphever ikke frister eller registrerer noe som sendt i spillerens sted. Allerede mottatte gamle meldinger omskrives ikke.

En lokal mobilprøve tok en tur til kartet og en frivillig tur inn i Psykologrommet fra ettermiddagen, og fant tilbake til samme valg, klokke og arkiv både ved retur og etter gjeninnlasting. «Avslutt dagen» når dagslutt kl. 23 uten å åpne neste morgen; «Start neste dag» er et eget valg. Prøven bygger ikke på innlogging i en virkelig konto. Faseporten gjelder de tre første dagene når spilleren starter uten jobb, ikke alle roller eller alle dager.


### Dag to og tre uten jobb

Registrert og utsatt meldekort får hver sin morgen på dag 2. En ny utsettelse kan gi en utløpt frist på dag 3, også når arbeidsdokumentasjonen ble sendt i tide. Dokumentene har sitt eget ettermiddagsløp: NAV bekrefter mottak etter opplasting; tidligere arbeidsgiver svarer bare hvis du ba om bekreftelsen. En mottakskvittering er ikke en avgjørelse om støtte. Veiledersamtale, lunsj og kveld følger spillklokka.

Når Min dag allerede har registrert ett av de fire valgene fra første dag, lages ikke en ny kopi av akkurat det valget i den eldre innboksen. Gamle lagringer uten et registrert Min dag-valg beholder sin reservemelding, og meldinger som allerede ligger i innboksen endres ikke. Det korte oppdragstilbudet er uavhengig.

### Andre butikkvakt: overleveringen får følger på jobb

En ryddig overlevering til Amir gir en konkret tilbakemelding fra Lene på neste vakt. Gikk du uten å avtale hvem som tok restoppgavene, forteller hun hva Amir faktisk måtte rydde og avklare, og du får velge hvordan du svarer. En eldre lagring uten noe dokumentert valg får ikke automatisk skylden. Ingen av valgene handler om å låse butikken, og det er ikke feil å gå til avtalt tid.

Morgenen hjemme spilles før den ordinære «Gå til jobb»-handlingen. Butikksamtalene og åpen oppfølging av prisavvik hører til formiddagen på jobb, deretter kommer lunsj, ettermiddag og kveld. Innboksen sender spilleren til Min dag når en ferdig planlagt scene står for tur; utestående oppgaver og meldinger beholdes i innboksen. Ved å gå via innboksen kunne du tidligere komme til dagslutt før den første vakta var overlevert. Den kanoniske kalenderen venter nå på aktive kveldsscener også på første vakt. Å avslutte dagen og å starte neste dag er to forskjellige valg. Kalenderporten gjelder bare de to første spilte Ekspeditør-vaktene; senere vakter, andre roller og manuell frittstående rollevisning bruker ikke denne porten.

### Hjem etter butikkvakta

«Du begynner å lese ansikter hjemme» er et planlagt steg i Ekspeditør-fortellingen, men ikke en arbeidsoppgave. Det legges i kveldsfasen som privat melding, med de opprinnelige svarene og privat oppfølging fra samme tråd. Kvelden kan også ha en egen avtale med en person; hvis det bare er en generell kveldsplassholder, erstatter hjemmesamtalen den. Arbeidsdagen kan fullføres uten å svare hjemme. Først et godtatt svar flytter fortellingsplanen ett steg, ikke visning, gjeninnlasting eller et gjentatt svar.

Overgangen flytter bare den identifiserte, uleverte raden i en eldre kø før dagslutt. Allerede leverte meldinger og svar blir stående. Andre planlagte steg og deres rekkefølge endres ikke.

På den andre vakta trekkes ikke en generisk stengetidsøvelse, en ekstra variant av retursaken eller en ferdig ukeoppsummering inn som tilfeldig jobbpost før lunsj. Det planlagte arbeidet, lageroppgaver og den egentlige returoppfølgingen beholdes. Filteret gjelder valg av ekstrameldinger i nye køer, ikke historikken og ikke senere vakter.

### Tredje butikkvakt: ut av huset før kundemøtet

Før endringen kunne både kundens prismatch og ettermiddagsturen spilles mens fellesklokka fortsatt viste morgen på dag tre. Den samme faseporten som på de to første vaktene krever nå avreise før butikkvalgene og lunsj før ettermiddagen. Eventuell utsatt kontroll av kaffepakken flyttes til butikken, men avviket opprettes ikke på nytt hvis det er ferdigbehandlet. En disknøkkel og returfullmakt gis bare når spilleren takker ja; den fullmakten kan ikke brukes til prismatch. Ber du Lene avgjøre, får du hennes svar. Registrerer du avslaget uten kontroll eller fullmakt, får du et åpent prisavvik å håndtere i stedet.

Den andre vakta trekker ikke flere versjoner av én kunde som er fornøyd med et tidligere råd. Både malen om tre varer på lager og konfliktvarianten av samme tomme hylle blir liggende i katalogen. Har spilleren allerede et arkivert valg fra den første vaktas tomme hylle, dukker ikke en ny øvelse om akkurat det opp neste vakt. Mangler den kvitteringen i en eldre lagring, er den mer konkrete saken med Lene og Amir fortsatt tilgjengelig. Bare nye, synkroniserte dagskøer for andre vakt bruker filteret, og bare for ekstrameldinger. Andre lageroppgaver, planlagte saker og lagrede køer beholdes.

Lokal før-/etterkontroll i mobil Chromium viser forskjellen i spillklokka. Kjør også de målrettede JavaScript-kontrollene for spillerreisen, prisavvik og private fasemeldinger. Omfang: 5/5 korrekthet (arkivbevis og faseeier), 4/5 dekning (butikkpilot, ikke hele spillet), 4/5 redaksjonelt (konkrete, ulike hendelser uten omskrevne fortellinger), 5/5 teknisk (fasesperre og valgte følger kontrollert lokalt), 5/5 ansvarlighet (ingen endringer i ekte konto eller lagrede svar), 4/5 vedlikehold (eksakte ID-er, regresjonskontroller). Det er en avgrenset vurdering av endringen, ikke en godkjenning av innlogget produksjonsflyt.

### Avstikkere i Min dag og ved overgang til History Go

På en fersk profil i mobilvisning lå Psykologrommet under fortellingspanelet, over to skjermhøyder fra toppen. Begge avstikkerne har nå tekstknapper ved Min dag. Kartknappen bruker samme kart som i bunnmenyen. Stedskortet skiller mellom «Dra dit», som bruker spilltid, og «Besøk i History Go», som åpner en egen flate uten å flytte spilleren. «Til Min dag» går tilbake med fokus på dagoverskriften. Lukking av Psykologrommet gir fokus tilbake til knappen som åpnet det.

Det eksisterende retursignalet til History Go bærer ett nytt stykke kontekst: klokkeslettet ved avreise. Det vises i returstripen, og det vanlige toast-systemet bekrefter det én gang ved ankomst på nøyaktig stedsside etter at appen er klar. En fersk stedsavstikker får komme først uten at velkomsten merkes som sett. Vanlig velkomst og et aktivt oppdrag beholder ellers sine egne løp. En annen stedsside, en brukt eller utløpt returbillett og en billett uten gyldig klokkeslett kan ikke utløse den nye meldingen. Ingen private meldinger, refusjoner eller reisebelønninger følger med, og ingen fysisk innsjekking skrives.

Lokal sekvens for kontroll: fersk profil i `Civication.html?civicationLite=1`, Min dag → Utforsk kartet → Avisen Tiden i Rådhusgata → Dra dit (08:00 til 08:15) → Besøk i History Go → vent på klokkemeldingen → Tilbake til Civication → Til Min dag → Psykologrommet → lagre én fiktiv refleksjon → Til Min dag. Observer sted, klokke, aktivt valg, arkiv og fokus ved retur. Navigasjon og lokal lagring er testet i Chromium ved 390 × 844; det er ikke en innlogget eller fysisk mobiløkt. Kvalitetsvurdering for denne endringen: korrekthet 5, dekning 4 (én stedsside og lokalt skall), redaksjonelt 4 (betalende reise kontra gratis avstikker), teknisk integritet 5 (rett destinasjon og engangsmelding), ansvarlighet 5 (private data og History Go-besøk er uendret), vedlikehold 4 (eksisterende klokke, kartknapp og returbillett).

### Lunsjavtalen fortsetter på stedet

Stedskortet viser siste mulige avreise for den valgte avtalen når dens fase er aktiv. Tiden beregnes fra den faktiske reiselengden og begge grensene: når avtalen utløper, og når neste fase starter. For Deichman Bjørvika med 15 spillminutter reise betyr det avreise senest 12:15. For en senere fase vises fristen, men ikke en beregnet avreisetid fra feil fase.

Etter ankomst kan spilleren åpne den samme avtalen direkte fra stedskortet, også etter retur fra History Go. Denne knappen finnes bare når akkurat den avtalen er neste sak og er klar til å besvares. Åpning svarer ikke. Viser reisen at du ikke rekker fristen, kan du åpne svarene og velge en pause alene uten å dra. Ved for sen ankomst peker knappen til muligheten for å gi beskjed, ikke til en lunsj spilleren ikke rakk. En annen eller ferdigbehandlet avtale kan ikke åpnes av en gammel returbillett.

Lokal mobilprøve satte den opprinnelige invitasjonen og lunsjfasen som testoppsett. Avreise 12:15 ga ankomst 12:30. Retur fra History Go beholdt tid, sted og ubesvart invitasjon; først det valgte møtet brukte 20 minutter og ga den opprinnelige bekreftelsen. Ved 12:16 kunne spilleren velge pause alene uten å reise. Avreise 12:16 ga 12:31; å gi beskjed kostet ingen ekstra tid. Ikke test av innlogget produksjon. Avgrenset seksdelt vurdering: korrekthet 5, dekning 4 (to grenser, én avtale), redaksjonelt 4 (skiller ankomst, åpning og svar), teknisk integritet 5 (samme kalender, kø og forløp), ansvarlighet 5 (ingen automatisk handling eller virkelig innsjekking), vedlikehold 4 (ingen ny lagret møteprogresjon).
