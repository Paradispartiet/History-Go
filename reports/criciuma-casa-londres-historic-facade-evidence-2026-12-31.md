# Criciúma – Casa Londres, historisk fasade og gateforbindelse

31.12.2026. **HOLD – ingen ny kartposisjon, GPS eller besøksadgang.** Det eksisterende ugyldige kartpunktet forblir ugyldig.

## Historisk fotodokumentasjon

Grasiele Scarduelli og Teresinha Maria Gonçalves, [*Memória, paisagem urbana e seus processos de identidade: o caso da Praça Nereu Ramos em Criciúma/SC*](https://doi.org/10.18256/2318-1109.2020.v9i1.3875), Revista de Arquitetura IMED 9(1), 2020, s. 1–23. Utgiverens direkte nedlasting svarte HTTP 522. Den [offentlig tilgjengelige fullteksten på ResearchGate](https://www.researchgate.net/publication/346316983_Memoria_paisagem_urbana_e_seus_processos_de_identidade_o_caso_da_Praca_Nereu_Ramos_em_CriciumaSC) oppgir CC BY 4.0 for artikkelen. Den ordinære PDF-lenken ga HTTP 200, 8 025 215 byte, SHA-256 `3582d239d9cfc4f652423169ce6bd5f2ee6742e5ae7ecda004ab543932e5a893`.

- Figur 3, s. 11, knytter bygningen til Rua João Pessoa ved Praça Nereu Ramos. Bildeteksten identifiserer bygningen på høyre side som Casa Londres, tidligere Bar e Restaurante Gruta Baiana. Fotoet er kreditert Arquivo Histórico Municipal; selvstendige rettigheter til det historiske arkivfotoet er ikke avklart. Kun kildelenke.
- Figur 11, s. 20, fra forfatterens samling (2019), viser den tidligere butikken: gul fasade i to etasjer, trekantet gavl, fire buede sidevinduer og dekorativ avslutning ved taket. Et skilt ved nabobygningen ser ut til å vise navnet Imperial. Personer er synlige i forgrunnen. Bildet er et innebygd JPX-objekt 200 0 på 960 × 754 piksler. Den uendrede figurstrømmen har SHA-256 `022a8e2891af86f7cc9a6cc3cae281bfe09233533a527bd0acd63c9487054d8b`, men er ikke et kameraoriginalfoto. Ingen nye bilder republiseres.
- Artikkelen omtaler bygningen som oppført i 1921 og rapporterer at den har betydning for det opplevde bylandskapet. Historisk identitet er ikke dokumentasjon på dagens adgang, åpningstid eller leietaker.

## Uavhengig kontroll av gate og mulige naboadresser

[Kommunal omtale av sentrumsarrangement](https://fcc.criciuma.sc.gov.br/noticia/Natal-do-Centenario-Praca-Nereu-Ramos-sera-palco-da-abertura-das-celebracoes-nesta-segunda/19332) knytter også dagens Rua João Pessoa til plassen. Dette er et webindeksert treff, ikke et innhentet kommunalt GIS-vedlegg. Kommersielle kataloger [Cylex](https://www.cylex.com.br/criciuma/casa-imperial-12376901.html) og [Solutudo](https://www.solutudo.com.br/empresas/sc/criciuma/roupas-e-acessorios/j-a-benedet-cia-ltda-12588296) oppgir Casa Imperial på Praça Dr Nereu Ramos 308. Dette er sekundære adresseledetråder, ikke oppmålte tomter. Skiltet i 2019-bildet kan støtte denne tolkningen, men påviser ikke eksakt fasade eller nåværende virksomhet.

[IBGE CNEFE, Criciúma, 2022](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/42_SC/4204608_CRICIUMA.zip) ble hentet på nytt (SHA-256 `f223f390bab1ab4868315cf81753b7764b77dabbb9fad553edcc5acfcc733fef`, korrekt CSV-skjema). Avgrenset søk i virksomheter av artkode 6, adresse Nereu Ramos 308 eller virksomhetsnavn Casa Imperial, ga null treff. Tidligere tilsvarende søk på nummer 296 ga også null. Ingen husholdningsopplysninger er beholdt. Fravær av treff er ikke bevis for at adressene er uriktige.

En ny [Overpass-spørring](https://overpass-api.de/) etter veinavn João Pessoa eller Joao Pessoa i boksen sør/vest/nord/øst −28.690, −49.385, −28.660, −49.350 ga HTTP 200, 5 230 byte, SHA-256 `770ba22cd92fff7110cb385dab310a0060455de43050a662a44e9d88708a0b06`, ni navngitte veisegmenter. Nærmeste navngitte segment er OpenStreetMap way `310945914` (tertiary, oneway), med endepunkt −28.6774912, −49.3703844. Det ligger ca. 79,25 m fra den tidligere kommersielle kartreferansen. Den navngitte veigeometrien strekker seg nordvestover, men identifiserer ikke en bestemt hjørnetomt eller fasade inne ved gågaten. Kilde: OpenStreetMap-bidragsytere (ODbL). Spørringen er:

```text
[out:json][timeout:20];way["name"~"João Pessoa|Joao Pessoa",i](-28.690,-49.385,-28.660,-49.350);out geom;
```

## Modellgeometri og beslutning

Tidligere innhentede Overture Maps-modellpolygoner `87460a17-f8cd-4085-b164-6e2df9ea84a3` (ca. 227,98 m²; sentrum −28.6782095770, −49.3698361767) og `45a2d706-3c8e-4470-a446-bd4f2fb155f1` (ca. 296,65 m²; sentrum −28.67797056, −49.37008937) ligger henholdsvis ca. 11,94 og 12,28 m fra den kommersielle kartreferansen. Ingen av polygonene omslutter referansepunktet. De observerte takformene er ikke tilstrekkelig identifiserbare fra flyfoto. Kilde: Overture Maps-bidragsytere, Google Open Buildings (ODbL).

Gateforbindelsen og naboskiltet styrker den historiske identiteten, men avgjør ikke hvilken bygningsmodell som er riktig. Neste krav er en uavhengig, navngitt tomte- eller kulturminneregistrering som knytter den karakteristiske fasaden til en eksakt geometri. Ikke flytt kartmarkør, latitude/longitude, radius eller GPS, og ikke åpne for fysisk besøk. Ingen kildefoto, figurer eller flyfotopiksler kopieres inn i History Go.
