/* app.js — router, data, views */
import * as C from "./corpus.js";
import { corpus } from "./corpus.js";
import { renderDialogue } from "./dialogue.js";

export const D = {};
const view = document.getElementById("view");

export const esc = s => String(s ?? "").replace(/[&<>"']/g, m =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
export const nf = n => new Intl.NumberFormat("en-GB").format(n);
export const short = (s, n) => (s || "").length > n ? s.slice(0, n - 1).trimEnd() + "…" : (s || "");
const el = h => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
/* Search folding for the register and the organization concordance. NFD
   strips the combining marks, but the letters that carry no decomposition —
   the Polish l-stroke above all — have to be folded by hand, or "Chelmek"
   never finds "Chełmek" and "Wroclaw" never finds "Wrocław". */
const FOLD = { "ł": "l", "ø": "o", "đ": "d", "ß": "ss", "æ": "ae", "œ": "oe", "þ": "th" };
export const norm = s => String(s ?? "").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[łøđßæœþ]/g, c => FOLD[c]);
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const WORKCOLOR = { parta: "#c9a227", partb: "#7fa9c9" };
export const wc = id => WORKCOLOR[id] || "#8a7d6a";
export const workOf = id => (D.works || []).find(w => w.id === id) || {};

const SECTION_LABEL = {
  early: "Early camps 1933–1939", wvha: "IKL / WVHA camps", youth: "Youth camps",
  front: "Front matter", apparatus: "Apparatus",
};

/* --------------------------------------------------------------- boot */
async function boot() {
  const names = ["works", "entries", "systems", "firms", "geo"];
  const res = await Promise.all(names.map(n => fetch(`data/${n}.json`).then(r => r.json())));
  names.forEach((n, i) => D[n] = res[i]);
  D.body = D.entries.filter(e => !e.roman && e.kind !== "apparatus");
  try { await C.restore(D.works, D.entries); }
  catch (e) { console.warn("restore failed", e); }
  refreshUnlockBadge();
  window.addEventListener("hashchange", route);
  route();
}

const ROUTES = {
  overview: viewOverview, register: viewRegister, systems: viewSystems,
  firms: viewFirms, map: viewMap, concordance: viewConcordance,
  method: viewMethod, dialogue: a => renderDialogue(view, a),
  privacy: viewPrivacy, imprint: viewImprint,
};
function route() {
  const h = (location.hash || "#/overview").slice(2).split("?")[0].split("/");
  const name = h[0] || "overview";
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("active", a.dataset.v === name));
  view.innerHTML = ""; window.scrollTo(0, 0);
  (ROUTES[name] || viewOverview)(h.slice(1));
}

/* ------------------------------------------------------------- pieces */
export function citeChip(cite) {
  if (!cite) return "";
  const entry = cite.entry ? `${esc(cite.entry)} · ` : "";
  return `<span class="cite" title="${entry ? esc(cite.entry) : ""}">${entry}${esc(cite.label)}</span>`;
}
export function lockedBox(text) {
  const b = el(`<div class="locked"><strong>Full text not shipped</strong>
    <p style="margin:.3rem 0 .9rem;font-size:.9rem">${esc(text)}</p>
    <button class="primary">Open from your own copy</button></div>`);
  b.querySelector("button").onclick = openUnlock;
  return b;
}
function entryRow(e, i) {
  const aka = e.aka && e.aka.length ? `<div class="fine">aka ${esc(e.aka.join(", "))}</div>` : "";
  const kind = { main: "main camp", system: "system", intro: "introduction", entry: "" }[e.kind] ?? "";
  return `<tr id="e${i}">
    <td>${esc(e.name)}${aka}</td>
    <td class="fine">${esc(e.system || "")}${kind ? ` · ${kind}` : ""}</td>
    <td class="mono" style="white-space:nowrap">p. ${e.page}</td>
    <td class="fine mono" style="white-space:nowrap">${e.part} · PDF ${e.pdf}</td>
    <td><a class="mini" href="#/concordance?q=${encodeURIComponent(e.name.replace(/\s*\(.*$/, ""))}">search</a></td>
  </tr>`;
}

