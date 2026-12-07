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
