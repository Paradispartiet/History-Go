# Civication Audio 2.0 · Renholder, resten av dag 1

Dette manuset dekker de 20 scenene og 47 valgkonsekvensene som kommer i tillegg til [de to pilotscenene](./CIVICATION_AUDIO_RENHOLDER_PILOT.md). Teksten bygger på [Renholders scene- og valgdata](../data/Civication/lifestory/roles/renholder/scenes.json). Spillet velger scene og utfall ut fra spillerens valg. Spill bare inn replikkene under den scenen og konsekvensen klippet skal brukes til.

Spilleren leser scenetittel og svaralternativer i riktig rekkefølge. Bruk scene-ID og valg-ID når klippene navngis. Tabellene følger rekkefølgen i scenedataene. Spilleren leser bokstaven som vises for det aktuelle alternativet. Scenene under er gruppert etter fase, og alternative scener innen samme fase følger spillets betingelser.

## Formiddag

### «Kan du ta tredje etasje også?»

Scene-ID `tidsvindu_01_telefon` · telefon

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Kari ringer:

**Kari:** En kollega er borte. Kan du ta toalettene og korridoren i tredje etasje også?

**Forteller:** Du har kontorer og trapp igjen på din egen liste. Tiden på vakta er ikke utvidet. Før du begynner, må dere avklare hva som prioriteres, hva som utsettes og om Amina kan ta en del. Den avtalte pausen står fortsatt i planen.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `ta_stille` | Si ja før du har avklart hva som skal utsettes | Du sier ja til forespørselen. Ingen ny romfordeling er bekreftet, og du har ikke utført ekstrarenhold. Kari må fortsatt ta stilling til hva du faktisk skal gjøre. |
| `ja_men_si_fra` | Si at tiden ikke dekker begge listene, og be Kari prioritere | Du beskriver kontorene og trappa som gjenstår på egen liste. Du ber Kari velge hva som skal tas først og hva som kan vente. Det er en kapasitetsavklaring, ikke en ferdig oppgave. |
| `sett_grense` | Si at du ikke kan ta begge listene innen vakta, og be om en avklart plan | Du forklarer grensen for det du rekker og ber Kari avklare bemanningen og oppgavene. Du har ikke lovet ekstra arbeid eller gitt fra deg pausen. |
| `foreslaa_bytte` | Foreslå at du tar toalettene og Amina korridoren, hvis begge og Kari bekrefter | Du foreslår en fordeling. Verken Aminas ja eller Karis godkjenning er avklart ennå. Du fører ikke forslaget som utført arbeid. |

### Kari avklarer romfordelingen

Scene-ID `tid_02_kari_prioriterer` · samtale

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Kari tar fram lista: kontorer og trapp i egen rute, toaletter og korridor i tredje. Hun kan prioritere toalettene og utsette resten, avklare en deling med Amina eller la deg beholde egen rute mens hun tar ekstrabehovet videre. Ingen av planene betyr at et rom er rengjort. Pausen står i planen.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `prioriter_toaletter` | Gjenta at du tar toalettene, og få Kari til å bekrefte hva som utsettes | Kari bekrefter at du tar toalettene i tredje innenfor den eksisterende vakta. Kontorene, trappa og korridoren i tredje settes som utsatt. Hun har ansvar for videre planlegging. Du har fått en avgrenset oppgave, ikke gjort den. |
| `bekreft_deling` | Få Amina og Kari til å bekrefte at du tar toalettene og Amina korridoren | Amina bekrefter at hun tar korridoren i tredje. Kari godkjenner fordelingen: du tar toalettene, Amina korridoren, og kontorer og trapp på din opprinnelige liste utsettes. Den avtalte pausen beholdes. Begge arbeidsoppgavene er fortsatt ugjort. |
| `behold_egen_rute` | Be Kari beholde egen rute og ta ekstrabehovet videre | Kari bekrefter at du fortsetter med kontorer og trapp på egen liste. Hun tar behovet i tredje videre til bemanningsavklaring. Ingen annen renholder er registrert som ferdig med ekstrarommene. |
| `avvent_plan` | La forespørselen stå åpen til Kari kan avklare fordelingen | Du har ikke fått en bekreftet ny plan. Ingen ekstrarom eller delt oppgave er ført som ferdig. Du lar behovet for avklaring stå åpent. |