/* ============================================================ OVERVIEW */
function viewOverview() {
  const nFirms = D.firms.filter(f => f.firm).length;
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Research apparatus</span>
      <h1>Volume I: the camps of the SS concentration-camp system</h1>
      <p class="lede">The first volume of the USHMM's <em>Encyclopedia of Camps and Ghettos, 1933–1945</em>
      documents the early camps of 1933–1939, the twenty-four main camps under the SS Inspectorate of
      Concentration Camps and the Business Administration Main Office (WVHA) with over a thousand subcamps,
      and the youth camps — 1,796 printed pages in two part-volumes. This apparatus indexes every entry by
      its page, resolves the organizations and enterprises named in the volume to the camps that name them,
      and lets you put questions to your own copy with the evidence attached.</p>
    </div>

    <div class="grid g4" style="margin-bottom:1.6rem">
      <div class="kpi"><b>${nf(D.body.filter(e => e.kind === "entry").length)}</b><span>camp entries</span></div>
      <div class="kpi"><b>${nf(D.body.filter(e => e.kind === "main").length)}</b><span>main camps</span></div>
      <div class="kpi"><b>${nf(D.systems.length)}</b><span>camp systems</span></div>
      <div class="kpi"><b>${nf(D.firms.length)}</b><span>organizations</span></div>
      <div class="kpi"><b>${nf(nFirms)}</b><span>of them enterprises</span></div>
      <div class="kpi"><b>1,722</b><span>PDF pages indexed</span></div>
    </div>

    <div class="grid g2" style="margin-bottom:2rem">
      <div class="card">
        <span class="tag">What is here without anything further</span>
        <h3>The register, the concordances, the map</h3>
        <p style="font-size:.92rem;color:var(--fg2)">Every entry of Volume I with its printed page and PDF
        page in both part-volumes; the camp systems in overview; the full organization index resolved to
        camp entries, so that forced-labor sites of a particular firm or industry can be found directly; and
        the main camps on a map. All of it is derived data — none of the Encyclopedia's text is here.</p>
        <p><a class="btn" href="#/register">Open the register →</a>
           <a class="btn" href="#/firms">Search organizations →</a></p>
      </div>
      <div class="card" id="unlockCard">
        <span class="tag">What needs your own copy</span>
        <h3>The full text of the two part-volumes</h3>
        <p style="font-size:.92rem;color:var(--fg2)">The Encyclopedia is in copyright. The USHMM offers
        Volume I as free PDF downloads on its website; open those files here and the concordance,
        page-exact citation of hits and the evidence mode of the dialogue work across all 1,722 pages —
        entirely in your browser.</p>
        <div id="unlockCardState"></div>
        <button class="primary" id="startUnlock">Open from your own copies</button>
      </div>
    </div>

    <h2>The camp systems</h2>
    <div class="grid g3" id="syslist" style="margin-bottom:2.4rem"></div>
  </div>`));

  const sl = view.querySelector("#syslist");
  for (const s of D.systems) {
    const card = el(`<div class="workcard">
      <h3>${esc(s.name)}</h3>
      <p class="fine" style="margin:0">${s.mains ? `${s.mains} main camp${s.mains > 1 ? "s" : ""} · ` : ""}${nf(s.entries)} entries · pp. ${s.from}–${s.to}</p>
    </div>`);
    card.onclick = () => location.hash = `#/register/${encodeURIComponent(s.name)}`;
    sl.append(card);
  }
  view.querySelector("#startUnlock").onclick = openUnlock;
  refreshUnlockCard();
}

/* ============================================================ REGISTER */
function viewRegister(args) {
  const preSystem = args && args[0] ? decodeURIComponent(args[0]) : "";
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Entry register</span>
      <h1>Every entry of Volume I, with its page</h1>
      <p class="lede">The register is derived from the volume's own table of contents and verified against
      the body text. Each row gives the printed page (the citable one) and the PDF page of the 2016 USHMM
      distribution. Volume I is cited by page: <span class="mono">Megargee (ed.), Encyclopedia of Camps and
      Ghettos, vol. I (2009), p. n.</span></p>
    </div>
    <div class="toolrow">
      <input id="q" type="search" placeholder="Search camps by name or aka … e.g. Gleiwitz, Kemna, Ohrdruf" style="flex:1">
      <select id="sys"><option value="">all systems</option>${D.systems.map(s =>
        `<option${s.name === preSystem ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
      <select id="kind">
        <option value="">all kinds</option><option value="entry">camp entries</option>
        <option value="main">main camps</option><option value="system">system overviews</option>
        <option value="intro">introductions</option>
      </select>
    </div>
    <p class="fine" id="count"></p>
    <div style="overflow-x:auto"><table class="reg" id="tbl">
      <thead><tr><th>Entry</th><th>System</th><th>Printed</th><th>In the PDF</th><th></th></tr></thead>
      <tbody></tbody></table></div>
  </div>`));

  const q = view.querySelector("#q"), sys = view.querySelector("#sys"),
        kind = view.querySelector("#kind"), tb = view.querySelector("#tbl tbody"),
        count = view.querySelector("#count");
  function draw() {
    const needle = norm(q.value.trim());
    const rows = [];
    D.entries.forEach((e, i) => {
      if (e.roman || e.kind === "apparatus") return;
      if (sys.value && e.system !== sys.value) return;
      if (kind.value && e.kind !== kind.value) return;
      if (needle && !norm(e.name + " " + (e.aka || []).join(" ")).includes(needle)) return;
      rows.push([e, i]);
    });
    count.textContent = `${nf(rows.length)} of ${nf(D.body.length)} entries` +
      (rows.length > 400 ? " — first 400 shown, narrow the search for the rest" : "");
    tb.innerHTML = rows.slice(0, 400).map(([e, i]) => entryRow(e, i)).join("");
  }
  q.oninput = debounce(draw, 120); sys.onchange = draw; kind.onchange = draw;
  draw();
}

