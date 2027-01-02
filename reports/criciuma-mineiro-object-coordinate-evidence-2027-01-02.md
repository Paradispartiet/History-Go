# Criciúma — Monumento ao Mineiro: object-level digital map evidence

**Date:** 2027-01-02. **Scope:** K0 research only; one existing digitally open place.
**Decision:** object location is now corroborated well enough to propose a digital display-only marker. No marker activation in this report. No claim about a visitor entrance, public physical admission, GPS check-in, radius, or navigation.

## Existing record and conflicting candidates

- Canonical record: `data/places/by/america/brazil/criciuma/places_criciuma_01/criciuma_monumento_ao_mineiro.json`, exact Git blob `93b88ad9189acbbef60b45a23d6b487310be88e0` on inspected main. Stored candidate `-28.67788,-49.36900`, radius 45 m, `coordStatus: invalid`, `physicalVisitDisabled: true`. These fields remain unmodified.
- Earlier municipal tourism link `-28.6783175,-49.3691548` is not centered on the monument. Earlier regional Integratur point `-28.679132,-49.369856` is also rejected. OpenStreetMap unnamed way 921808181 is tagged historic=memorial, but is an octagon that outlines the round kiosk, not the rectangular concrete monument. Do not use any of these as the object.
- Previous evidence: `reports/criciuma-integratur-mineiro-mina-zanatta-2027-01-02.md` (Integratur source, explicit holds).

## New independent object identification

