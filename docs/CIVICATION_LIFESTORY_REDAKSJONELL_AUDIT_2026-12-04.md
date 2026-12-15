# Civication: redaksjonell gjennomgang av Life Story

**Grunnlag:** History-Go `main` ved `0f1e046ac8b591eb998d4bcad98ad50e3bf2017c`, før rettelsene i denne endringen. Torsdagspiloten i #7682 vurderes separat. Tallene her er innhold i Life Story-manifestet, ikke antall unike hendelser en spiller ser.

## Dom

Civication har en god spillidé: Spilleren gjør hverdagsarbeid, bruker tid og penger og må leve med det valgene gjør med andre mennesker. Ekspeditørens kampanjekaffe virker fordi det har noe å si hvilken vare og pris du sjekker, hvordan kunden blir møtt, og hva neste skift får vite. Arbeidsledig fungerer når spilleren velger mellom faktiske dokumenter, frister og jobbhandlinger. Renholderens møterom gir konkrete oppgaver og ansvar, selv om enkelte formuleringer underviser i stedet for å fortelle.

Civication er **ikke jevnt godt som fortellingsspill**. Flere av de beste scenene viser hvorfor konseptet fortjener å utvikles. De svakeste bruker fagspråk og poeng til å antyde at det har skjedd noe ingen får se. Det er en kvalitetsforskjell, ikke bevis på at hele spillet er svada.

## Hva ble kontrollert

- Hentet alle 15 rollepakkene og den delte pakken fra Life Story-manifestet: 468 rollescener og 233 delte scener. Én av rollepakkene er bevart innhold og ikke et aktivt jobbtilbud.
- Sammenlignet den synlige nøkkelteksten per valg i alle scener med flere valg. Tallene gjelder eksakt lik konsekvenstekst etter trimming, ikke semantisk likhet. En scene består ikke en redaksjonell vurdering bare fordi setningene er forskjellige.
- Nærleste alle de 20 opprinnelige scenene i Controller og Profesjonell utøver og fulgte låsing, flagg, dag, fase, avsender og arkiv. Leste i tillegg arbeidsforløp og delte scener i et utvalg større pakker.
- Spilte én gjennomgang per seks roller med ordinær Life Story-motor og første tilgjengelige valg. Dette er en konkret gjennomgang, ikke alle stier, et brukerstudium eller bekreftelse av innlogget produksjonsversjon.

## Funn

| Funn | Evidens | Prioritet |
| --- | --- | --- |
| To knapper, samme hendelse | Controller og Profesjonell utøver: 20 av 20 scener brukte samme valgpar innen sin rolle. I alle 20 var konsekvensteksten identisk mellom knappene. De øvrige 681 scenene hadde ingen eksakt lik konsekvenstekst på tvers av valgene i samme scene. | Kritisk; rettet for de to pakkene her. |
| Fortsettelsen motsier spilleren | Controller kunne vise usikkerheten i prognosen. Likevel påsto den opprinnelige scenen som begge valg åpnet, at spilleren hadde formulert et sikkert tall. Utøverens fysioterapeut sa at forrige valg betydde noe, men begge veier startet med samme tekst. | Kritisk; rettet i pakkeinnholdet. |
| For mange stopp tidlig | Med første tilgjengelige valg: Ekspeditør 28/17 scener de to første dagene, Renholder 26/20, Arbeidsledig 13/15, Arealplanlegger 15/12, Controller 11/13, Utøver 12/13. Dette inkluderer privatliv, og er ikke et mål på tidsbruk. Ekspeditør hadde henholdsvis 19 og 6 rollescener; Renholder 17 og 9. | Høy; følg opp med én hel spilløkt og prioritering, ikke mer innhold. |
| Planen er ikke en gjennomspilling | Utøverens rolleverdensplan har 56 sammendrag. De avsluttes med fire standardsetninger, én for hver fase, hver gjentatt 14 ganger. Dag 8 viser også til en konkret Life Story-scene fra dag 1. Planen er ikke en tidsfasit eller en erstatning for å spille. | Skille plan, spillbar scene og verifisert rekkefølge. Ikke skriv om planregisteret uten egen avgrensning. |
| Klokka må være sann | Arealplanleggerens skolekontakt lover i grunnlaget telling neste morgen, mens resultatet kan komme samme dag. Torsdagspiloten #7682 har en separat rettelse. | Samkjør tidsangivelser og planlagte hendelser uten å duplisere rettelsen. |

## Rettet her

Fem fortellinger per rolle er skrevet om. Hver har én åpning og to mulige fortsettelser. Det gir 20 omskrevne scener, 10 nye alternative scener, 20 synlige fortellingsveier og to forskjellige, konkrete avslutninger innen hver vei. Begge rollepakker bruker samme motor som før.

- **Controller:** Jonas' konvolutt, den ubrukte kinobilletten, hyttenøkkelen, månedsprognosen og mottakskvitteringen. I prognosen kan Elin holde igjen lørdagsvakta hvis hun får se at tallet kan endre seg. Hvis forbeholdet bare ligger i vedlegget, har hun allerede bestilt vakta når spilleren får korrigere.
- **Profesjonell utøver:** Kneet ved kjegla, ansvaret for sidelinja, teiprullen i garderoben, uttakslista og middagen hos Jonas. Fortellerteksten viser hva Elias og Maja faktisk får vite, hvem som må bytte plass, og hva Nora bestemmer selv. Den foreskriver ingen medisinsk behandling.

Opprinnelige scene- og valg-ID-er beholdes. Valg B i en ny åpning setter et flagg og låser opp en egen fortsettelse. Gamle, påbegynte lagringer beholder den opprinnelige oppfølgings-ID-en og arkivet sitt; ingen historikk skrives om. Sluttsystemet er uendret. Enkelte poengtrekk er fjernet: Man mister ikke integritet av å foreslå kaffe i stedet for middag, stå over en øvelse eller sende en tydelig merket, ufullstendig forklaring. Resten av poengbalansen er ikke vurdert ferdig.

## Kontroll og anbefaling

`node --test tests/civication-lifestory-engine.test.js tests/civication-lifestory-endings.test.js` kontrollerer blant annet alle kombinasjonene av åpningsvalg og sluttvalg i begge rollene, riktig dag, ingen dobbel scene, tekst som faktisk kommer i arkivet og gjeninnlasting i ny og eldre lagring. Motorprøven er ikke en nettleser- eller produksjonstest.

Neste designgrep bør være å la de beste scenene få plass: prøv 2–3 prioriterte situasjoner per fase i én av de tette åpningsdagene. La nødvendige konsekvenser og tidskritiske avtaler komme først. Flytt reelle sidehistorier til en tydelig, valgfri plass uten å kaste dem, og mål om spilleren fortsatt husker hvem de lovet hva. Ikke tell flere scener som i seg selv bedre spill.