/* ============================================================= SYSTEMS */
function viewSystems() {
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Camp systems</span>
      <h1>The structure of Volume I</h1>
      <p class="lede">Section I documents the early camps of 1933–1939, run by SA, SS, police and local
      authorities before the centralised system existed. Section II is the core: the main camps under the
      Inspectorate of Concentration Camps, later the WVHA's Office Group D, each followed by its subcamps.
      Section III documents the three youth camps. The counts below are entries in this register, not
      camps that ever existed — the volume's editors state the difference carefully.</p>
    </div>
    <div class="grid g2" id="sl"></div>
  </div>`));
  const sl = view.querySelector("#sl");
  for (const s of D.systems) {
    const geo = D.geo.camps.filter(g => {
      const e = C.entryFor(g.page);
      return e && e.system === s.name;
    });
    sl.append(el(`<div class="card">
      <h3 style="margin-bottom:.2rem">${esc(s.name)}</h3>
      <p class="fine" style="margin:0">${s.mains ? `${s.mains} main camp${s.mains > 1 ? "s" : ""} · ` : ""}${nf(s.entries)} entries · printed pp. ${s.from}–${s.to}</p>
      <p style="margin:.6rem 0 0"><a class="btn" href="#/register/${encodeURIComponent(s.name)}">Entries →</a>
      ${geo.length ? `<a class="btn" href="#/map">On the map →</a>` : ""}</p>
    </div>`));
  }
}

/* =============================================================== FIRMS */
function viewFirms() {
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Organizations and enterprises</span>
      <h1>Who is named in the camp entries</h1>
      <p class="lede">Volume I's own index of organizations and enterprises, resolved against the entry
      register: every organization the volume names, and the camp entries in which it is named. For
      forced-labor research this answers the question the printed index cannot: <em>at which camps does a
      given firm or industry appear?</em> A page reference proves a mention on that page — what the mention
      says stands only in the text itself, so verify against your copy before drawing conclusions.</p>
    </div>
    <div class="toolrow">
      <input id="q" type="search" placeholder="Search organizations … e.g. Siemens, HASAG, Schichau, Bergbau, Flugzeug" style="flex:1">
      <label class="chk"><input type="checkbox" id="onlyFirms"> enterprises only</label>
      <select id="sort"><option value="camps">most camps first</option><option value="name">alphabetical</option></select>
    </div>
    <p class="fine" id="count"></p>
    <div id="list"></div>
  </div>`));

  const q = view.querySelector("#q"), only = view.querySelector("#onlyFirms"),
        sort = view.querySelector("#sort"), list = view.querySelector("#list"),
        count = view.querySelector("#count");
  function draw() {
    const needle = norm(q.value.trim());
    let rows = D.firms.filter(f =>
      (!only.checked || f.firm) &&
      (!needle || norm(f.name).includes(needle)));
    rows.sort(sort.value === "name"
      ? (a, b) => a.name.localeCompare(b.name)
      : (a, b) => b.camps.length - a.camps.length || a.name.localeCompare(b.name));
    count.textContent = `${nf(rows.length)} organizations` +
      (rows.length > 200 ? " — first 200 shown, narrow the search for the rest" : "");
    list.innerHTML = "";
    for (const f of rows.slice(0, 200)) {
      const d = el(`<details class="firmrow">
        <summary><span>${esc(f.name)}</span>
          ${f.firm ? '<span class="chip on" style="pointer-events:none">enterprise</span>' : ""}
          <span class="fine">${f.camps.length} camp entr${f.camps.length === 1 ? "y" : "ies"}</span></summary>
        <ul class="firmcamps">${f.camps.map(c => {
          const e = D.entries[c.e];
          return `<li><a href="#/register/${encodeURIComponent(e.system || "")}">${esc(e.name)}</a>
            <span class="fine">${esc(e.system || "")} · mentioned on p. ${c.pp.join(", p. ")}</span></li>`;
        }).join("")}</ul>
      </details>`);
      list.append(d);
    }
  }
  q.oninput = debounce(draw, 120); only.onchange = draw; sort.onchange = draw;
  draw();
}

/* ================================================================= MAP */
let MAP = null;
function viewMap() {
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Map</span>
      <h1>The main camps of Volume I</h1>
      <p class="lede">The twenty-five main camps and three youth camps, at the accuracy of the present-day
      memorial site or town. The base imagery comes from NASA GIBS — the public tile services behind NASA
      Worldview — with a reference layer of present-day borders and place names. Present-day imagery of
      historical sites is orientation, not evidence: it shows the landscape as it is now. The subcamps —
      over a thousand entries — are not yet geocoded; their register is <a href="#/register">here</a>.</p>
    </div>
    <div id="campMap" class="camp-map"></div>
    <p class="fine" style="margin-top:.6rem">Imagery: NASA GIBS / EOSDIS Worldview (VIIRS corrected
    reflectance, ~250 m) · borders and names: NASA reference layers. Tiles are requested from
    <span class="mono">gibs.earthdata.nasa.gov</span> only while this map is open — the
    <a href="#/privacy">privacy notice</a> describes exactly that request. Coordinates are curated for this
    site (CC0) and mark the memorial site or town, not a surveyed perimeter.</p>
  </div>`));

  if (typeof L === "undefined") {
    view.querySelector("#campMap").innerHTML =
      '<p class="fine" style="padding:1rem">Leaflet failed to load; the map is unavailable, the register is not.</p>';
    return;
  }
  if (MAP) { MAP.remove(); MAP = null; }
  const map = L.map(view.querySelector("#campMap"), { minZoom: 3, maxZoom: 9, scrollWheelZoom: false });
  MAP = map;
  map.fitBounds([[44.0, -1.5], [60.5, 30.5]]);

  // GIBS daily imagery: yesterday's mosaic is complete, today's often is not.
  const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const GIBS_WMTS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
  const GIBS_WMS = "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi";
  const trueColor = L.tileLayer(
    `${GIBS_WMTS}/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
    { maxNativeZoom: 9, maxZoom: 9, attribution: "Imagery: NASA GIBS / EOSDIS Worldview" });
  const reference = L.tileLayer.wms(GIBS_WMS, {
    layers: "Reference_Labels_15m,Reference_Features_15m",
    format: "image/png", transparent: true,
  });
  trueColor.addTo(map); reference.addTo(map);

  for (const g of D.geo.camps) {
    const part = g.page >= 861 ? "B" : "A";
    const pdf = part === "A" ? g.page + 40 : g.page - 838;
    const m = L.circleMarker([g.lat, g.lon], {
      radius: g.youth ? 5 : 7, weight: 2,
      color: g.youth ? "#9db8a4" : "#c9a227",
      fillColor: g.youth ? "#9db8a4" : "#c9a227", fillOpacity: .55,
    }).addTo(map);
    m.bindPopup(`<strong>${esc(g.name)}</strong><br>${esc(g.place)}<br>
      <span class="mono">Enc. I, p. ${g.page}</span> · Part ${part}, PDF p. ${pdf}<br>
      <a href="#/register">open the register</a>`);
  }
}