### Den avtalte oppgaven er toalettene

Scene-ID `tid_03_toaletter` · intern vurdering

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Du har fått bekreftet toalettene i tredje som din oppgave. Følg den lokale romlista og den metoden du er lært opp i. Kontorer og trapp er utsatt. Korridoren er en egen oppgave i fordelingen; den skal ikke føres som ditt arbeid.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `utfor_og_kontroller` | Utfør den avtalte toalettoppgaven, kontroller resultatet og registrer den | Du utfører toalettoppgavene på lista og kontrollerer resultatet mot den avtalte beskrivelsen. Du registrerer toalettene i tredje som ditt utførte arbeid. Du har ikke rengjort korridoren, kontorene eller trappa gjennom denne handlingen. |
| `meld_ikke_utfort` | Registrer at oppgaven ikke er utført, og gi status videre | Du fører toalettene som ikke utført og melder behovet for ny avklaring. Ingen toalettoppgave eller annen sone er gjort ferdig ved denne meldingen. |

### Kontorene og trappa på egen liste

Scene-ID `tid_03_egen_rute` · intern vurdering

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Kari har bekreftet egen rute. Du har kontorer og trapp igjen i denne økta. Toaletter og korridor i tredje er ikke lagt til som ditt arbeid. Bruk den avtalte romlista til å føre hva du faktisk gjør.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `utfor_og_kontroller` | Utfør kontor- og trappeoppgavene, kontroller dem og før eget arbeid | Du gjør oppgavene på kontor- og trappelista, kontrollerer resultatet og fører bare de rommene som utført i denne økta. Toaletter og korridor i tredje blir ikke grønne fordi du ble ferdig med din egen rute. |
| `meld_ikke_utfort` | La rommene stå uferdige og gi en konkret reststatus | Du fører kontorer og trapp som uferdige og gir Kari oversikten. Det er en melding om restarbeid, ikke utført renhold. |

### Hva er gjort i korridoren?

Scene-ID `tid_04_amina_resultat` · samtale

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Amina tok på seg korridoren i tredje. Før den føres som ferdig, trenger du hennes konkrete resultat. En bekreftet fordeling er ikke bevis på utførelse.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `registrer_amina` | Be Amina beskrive hva hun utførte og kontrollerte, og før hennes resultat | Amina bekrefter at hun har utført korridoroppgavene på sin liste og kontrollert resultatet mot den avtalte beskrivelsen. Du fører korridoren som utført av Amina, ikke av deg. Kontorer og trapp på din opprinnelige liste står fortsatt utsatt. |
| `avvent_resultat` | La korridoren vente på et konkret svar | Du har ikke fått bekreftet utførelse og kontroll fra Amina. Korridoren står derfor som avtalt arbeid med ubekreftet resultat, ikke som ferdig renhold. |

### Har Kari fått den faktiske romstatusen?

Scene-ID `tid_05_kari_mottar` · samtale

*Regi.* Hold et jevnt tempo. La det komme tydelig fram hva som er avtalt, og hva som fortsatt må avklares.

**Forteller:** Romlista må skille ditt utførte arbeid, Aminas eventuelt bekreftede resultat, utsatte oppgaver og svar som mangler. Før bare det som er dokumentert i denne økta. Kari må bekrefte at hun har mottatt oversikten; en sendt beskjed alene er ikke mottak.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `overlever_status` | Send den dokumenterte romstatusen og få Kari til å bekrefte mottak | Du sender den førte romstatusen med utfører, utsatte oppgaver og eventuelle ubekreftede svar. Kari bekrefter at hun har mottatt den og tar restarbeidet med i videre planlegging. Hun har ikke dermed fått uferdige rom rengjort eller gjort et ubekreftet Amina-resultat sikkert. |
| `avvent_mottak` | Send statusen, men la mottaket stå ubekreftet | Du sender den dokumenterte romstatusen, men får ingen uttrykkelig mottaksbekreftelse. Rom som venter på arbeid eller svar står fortsatt åpne. |

