# Kartikon – tillegg til full stedssjekkliste for Criciúma

For hvert sted i Criciúma skal sjekklisten dokumentere:

- [ ] Canonical sted-ID, riktig eierfil og dokumentert stedsspesifikt motiv. Gjenbruk eksisterende godkjent ikon dersom det passer; ikke dupliser.
- [ ] Original med kilde, skaper, lisens og endringsopplysninger, bevart med kontrollsum. Et originalt symbol er ikke et fotografi, fysisk kart, inngang eller modell av bygget.
- [ ] Karttilpasset transparent WebP, normalt 512 piksler; behold originalen, dimensjoner, alfakanal, SHA-256 og Git-blob.
- [ ] Visuell kontroll mot dokumentert referanse og lesbarhet i grove og nære zoomnivåer.
- [ ] Eksakt sted-ID, filsti og reviewed Git-blob i det eksisterende kartlogoregisteret. Uavklart motiv eller identitet arkiveres inaktivt; godkjent motiv kan registreres som approved etter eksisterende kontrakt.
- [ ] Kontroller reell PlaceCard og kartvisning, zoom, korrekt fallback, stedsbytte og ingen dobbeltmerke. Dersom et digitalt-only sted ikke er i kartindeksen, bevar sperren, registrer eksplisitt "kartmarkør ikke aktiv", og aldri lat som visningskontrollen er bestått.
- [ ] Ingen endring av koordinater, radius eller fysisk adgang som følge av kartillustrasjonen. Alle digitale steder med fysisk sperre beholder den. Aktivering av geografiske markører utenfor eksisterende godkjent scope skal avklares separat.
- [ ] Følg eksisterende kilde-, innholds-, CI- og publiseringsregler. Registrert ikon, faktisk runtime-visning og fysisk stedsgodkjenning er tre separate statusfelter.

Dette er et innholdstillegg for Criciúma; eksisterende globale kvalitetsporter og regel-preflight endres ikke.

**PlaceCard ved scrolling (25.12.2026):** Godkjent kartillustrasjon ligger ved siden av Badges øverst til høyre; begge skal være helt synlige før, under og etter krymping av toppbildet. Personer og øvrige kontroller skal ikke overlappe. Test faktisk klippet synlig område og stedsbytte, ikke bare at DOM-noden finnes.

## Sted-for-sted oppfølging

Kartikonstatus skal kunne kontrolleres for samtlige 51 kanoniske Criciúma-eiere, også steder som ikke er digitalt åpnet. Den skrivebeskyttede rapporten skiller tekst-workcard, digitalt scope, koordinatstatus, registrert artwork, gjennomgått filhash og fysisk sperre. Den er **ikke** en test av faktisk kart- eller PlaceCard-visning, og endrer ikke den globale produksjonsporten.

- [Samlet sted-for-sted-kvalitetskontroll 01.01.2027](../reports/criciuma-full-checklist-2027-01-01.md) (51 eiere, 43 digitalt åpne, 8 stengt; tekst, språk, bilder, quiz, Knowledge, kartmotiv og sperrer).
- [Sted-for-sted-øyeblikksbilde 27.12.2026](../reports/criciuma-map-icon-checklist-2026-12-27.md) (historisk øyeblikksbilde før museumsdelingen).
- Hent gjeldende maskinlesbar sjekkliste fra repo-roten: `node scripts/audit-criciuma-map-icon-checklist.mjs`
- Kontroller rapportens kontrakt: `node --test tests/criciuma-map-icon-checklist.test.mjs`

Godkjent register og samsvarende filhash skal aldri alene bli rapportert som bestått runtime-/GPS-test. Rapporter faktisk nettleserbevis og publiseringsbevis separat når det finnes.