/* ========================================================= CONCORDANCE */
function viewConcordance() {
  const pre = new URLSearchParams((location.hash.split("?")[1] || "")).get("q") || "";
  view.append(el(`<div>
    <div class="viewhead">
      <span class="tag">Concordance</span>
      <h1>Search your copy, cite the page</h1>
      <p class="lede">Keyword in context across the part-volumes open on this device. Every hit carries the
      entry it falls in and the printed page — the citable one — alongside the PDF page. The search runs
      entirely in your browser.</p>
    </div>
    <div id="lockhint"></div>
    <div class="toolrow">
      <input id="q" type="search" placeholder='e.g. "I.G. Farben", Todesmarsch, aircraft parts, Krupp' style="flex:1" value="${esc(pre)}">
    </div>
    <div id="dist" style="margin:.4rem 0"></div>
    <div id="hits"></div>
  </div>`));

  const open = C.openIds();
  if (!open.length) {
    view.querySelector("#lockhint").append(lockedBox(
      "Neither part-volume is open on this device yet. The register and the organization concordance work regardless; the full-text concordance needs your own copy."));
  } else if (open.length === 1) {
    view.querySelector("#lockhint").append(lockedBox(
      `Only ${workOf(open[0]).kurz} is open; hits cover half the volume until the other part is opened.`));
  }

  const q = view.querySelector("#q"), hits = view.querySelector("#hits"), dist = view.querySelector("#dist");
  function draw() {
    const needle = q.value.trim();
    hits.innerHTML = ""; dist.innerHTML = "";
    if (needle.length < 3) return;
    const counts = C.hitCounts(needle);
    dist.innerHTML = D.works.map(w => {
      const n = counts[w.id];
      return `<span class="chip" style="pointer-events:none">${esc(w.kurz)}: ${n === null ? "locked" : nf(n)}</span>`;
    }).join(" ");
    const rows = C.kwic(needle, { limit: 300 });
    hits.innerHTML = rows.length
      ? rows.map(h => `<div class="kwicrow">
          <div class="kwic"><span>${esc(h.l)}</span><mark>${esc(h.k)}</mark><span>${esc(h.r)}</span></div>
          <div class="fine">${citeChip(h.cite)} · ${esc(workOf(h.work).kurz)}, PDF p. ${h.page + 1}</div>
        </div>`).join("")
      : `<p class="fine">No hits in the open part-volumes.</p>`;
  }
  q.oninput = debounce(draw, 250);
  if (pre) draw();
}

/* ============================================================== METHOD */
function viewMethod() {
  view.append(el(`<div>
    <div class="viewhead"><span class="tag">Method</span>
      <h1>Method, sources and limits</h1>
      <p class="lede">What was built from what, and where it will mislead you if you do not read this page.</p></div>

    <div class="panel"><h2>The source</h2>
      <p class="readable"><em>The United States Holocaust Memorial Museum Encyclopedia of Camps and Ghettos,
      1933–1945</em>, Volume I: <em>Early Camps, Youth Camps, and Concentration Camps and Subcamps under the
      SS-Business Administration Main Office (WVHA)</em>, ed. Geoffrey P. Megargee (Bloomington: Indiana
      University Press in association with the United States Holocaust Memorial Museum, 2009), two
      part-volumes, 1,796 printed pages. The reference files are the PDFs the USHMM distributes on its own
      website: Part A with 900 PDF pages, Part B with 822.</p></div>

    <div class="panel"><h2>The page anchors</h2>
      <p class="readable">The printed folio appears in the production footer of every body page of those
      PDFs, which makes the mapping checkable rather than assumed: <strong>Part A prints page n on PDF page
      n + 40</strong> (printed 1–860), <strong>Part B on PDF page n − 838</strong> (printed 861–1660). The
      build tool samples folios across both files on every run and refuses to write data if the offset ever
      fails to hold. A different printing or scan of Volume I will search fine, but its PDF pages will not
      line up with these anchors — the printed page numbers remain correct for any copy.</p></div>

    <div class="panel"><h2>The entry register</h2>
      <p class="readable">Derived from the volume's own table of contents (printed pp. XI–XXIV), joined
      across line wraps, cleaned of typesetting artefacts, and classified: 1,107 register rows, of which
      1,052 are camp entries, 25 main-camp chapters, and the rest system overviews, section introductions
      and apparatus. Every camp entry was verified by looking for its headword on its target page;
      98.9% were found. The remainder are chapter-opener pages that carry only a photograph and caption,
      and headwords of fewer than four letters, which the check skips — their anchors are still exact,
      because the offsets are. Diacritics that the 2009 typesetting encodes as separate glyphs
      (Bliżyn, Chełmek, Mežaparks) are restored by a fixed table; a residue of unusual names may still
      carry a stray mark.</p>
      <p class="readable">An entry's anchor is the page on which it <em>begins</em>. Short entries share
      pages; a citation resolved through this register names the entry a page most plausibly belongs to,
      which for the first lines of a page can be the previous entry. Check the headline of the page before
      citing an attribution.</p></div>

    <div class="panel"><h2>The organization concordance</h2>
      <p class="readable">Volume I closes with an index of organizations and enterprises (printed
      pp. 1639–1660). This site resolves each of its page references against the entry register and stores
      the result: organization → camp entries, with the pages kept as citations. It is a transformation
      into a different instrument — the printed index answers "on which pages is X named", this concordance
      answers "at which camps" — and it is what makes industry-directed search possible.</p>
      <p class="readable">Its limits are the index's plus the transformation's. Cross-reference-only lines
      ("A8 — see Daimler-Benz AG") carry no pages and are dropped; follow the target name instead. The
      printed index italicises references to photographs and captions, a distinction the text layer does
      not preserve, so a "mention" here may be a caption. The <em>enterprise</em> flag is a wordlist
      heuristic over names (AG, GmbH, Werke, Fabrik, mine, …) meant as a filter, not a judgement — a
      government office running a quarry is not flagged, a bank is. And an organization being named in a
      camp entry does not by itself establish that it used forced labor there: the sentence might name a
      postwar trial, a predecessor firm, or a nearby plant. The concordance finds the page; the finding is
      in the text.</p></div>

    <div class="panel"><h2>The map</h2>
      <p class="readable">Coordinates are curated for this site and mark the present-day memorial site or
      the town, at roughly hundred-metre to town-level accuracy — not surveyed camp perimeters. Only the
      main camps and youth camps are placed; geocoding the thousand-plus subcamps from the entries' own
      location descriptions is the register's next stage, not this one. The base imagery is present-day
      NASA satellite imagery, chosen because it is public, keyless and sober; it shows the landscape now,
      and nothing about it is historical evidence.</p></div>

    <div class="panel"><h2>The full-text layer and the dialogue</h2>
      <p class="readable">Text extraction happens in your browser with pdf.js and inherits every quirk of
      the source PDFs: ligatures, soft hyphens, production footers (removed where recognised), and the
      occasional mis-ordered caption. The concordance searches exact word forms — German, Polish and
      English spellings are all present in the volume, and "Auschwitz" will not find "Oświęcim". The
      dialogue answers only from passages a BM25 retrieval selects from your open copies, with a citation
      required on every claim; it is a language model and can misread a passage — every citation it gives
      can and should be checked against the page it names. For the history itself, the volume's own
      introductions (printed pp. 3–16 and 183–196) remain the authority this apparatus points at.</p></div>

    <div class="panel"><h2>Reuse</h2>
      <p class="readable">Code MIT; the derived datasets (entry register, organization concordance,
      coordinates) CC0; editorial texts written for this site CC BY 4.0. None of this grants any right in
      the Encyclopedia itself. The mapping is in the repository's LICENSES.md.</p></div>
  </div>`));
}

