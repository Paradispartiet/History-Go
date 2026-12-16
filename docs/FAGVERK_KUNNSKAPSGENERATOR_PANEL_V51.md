# Fagverk V51 – mobilbredde og uavhengig HTTP-verifisering

V50s nettlesermiljø er reparert (Ubuntu 24.04). Chromium 1440 og WebKit 1024 besto; WebKit 390 stoppet på horisontalt overslag. V51 begrenser intrinsiske gridbredder, filfelt og lange kildeverdier, uten å skjule horisontalt overslag med overflow:hidden. Feiltesten beholder breddekravet og skriver diagnostikk og skjermbilde.

HTTP-kontroller kjøres nå også i mottaksregisterets ordinære enhetstest, uavhengig av nettleserinstallasjon. De dekker sesjon, origin, størrelse, duplikat, stale beslutning og gjenåpning av databasen. Ved foreldet arbeidsliste sperres direkte lagring frem til ny innlasting. Ingen publisering. Ekstern autentisert drift og faktisk iPad-tilgang gjenstår.
