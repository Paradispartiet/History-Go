# Samlet CI-integreringskandidat – pulje 27 (K4)

Dato: 2026-12-04. Låst main: 0f1e046ac8b591eb998d4bcad98ad50e3bf2017c.

Denne grenen sammenstiller de tre kontrollsporene og den avgrensede Lisboa-reparasjonen, uten å endre eksisterende PR-heads eller main. Den er en teknisk kandidat, ikke mergegodkjenning.

| Kildespor | Låst commit | Differanse mot main |
|---|---|---:|
| inventory | `b76615d4ddd0e90f6d887f2a44bc17bd2d82138a` | 63 filer |
| retirement | `a2a943549007c8222e4583f566ff3b8caf3dd7c7` | 31 filer |
| kunstMedia | `e43f1def70ddf5fb7b917bc53c36c6961372138b` | 16 filer |
| lisbon | `90400d5241263cef3741c9c7d312c24ef1703413` | 5 filer |

Alle fire nettdifferanser har felles mergebase og ingen filoverlapp. Bevar blobidentitet for hver kildefil, slett bare eksplisitte fjerningskandidater. Alle eksisterende kildecommits beholdes som foreldre i sammensatt commit. Forventet 324 → 273 workflow-filer (53 fjernet, 2 nye, 29 modifisert); fem Lisboa-payloads har kun generatorens serialisering endret. Ingen andre fagdata eller testfiler fjernes. Inventaret v2 beskriver kildeprosjekteringen; sammenlign det med den faktiske sammensatte workflow-katalogen.

## Før én samlet sluttkontroll
- #7701 må få full generatorkontroll. Reparasjonen er med i kandidatgrenen for å unngå den kjente felles blokkeringen; den er ikke bekreftet i main.
- Bruk eksisterende kjøreevidens kun for identiske kontrollversjoner/input; tidligere grønne resultater er ikke final-head-status.
- Avklar effektive required contexts, eksterne workflow-avhengigheter og gamle greners skrivejobber. Gjennomfør negativ ruting, feilpropagering og full relevante browser- og fagkontroller.
- Hold denne grenen uten ny PR inntil eksisterende kølagte kontroller er avklart eller en konkret koordinert erstatningskjøring er besluttet. Opprett kun én samlet kontrollrunde når relevant; ikke marker alle del-PR-er ready samtidig.
- Verifiser fersk main, faktisk sammensatt tree, rollback, seksdimensjonal kvalitet og alle obligatoriske gates før merge. Ikke bypass.
- Etter gjennomført merge: bekreft composed-main, oppdater register fra faktisk main og lukk bare del-PR-er som virkelig er erstattet.

Ingen manuell CI-dispatch. Ingen påstand om målt runnerinnsparing eller fullført integrering.