/* ============================================================ PRIVACY */
function viewPrivacy() {
  view.append(el(`<div>
    <div class="viewhead"><span class="tag">Privacy</span>
      <h1>Privacy notice</h1>
      <p class="lede">What this site does with data, stated at the level of detail at which it is
      actually true. Every claim below describes code you can read in this page's source.</p></div>

    <div class="panel"><h2>Who is responsible</h2>
      <p class="readable">This site is operated by a private individual from the United States; the
      details are in the <a href="#/imprint">legal notice</a>. It is a personal research project,
      not operated on behalf of any institution, employer, publisher or museum, and no data
      from it is passed to one.</p>
      <p class="readable">Because the site is reachable from the European Economic Area, this notice is
      written to satisfy the General Data Protection Regulation as well as United States law. Where the
      GDPR applies to a reader, the operator is the controller within the meaning of Article 4(7).</p>
    </div>

    <div class="panel"><h2>What this site is, technically</h2>
      <p class="readable">A set of static files with one server function. There are no user accounts, no
      login, no contact form and no newsletter. The site sets <strong>no cookies whatsoever</strong> and
      uses no analytics, tag manager, advertising, A/B-testing or session-recording service. Its libraries
      — pdf.js for reading PDFs, Leaflet for the map, jsPDF for exports — are served from this site itself,
      as are all fonts and data files. With one exception, described next, opening any page of this site
      contacts exactly one host: the one in your address bar.</p>
    </div>

    <div class="panel"><h2>The map tiles — the one third-party request</h2>
      <p class="readable">The <a href="#/map">map view</a> loads its base imagery as map tiles from
      <span class="mono">gibs.earthdata.nasa.gov</span>, a service of the United States government (NASA
      EOSDIS). This happens only while the map view is open, and it is the only page that contacts any
      third party. What NASA's servers receive is what any tile request carries: your IP address, the tile
      coordinates of the map area you are viewing, and your browser's user-agent string. No account, no
      key and no cookie are involved. If you do not open the map, no such request is made. Where the GDPR
      applies, the legal basis is Article 6(1)(f): the legitimate interest in displaying the map you
      navigated to, with a keyless public service chosen precisely because it involves no tracking
      infrastructure.</p>
    </div>

    <div class="panel"><h2>Server logs</h2>
      <p class="readable">The site is hosted by Netlify. Like any web server, Netlify's infrastructure
      records the requests it serves — typically IP address, timestamp, the URL requested, HTTP status,
      the amount of data transferred, and the browser's user-agent and referrer strings. This is technically
      unavoidable in delivering a website and is the only server-side collection that takes place. It is
      used to operate and secure the service, not to build profiles, and the operator of this site does not
      analyse it. Where the GDPR applies, the legal basis is Article 6(1)(f): the legitimate interest in
      delivering a functioning, secure website. Retention follows Netlify's own periods.</p>
      <p class="readable">The site is operated and hosted in the United States. For readers in the European
      Economic Area this means their request data are processed outside the EEA, by the operator and by
      Netlify Inc. as hosting provider.</p>
    </div>

    <div class="panel"><h2>Text stored on your own device</h2>
      <p class="readable">The Encyclopedia is in copyright and is not shipped with this site. Its full-text
      functions work only on a copy you open yourself. When you do, the following happens entirely inside
      your browser: pdf.js reads the file's text layer, the site identifies which part-volume it is, and it
      stores the extracted text — together with the file name and the time you opened it — in your
      browser's own <strong>IndexedDB</strong> database, named <span class="mono">camps-encyclopedia</span>.</p>
      <p class="readable">Three things follow, and they are worth being exact about. The PDF itself is never
      uploaded, and neither is the extracted text: it is written to your device, not to any server. But this
      storage is <strong>persistent</strong> — it survives closing the tab, closing the browser and restarting
      the computer, and it will still be there on your next visit. And it is stored unencrypted, like all
      browser storage, so on a shared or public machine another person with access to that browser profile
      could read it.</p>
      <p class="readable">You can delete it at any time. Open the button in the top right: the status table
      offers <em>Remove</em> for a single part, and <em>Clear all stored text</em> empties the database
      entirely. Clearing site data for this domain in your browser settings has the same effect. Nothing on
      the server is affected, because nothing was ever there.</p>
    </div>

    <div class="panel"><h2>The dialogue module — what actually leaves your device</h2>
      <p class="readable">Apart from the map tiles, everything else on this site runs locally. The dialogue
      is the one function that sends content outward, and it does so only when you submit a question. What
      is sent is precisely this:</p>
      <ul style="color:var(--fg2);font-size:.93rem">
        <li>your question, truncated at 4,000 characters;</li>
        <li>at most twenty passages retrieved for that question, each truncated at 2,600 characters,
          together with their citation labels;</li>
        <li>at most the last six turns of the current dialogue, each truncated at 1,600 characters, so that
          follow-up questions make sense.</li>
      </ul>
      <p class="readable">The whole volume is never transmitted, and no part is transmitted merely because
      you have opened it — only the passages the retrieval step selects for the question in front of you.
      Where those passages come from a copy you opened yourself, text from your own file does leave your
      device at that moment. That is inherent to asking a question about it, and it is worth knowing before
      you ask.</p>
      <p class="readable">The request goes to Anthropic's language model through Netlify's AI Gateway, which
      means two recipients: Netlify Inc. and Anthropic PBC, both in the United States. The answer is returned
      to your browser and is not written to any storage by this site — the server function keeps no log, no
      database and no copy, and its responses carry
      <span class="mono">cache-control: no-store</span>. Where the GDPR applies, the legal basis is
      Article 6(1)(b) and (f): performing the function you asked for. If you would rather send nothing at all,
      use the register, the concordances and the map instead — apart from the tiles, they never leave your
      browser.</p>
      <p class="readable">Do not paste personal information, confidential material or anything concerning
      identifiable third parties into the question field. Nothing in this site's design requires it, and the
      operator has no way to retrieve or delete it once sent.</p>
    </div>

    <div class="panel"><h2>What this site does not do</h2>
      <ul style="color:var(--fg2);font-size:.93rem">
        <li>No cookies, no local or session storage beyond the IndexedDB you fill yourself, no
          fingerprinting, no pixels, no beacons.</li>
        <li>No analytics of any kind, first-party or third-party.</li>
        <li>No profiles, no automated decision-making, no advertising.</li>
        <li>No sale of personal information, and no sharing of it for cross-context behavioural advertising.</li>
        <li>No third-party requests except the NASA map tiles described above, and none at all outside the
          map view.</li>
      </ul>
    </div>

    <div class="panel"><h2>Rights of readers in the European Economic Area</h2>
      <p class="readable">Where the GDPR applies, you have the right of access (Art. 15), rectification
      (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20), and the
      right to object to processing based on legitimate interests (Art. 21). Requests go to the address in the
      <a href="#/imprint">legal notice</a>. You also have the right to lodge a complaint with a supervisory
      authority under Article 77.</p>
      <p class="readable">In practice the answer to most such requests is short, because there is little to
      answer with: apart from the server logs described above, this site holds nothing about you. The text
      from your own copy is under your control, on your own device, and is deleted with one button.</p>
      <p class="readable">No representative in the Union has been designated under Article 27. The operator
      relies on the exemption in Article 27(2)(a): the processing here is occasional, involves no large-scale
      processing of special categories of data, and is unlikely to result in a risk to the rights and freedoms
      of natural persons. If that assessment ever ceases to hold, a representative will be designated and named
      here.</p>
    </div>

    <div class="panel"><h2>Notice for California residents</h2>
      <p class="readable">This section is provided under the California Online Privacy Protection Act
      (CalOPPA, Cal. Bus. &amp; Prof. Code §§ 22575–22579).</p>
      <p class="readable"><strong>Categories of personally identifiable information collected.</strong>
      Internet or other network activity information, in the form of the server request logs described above
      (including IP address, browser type and pages requested). No name, postal address, email address,
      telephone number, social security number or physical characteristics are collected, because the site
      has no field in which to enter them. Text you submit in the dialogue is transmitted to the model
      provider to produce an answer and is not retained by this site.</p>
      <p class="readable"><strong>Third parties with whom information is shared.</strong> The hosting
      provider (Netlify Inc.); for dialogue requests only, the model provider (Anthropic PBC); and for the
      map view only, NASA's tile service as described above. No information is sold, rented or shared for
      marketing purposes.</p>
      <p class="readable"><strong>Review and change of information.</strong> The site maintains no user
      accounts or stored profiles, so there is no record to review or amend. Text held on your own device can
      be deleted at any time with <em>Remove</em> or <em>Clear all stored text</em>.</p>
      <p class="readable"><strong>Do Not Track.</strong> This site does not track its visitors over time or
      across third-party websites, and it therefore does not change its behaviour in response to a Do Not
      Track signal — there is no tracking to switch off.</p>
      <p class="readable"><strong>Changes to this notice.</strong> Material changes will be posted on this
      page with a revised effective date below. The site has no mailing list through which to notify you
      individually.</p>
    </div>

    <div class="panel"><h2>Children</h2>
      <p class="readable">This is a scholarly research instrument addressed to adult readers. It documents
      historical atrocity soberly and without graphic imagery, but it is not directed to children, and it
      knowingly collects no information from them.</p>
    </div>

    <div class="panel"><h2>Changes</h2>
      <p class="readable">Effective 25 August 2026. Where this notice and the site's behaviour ever diverge,
      the notice is wrong and will be corrected — the description is meant to follow the code, not the other
      way round.</p>
    </div>
  </div>`));
}

