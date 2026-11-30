# Civication Audio 2.0 · Renholder-pilot

Piloten følger én sammenhengende sekvens fra Renholders første arbeidsdag, fra meldingen før møtet til Karis oppfølging. Spillet styrer hvilke scener som åpnes, hvilke valg som er tilgjengelige og hvilken konsekvens som vises. Se [scener og valg](../data/Civication/lifestory/roles/renholder/scenes.json).

## Morgen · Møterom 2

Scene-ID: `rommet_01_melding`

**Miljølyd:** Lav ventilasjon og kort vibrasjon fra telefonen. Trekk romlyden ned når valgene begynner.

**Forteller:** Møterom 2. En melding fra Kari lyser opp skjermen.

**Kari, melding:** Møterom 2 er ledig nå. De skal bruke det klokka ni. Kan du ta den daglige runden? Det kom også en klage på lukt i går.

**Forteller:** På romlista står bord, avfall og berøringspunkter. Ved serveringsbenken kjenner du lukten. Du ser ikke hvor den kommer fra.

| Valg | ID | Fortelleren leser |
| --- | --- | --- |
| A | `beroeringspunkter` | Ta den planlagte runden, sjekk området rundt vasken og meld fra hvis lukten fortsatt er der. |
| B | `synlig_runde` | Prioriter bordet og avfallet før møtet. Før håndtak og brytere som gjenstående, og si fra om lukten. |
| C | `spor_amina` | Spør Amina hva hun ville sjekket først. Bruk romlista til å fordele det dere rekker før møtet. |

- **A · Forteller:** Romlista: bord, avfall, håndtak og brytere er tatt. Lukten sitter fortsatt ved serveringsbenken. Kari sender observasjonen videre til drift.
- **B · Forteller:** Bordet er klart til møtet og avfallet er tømt. Romlista viser at håndtak og brytere gjenstår. Kari får beskjed om lukten og kan avtale når du kommer tilbake.
- **C · Forteller:** Amina peker på serveringsbenken. **Amina:** Jeg kan ta håndtakene, så får du sjekket vasken. **Forteller:** Du tar bordet og avfallet, Amina tar håndtak og brytere. Dere fører opp det dere gjorde og melder at det fortsatt lukter ved vasken.

## Formiddag · Etter møtet

Scene-ID: `rommet_02_standard`. Spilles når Min dag åpner scenen i formiddagsfasen.

**Miljølyd:** En dør går igjen, så korte skritt. Kari snakker i samme rom som spilleren, med en naturlig pause mellom spørsmålene.

**Forteller:** Kari stikker innom etter møtet.

**Kari:** Jeg skal svare på klagen fra i går. Hva vet vi om lukten, og hva ble gjort i dag?

| Valg | ID | Fortelleren leser |
| --- | --- | --- |
| A | `forklar_forskjellen` | Vis hva som står på romlista, og skill det fra det du vet om lukten. |
| B | `ta_paa_deg` | Ta det på deg og lov at det ikke skjer igjen. |
| C | `foreslaa_sjekkliste` | Foreslå en berøringspunkt-sjekkliste for sonen. |

- **A · Forteller:** Kari leser romlista. **Kari:** Da kan jeg si hva som ble gjort før møtet, og be drift undersøke lukten. **Forteller:** Hun lar årsaken stå åpen.
- **B · Forteller:** Kari fører opp slurv som forklaring i svaret sitt. Lukten er fortsatt ikke undersøkt av drift.
- **C · Kari:** Lag et utkast, så tar jeg det med på driftsmøtet. **Forteller:** Amina smiler skjevt: det er hennes metode du nettopp har satt navn på.

## Innspilling og avspilling

Spill inn forteller, Kari og Amina som separate spor. Behold miljølyd separat slik at den kan dempes under svaralternativene og stoppes før mikrofonen åpnes. Bruk scene-ID for sceneopplesning og både scene-ID og valg-ID for konsekvensklipp. Bokstaven leses fra spillerens aktuelle svarrekkefølge, slik at opplesning, trykk og stemmesvar velger samme alternativ. Ved manglende lydklipp brukes eksisterende talesyntese. Etter siste konsekvens fortsetter den vanlige dagsflyten.

Spilleren ser etter MP3-filer under `audio/civication/renholder/<scene-ID>/`. Navngi hovedklippet `scene.mp3` og hvert konsekvensklipp `<valg-ID>.mp3`. Hovedklippet starter etter den oppleste scenetittelen. Konsekvensklippet skal inneholde hele utfallet for valget. Svaralternativer leses fortsatt av spilleren i den aktuelle rekkefølgen.

Innstillingen **Én stemme** bruker talesyntese også der det finnes en flerstemmig innspilling. Manglende klipp eller klipp som ikke starter, erstattes med den eksisterende opplesningen. De åtte MP3-filene i pilotgrenen er syntetiske prøveklipp. Fortelleren bruker Piper-modellen [talesyntese](https://huggingface.co/rhasspy/piper-voices/blob/main/no/no_NO/talesyntese/medium/MODEL_CARD). Kari og Amina bruker stemme-ID 1 og 5 fra [NVCC](https://huggingface.co/rhasspy/piper-voices/blob/main/no/no_NO/nvcc/medium/MODEL_CARD). Eventuelle skuespilleropptak kan erstatte prøveklippene med samme filnavn.

Pilotens to scener har hvert sitt syntetiske romlydbilde i spilleren. Møterommet har lysere ventilasjon før møtet og roligere romlyd etterpå. Lyden bruker den vanlige innstillingen **Miljølyd**. Telefonvibrasjonen før møtet og døren og skrittene etterpå er korte, syntetiske lydeffekter som spilles én gang ved scenestart. De følger samme volum og stoppregler som romlyden.
