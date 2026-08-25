# Licence mapping

Four kinds of material, licensed separately, because one blanket licence would
misdescribe at least two of them.

| Path | Material | Licence |
|---|---|---|
| `*.js`, `*.html`, `*.css`, `*.toml`, `tools/*.py`, `netlify/**` | code | [MIT](LICENSE) |
| `data/entries.json`, `data/systems.json`, `data/firms.json`, `data/geo.json`, `data/works.json` | derived datasets | [CC0 1.0](LICENSE-DATA) |
| `README.md`, and the editorial texts inside `app.js` (overview, method page, system descriptions) | editorial texts written for this site | [CC BY 4.0](LICENSE-CONTENT) |
| `vendor/pdf.min.mjs`, `vendor/pdf.worker.min.mjs` | pdf.js | Apache-2.0 (upstream) |
| `vendor/jspdf.umd.min.js` | jsPDF | MIT (upstream) |
| `vendor/leaflet/**` | Leaflet | BSD-2-Clause (upstream, see `vendor/leaflet/LICENSE.txt`) |

The derived datasets are compilations of facts established against the copy of
Volume I described in `data/works.json`; CC0 is a dedication of whatever rights
they could attract, so that nobody ever has to ask.

**None of this grants any right in the Encyclopedia itself.** *The United States
Holocaust Memorial Museum Encyclopedia of Camps and Ghettos, 1933–1945*, Volume I
(ed. Geoffrey P. Megargee, Indiana University Press, 2009) is in copyright; all
rights rest with the USHMM and Indiana University Press. No part of its text is in
this repository.