/* ============================================================ IMPRINT */
function viewImprint() {
  view.append(el(`<div>
    <div class="viewhead"><span class="tag">Legal notice</span>
      <h1>Legal notice</h1>
      <p class="lede">Who operates this site, and how to reach them.</p></div>

    <div class="panel"><h2>Operator</h2>
      <p class="readable">
        Dr. Pantaleon Fassbender<br>
        16751 NE 5th Street<br>
        Williston, FL 32696<br>
        United States
      </p>
      <p class="readable">Email: <a href="mailto:pantaleonfassbender@gmail.com">pantaleonfassbender@gmail.com</a></p>
      <p class="readable">This site is a personal research project, operated and hosted in the United States
      by a private individual, and not on behalf of any institution, employer, publisher or museum. It is
      not affiliated with, or endorsed by, the United States Holocaust Memorial Museum or Indiana University
      Press. There is no company behind it, and it carries no advertising and no sponsorship.</p>
      <p class="readable">Responsible for the content of this site: Dr. Pantaleon Fassbender, at the address
      above. How data are handled is set out separately in the <a href="#/privacy">privacy notice</a>.</p>
    </div>

    <div class="panel"><h2>Rights in the Encyclopedia</h2>
      <p class="readable">The <em>Encyclopedia of Camps and Ghettos, 1933–1945</em> is in copyright; all
      rights rest with the United States Holocaust Memorial Museum and Indiana University Press. This site
      reproduces none of its text: it holds derived data — page anchors, an organization concordance,
      coordinates — and editorial matter written for this site. The full account is in
      <a href="#/method">Method, sources and limits</a>. If you hold rights in the volume and consider
      anything here to exceed what derived data and scholarly citation permit, write to the address above
      and it will be dealt with promptly.</p>
    </div>

    <div class="panel"><h2>Liability for links</h2>
      <p class="readable">This site links to a small number of external resources. Their content is the
      responsibility of their respective operators. They were checked when the link was set; continuous
      monitoring without concrete evidence of a problem is not practicable, and any link will be removed
      promptly if such evidence appears.</p>
    </div>

    <div class="panel"><h2>No warranty</h2>
      <p class="readable">This is a research instrument offered free of charge and without warranty of any
      kind. Its registers, concordances and generated answers can be wrong; the limits are set out at length
      under <a href="#/method">Method, sources and limits</a>, and they are part of the tool rather than a
      disclaimer appended to it. Verify anything you intend to publish against the printed volume.</p>
    </div>
  </div>`));
}