## Ettermiddag

### Vått gulv i fellesarealet — og du er på vei videre

Scene-ID `soel_01_krise` · krise

*Regi.* Legg en kort pause mellom sikring, rengjøring og kontroll. Les rolig også når det haster.

**Forteller:** En kaffetralle har veltet i fellesarealet. Du ser kaffe på gulvet i ganglinja og finner ikke et varselskilt ved sølstedet. Folk er på vei forbi. Du må håndtere tilkomsten før arbeidet fortsetter. Årsaken til at tralla veltet, er ikke undersøkt.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `meld_avvik` | Avgrens sølstedet og meld plasseringen, sølet og manglende skilt | Du avgrenser sølstedet med tilgjengelig sperreutstyr og leder folk utenom. Du sender avviket i den lokale kanalen: kaffe i ganglinja og manglende skilt ved stedet. Ingen har bekreftet mottak, rengjøring eller feilårsak ennå. |
| `toerk_og_gaa` | Tørk det synlige sølet og gjør deg klar til å gå videre | Du tørker opp noe av kaffen, men har ikke rengjort hele sølstedet eller kontrollert resultatet. Gulvet er ikke bekreftet klart for ferdsel. Før du går, må området sikres og restarbeidet avklares. |
| `be_om_hjelp` | Be Sindre lede folk utenom mens du henter sperre- og renholdsutstyr | Sindre sier ja og stiller seg slik at han kan lede folk utenom sølstedet. Du henter utstyret. Hans hjelp er bekreftet, men gulvet er verken rengjort eller kontrollert gjennom dette. |

### Belastningen må avklares før neste oppgave

Scene-ID `rygg_01_vurdering` · intern vurdering

*Regi.* Les med ro. Skill mellom ubehag, plan og det arbeidet spilleren faktisk har utført.

**Forteller:** Du kjenner ubehag i ryggen og har avfallshåndtering igjen på lista. Du har en avtalt pause igjen. Herfra vet du ikke årsaken til ubehaget eller hva som vil gå over. Oppgavene, utstyret og ruten må avklares med Kari; et kort råd fra Ole erstatter ikke tilrettelegging og nødvendig opplæring.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `ta_pausen` | Ta den avtalte pausen og be Kari avklare resten av arbeidet | Du tar den avtalte pausen og sender Kari beskjed om belastningen og avfallsoppgaven som gjenstår. Pausen er tatt. Ingen sone er dermed ferdig, og det er ikke fastslått at ubehaget har gitt seg. |
| `press_gjennom` | Forsøk å fortsette uten ny avklaring | Du gjør deg klar til å fortsette på den gamle planen, men har ikke avklart utstyr, rute eller oppgaver med Kari. Forsøket føres som et valg, ikke som ferdig transport eller et bestemt helseutfall. |
| `spor_ole` | Spør Ole hvordan belastningen kan tas opp med Kari | Du ber Ole om hjelp til å ta opp belastningen. Ole sier at Kari må avklare arbeidsmåte, utstyr, oppgaver og behov for opplæring. Samtalen gir ikke en bestemt løfteteknikk eller dokumentasjon på at du har lært den. |

### Hva gjenstår på sølstedet?

Scene-ID `soel_02_arbeid` · intern vurdering

*Regi.* Legg en kort pause mellom sikring, rengjøring og kontroll. Les rolig også når det haster.

**Forteller:** Sølstedet må være avgrenset mens arbeidet pågår. Hvis Sindre hjelper, må han få beskjed før han går tilbake til sitt arbeid. Bruk sperreutstyret og renholdsmetoden du er opplært i for denne flata. Delvis tørking er ikke hele oppgaven.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `rengjor` | Sikre området, rengjør hele sølstedet og registrer arbeidet | Du setter sperreutstyret på plass og leder ferdselen utenom. Sindre kan gå tilbake dersom han har hjulpet. Du rengjør sølstedet med innlært metode og registrerer arbeidet. Sperringen blir stående til resultatet er kontrollert. |
| `avvent_hjelp` | Sikre området og meld at rengjøringen trenger hjelp | Du setter sperreutstyret på plass og gir beskjed til Kari om at rengjøringen ikke er utført. Sindre kan gå tilbake dersom han har hjulpet. Sperringen blir stående, og du registrerer behovet for hjelp. Meldingen beviser ikke at noen har overtatt eller gjort arbeidet. |