1. Ivanete de Mesquita Orsi Vieira, *Configuração e apropriação do espaço público: estudo de duas praças em Criciúma/SC* (UFSC master's dissertation, 2010). [Institutional record](https://repositorio.ufsc.br/handle/123456789/103312), [original PDF](https://repositorio.ufsc.br/bitstream/handle/123456789/103312/286697.pdf?isAllowed=y&sequence=1). Downloaded successfully, 109 PDF pages, 29,619,311 bytes, SHA-256 `eb318444e06ebbe6b79163fb282726101f55310312bd4e1f026c27100e5ce4ce`. **Printed p.73 / PDF page 74, figure 21**, explicitly labels and outlines the monument in an original north-up 1:1000 survey drawing. The outline is at the southeast end of the tree-covered Praça Nereu Ramos, between the named Shopping Center Della Giustina and Casa da Cultura, north of the junction with Rua Seis de Janeiro. Printed p.74 discusses the monument among the plaza's furniture. Printed p.81 / PDF page 82, figure 32, is the author's 2010 photograph of the monument being used for seating. The drawing is historical, not a modern geodetic survey; do not publish its image or infer a precise entrance from it.
2. José Gustavo Santos da Silva, Nilzo Ivo Ladwig and Teresinha Maria Gonçalves, *A qualidade do espaço das praças públicas centrais de Criciúma (SC): praça Nereu Ramos e do Congresso*, Espaço em Revista 23(2), pp.87–107 (2021). [Original PDF](https://periodicos.ufcat.edu.br/espaco/article/download/70253/37924/335114). Retrieved 21 pages, 948,242 B; SHA-256 `07c63b2e8918836229273482b4ecb2e7dfbc637527629e56c3f269fbd4197dd7`. Printed p.94 / PDF p.8, figure 2, is the authors' field photograph from 2019; it visibly distinguishes the rectangular horizontal concrete portico, stepped side wall and bronze figure from the kiosk. Text describes the 1971 relocation and the immediate proximity of the round kiosk. Extracted original embedded figure checked locally, 738×397, 64,065 B, SHA-256 `eaf6e5721e3ed0c2614fdc33c62a4f0b56bc7b0145ff5fb4b28c09cc8f21daac`. No republication of figure.
3. [Original project designer, Carneiro Arquitetos](https://carneiro.arq.br/mineiro.html), identifies the 1971 site and low platform with concrete portals evoking mining layers, and [municipal restoration report, 27 Nov 2025](https://criciuma.sc.gov.br/noticia/governo-de-criciuma-realiza-entrega-da-revitalizacao-do-monumento-ao-mineiro-na-praca-nereu-ramos/19309) identifies the same monument in Praça Etelvina Luz and rehabilitation of its concrete structure, landscaping and adjoining access. This confirms continuity of object identity, not an inspected route or entrance.
4. [Official OSM map extract](https://api.openstreetmap.org/api/0.6/map?bbox=-49.3704,-28.6795,-49.3685,-28.6777), 37,409 B, SHA-256 `fe8e46beaa10a865a0b31502519cda17c177008d44ef735ea81ab5007d022526`. Ways: Nereu Ramos 165773276 v5, Shopping Della 922223399 v2, nearby round unnamed memorial-tagged polygon 921808181 v1. OSM geometry is contextual corroboration only. The octagon's mean center is approximately -28.67831165,-49.36931518. It is within about 0.25 m of the manually read center of the obvious round kiosk roof in the aerial tile. The octagon does not depict the portal; label/tag alone is not enough.

## Direct current aerial observations

The high-resolution satellite view was read on 2027-01-02; acquisition date is not established. Google satellite slippy-map tile z20/x380489/y611543, [source tile](https://mt1.google.com/vt/lyrs=s&x=380489&y=611543&z=20), actual 256×256 JPEG, 11,369 B, SHA-256 `bd4fbce2ab3727f45cd85c49c9d0b409b7ce85358435ede8e2c2ce322be1748a`. Also inspected a 5×5 surrounding tile context (research only, no asset copying). The image visibly shows the circular roof northwest and a distinct low rectangular/L-shaped concrete platform to its southeast, between this plaza and the adjacent street frontage, matching the position and architectural form in Vieira figure 21 and the 2019 field photograph. The nearby unnamed octagon fits the circular roof, not the monument.

Independent Esri World Imagery tile [z18/y152885/x95122](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/152885/95122), 256×256 JPEG, SHA-256 `c53b4744268c8b047bd8da9a8409404e823f7e9d45a71a085d895288ceae968d` also visibly separates the round kiosk and small rectangular feature southeast of it. The z19/20 Esri layers had no local imagery, so they are not evidence. Esri z18 is lower resolution, used for corroboration rather than exact placement.

The chosen approximate visual center of the **main concrete structure**, not an entrance or exact statue foot, is pixel (186,146) in the Google z20 tile (mosaic pixel (698,658)). Standard Web Mercator inverse:
```
x_global = 380489 + 186/256
y_global = 611543 + 146/256
lon = 360*x_global/2^20 - 180
lat = degrees(atan(sinh(pi*(1 - 2*y_global/2^20))))
```
gives -28.678410684, -49.369219244. Ground sampling ~0.131 m/pixel; this is not survey accuracy. Partly obscured edge, aerial registration and object geometry leave an estimated few metres of uncertainty. Proposed **display-only** point rounded to `lat -28.678411, lon -49.369219`; it is about **62.8 m** from the current invalid historical marker, **12.1 m** from the municipal link, and **101.4 m** from the Integratur link. The OSM octagon center is about **14.5 m** northwest of the proposed point. The actual tiled image, 2010 labelled detailed plan, later field image and official restoration together establish the object; no nearest-roof or campus-center inference is involved.

## Release boundary

- Hold the actual change until specific digital-only authorization and fresh runtime/manifest review. Keep the existing canonical `lat/lon/r` history and all GPS, physical, access, navigation and check-in safeguards exactly as before; use an independently validated display-only field only where the existing runtime schema/policy permits it.
- Do not mark physical visits verified, infer an entrance from the visible structure, raise a GPS radius, or repurpose the old invalid marker. If the current display-only runtime whitelist requires a new specific row, apply only a source-backed bounded addition after authorization, with tests of old physical/GPS equivalence and ordinary digital opening.
- This research does not establish licensing for rehosting any aerial tile or photograph. Images, PDF figures and cartography remain reference/link-only. No copied source bytes in Git. Existing place texts, map motif, quizzes and Knowledge stay unchanged.

