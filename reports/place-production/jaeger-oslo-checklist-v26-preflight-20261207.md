# Jaeger – nullmåling for fullproduksjon, 2026-12-07

Status: PÅGÅR, ikke klar for review/closeout. Checklist v2.6 og bindende v1-referanse gjelder. Denne rapporten er en første datakontroll, ikke en full source review eller en ferdig godkjent preflight.

## Identitet og Badge
- Canonical source: `data/places/subkultur/oslo/places_subkultur/jaeger_oslo.json`; ID jaeger_oslo; Grensen 9.
- Koordinat: eksisterende Geonorge address-first, verified, display_marker. Behold; ikke en ny ekstern koordinatverifisering.
- Hovedbadge: musikk, sekundærbadge subkultur. Registrerte underbadges rave_og_klubbkultur og underground_scener finnes ikke i den leste musikk-familiens sub-liste. Undersøk sekundærbadge-eierskap og canonical validator før endring. Kandidater i musikk: elektronisk, konsertsteder, lyd_og_produksjon; ikke godkjent ennå.
- Badge-router musikk: people, objects, brands, productions; music_works, artists, concert_history, instruments_and_equipment, recording_and_sound, venue_identity, scene_history.
- PRODUKSJONSPROFIL: standard (provisional; eksisterende fagverk har standard-nivå, bredde i klubbhistorie). Bekreft først etter kilde- og kandidatreview.
- Prior work: reports/place-production/jaeger-oslo-source-fagverk-20261102.md; ingen åpne PR-treff på Jaeger ved søk. Kontroller ytterligere kollisjoner før datamutering.

## Universal core og faktisk UI
- Source og place-open har year 2011. Brukerens skjermbilde viser 2010. Undersøk årgangsformat/epoke-resolver før å endre canonical year. Selskapsstart 2010 er ikke klubbåpning.
- desc og popupDesc gjentar åpning og adresse; artikkelen trenger redaksjonell review og kilde–påstand-paritet. Behold eksisterende dokumenterte historikk.
- Fagverk curated/standard finnes i source og runtime. Full lenke-, substans- og browser-QA ikke utført i denne nullmålingen.
- Runtime language er null og leksikon tomt. Obligatorisk språkleksikon BLOCKED. Undersøk stedsspesifikk bruk av DJ-residens og navneform; ingen dialekteier for enkeltsted.
- Kronologi/epoke: undersøk canonical evidensbane og faktisk epokeviser. 2011 åpning er et dokumentert kandidatanker i tidligere rapport; ikke materialisert/verifisert her.
- Bilder: to ulike Wikimedia-foto fra gårdsrommet, ikke klubbinteriør; hero 1400x900, frontImage 900x1350 ifølge metadata. Kontroller faktiske filer og proveniens; søk mer representative klubbmotiver med tillatt bruk. Legacy cardImage og cardImageMeta finnes i source og runtime, og må fjernes ved revisjon sammen med stale generated data. Tidligere målrettet test krever cardImage; revider test etter gjeldende kontrakt, ikke svekk QA.
- Brukerens iPad-skjermbilde viser uforholdsmessig høy hero og stor stående flate. Felles CSS/runtime-endring behandles i separat system-PR etter risikoregelen. Bevar bildeproveniens og brukertilgang, test touch/flip.
- Eksisterende place-open viser én People-gruppe, ingen Brands, ingen Events eller Wonderkammer; ingen place_card_profile i source. Ingen samlinger godkjent PASS i denne audit.
- Quiz: tidligere rapport og kontrakttest beskriver 30 spørsmål (5x6), 10 QuizCard-spørsmål og Knowledge-kobling. Audit eksisterende data, fullquizprofil og dedikert visuell flip; separat quizløp ved rework, ikke opprett dubletter. Ingen test kjørt i denne nullmålingen.

## Kandidatplan (ikke godkjent)
- People: undersøk eksisterende jaeger_oslo_miljoet og direkte dokumenterte grunnleggere/DJ-er, canonical personregister, relasjoner og medlemsbilder. Ingen perifere profiler.
- Objects: undersøk identifiserbart Funktion-One-utstyr eller DJ-bås med konkret dokumentasjon og egne bilder; ikke generiske høyttalere.
- Brands: vurder Jaegers venue-identitet mot brand-reglene, og eventuelle andre kandidater uten å forveksle leverandør med stedseier.
- Productions: undersøk dokumenterte musikkproduksjoner og klubbprogram med canonical produksjonskontrakt, ikke automatisk alle klubbkvelder.
- Stories, Før/etter, Nyheter, Lesespor og relasjoner/ruter: kandidat- og source review gjenstår; ikke N/A før begrunnet audit.
- PlaceCard-samlinger: ingen endelig liste før faktisk PASS og medlemspreview. Ingen filler eller tomme kort.