### Kan sperringen tas bort?

Scene-ID `soel_03_kontroll` · intern vurdering

*Regi.* Legg en kort pause mellom sikring, rengjøring og kontroll. Les rolig også når det haster.

**Forteller:** Du har registrert rengjøring, men ikke kontrollresultatet. Undersøk hele sølstedet etter lokal rutine før ferdselen slippes tilbake. Et raskt blikk fra døra er ikke denne kontrollen.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `kontroller_og_aapne` | Kontroller sølstedet og åpne når det er klart etter lokal rutine | Du kontrollerer hele det rengjorte sølstedet etter den lokale rutinen. Det er ikke synlig kafferest eller gjenværende fukt fra sølet. Du registrerer kontrollresultatet og tar bort sperringen. Dette gjelder dette sølstedet nå, ikke en garanti mot all framtidig fallfare. |
| `fortsatt_vaatt` | Registrer gjenværende fukt og behold sperringen | Kontrollen viser gjenværende fukt ved kanten av sølstedet. Du lar sperringen stå og registrerer behovet for videre arbeid og ny kontroll. Utført rengjøring er ikke det samme som et godkjent resultat. |

### Har Kari fått riktig status?

Scene-ID `soel_04_overlevering` · samtale

*Regi.* Legg en kort pause mellom sikring, rengjøring og kontroll. Les rolig også når det haster.

**Forteller:** Gi Kari den registrerte statusen: sikring, delvis eller full rengjøring, kontrollresultat og eventuell fortsatt sperring. Ta med tralla og manglende skilt som separate oppfølgingspunkter. Før bare handlingene som faktisk er dokumentert.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `kari_mottar` | Send oversikten og få Kari til å bekrefte mottak | Du sender den dokumenterte oversikten. Kari bekrefter at hun har lest den og vil avklare videre oppfølging. Mottaket utfører ikke rengjøring, åpner ikke et ukontrollert gulv og reparerer ikke tralla. |
| `avvent_mottak` | Send oversikten og la mottaket stå ubekreftet | Du sender den dokumenterte statusen, men har ikke fått et svar fra Kari. Mottaket står ubekreftet. Registrert arbeid, kontrollresultat og sperring endres ikke av at meldingen er sendt. |

### Kari må avklare avfallsoppgaven

Scene-ID `rygg_02_plan` · samtale

*Regi.* Les med ro. Skill mellom ubehag, plan og det arbeidet spilleren faktisk har utført.

**Forteller:** Beskriv hva som gjenstår og hva du trenger før du fortsetter. En egnet renholdsvogn og en tilgjengelig rute kan være del av en lokal plan. Renholdsvogna er et annet hjelpemiddel enn kaffetralla fra sølhendelsen; ingen avklaring her reparerer den.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `bekreft_plan` | Avklar avfallsoppgaven, kjent utstyr og rute med Kari | Kari bekrefter en avgrenset oppgave: transporter de avtalte sekkene til avfallsrommet med renholdsvogna du er opplært i å bruke, hvis kontrollen før bruk viser at utstyr og rute er egnet. Annet restarbeid må planlegges separat. Planen er bekreftet, men sekkene er ikke flyttet. |
| `avvent_plan` | La oppgaven vente til Kari har avklart utstyr og opplegg | Du lar avfallsoppgaven stå uferdig og melder behovet for avklaring. Du har ingen bekreftet ny arbeidsplan og registrerer ingen utført transport. Dette er ikke avslag på nødvendig opplæring eller bevis på at andre har overtatt. |

### Utstyr og rute må fungere i praksis

Scene-ID `rygg_03_transport` · intern vurdering

*Regi.* Les med ro. Skill mellom ubehag, plan og det arbeidet spilleren faktisk har utført.

