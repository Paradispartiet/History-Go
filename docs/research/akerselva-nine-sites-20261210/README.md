# Akerselva – samlet researchpakke for ni manglende Places

Refs #7844, #7820. Dette er en **ikke-spillbar researchpakke**, ikke canonical stedsdata, ikke aktivering eller godkjenning. Eksisterende 82 bildeversjoner og 17 godkjente kartmotiver endres ikke.

## Faktisk geometri
Kildejobb [48498350930](https://github.com/Paradispartiet/History-Go/actions/runs/48498350930), artifact 16384276658. Rå ZIP er arkivert uendret. Avledet geometri er lest fra ZIP, eksakte way-ID-er og type kontrollert mot navngitte steder, og alle syv ringene er lukket, ikke-degenererte, gyldige polygoner (Shapely). Centroid er beregnet geometrisk, ikke et offisielt adressepunkt. Geometri er OSM-kildebevis, ikke oppmålt eller ferdig canonical koordinatrolle. © OpenStreetMap contributors, ODbL; Kartverket/Geonorge.

| Sted | OSM way | Ringpunkter | Status |
|---|---:|---:|---|
| Sagene kirke | 113519280 | 29 | Kildepolygon |
| Bjølsen skole | 609820918 | 7 | Skoleområde |
| Grünerbrua | 381749950 | 12 | Broflate |
| Bentsebrua | 381743815 | 13 | Broflate |
| Sagene brannstasjon | 93760504 | 17 | Bygningsflate |
| Sagene folkebad | 113509471 | 9 | Bygningsflate |
| Vøyenbrua | 381743821 | 17 | Broflate |
| Vøiens Bomuldsspinderi | – | – | Ni adressepunkter, avgrensning gjenstår |
| Brenna | – | – | Sagveien 8, bygningsgeometri gjenstår |

Den generelle coordinate evidence audit feilet med 3 problemer (375 filer). Detaljrapporten ble ikke arkivert, så problemene er ikke påvist som irrelevante. Ingen canonical koordinatport er overstyrt. Råbevisene ble sikret fra Actions-artifactet uavhengig av denne feilen.

## Faglig grunnlag
90 unike quizutkast, 10 per foreslått sted, er kopiert fra produksjonsoppgavene; dette er **ikke** godkjent quiz, og alle kildereferanser og alternativer må ferdigstilles etter gjeldende kontrakt. Kildetekst, kildesprik og redaksjonelle avgrensninger beholdes nedenfor. De ti kartillustrasjonene finnes allerede i main og skal gjenbrukes. Ikke opprett stedsposter eller koble mot tilfeldige nabosteder før full READ-FIRST og relevante porter.

## Redaksjonell pakke V2 – åtte steder / 80 spørsmål
Kontrollert 2026-12-10 mot de lenkede kildene. Dette er kildebundne redaksjonelle utkast, ikke canonical quiz-ID-er eller ferdig spillbar data. Sagene kirkes ti tidligere utkast finnes i #7820. Kildeparitet, distraktorer, faglig kandidataudit, definisjonskilder, geometri og fullproduksjon må fullføres etter kontrakt. Ikke bruk disse som godkjente quizsett før portene består.

### Bjølsen skole — `bjoelsen_skole`
Skolens bygninger viser hvordan en voksende bydel måtte utvide undervisningskapasiteten. Den eldste bevarte skolebygningen har nyrenessansepreg; den senere vestbygningen kombinerer nybarokk og jugend. Høye elevtall gjorde skiftundervisning nødvendig. Under okkupasjonen måtte elever finne andre undervisningslokaler.

Fagverk-spor: skolekapasitet, arkitektur, okkupasjon og lokalt musikkliv. Språkleksikon-kandidater: nyrenessanse, mansardtak, skiftundervisning.

K1: https://bjolsen.osloskolen.no/om-skolen/om-oss/skolens-historie/
K2: https://oslobyleksikon.no/side/Bj%C3%B8lsen_skole

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| bjoelsen_skole-draft-01 | Hvem tegnet skolebygningen som åpnet i 1886? | Ove Ekman | K2 |
| bjoelsen_skole-draft-02 | Hvilken stil har den eldste bevarte skolebygningen? | Nyrenessanse | K2 |
| bjoelsen_skole-draft-03 | Hvorfor var skolegården opprinnelig delt? | For å holde jenter og gutter adskilt | K2 |
| bjoelsen_skole-draft-04 | Hvilke to stilretninger preger den senere vestbygningen? | Nybarokk og jugend | K2 |
| bjoelsen_skole-draft-05 | Hva gjorde skolen da elevtallet passerte 2000? | Delte undervisningen i to skift | K1 |
| bjoelsen_skole-draft-06 | Hvilken fritidsaktivitet fikk en egen organisasjon i 1909? | Skolekorps | K1 |
| bjoelsen_skole-draft-07 | Hvorfor måtte undervisningen flyttes under krigen? | Skolen var okkupert av tyske styrker | K1 |
| bjoelsen_skole-draft-08 | Hvilken organisasjon tok imot flyktninger og frigitte fanger i skolebygningen etter krigen? | Røde Kors | K2 |
| bjoelsen_skole-draft-09 | Hvilken skole brukte noen elever midlertidig under renoveringen 2015–2017? | Engebråten skole | K1 |
| bjoelsen_skole-draft-10 | Hvilken del av skoleanlegget fikk omfattende oppgradering 2008–2010? | Eksteriøret | K1 |

### Grünerbrua — `grunerbrua`
Grünerbrua er et gammelt krysningssted ved Nedre Foss. Den tidligere private mølleforbindelsen ble kommunal og inngikk i byens gatenett. Dagens bro erstattet trebroen i 1953. Historien må knyttes til brostedet, ikke til en påstand om at dagens konstruksjon er fra middelalderen.

Fagverk-spor: krysningssted, eierskap, gatenett, kontinuitet og brudd. Språkleksikon-kandidater: brosted, mølle, gatenett.

K1: https://oslobyleksikon.no/side/Gr%C3%BCnerbrua
K2: https://lokalhistoriewiki.no/Gr%C3%BCnerbrua

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| grunerbrua-draft-01 | Hvilken foss ligger Grünerbrua ved? | Nedre Foss | K1 |
| grunerbrua-draft-02 | Hvilken gate møter broen på vestsiden? | Møllerveien | K2 |
| grunerbrua-draft-03 | Hvilken gate møter broen på østsiden? | Nordre gate | K2 |
| grunerbrua-draft-04 | Hva het forbindelsen før den fikk navnet Grünerbrua, da den var knyttet til mølledrift? | Møllebroen | K1 |
| grunerbrua-draft-05 | Hvilken mølle førte den private broen til? | Kongens Mølle | K1 |
| grunerbrua-draft-06 | Hva var den gamle broen bygget av? | Tre | K1 |
| grunerbrua-draft-07 | Hvem lot broen brenne under felttoget i 1716? | Karl XII | K2 |
| grunerbrua-draft-08 | Hvem overtok broen fra privat eie i 1865? | Byen/kommunen | K2 |
| grunerbrua-draft-09 | Hvilken slekt har dagens bro navn etter? | Grüner | K2 |
| grunerbrua-draft-10 | Når erstattet dagens bro trebroen? | 1953 | K1 |

### Bentsebrua — `bentsebrua`
Jernbroen forbinder Sagene/Bjølsen og Torshov. Det store fagverksspennet over elva og det mindre vestlige spennet har ulike oppgaver. Granittfundamentene og sporvognshistorien viser møtet mellom industriens konstruksjoner og byens transportbehov.

Fagverk-spor: fagverk, spenn, fundamenter og kollektivtransport. Språkleksikon-kandidater: fagverk, spenn, landkar.

K1: https://oslobyleksikon.no/side/Bentsebrua
K2: https://lokalhistoriewiki.no/wiki/Bentsebrua

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| bentsebrua-draft-01 | Hvilket strøk møter Bentsebrua på østsiden? | Torshov | K2 |
| bentsebrua-draft-02 | Hvilket industrielt anlegg ga broen navn? | Bentse Brug | K1 |
| bentsebrua-draft-03 | Hva er broens hovedmateriale i bærekonstruksjonen? | Jern | K1 |
| bentsebrua-draft-04 | Hvor mange spenn har broen? | To | K1 |
| bentsebrua-draft-05 | Hvilken steinsort er de store fundamentene av? | Granitt | K2 |
| bentsebrua-draft-06 | Hva slags konstruksjon kjennetegner hovedspennet? | Fagverk | K2 |
| bentsebrua-draft-07 | Hva går under det mindre vestlige spennet? | Gang- og sykkelveien | K2 |
| bentsebrua-draft-08 | Hvilken trikkelinje gikk tidligere over broen? | Sagene Ring | K1 |
| bentsebrua-draft-09 | Hva het industriområdet sør for broen på vestbredden? | Bentsebakken | K1 |
| bentsebrua-draft-10 | Hvilket år åpnet Bentsebrua? | 1901 | K2 |

### Vøiens Bomuldsspinderi — `voiens_bomuldsspinderi`
Knud Graah og Niels O. Young utnyttet vannrettigheter ved Nedre Vøyen til spinning av bomull. Brannen i 1859 førte til en større fabrikkbygning. Bedriften utvidet til veving og kraftproduksjon, men spinneriet og veveriet ble etter hvert avviklet. Sagveien 21 er hovedanlegget, ikke Hjula Væverier.

Fagverk-spor: vannkraft, spinning kontra veving, industribygg og ombruk. Språkleksikon-kandidater: fallrettighet, spinneri, veveri.

K1: https://oslobyleksikon.no/side/V%C3%B8iens_Bomuldsspinderi
K2: https://www.oslomuseum.no/arkiv/tidligere-arrangementer/kuratoromvisning-sagene/

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| voiens_bomuldsspinderi-draft-01 | Hvilken fiber ble bearbeidet ved spinneriet? | Bomull | K1 |
| voiens_bomuldsspinderi-draft-02 | Hvem etablerte spinneriet sammen med Niels O. Young? | Knud Graah | K1 |
| voiens_bomuldsspinderi-draft-03 | Hvilken ressurs skaffet gründerne seg for å drive maskinene? | Fallrettigheter i Akerselva | K1 |
| voiens_bomuldsspinderi-draft-04 | Hvilken elvebredd lå den første spinneribygningen på? | Vestbredden | K1 |
| voiens_bomuldsspinderi-draft-05 | Hva førte til oppføringen av en ny fabrikk i 1860? | Brann | K1 |
| voiens_bomuldsspinderi-draft-06 | Hvem tegnet den nye fabrikkbygningen? | Oluf N. Roll | K1 |
| voiens_bomuldsspinderi-draft-07 | Hvilken annen tekstilproduksjon ble bedriften utvidet med? | Bomullsveving | K1 |
| voiens_bomuldsspinderi-draft-08 | Hvilket fall kjøpte bedriften rettigheter i mot slutten av 1800-tallet? | Våghalsen | K1 |
| voiens_bomuldsspinderi-draft-09 | Hvilket annet tekstilanlegg ligger på den andre siden av Fabrikkjentenes plass? | Hjula Væverier | K2 |
| voiens_bomuldsspinderi-draft-10 | Hva var spinneriets og Hjulas felles viktige energigrunnlag? | Kraft fra Akerselva | K2 |

### Sagene brannstasjon — `sagene_brannstasjon`
Brannstasjonen i Sandakerveien ble tatt i bruk i 1914 etter tidligere lokaler på Sagene. Den opprinnelige hestetrukne beredskapen ble senere modernisert. Brannformannens bolig i bygningen var også en del av Leif Justers barndomsmiljø. Dagens driftsstatus må kildekontrolleres separat.

Fagverk-spor: beredskap, teknologisk omstilling og tjenestebolig. Språkleksikon-kandidater: brannformann, tjenestebolig, stigebil.

K1: https://oslobyleksikon.no/side/Sagene_brannstasjon

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| sagene_brannstasjon-draft-01 | Hvem tegnet stasjonsbygningen? | Balthazar Lange | K1 |
| sagene_brannstasjon-draft-02 | I hvilken gate ligger den historiske stasjonsbygningen? | Sandakerveien | K1 |
| sagene_brannstasjon-draft-03 | Hva var adressen i Maridalsveien til den tidligere stasjonen? | Maridalsveien 86 | K1 |
| sagene_brannstasjon-draft-04 | I hvilken gate holdt brannstasjonen til fra 1872? | Sagveien | K1 |
| sagene_brannstasjon-draft-05 | Hva trakk brannvognene da bygningen var ny? | Hester | K1 |
| sagene_brannstasjon-draft-06 | Hvilken norsk skuespiller hadde barndomshjem her? | Leif Juster | K1 |
| sagene_brannstasjon-draft-07 | Hvilken stilling hadde Leif Justers far? | Brannformann | K1 |
| sagene_brannstasjon-draft-08 | Hvor i bygningen lå familiens tjenesteleilighet? | Andre etasje | K1 |
| sagene_brannstasjon-draft-09 | Hvilket år ble dagens historiske stasjonsbygning tatt i bruk? | 1914 | K1 |
| sagene_brannstasjon-draft-10 | Hva viser de tidligere adressene og bygningen i Sandakerveien? | At brannstasjonen har flyttet mellom flere lokaler | K1 |

### Sagene folkebad — `sagene_folkebad`
Folkebadet tilbød vaskemuligheter for beboere uten vann hjemme. Utvidelsen i 1920-årene knyttet badet til svømmeopplæring ved Sagene skole. Restaureringen har forsøkt å gjenskape farger og interiør fra 1926, ikke å late som hele anlegget er uendret fra åpningen.

Fagverk-spor: hygiene, folkehelse, svømmeopplæring og restaurering. Språkleksikon-kandidater: folkebad, karbad, tilbakeføring.

K1: https://oslobyleksikon.no/side/Sagene_bad
K2: https://fortidsminneforeningen.no/aktuelt/sagene-folkebad/

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| sagene_folkebad-draft-01 | Hvilket hverdagsproblem skulle folkebadet avhjelpe? | Manglende vaskemuligheter hjemme | K1 |
| sagene_folkebad-draft-02 | Hvem tegnet det opprinnelige badet? | Hagbart Schytte-Berg | K1 |
| sagene_folkebad-draft-03 | Hvilke badetilbud fantes før svømmehallen kom? | Dusj-, kar- og fotbad | K1 |
| sagene_folkebad-draft-04 | Hvem stilte tomten til rådighet? | Kommunen | K1 |
| sagene_folkebad-draft-05 | Hvilken skole ble knyttet til svømmehallen? | Sagene skole | K1 |
| sagene_folkebad-draft-06 | Hva kunne skolebarna lære i det utvidede anlegget? | Å svømme | K2 |
| sagene_folkebad-draft-07 | Hvilket århundres tiår fikk badet sitt fargerike svømmehallinteriør? | 1920-årene | K2 |
| sagene_folkebad-draft-08 | Hvilken tid er restaureringen av interiøret rettet mot? | 1926 | K2 |
| sagene_folkebad-draft-09 | Hva brukte restauratørene som spor etter tidligere overflater? | Gamle fliser og fargerester | K2 |
| sagene_folkebad-draft-10 | Hva omfatter fredningen utover eksteriøret? | Blant annet hovedkonstruksjoner og utvalgte interiører | K2 |

### Vøyenbrua — `voyenbrua`
Vøyenbrua fører Ring 2 over elva. Nær broen lå et tidlig offentlig vanninntak. Uthulte trestokker førte vann inn i byen; økende industri og forurensning gjorde det viktig å flytte drikkevannsinntaket oppstrøms. Bro og tidligere vanninntak er forskjellige fysiske objekter.

Fagverk-spor: ringvei, vannforsyning, rørteknikk og forurensning. Språkleksikon-kandidater: vanninntak, stikkledning, ringvei.

K1: https://oslobyleksikon.no/side/V%C3%B8yenbrua
K2: https://lokalhistoriewiki.no/wiki/V%C3%B8yenbrua

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| voyenbrua-draft-01 | Hvilken ringvei går over Vøyenbrua? | Ring 2 | K1 |
| voyenbrua-draft-02 | Hvilken gate møter broen på vestsiden? | Griffenfeldts gate | K1 |
| voyenbrua-draft-03 | Hvilken gate møter broen på østsiden? | Marcus Thranes gate | K1 |
| voyenbrua-draft-04 | Hva har broen fått navn etter? | Vøyen | K1 |
| voyenbrua-draft-05 | Hva minner det blå skiltet nord for broen om? | Byens første vanninntak | K1 |
| voyenbrua-draft-06 | Hvilket festningsanlegg fikk vann gjennom en tidlig ledning herfra? | Akershus festning | K1 |
| voyenbrua-draft-07 | Hva ble de tidlige vannrørene laget av? | Uthulte trestokker | K2 |
| voyenbrua-draft-08 | Hva fra sagbrukene forurenset vannet? | Sagmugg | K2 |
| voyenbrua-draft-09 | Hvor ble vanninntaket lagt i 1867? | Maridalsvannet | K2 |
| voyenbrua-draft-10 | Hvorfor var det gunstig å ta ut vann oppstrøms for fabrikkene? | For å unngå forurensning fra industrien | K2 |

### Brenna — `brenna_sagveien_8`
Brenna ble oppført som arbeiderbolig for spinneriets ansatte. Små leiligheter nær arbeidsplassen ga korte arbeidsreiser, men tilflytting og mangel på boliger førte til trengsel. Museumsleiligheten formidler boforhold rundt 1920. Resten av huset er private hjem.

Fagverk-spor: arbeiderbolig, industrialisering, husholdning og museumsformidling. Språkleksikon-kandidater: svalgang, leiegård, arbeiderbolig.

K1: https://www.oslomuseum.no/besok-oss/museumsleiligheten-brenna/
K2: https://www.oslomuseum.no/hva-skjer/sagenevandring/

| Utkast-ID | Spørsmål | Fasit | Kilde |
|---|---|---|---|
| brenna_sagveien_8-draft-01 | Hvilken fabrikk fikk Brenna oppført som bolig for sine ansatte? | Vøien Bomuldsspinderi | K1 |
| brenna_sagveien_8-draft-02 | Hvem var fabrikkeieren som satte opp Brenna? | Knud Graah | K2 |
| brenna_sagveien_8-draft-03 | I hvilken gate ligger Brenna? | Sagveien | K1 |
| brenna_sagveien_8-draft-04 | Hvor mange rom hadde de små arbeiderleilighetene? | Ett rom | K1 |
| brenna_sagveien_8-draft-05 | Hvorfor ble det trangt om boliger i byen under industrialiseringen? | Boligbyggingen holdt ikke tritt med tilflyttingen | K1 |
| brenna_sagveien_8-draft-06 | Hvor mange leiligheter var de 63 registrerte beboerne fordelt på i 1865? | 12 | K1 |
| brenna_sagveien_8-draft-07 | Hvilken periode viser museumsleilighetens rekonstruerte interiør? | Rundt 1920 | K1 |
| brenna_sagveien_8-draft-08 | Hva slags utvendig gang kjennetegner gårdsromsfasaden? | Svalgang | K1 |
| brenna_sagveien_8-draft-09 | Hvor mange leiligheter i huset er bevart til museumsformidling? | Én | K1 |
| brenna_sagveien_8-draft-10 | Hvilken institusjon formidler arbeiderleiligheten gjennom Sagenevandring? | Oslo Museum | K2 |

### Kildesprik og avgrensning
- Bjølsen skole: skolens historie sier 1911, byleksikonet 1913 for den senere skolebygningen. Ikke lag årstallsspørsmål om dette før avklart. Kilder til oppdaterte elevtall er datert; ikke bruk dem som nåtidsfakta.
- Sagene folkebad: bygging 1899, åpning 1900; bassengutvidelse 1925/1926. Skill mellom hendelsene, unngå fasit som blander dem.
- Vøyenbrua: vedtaksåret for navnet spriker mellom 1950 og 1951; ikke bruk som quizfasit. Broen er ikke vanninntaket.
- Sagene brannstasjon: historisk status, ikke påstå at eldre bemanning eller utstyr fortsatt gjelder. Flere spørsmål trenger ny uavhengig kilde og større pedagogisk variasjon.
- Språkleksikon-kandidater er ikke ferdige definisjoner. Kildetekster og fasiter er selvstendig formulert; vurder alternative korrekte svar før materialisering.


## Redaksjonell researchpakke 2026-12-10

**Foreløpig Badge-ruting (ikke godkjent fullprofil):** Hovedbadge religion; kandidater fra gjeldende religion.json: trossteder_og_hellige_rom, kristendom, religios_kunst_og_arkitektur, religionshistorie, religion_og_samfunn. Routerens kandidatsamlinger er people, objects, brands og productions. Endelig profil/samlingsplan avventer komplett READ-FIRST og kandidataudit; ingen tomme samlinger.

### Kilde- og tekstutkast
Sagene fikk eget sogn i 1880, i en bydel som hadde vokst fram omkring industrien langs Akerselva. Den nye kirken ble reist ved Gråbeinsletta. Christian Fürst tegnet den med hovedtårnet over krysset i stedet for ved inngangen. På vestfasaden er det store rosevinduet omgitt av mindre tårn. [Jens Christian Eldal, SNL](https://snl.no/Sagene_kirke), avsnittene Bakgrunn, Arkitekturen og Kirkebygget, lest 2026-12-10.

Kirken ble ferdig i 1891. Inne finnes Christen Bruns gjengivelse av Rubens' korsnedtakelse i Antwerpen og Hollenbach-orgelet, som har fulgt kirken siden åpningen. Etter at hussopp førte til stenging i 2005, åpnet kirken igjen i 2010. [Sagene og Iladalen menighet](https://www.kirken.no/nb-NO/fellesrad/kirkeneioslo/menigheter/sageneogiladalen/omoss/om-sagene-kirke/), lest 2026-12-10.

### Påstandsbank / quizgrunnlag (ikke materialisert)
| ID | Spørsmål | Svar | Kilde |
|---|---|---|---|
| SK01 | Hvem tegnet Sagene kirke? | Christian Fürst | SNL; menigheten |
| SK02 | Hvilken stil kjennetegner kirken? | Nygotikk | SNL; menigheten |
| SK03 | Hvor på bygningen står hovedtårnet? | Over krysset mellom kirkeskip og tverrskip | SNL, Kirkebygget |
| SK04 | Hvilket vindu dominerer hovedfasaden? | Rosevinduet | SNL, Kirkebygget |
| SK05 | Hvilken tidligere kirke sognet området til? | Gamle Aker kirke | SNL, Bakgrunn |
| SK06 | Hvem malte kirkens alterbilde? | Christen Brun | Menigheten |
| SK07 | Hvilken hendelse fremstiller alterbildet? | Jesu nedtakelse fra korset | Menigheten |
| SK08 | Hvilken by ligger katedralen med forbildet til alterbildet i? | Antwerpen | Menigheten |
| SK09 | Hvilket historisk orgel forbindes med kirken? | Hollenbach-orgelet | Menigheten |
| SK10 | Hva var årsaken til den fem år lange stengningen? | Hussopp | Menigheten |

**Fagverk-spor til videre utvikling:** hellig rom (korsplan og romlig organisering), religiøs kunst (alterbildets motiv og kopihistorie), religion og samfunn (industribydelens menighetsdannelse), materiell kulturarv (orgel og restaurering). Observerbare spor: tårnets plassering, rosevindu og teglfasade. Utvendig observasjon alene beviser ikke ritualbruk eller dagens menighetsaktivitet.

**Kandidater til samlinger:** Christian Fürst og Christen Brun (People; ID-/portrettsøk gjenstår); altertavle og Hollenbach-orgel (Objects; eiergrense og bildebelegg gjenstår). Ikke opprett Brands eller Productions som fyll. Språkleksikon-kandidater: nygotikk, rosevindu, tverrskip og ryggpositiv (definisjonskilder og canonical ID-kontroll gjenstår). Ingen nye illustrasjoner. Alle spørsmål er redaksjonelle utkast, ikke ferdig quizsett eller publisert QuizCard. Ingen endring i runtime.

