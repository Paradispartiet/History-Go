# Kartillustrasjoner: to nivåer – V1
Vedtatt retning 25. desember 2026: bruk gode standardsymboler der stedstro illustrasjon mangler. En godkjent stedstro illustrasjon har forrang. Dette er en presentasjonsregel, ikke en ny definisjon av fullprodusert Place.

## Prinsipp
1. **Gullstandard**: den konkrete bygningen, parken, monumentet eller landskapet gjenkjennes i arkitektur, proporsjoner, farger og form. Transparent WebP og dokumentert kildegrunnlag; ordinær visuell godkjenning av eksakt variant og Place-ID i `map-logos.json` beholdes.
2. **Standard**: et enkelt og lesbart, gjenbrukbart symbol for en kjent stedstype. Det er aldri dokumentasjon av fasade eller kartgeometri. Eksisterende kategori-Badge/prikk er konservativ fallback når typen er uavklart eller symbolet ikke lastes. Favorittmodus er uendret.
3. Ingen endring i besøk, koordinater, place-id, kartfiltrering, badges, quiz eller PlaceCard-data. Standardbiblioteket er bare kartpresentasjon; det teller ikke som obligatorisk egen stedstro kartillustrasjon.

## Implementasjon og migrasjon
- Behold hele approved-registret (354 ved V1-baseline) og alle kandidater/arkiver. `data/places/map-icon-tiers.json` klassifiserer eksakte gjennomgåtte **variantpar** (Place-ID + filsti), ikke by eller kategori. 16 eksisterende Criciúma-symboler markeres som standard, 4 visuelt gjennomgåtte Oslo-motiver som gull. Øvrige godkjente motiver beholder dagens illustrasjonsbehandling uten at de får ny sertifisering.
- Tolv gjenbrukbare typer bruker allerede eksisterende, godkjente WebP-bilder, med kilde-Place-ID og SHA/Git-blob. Fire Criciúma-motiver er kun deres eksisterende stedsbundne standardmotiv (kapell med kunstsymbol, Salete-kirkens geometri, jernbaneminne og replikabygning); de gjenbrukes ikke automatisk på andre steder.
- Pilot: São Brás og São Sebastião får kirkeikon; Parque da Prefeitura, Parque das Nações og Parque dos Imigrantes får parkikon, eksplisitt ut fra canonical stedstyper. Nye oppføringer i det separate biblioteket må verifiseres mot canonical Place; aldri gjette kirkederivasjon for alle religioner eller stadionform for alle idrettssteder. For alle andre beholdes eksisterende kategori-/prikkfallback.
- `js/ui/place-map-icon-tiers.mjs` er en ren, separat policy og validerer lokale stier og entydige kilder. Et mislykket eller ugyldig policy-load etterlater dagens map artwork/badge/dot-funksjon.
- `js/map.ts` bruker eksisterende area/detail-markørhierarki. Gull går i art-sporet med eksisterende zoom-/kollisjonsregler; standard bruker separat ikon-node på 18–36 px fra 11.5. Gull får ikke lov å dekke den reserverte standard-/badge-/prikkflaten. Når bildene er lastet, er prioriteten illustrasjon → standard → kategori-Badge → prikk. Ved feil, zoom og stilskifte er fallback fortsatt tilgjengelig. Fav-modus uendret.
- Ny godkjent variant på samme ID erstatter den gamle standardvarianten i kartets art-spor uten å slette den tidligere filen. Den eldre generelle typen kan fortsatt brukes som reserve når stedstro art ikke kan vises. `HGPlaceMapLogos` og PlaceCard-resolveren forblir uendret: nye delte standardikoner får ikke PlaceCard-identitetsbilder.
- Alle opprinnelige kartbildevarianter og 354 approved-rader er urørt. Ikke overskriv #8388 sin hero-clipping eller parallelle kartdrafts. Separat review og fresh-main/CI kreves for samordning. Brukeren har autorisert selve to-nivå-løsningen.

## Videre arbeid
- V2: etter kilde-/rettighetskontroll utvid typebiblioteket, særlig bibliotek, museer, teatre, moské/synagoge og naturlige landmerker. Type registreres eksplisitt og kan gjenbrukes i alle byer. Ikke gjenbruk lokal særarkitektur som generisk.
- V3: erstatte prioriterte standardmotiver med faktisk stedstro bilde ved ordinær bildeproduksjon. Begynn med Catedral São José, Capela São Roque, stadion, idrettshall, terminal, SATC, UNESC, treningsanlegg og messehall. Behold alle varianter og referansebilder. Salete-kirken raffineres heller enn bygges om uten referanse.
- Statistikken må skille `gold`, godkjente legacy-illustrasjoner og standard/fallback, ikke påstå at alle legacy-bilder eller symbolske markører er dokumentarisk gull.

## Kontrollplan K3
Delt kart-runtime (ikke nye Places). Kjør `npm run build:web`, `node --test tests/place-map-logos.test.mjs tests/historygo-map-label-layout.test.mjs`. Verifiser både art og generisk reserve, syntetiske pointer/viewport-kollisjoner med faktiske assets, tap/mouse, 404, zoom, style reload, favoritter, uendrede data og gjeldende map marker-paritet. Fysisk iPad/WebKit, ordinær CI og live-produksjon er separate krav. Se testbevis i samlet kandidat. Ingen gate skal kamufleres eller omgås.


## Independent library originals (staged V2)

The 48-type library keeps the original 12 exact reviewed reusable variants and adds 36 independent original transparent illustrations. These are generic **map-only** assets, not photographs, place illustrations, exact facades, geometry, entrances or GPS/visit permissions. The PNG and editable SVG masters are under `bilder/kart/typer/kilde/` and the final WebPs under `bilder/kart/typer/`. Each exact hash and source-rights record is in the type registry. Independent entries require explicit source-reviewed assignments; unknown types still use the original badge/dot behavior. Existing approved place illustration remains authoritative.

The source handoff had 117 candidate assignments and 19 distinct original holds. Staging admits 76 additional candidates: 43 whose original source and runtime hashes both matched, 33 independently rebound where the handoff omitted canonical hash but canonical and runtime identity, coordinates and type were reviewed against existing references. 36 unverified coordinate cases and five identity/motif cases are withheld. No places, map index, coordinates, check-in, physical approval or PlaceCard art were modified. Final activation requires combined real-app QA and release CI; staging is not publication.