**Forteller:** Du har en plan for de avtalte sekkene. Kontroller renholdsvogna, den avtalte ruten og oppgaven etter lokal instruks før du bruker utstyret. Denne scenen gjelder bare den avgrensede avfallstransporten, ikke alle rom eller årsaken til ryggubehaget.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `utfor_transport` | Kontroller forutsetningene og utfør den avtalte transporten | Kontrollen viser at renholdsvogna og den avtalte ruten kan brukes til oppgaven etter lokal instruks. Du gjennomfører transporten til avfallsrommet, kontrollerer at de avtalte sekkene er levert og registrerer akkurat dette arbeidet. Andre sekker, rom og kaffetralla er ikke gjort ferdige gjennom handlingen. |
| `stopp_og_meld` | Stopp ved manglende forutsetninger og meld restoppgaven | Ved kontrollen ser du at ruten ikke er tilgjengelig som avtalt. Du lar sekkene stå etter lokal rutine og melder hindringen til Kari. Transporten er ikke gjennomført, og en ny avklaring må komme før denne planen brukes. |

### Har Kari fått arbeidsstatusen?

Scene-ID `rygg_04_mottak` · samtale

*Regi.* Les med ro. Skill mellom ubehag, plan og det arbeidet spilleren faktisk har utført.

**Forteller:** Skill bekreftet plan fra kontrollert utstyr og rute, faktisk avfallstransport og oppgaver som fortsatt venter. Ta bare med det som er registrert. Beskriv belastningen uten å føre opp en diagnose eller en lovnad om at den er borte.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `bekreft_mottak` | Send den dokumenterte statusen og få Kari til å bekrefte mottak | Du sender oversikten. Kari bekrefter at hun har lest arbeidsstatusen og følger opp restoppgaver og belastningen videre. Bekreftelsen flytter ingen sekker, lærer deg ingen teknikk og fastslår ikke et helseutfall. |
| `avvent_mottak` | Send statusen og la mottaket stå ubekreftet | Du sender den dokumenterte statusen uten å få svar ennå. Mottaket står ubekreftet. Plan, utført transport og eventuelle hindringer beholder hver sin registrerte status. |

## Kveld

### «Det rommet blir jo aldri vasket»

Scene-ID `usynlig_01_melding` · melding

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Kari videresender Sindres klage:

**Sindre:** Møterom 2 blir jo aldri vasket.

**Forteller:** Før du svarer, må du se på dagens registrerte handlinger: hvilke punkter du tok, hva Amina eventuelt gjorde og hva som fortsatt gjenstår. Lukten ved serveringsbenken er en egen observasjon med uavklart årsak.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `dokumenter` | Åpne dagens romliste og gjør klar en presis oversikt til Kari | Du åpner registreringene fra møtet med romlista. Oversikten må skille egen utførelse, Aminas eventuelle del og gjenstående punkter. Du har ennå ikke sendt denne oversikten eller fått bekreftet mottak. |
| `la_ligge` | La klagen vente uten å sende romstatus nå | Du lar meldingen vente og sender ingen ny romstatus. Det som faktisk er utført, forblir registrert; klagen er verken undersøkt eller avklart gjennom dette valget. |
| `si_fra_tydelig` | Svar at du vil gå gjennom romlista før du uttaler deg om arbeidet | Du skriver til Sindre at du vil sjekke dagens romliste. Dette er et svar på henvendelsen, ikke dokumentasjon på at alle punktene ble gjort. Du trenger fortsatt riktig oversikt og mottaker. |

### Hva viser lista for møterom 2?

Scene-ID `klage2_02_full` · samtale

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Du tok bord, avfall, håndtak og brytere på den avtalte lista. Lukten ved serveringsbenken ble meldt som fortsatt til stede; årsaken er uavklart. Velg om du sender akkurat denne statusen eller lar oversikten vente.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `send_status` | Send den konkrete statusen med utfører og restpunkter | Du sender Kari denne oversikten: Du tok bord, avfall, håndtak og brytere på den avtalte lista. Lukten ved serveringsbenken ble meldt som fortsatt til stede; årsaken er uavklart. Du ber henne bruke den når hun følger opp klagen. Oversikten er sendt; mottak er ikke bekreftet ennå. |
| `avvent_status` | La oversikten vente uten å føre den som sendt | Du sender ikke oversikten nå. De registrerte oppgavene beholder sin status, og oppfølgingen av klagen står åpen. |

