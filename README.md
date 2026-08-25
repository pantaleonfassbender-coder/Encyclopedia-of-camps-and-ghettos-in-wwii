# Camps of Volume I — a research apparatus for the USHMM Encyclopedia of Camps and Ghettos

A scholarly apparatus for Volume I of *The United States Holocaust Memorial Museum
Encyclopedia of Camps and Ghettos, 1933–1945* (ed. Geoffrey P. Megargee, Bloomington:
Indiana University Press in association with the USHMM, 2009): the early National
Socialist camps of 1933–1939, the twenty-four main camps under the SS Inspectorate of
Concentration Camps and the Business Administration Main Office (WVHA) with over a
thousand subcamps, and the youth camps — 1,796 printed pages in two part-volumes.

It is a working instrument, not a publication, built with the tooling of
[ignatian-research](https://github.com/pantaleonfassbender-coder/ignatian-research)
and opened here in case it is useful to others. It is not affiliated with, or endorsed
by, the United States Holocaust Memorial Museum or Indiana University Press.

---

## The rights position, first

The Encyclopedia is in copyright; all rights rest with the USHMM and Indiana University
Press. The USHMM distributes Volume I as freely downloadable PDFs on its own website —
a distribution that does not place the work in the public domain.

This repository therefore carries **no running text of the Encyclopedia at all**. What
it carries is derived data and editorial matter written for this site:

| What | Nature | Licence |
|---|---|---|
| `data/entries.json` | entry register: 1,107 rows (name, aka names, printed page, PDF page, part, section, camp system, kind), derived from the volume's own table of contents and verified against the body text | CC0 |
| `data/systems.json` | the camp systems with entry counts and page ranges | CC0 |
| `data/firms.json` | organization concordance: the 2,226 organizations of the volume's "Organizations and Enterprises Index", each resolved to the camp entries in which it is named, with the pages kept as citations | CC0 |
| `data/geo.json` | curated coordinates of the 25 main camps and 3 youth camps, at memorial-site or town accuracy | CC0 |
| `data/works.json` | the two part-volumes: extents, printed-page ranges, page offsets | CC0 |
| editorial texts (method page, introductions, this README) | written for this site | CC BY 4.0 |
| code | | MIT |

A register of facts — which entry begins on which page, which organization is named in
which entry — is a compilation of facts: laborious to establish, discovered rather than
invented. It is released under CC0 because a citation index others cannot build on is of
little use. None of this grants any right in the Encyclopedia itself; the concordance is
a transformation into a different instrument, not a facsimile of the printed index.

Full-text functions work against a copy **you** own. Your PDFs are read in the browser
by pdf.js, stored in that browser's IndexedDB, and never uploaded. Only the passages
local retrieval selects for a specific question are sent onward.

If you hold rights in the volume and consider anything here to exceed what derived data
and scholarly citation permit, write to the address in the site's legal notice and it
will be dealt with promptly.

---

## What a researcher gets

**An entry register with page anchors.** Every entry of Volume I with its printed page —
the citable one — and its PDF page in the 2016 USHMM distribution. The mapping is exact
and verified on every build: Part A prints page *n* on PDF page *n*+40, Part B on PDF
page *n*−838; the build tool samples the printed folios of both files and refuses to
write data if the offset ever fails to hold. 1,052 camp entries, 25 main-camp chapters,
searchable by name and aka, filterable by camp system.

**An organization and enterprise concordance.** The volume's own organization index
answers "on which pages is X named"; this concordance answers **"at which camps"** —
which is the question forced-labor research actually asks. Search for a firm (Siemens,
HASAG, Schichau) or an industry fragment (Bergbau, Flugzeug, Werft) and get the camp
entries in which it appears, each with its page citation. A heuristic *enterprise* flag
separates commercial firms from agencies, courts and parties. A mention proves a mention:
what it says — user of forced labor, postwar trial, neighboring plant — stands only in
the text itself.

**A map of the main camps** on NASA GIBS satellite imagery (public, keyless), with
curated coordinates at memorial-site accuracy. The subcamps are not yet geocoded; that
is the register's next stage.

**A concordance over your own copy.** Keyword in context across both part-volumes once
you have opened your own PDFs, every hit carrying the entry it falls in, the printed
page and the PDF page.

**A citation-bound dialogue.** Questions are answered only from passages retrieved from
your own copy, with a page citation required on every substantive claim. It is a
language model and can misread; every citation it gives can and should be checked.

---

## Limits

Set out in full on the site's *Method, sources and limits* page, and worth reading
before citing anything. In brief: an entry's anchor is the page on which it *begins*,
and short entries share pages; the organization index's italic distinction between text
and photo captions is not preserved in the text layer; cross-reference-only index lines
are dropped; the *enterprise* flag is a wordlist heuristic; coordinates mark the
memorial site or town, not a surveyed perimeter; and the volume's own introductions
remain the authority this apparatus points at.

---

## Running it

A static site with one Netlify Function. No build step, no dependencies — the folder
deploys as it stands.

```
python -m http.server 8000     # then open http://localhost:8000
```

Everything except the dialogue works locally: register, concordances, map and retrieval
all run in the browser. The map view is the one page that contacts a third party — it
loads its tiles from NASA's public GIBS service.

**The dialogue** calls `/.netlify/functions/dialogue`, which uses Netlify's **AI
Gateway**: Netlify injects `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL` into the
function, so no key of your own is needed and usage is billed in Netlify credits. It
requires at least one production deploy and AI features enabled for the team; set your
own `ANTHROPIC_API_KEY` to use your own Anthropic account instead. The model defaults
to `claude-sonnet-4-6` (`DIALOG_MODEL` to change it). Without any endpoint configured
the rest of the site is unaffected. **No key is stored in this repository.**

### Rebuilding the data

The build tools read the two source PDFs from a folder *outside* the repository
(default: the repository's parent) and write only derived JSON:

```
pip install pypdf
python tools/build-entries.py  [folder-with-the-two-PDFs]
python tools/build-firms.py    [folder-with-the-two-PDFs]
```

Expected files: `EncyclopediaVol-I_PartA.pdf` (900 pages) and
`EncyclopediaVol-I_PartB.pdf` (822 pages), as distributed by the USHMM. The PDFs are
never copied into the repository, and `.gitignore` refuses them.

```
index.html            shell and navigation
app.js                router, data, all views
corpus.js             pdf.js reading, identification, index, KWIC, BM25, page anchors
dialogue.js           dialogue module and PDF export
data/*.json           derived data (see the table above)
tools/                the two build scripts
vendor/               pdf.js 4.6.82, jsPDF 2.5.2, Leaflet 1.9 — vendored, no CDN
netlify/functions/    the dialogue function
```

## Citing the apparatus

Cite the volume, not this site, for anything historical: Megargee (ed.),
*Encyclopedia of Camps and Ghettos*, vol. I (2009), p. *n*. For the datasets:
Fassbender, *Camps of Volume I — entry register and organization concordance for the
USHMM Encyclopedia of Camps and Ghettos, Volume I*, 2026, CC0.