## Neste checkpoint
Les Badge-index og sekundærfamilien, produksjonsprofiler og detaljreferanse, åpne de tidligere registrerte stedskildene på nytt, kontroller claim-eierskap, relevante canonical register og runtime, og fullfør preflight før brukerrettede endringer. Deretter canonical innhold og integrasjon, genererte indekser, relevante tester og faktisk manuell slutt-QA. Ingen endringer i publisert sted eller runtime i denne rapporten.

BRANCH STATUS: arbeidsgren; LIVE STATUS: uendret. Ingen CI-resultat eller sluttgodkjenning.

## Checkpoint: Badge- og kildeaudit, 2026-12-07
Badge-index, musikk.json, subkultur.json, produksjonsrouter og PLACE_PRODUCTION_PROFILES er inspisert. `rave_og_klubbkultur` tilhører sekundærbadge Subkultur. `underground_scener` finnes i ingen av de to familienes sub-lister. Foreslått primær routing: elektronisk, konsertsteder, lyd_og_produksjon. Kontroller validator for sekundærbadgens undermerke før materialisering. 

### Ny inspeksjon av faktiske kilder
| Kilde | Konkret evidens | Avgrensning |
| --- | --- | --- |
| https://ra.co/news/13362 | 11. januar 2011: debut foregående helg i tidligere Garage Oslo; Smith-Simonsen, Leung, Jacobsen; to etasjer med Funktion-One; lokalt åpningsprogram; annonserte internasjonale bookinger | annonsering er ikke bevis for avholdt senere konsert; ikke en direkte organisatorisk videreføring av The Villa |
| https://jaegeroslo.no/we-are-jaeger/ | egenbeskrivelse av musikalsk arv, roterende DJ-bås, sauna-bås, kjeller og faste residenter; adresse Grensen 9 | egne idealer er klubbens selvpresentasjon, ikke uavhengig måling; ingen datering av hver innredning |
| https://jaegeroslo.no/mixes/jm100-olanskii/ | grunnlegger Olanskii = Ola Smith-Simonsen; Sunkissed på Blå, Frædag på Jaeger og ukentlige DJ-residenser; publisert JM#100-miks med avspilling | ikke anta lisens for kopiering av lyd eller portrett; historiske åpningstider i artikkelen er ikke nåværende åpningstider |
| https://radiorevolt.no/post/oslo-stor-fisk-liten-dam | 13. november 2023: historisk kontekst for Oslos klubbmiljø, Olanskii som DJ og booker | bred Oslo-historie er kontekst, ikke automatisk Jaeger-hendelse |

Standard-profil fortsatt anbefalt: flere kildebårne spor (scene, lyd, artistmiljø, klubbproduksjon), men ikke nok til å lukke alle subsystem-gater. Kandidater prioritert:
- People: Ola Smith-Simonsen/Olanskii er sterk direkte kandidat (to kilder). Kaman Leung og Scott Jacobsen dokumentert som medgrunnleggere, men individuell profil/asset må undersøkes. Søk canonical IDs før produksjon.
- Objects: roterende DJ-bås er konkret kandidat; Funktion-One-anlegg dokumentert i to etasjer ved åpning. Bilde, proveniens, identifiserbarhet og nåtid/historisk avgrensning må sikres.
- Productions: JM#100 er navngitt, faktisk publisert miks, med primærkilde og avspilling. Undersøk canonical produksjonskontrakt og eksisterende ID. Frædag er navngitt klubbserie; ikke automatisk samme entity-type.
- Språk: DJ-residens (stedsspesifikk funksjon bekreftet i to kilder) er sterk kandidat. Frædag og Olanskii er dokumenterte navneformer, men ikke forklar etymologi uten egen kilde.
- Kronologi: januar 2011 klubbåpning; 2010 selskapsdato fra tidligere kildepakke må inspiseres særskilt før sluttføring.
- Lesespor: RA-åpningsartikkel og JM#100-intervju som direkte kildelenker er reelle kandidater; ingen kopiering av artiklene.
- UI: source og runtime year=2011; må undersøke visningsformatter før endring. Sticky-header måler naturlig hero-høyde og låser slotten; årsaken til den store initialhøyden er ikke isolert. Eksisterende responsive test krever at hovedbildet vises komplett med contain. Ikke innfør generell crop uten å ta hensyn til denne kontrakten.

Ingen canonical brukerdata er endret. Badge-/source-gaten er pågående, ikke godkjent. Gjenstår: øvrige tidligere kilder, subsystemkontrakter, entity- og asset-register, claim-dekning og faktisk QA.
