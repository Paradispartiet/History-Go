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