/* ========================================================== UNLOCKING */
const modal = document.getElementById("unlockModal");
function openUnlock() { modal.hidden = false; drawUnlockTable(); }
function closeUnlock() { modal.hidden = true; }
document.getElementById("unlockBtn").onclick = openUnlock;
document.getElementById("closeUnlock").onclick = closeUnlock;
modal.addEventListener("click", e => { if (e.target === modal) closeUnlock(); });

const input = document.getElementById("pdfInput");
const drop = document.getElementById("drop");
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => {
  e.preventDefault(); drop.classList.remove("over");
  handleFiles([...e.dataTransfer.files]);
});
input.onchange = () => handleFiles([...input.files]);

/* PDFs whose front matter did not identify one part beyond doubt. */
let offen = [];

function seitenHinweis(id, n) {
  const w = workOf(id);
  return n === w.pdf_seiten ? "pagination matches the reference distribution"
    : `the reference distribution has ${nf(w.pdf_seiten)} pages and this file has ${nf(n)}, so PDF-page anchors may be offset (printed pages stay correct)`;
}

async function oeffnen(id, pages, filename, meldungen) {
  const vorher = corpus.works[id];
  const meta = await C.install(id, pages, filename);
  const w = workOf(id);
  if (vorher && vorher.meta.quelle !== filename)
    meldungen.push(`<span style="color:var(--warn)">${esc(w.titel)} was already open from ${esc(vorher.meta.quelle)}; ${esc(filename)} has replaced it.</span>`);
  meldungen.push(`<span style="color:var(--ok)">${esc(w.kurz)} — ${nf(pages.length)} pages read, ${esc(seitenHinweis(id, meta.n))}.</span>`);
}

