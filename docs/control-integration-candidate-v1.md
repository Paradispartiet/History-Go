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
## Oppdatert integreringsgrunnlag – 2026-12-06

Den historiske puljen ovenfor beskriver den opprinnelige basen `0f1e046ac8b591eb998d4bcad98ad50e3bf2017c`. Ny låst observasjon av main: `7f96e0af7eb14ca75386cc9eba650dbd84f97456`. Den separate sammensetningen `c70d0d8f5d2b8a2a1c6e2202b011cf21d7b677dc` bevarer begge foreldre og alle nye Finn Fauna-filer. Seks Lisboa-payloads finnes allerede med identiske blobber i main; de er ikke lenger en del av integreringsdiffen. Det gjenstår 112 styringsrelaterte filendringer mot ny base.

V2-inventaret er oppdatert mot den nye basen: 324 → 273 workflow-filer, 53 fjernet, 2 lagt til, 29 modifisert. Den eneste workflow-blobben som avviker fra den tidligere beståtte kandidaten er `fauna-illustrations.yml`, bevart eksakt fra ny main. De opprinnelige kildesporene og deres lister er historiske; `source_refs.original_projection_main` identifiserer deres opprinnelige sammenligningsgrunnlag. `base` og `source_refs.main` identifiserer nå den nye integreringsbasen. Ingen nye workflows eller fagdata introduseres av registeroppdateringen.

Tidligere 25/25 CI og separat flerplasskontroll gjelder f982a64, ikke dette nye tree. Ingen mergegodkjenning; fresh-head-kontroller, effektiv branch-beskyttelse, øvrige avhengighetsporter og rollback mot ny base må dokumenteres. Ingen refendring eller ny kjøring i denne oppdateringen.

## Flerplasskontroll og målrettet reparasjon – 2026-12-06

Manuell bevisrunde [47625344864](https://github.com/Paradispartiet/History-Go/actions/runs/47625344864) på f982a64: 5/5 Place-forsøk, 3/5 Closeout PASS, 16/16 isolerte batchtester fordelt på to jobber. Arbeiderbladet og Klassekampen feilet ved DOM-frakobling under scroll; VG-huset bestod desktop/mobile-bevis, men global indeks ble omskrevet av check-places.sh. Bevisrunden er ikke godkjent. Reparasjon `a2fbd448f0ea842a9bce3c969fa6cbc60cdf4303` legger inn maksimalt tre avgrensede scrollforsøk (15 s felles frist, ingen klikkretry) og skrivefri generatorverifisering som avviser semantiske avvik inkludert ekstra/manglende rader og endret array-rekkefølge; ordinær build-funksjon beholdes. Lokale Node-fixturetester: 3/3 bestått, generator og importert kategorihelper samt scrollhelper er Git-blob-verifisert. TypeScript transpilerte uten syntaksdiagnostikk; full prosjekt-typecheck og ekte app-browser gjenstår. Ingen endring av fagdata, ingen skjuling av dirty-tree-feil. Kontrollinventaret er oppdatert med ny closeout-workflow-blob; 273 workflows beholdt. Ikke merge før reell nettleserretest og fresh-head validering.