### Hva viser lista for møterom 2?

Scene-ID `klage2_02_delvis` · samtale

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Du tok bordet og avfallet. Håndtak og brytere står som gjenstående. Lukten ved serveringsbenken ble meldt med uavklart årsak. Velg om du sender akkurat denne statusen eller lar oversikten vente.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `send_status` | Send den konkrete statusen med utfører og restpunkter | Du sender Kari denne oversikten: Du tok bordet og avfallet. Håndtak og brytere står som gjenstående. Lukten ved serveringsbenken ble meldt med uavklart årsak. Du ber henne bruke den når hun følger opp klagen. Oversikten er sendt; mottak er ikke bekreftet ennå. |
| `avvent_status` | La oversikten vente uten å føre den som sendt | Du sender ikke oversikten nå. De registrerte oppgavene beholder sin status, og oppfølgingen av klagen står åpen. |

### Hva viser lista for møterom 2?

Scene-ID `klage2_02_delt` · samtale

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Du tok bordet og avfallet. Amina tok håndtak og brytere. Utførelsen føres med hver sin utfører. Lukten ved serveringsbenken er fortsatt en observasjon med uavklart årsak. Velg om du sender akkurat denne statusen eller lar oversikten vente.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `send_status` | Send den konkrete statusen med utfører og restpunkter | Du sender Kari denne oversikten: Du tok bordet og avfallet. Amina tok håndtak og brytere. Utførelsen føres med hver sin utfører. Lukten ved serveringsbenken er fortsatt en observasjon med uavklart årsak. Du ber henne bruke den når hun følger opp klagen. Oversikten er sendt; mottak er ikke bekreftet ennå. |
| `avvent_status` | La oversikten vente uten å føre den som sendt | Du sender ikke oversikten nå. De registrerte oppgavene beholder sin status, og oppfølgingen av klagen står åpen. |

### Hva viser lista for møterom 2?

Scene-ID `klage2_02_ukjent` · samtale

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Romlista gir ikke en detaljert oversikt over hvem som tok bord, avfall, håndtak og brytere i møterom 2. Du må avklare punktene før du kan bruke dem i svaret til Sindre. Lukten har fortsatt uavklart årsak.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `send_status` | Send den konkrete statusen med utfører og restpunkter | Du sender Kari det du vet: Det mangler en detaljert oversikt over utførelse og ansvar for punktene i møterom 2. Disse punktene og årsaken til lukten står uavklart. Oversikten er sendt; du har ennå ikke fått bekreftet mottak. |
| `avvent_status` | La oversikten vente uten å føre den som sendt | Du sender ikke oversikten nå. De registrerte oppgavene beholder sin status, og oppfølgingen av klagen står åpen. |

### Har Kari mottatt oversikten?

Scene-ID `klage2_03_mottak` · samtale

*Regi.* Les statusen nøkternt. Legg vekt på hvem som gjorde hva, og på eventuelle oppgaver som fortsatt står åpne.

**Forteller:** Oversikten om møterom 2 er sendt. Be om konkret mottak; en sendt melding gjør ikke restpunktene ferdige eller klagen avgjort.

| Valg-ID | Svaralternativ | Konsekvens · forteller |
| --- | --- | --- |
| `bekreft_mottak` | Få Kari til å bekrefte at oversikten er mottatt | Kari bekrefter at hun har mottatt oversikten med utførere og restpunkter. Hun følger opp henvendelsen med denne statusen. Romarbeidet og den uavklarte lukten endres ikke av bekreftelsen. |
| `avvent_mottak` | La mottaket stå ubekreftet | Du har sendt oversikten, men ikke fått uttrykkelig mottak fra Kari. Det åpne mottaket føres separat fra selve romarbeidet. |

