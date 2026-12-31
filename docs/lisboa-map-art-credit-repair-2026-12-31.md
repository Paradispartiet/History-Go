# Lisboa – fire eldre kartmotiv med manglende kreditering

31.12.2026.

Den faktiske resolver-kontrollen av de 128 aktive stedene ga 124/128 krediterte. Casa dos Bicos V1, Santa Justa V1, Padrão dos Descobrimentos V1 og Torre de Belém V1 hadde ingen creator eller license i eksakt reviewet registervariant. Alle fire bildene kunne fortsatt løses, men getCredit returnerte null. Denne pakken gjenoppretter kreditering uten å endre resolver eller noen geografisk data.

- Padrão dos Descobrimentos: historisk [PR #7986](https://github.com/Paradispartiet/History-Go/pull/7986) sier uttrykkelig at det gamle V1-motivet var tilpasset fra egne AI-illustrasjoner i [PR #7624](https://github.com/Paradispartiet/History-Go/pull/7624). Eksakt Git-blob 52c223f048dc27843f30eeb726ad6eebc0b1c757. Behold V1-byte og kildereferanser, registrer prosjektasset / History Go (ikke offentlig gjenbrukslisens).
- Torre de Belém: eksakt review av V1 i registeret og [PR #7947](https://github.com/Paradispartiet/History-Go/pull/7947) dokumenterer arkivvarianten og notatet uttrykkelig beskriver AI-generert karttilpasning av prosjektets eget stedskortmotiv med offisielt foto kun som fasadereferanse. Git-blob afa412974b8c7de4ce9643e25e8ea35c0a30192a, uendret. Registrer samme prosjektasset-kreditering.
- Casa dos Bicos og Santa Justa: eldre V1-er i #7937/#7947 har kildebelegg og PNG-hash, men den eksakte skapelses-/rettighetsopplysningen var ikke eksplisitt. Ingen ny rettighet tilskrives den gamle varianten. To nye selvstendige, KI-genererte V2 fra faktiske, visuelt kontrollerte bygningsreferanser og 9+9 ulike flyfotofliser. Dette er ikke fotografier, ingen kildepiksler, logo eller port-/besøksteknisk detalj kopiert. V1-filer og opprinnelig kildeloggen bevares som erstattede arkivmotiver. Ny prosjektasset-kreditering gjelder bare V2.
- Casa dos Bicos V2 har sammenhengende pyramidehogd lys stein, to øvre enkeltvinduer og to par, senterets tre buer, enkel rød takkant og stilisert underetasje. Santa Justa V2 har den slanke, nygotiske jernsjakten, utkragede øvre gallerier og representativ forkortet gangbro. Carris oppgir fortsatt midlertidig stengt; ingen påstand om drift, adgang eller inngang.
- Begge PNG-originaler bevares uendret. Separate kartderivater er tilpasset med gjennomsiktig kant, 512 px lengste side og tapsfri WebP; de dekoder byte-identisk til den ferdige pikselmatrisen før koding. Lys/mørk ved 128, 60 og 36 px sammenliknet med V1. Ingen komprimering av originalene.
- Uendret eksisterende 128 aktive / 40 inaktive, lat/lon/radius, GPS, fysisk tilgang, mapDisplayCoordinate, quiz, stedskortbilder og runtime. Kildekartene er brukt som visuell kontekst, ikke godkjenning av geografisk punkt.

Dette er kun gjenoppretting av manglende kreditering og kvalitetskontrollert visuell erstatning av to allerede aktive motiver ved samme steds-ID.

## Eksakt gullnivå og regresjon

De fire motivene manglet også en eksakt `gold`-variant i `map-icon-tiers.json`. Fire rader er tilføyd med den respektive, eksakt reviewede aktive Git-blob og SHA-256. De 259 tidligere nivåvariantene, alle 48 standardikoner og 245 typeoppdrag beholdes. Det er ingen R2-overføring eller ny offentlig lisens.

Reprodusert med faktisk resolver: før rettelsen var 128/128 motiver tilgjengelige, men bare 124/128 krediterte; målrettet regresjon feilet på Casa dos Bicos. Etter krediteringsrettelsen feilet en separat regresjon på manglende gullnivå. Etter begge avgrensede dataendringer består de nye regresjonene sammen med map-/PlaceCard-plasseringstestene. Dette endrer ikke utvalget av godkjente steds-ID-er.
