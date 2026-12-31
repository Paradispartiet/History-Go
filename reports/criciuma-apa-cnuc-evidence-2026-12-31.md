# Criciúma – fire natur-/verneområder, kontroll mot CNUC og kommunens vedlegg

31.12.2026. Status: **HOLD – ingen ny kartgeometri eller aktivert Place.**

## Nasjonalt register

Det brasilianske miljødepartementets [CNUC-datasett for juli 2026](https://dados.mma.gov.br/pt_BR/dataset/unidadesdeconservacao/resource/72dd3d2d-3cca-4b97-b382-a1c90531e379) ble hentet direkte (HTTP 200, 1 394 424 byte, SHA-256 `fe04bb6cafdfb5ef1dd98c8c4bf755cdd58ca8817981d1ce58119b7df4de61f1`). CSV-filen har 3 576 dataoppføringer. Søk med normaliserte diakritiske tegn i stedsnavn, berørte kommuner og forvalterfelt ga ingen treff for Criciúma, Cechinel, Bosque do Repouso, Morro Albino, Morro Estevão, Morro do Céu eller Morro Casagrande.

[Myndighetenes CNUC-geodatatjeneste](https://cnuc-mapserv.mma.gov.br/cgi-bin/mapserv?MAP=/var/www/storage/app/mapfiles/ucs.map&SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities) svarte HTTP 200 og dokumenterte laget `ms:ucs_selected` (standard CRS EPSG:4674). Avgrenset WFS 2.0 GetFeature-spørring i EPSG:4326 i en boks rundt Criciúma returnerte null polygoner (HTTP 200, 828 byte, SHA-256 `88304578dffb5daf6c4579b3568d47f48fda0e2e475d8a0231cdf3ef4a0eca19`). En alternativ akse-rekkefølge returnerte også null. Kontrollspørringen ved Florianópolis fikk tidsavbrudd, så positiv WFS-kontroll er ikke fullført. Resultatets betydning begrenses tilsvarende; CSV-søket er uavhengig. Spørrings- og kontrollkvitteringer er bevart.

Dette er et negativt registerfunn, ikke bevis for at lokal vernelov er opphevet eller at det ikke finnes verneområder. Et nasjonalt register og kommunalt juridisk kartgrunnlag har ulik dekning.

## Kommunal dokumentasjon

[Lei 7.607 av 12.12.2019](https://planodiretor.criciuma.sc.gov.br/arquivos/1660325276-L76071-2.PDF) oppretter APA Morro Cechinel. Artikkel 3 henviser til den beskrivende avgrensningen i vedlegg I, og artikkel 16 til forvaltningsplanen og sonekartet i vedlegg II. Det webindekserte dokumentet har tre sider, men ingen avgrensningsvedlegg. Direkte kommunale PDF-lenker svarte HTTP 503; ingen faktisk vektorgeometri eller koordinattabell ble mottatt.

[CDM-vedtak 07.11.2019, side 9](https://planodiretor.criciuma.sc.gov.br/arquivos/1617630492-DELIBERACOES-DA-REUNIAO-DO-CDM-REUNIAO-DIA-07-11-2019.pdf#page=9) omtaler planene og kartene for Bosque do Repouso, Morro Albino/Estevão og Morro Cechinel. [Planmateriale fra 2022, side 23](https://planodiretor.criciuma.sc.gov.br/pdf/Reuniao-CDM-12-05-2022-3-de-2022.pdf#page=23) er en henvisning til hvilke naturhensyn som er trukket inn i soneforvaltningen. Søkemotorens indeks viser kartbeskrivelser; det er ikke det samme som et lastet og georeferert kart. Nyere lokal lovgivning kan endre sonegrenser, og 2024-planen viser til digitalt SIG-kartgrunnlag.

Morro Casagrande/Morro do Céu har eget historisk verneforløp og må vurderes ut fra gjeldende Z-APA, ikke bare den tidligere 2008-avgrensningen.

## Beslutning

Behold alle fire naturstedene som `needs_source` og eksisterende digitale/fysiske sperrer. Ingen ny koordinat, radius, GPS, besøksadgang, kartillustrasjon eller påstand om lovfestet nåværende kartgrense. Neste faktiske behov er det komplette vedlegget med juridisk polygon og de relevante senere vedtakene / offentlig SIG-geometri, samt eventuell separat digital godkjenning. Geometrien vil i så fall være en områdeavgrensning, aldri en publikumsinngang.

Ingen eksterne kartbilder er kopiert inn i History Go.