async function handleFiles(files, zielId = null) {
  const st = document.getElementById("unlockState");
  const prog = document.getElementById("unlockProgress");
  const fill = document.getElementById("barFill");
  const ptxt = document.getElementById("progressText");
  const done = [];
  for (const file of files) {
    if (file.type && file.type !== "application/pdf") continue;
    st.className = "statebox"; st.textContent = "";
    prog.hidden = false; fill.style.width = "0%";
    ptxt.textContent = `Opening ${file.name} …`;
    try {
      const pages = await C.readPdf(file, (i, n) => {
        fill.style.width = (i / n * 100).toFixed(1) + "%";
        ptxt.textContent = `${file.name} — page ${i} of ${n}`;
      });
      const urteil = C.identify(pages);
      if (zielId) {
        if (urteil.id && urteil.id !== zielId)
          done.push(`<span style="color:var(--warn)">${esc(file.name)} reads like ${esc(workOf(urteil.id).kurz)}, but it has been opened as ${esc(workOf(zielId).kurz)} as you asked.</span>`);
        await oeffnen(zielId, pages, file.name, done);
      } else if (urteil.id) {
        await oeffnen(urteil.id, pages, file.name, done);
      } else {
        offen.push({ name: file.name, pages, ranked: urteil.ranked });
        done.push(`<span style="color:var(--warn)">${esc(file.name)}: the front matter does not identify Part A or Part B beyond doubt. Choose below — the file has been read already.</span>`);
      }
    } catch (e) {
      done.push(`<span style="color:var(--warn)">${esc(file.name)}: ${esc(e.message || String(e))}</span>`);
    }
  }
  prog.hidden = true;
  st.className = "statebox";
  st.innerHTML = done.join("<br>") || "Nothing to read.";
  drawChoices(st);
  refreshUnlockBadge(); refreshUnlockCard(); drawUnlockTable(); route();
}

function drawChoices(st) {
  offen.forEach(f => {
    const beste = (f.ranked.find(r => r.score > 0) || {}).id;
    const box = el(`<div class="choose">
      <span class="fine">${esc(f.name)} — ${nf(f.pages.length)} pages. Open as:</span>
      <select>${D.works.map(w =>
        `<option value="${w.id}"${beste === w.id ? " selected" : ""}>${esc(w.kurz)} (${nf(w.pdf_seiten)} pp.)</option>`).join("")}</select>
      <button class="primary">Open</button>
      <button class="ghost">Discard</button>
    </div>`);
    const sel = box.querySelector("select");
    const [ok, weg] = box.querySelectorAll("button");
    ok.onclick = async () => {
      const done = [];
      await oeffnen(sel.value, f.pages, f.name, done);
      offen = offen.filter(x => x !== f);
      st.innerHTML = done.join("<br>");
      drawChoices(st);
      refreshUnlockBadge(); refreshUnlockCard(); drawUnlockTable(); route();
    };
    weg.onclick = () => { offen = offen.filter(x => x !== f); box.remove(); };
    st.append(box);
  });
}

document.getElementById("forgetBtn").onclick = async () => {
  await C.forgetAll();
  offen = [];
  document.getElementById("unlockState").className = "statebox";
  document.getElementById("unlockState").textContent = "All locally stored text removed.";
  refreshUnlockBadge(); refreshUnlockCard(); drawUnlockTable(); route();
};

function drawUnlockTable() {
  const t = document.getElementById("unlockTable");
  if (!t || !D.works) return;
  t.innerHTML = D.works.map(w => {
    const open = C.isOpen(w.id);
    const rec = corpus.works[w.id];
    const quelle = rec
      ? `${nf(rec.meta.n)} pp. · ${esc(rec.meta.quelle)}${rec.meta.seitenOk ? ""
          : `<div class="fine" style="color:var(--warn)">expects ${nf(w.pdf_seiten)} pp. — check that this is the right part</div>`}`
      : `expects ${nf(w.pdf_seiten)} pp.`;
    return `<tr><td style="color:${wc(w.id)}">■</td>
      <td>${esc(w.kurz)}<div class="fine">printed pp. ${w.gedruckt_von}–${w.gedruckt_bis}</div></td>
      <td>${open ? '<span class="rights open">open</span>' : '<span class="rights cr">locked</span>'}</td>
      <td class="fine">${quelle}</td>
      <td class="rowact"><label class="mini">${rec ? "Replace" : "Choose file"}
           <input type="file" accept="application/pdf" data-open="${w.id}" hidden></label>
         ${rec ? `<button class="mini" data-forget="${w.id}">Remove</button>` : ""}</td></tr>`;
  }).join("");
  t.querySelectorAll("[data-open]").forEach(inp => inp.onchange = () => {
    const file = inp.files[0];
    inp.value = "";
    if (file) handleFiles([file], inp.dataset.open);
  });
  t.querySelectorAll("[data-forget]").forEach(b => b.onclick = async () => {
    await C.forget(b.dataset.forget);
    refreshUnlockBadge(); refreshUnlockCard(); drawUnlockTable(); route();
  });
}
function refreshUnlockBadge() {
  const n = C.openIds().length;
  const b = document.getElementById("unlockBtn");
  b.classList.toggle("on", n > 0);
  document.getElementById("unlockLabel").textContent = `${n} of 2 open`;
}
function refreshUnlockCard() {
  const box = document.getElementById("unlockCardState");
  if (!box) return;
  const open = D.works.filter(w => C.isOpen(w.id));
  box.innerHTML = open.length
    ? `<p class="fine" style="color:var(--ok)">✓ open: ${open.map(w => esc(w.kurz)).join(", ")}
       — ${nf(corpus._chunks.length)} passages indexed.</p>`
    : `<p class="fine">Neither part opened yet.</p>`;
}

boot();
