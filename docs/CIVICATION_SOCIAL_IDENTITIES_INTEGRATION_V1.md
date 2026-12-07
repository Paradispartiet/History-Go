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
  klesstiler, transport, hendelser og stedsfaser. Ingen av disse filene
  lastes av dagens FriendsEngine som fasit for venneinvitasjoner. Den
  bruker fremdeles `map/friends.json` og `map/friendPhaseSnapshots.json`.
  Jonas Berg og Jonas Eide skal ikke slås sammen ut fra fornavnet.
- [Invite-API-et](../backend/app/api/routes/social_meet_spotmeeting.py) har
  oppretting, innboks, synkronisering og tilstandsoverganger.
  Min dag gjenbruker [den eksisterende klienten](HG_SOCIAL_MEET_FASTAPI_CLIENT.md).
  Åpning, avslag og aksept her er History Go-møtestatus, ikke bekreftet
  vennskap, en fysisk innsjekk eller en booking i Civications spillkalender.
  Det legges ikke inn nye kontaktforespørsler automatisk, og solo fungerer
  fortsatt uten en møteserver.

## Neste to integrasjoner

1. **Rutiner:** Koble én navngitt rutine fra den eksisterende katalogen til én
   eksplisitt aktørbinding. Bruk spilldato, minutt og faktisk sted i
   FriendsEngine; behold fase-snapshot som fallback og historisk øyeblikksbilde.
   Slå opp invitasjonsmulighet gjennom eksisterende FriendMessages. Ingen
   navnematching, ny kalender eller automatisk avtale. For en History
   Go-aktør merkes arbeidet og hverdagen som spillfiksjon, ikke biografi.
2. **Spillavtaler mellom kontoer:** Bruk den eksisterende autentiserte
   møteflyten. En avtale som skal vises på spillklokka må være eksplisitt
   merket som *i spillet*, med sted, spilldag og tidspunkt som begge har
   akseptert. Speil serverens ID og status ved visning; ikke kopier en
   vanlig History Go-avtale som om den var en spillavtale. Test to ekte
   pålogginger, avslag, blokkering, kansellering og gjenåpning før publisering.

Ingen nye parallelle personregistre, meldingslag eller tidsmotorer. Det er
ikke innført dialog, rutiner, arbeid eller relasjoner for de historiske
figurene i denne puljen. Mot den simulerte serveren er det testet at
Min dag viser riktig History Go-innboks, kan godta, og beholder spillklokke
og situasjon på retur; det er ikke en verifisert test med to reelle kontoer.
