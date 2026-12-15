# Dikotomiatlaset – uavhengig etterkontroll av pulje 34–36

Kontrolldato: 2026-12-10. Kontrollert commit: d12c687f9a70d5550bcb96e1fc23d2f1c653e26f. Sammenligningsgrunnlag: a73373ea56579024a2e0d4e644b0f72e3a8f9e01.

## Registerintegritet

- 426/426 tidligere artikler og 291/291 tidligere quizobjekter er identiske ved JSON-sammenligning.
- 3302/3302 kandidatobjekter uendret.
- 462 unike artikkel-ID-er og 327 unike quiz-ID-er.
- 36/36 nye artikler har gyldige kandidatkoblinger og interne artikkelreferanser.
- 36/36 nye spørsmål har tre ulike alternativer og gyldig svarindeks.
- Riktig svarindeks A/B/C: 12/12/12.
- Alle 36 nye artikkelobjekter samsvarer med de tre redaksjonelle puljefilene.
- Forekomster for de 36 kandidatene: 564 (540 + 12 + 12).
- Vitenskapskandidater uten eksakt normalisert polpar eller eksplisitt kandidatkobling: 0.
- 29/36 nye artikler har allerede minst én ekstern kildeoppføring. De fem unike eksisterende kildeadressene er åpnet og identifisert: SEP Measurement in Science, JCGM VIM Introduction, NASEM Communicating Science Effectively kap. 2, UNESCO Recommendation on Open Science og SEP Scientific Method. Dette er URL- og emnekontroll, ikke full påstandsverifisering. VIM-innledningen alene erstatter ikke presise definisjoner fra selve vokabularet.

## Kildegrunnlag for sju artikler med tomme kildefelt

Dette er redaksjonelle forslag for innarbeiding i både produksjonsfil og puljefil. Kildene under er identifisert ved oppslag 2026-12-10. De gir faglig rammeverk, ikke dokumentasjon på at den opprinnelige språkforekomsten brukte samme teori. Konstruerte eksempler forblir konstruerte.

| Artikkel-ID | Kilde | Faglig relevans og avgrensning |
|---|---|---|
| general:teknologi_som_frigjoring_teknologi_som_kontroll | [SEP: Philosophy of Technology](https://plato.stanford.edu/entries/technology/) | Teknologiens normative og politiske dimensjoner, hvordan artefakter påvirker handlingsmuligheter; samme teknologi kan både muliggjøre og begrense handling. |
| general:tapere_vinnere | [OECD STI Outlook 2025: Expanding the benefits of investments in science, technology and innovation](https://www.oecd.org/en/publications/oecd-science-technology-and-innovation-outlook-2025_5fe57b90-en/full-report/expanding-the-benefits-of-investments-in-science-technology-and-innovation_65c4ca1c.html) | Fordelingsvirkninger og ulik tilgang til innovasjonsgevinster; kategoriene avhenger av utfall, gruppe og tidshorisont. |
| general:fremskritt_kostnader | [OECD Economic Outlook 2026, issue 2: Adopting Artificial Intelligence](https://www.oecd.org/en/publications/oecd-economic-outlook-volume-2026-issue-2_7d1b78b8-en/full-report/adopting-artificial-intelligence-from-technological-promise-to-economic-gains_0eaa0e7c.html) | Konkret eksempel på forventede gevinster, investeringsrisiko og fordeling av infrastrukturkostnader. Fremgang må vurderes etter uttalte kriterier. |
| general:digital_infrastruktur_fysisk_infrastruktur | [OECD Economic Outlook 2026, issue 2: Adopting Artificial Intelligence](https://www.oecd.org/en/publications/oecd-economic-outlook-volume-2026-issue-2_7d1b78b8-en/full-report/adopting-artificial-intelligence-from-technological-promise-to-economic-gains_0eaa0e7c.html) | Datasentre og nettverk avhenger av bygninger, energitilførsel og fysisk nett. Skillet er analytisk, ikke gjensidig utelukkende. |
| general:globale_effekter_lokale_konsekvenser | [IPCC AR6 Synthesis Report: Summary for Policymakers](https://www.ipcc.ch/report/ar6/syr/summary-for-policymakers/) | Klimavirkninger illustrerer forholdet mellom global utvikling og lokal risiko; ikke en universell definisjon av alle globale effekter. |
| general:kunnskapsdrevet_byutvikling_markedstyrt_gentrifisering | [Brookings: Does innovation equal gentrification?](https://www.brookings.edu/articles/does-innovation-equal-gentrification/) | Innovasjonsdistrikter og gentrifisering kan overlappe, men innovasjon innebærer ikke nødvendigvis fortrengning. |
| general:gamle_kunnskapsakser_nye_innovasjonskorridorer | [Brookings: The Rise of Innovation Districts](https://www.brookings.edu/articles/rise-of-innovation-districts/) | Omforming av etablerte forskningsparker og nye byintegrerte innovasjonsmiljøer; polparet er en kontekstuell analytisk formulering, ikke en etablert generell teori. |

## Neste produksjonsport

Alle artikler er fortsatt redaksjonelle utkast. Før publisering kreves kontroll av den opprinnelige språkforekomstens kontekst, påstand-for-påstand-kildesamsvar, faglig klassifisering av grensekandidater, nettlesertest og CI. Kandidatstatus er ikke endret i dette dokumentet.

En global screening finner 3198 kandidat-ID-er uten eksakt normalisert polpar eller eksplisitt kandidatkobling. Tallet er ikke en verifisert produksjonsrestanse: synonymer, omvendte former, semantisk gjenbruk og redaksjonelle avvisninger må vurderes først. Fagfordelingen er overlappende og skal ikke summeres som unike par.

Ingen endring i produksjonsfilen eller i tidligere publisert innhold som del av denne etterkontrollen.
