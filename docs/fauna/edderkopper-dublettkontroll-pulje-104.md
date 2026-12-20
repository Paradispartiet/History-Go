# Edderkopper – identitetskontroll til og med pulje 104

Kontrolldato: 2026-12-20. Arbeidsgren: `fauna-edderkopper-pulje-1`. Denne rapporten er en avstemmingskø, ikke en endring av arts- eller quizregisteret.

## Resultat

- 104 artsfiler, 314 oppføringer, 309 unike normaliserte vitenskapelige navn.
- 104 quizfiler, 314 quizoppføringer, 310 unike quiz-ID-er.
- 5 eldre dobbeltregistreringer med samme vitenskapelige navn og WSC LSID.
- 4 eldre gjenbruk av quiz-ID-er.
- 3 nye artsoppføringer og 3 nye quiz-ID-er i pulje 104, ingen nye kollisjoner.

## Dobbeltregistrerte arter

| Vitenskapelig navn | Puljer | Arts-ID-er |
|---|---|---|
| Bathyphantes gracilis | 71, 84 | `emne_fauna_bathyphantes_gracilis` |
| Bathyphantes nigrinus | 71, 84 | `emne_fauna_elveflommattevever`, `emne_fauna_bathyphantes_nigrinus` |
| Bathyphantes parvulus | 71, 85 | `emne_fauna_brunflommattevever` |
| Bathyphantes approximatus | 72, 84 | `emne_fauna_bathyphantes_approximatus` |
| Bathyphantes setiger | 72, 85 | `emne_fauna_bathyphantes_setiger` |

Den identiske LSID-en i hvert par bekrefter at dette er samme takson, ikke bare lik skrivemåte. Fire par har samme arts-ID. B. nigrinus har to ulike arts-ID-er og må få en eksplisitt alias-/migreringsbeslutning etter kontroll mot hovedregisteret.

## Quiz-ID-kollisjoner

- `quiz_fauna_bathyphantes_gracilis` — pulje 71 og 84: «Hvilket miljø er dokumentert for Bathyphantes gracilis?» / «Hvilket mønster har de fleste individer av Bathyphantes gracilis på bakkroppen?»
- `quiz_fauna_brunflommattevever` — pulje 71 og 85: «Hvor kan brunflommatteveveren finnes?» / «Hvor finner man gjerne brunflommatteveveren?»
- `quiz_fauna_bathyphantes_approximatus` — pulje 72 og 84: «Hvilke forhold foretrekker Bathyphantes approximatus?» / «Hvilket miljø er typisk for Bathyphantes approximatus?»
- `quiz_fauna_bathyphantes_setiger` — pulje 72 og 85: «Hvilket miljø er typisk for Bathyphantes setiger?» / «Hvilket habitat er typisk for Bathyphantes setiger?»

For B. nigrinus finnes to forskjellige quiz-ID-er for samme takson. Begge spørsmål kan vurderes faglig, men skal knyttes til én kanonisk artsidentitet.

## Integreringsport

1. Avstem alle fem artspar samt navn og WSC LSID mot hovedregisteret.
2. Velg kanonisk arts-ID med eksisterende referanser bevart; ikke bruk nyeste pulje automatisk.
3. Slå sammen kildegrunnlag og kompatible fagopplysninger; etterprøv eventuelle avvik før sammenslåing.
4. Gi ulike, faglig verdifulle spørsmål egne stabile quiz-ID-er; slå sammen semantisk like spørsmål. Sikre artskoblingene.
5. Bevar opprinnelige produksjonspuljer og historiske commitspor frem til avstemmingen har bestått.
6. Verifiser at ingen kart-, kort- eller quizreferanser brytes før merge.

Denne kontrollen omfatter normaliserte vitenskapelige navn, quiz-ID-er og de undersøkte navnekombinasjonene i ny produksjon. Den er ikke en komplett taksonomisk synonymrevisjon, ikke en garanti om antall biologisk unike arter, og omfatter ikke hovedregisteret.
