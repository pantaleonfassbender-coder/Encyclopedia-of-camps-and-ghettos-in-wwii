/* corpus.js — local full-text layer for the USHMM Encyclopedia of Camps and
   Ghettos, Volume I (Megargee ed., Indiana University Press, 2009).

   The Encyclopedia is in copyright and no running text of it ships with this
   site. Full-text functions work only against a copy the reader owns: pdf.js
   reads the two part-volumes in the browser, the extracted text is kept in
   IndexedDB, and nothing is uploaded. What ships is derived data — the entry
   register with page anchors, the organization concordance — which applies
   directly, because the printed pagination of the 2016 USHMM PDF distribution
   is constant per part: Part A prints page n on PDF page n+40, Part B on PDF
   page n−838. */

const DB = "camps-encyclopedia", STORE = "text";

export const corpus = {
  works: {},        // id -> {pages:[], meta:{}}
  meta: null,       // works.json
  entries: null,    // entries.json — the register, ordered by printed page
  _idx: {},         // id -> Map token -> [pageIdx]
  _chunks: [],      // retrieval units across everything available
  _bm25: null,
};

/* ---------------------------------------------------------- IndexedDB */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (mode, fn) => idb().then(db => new Promise((res, rej) => {
  const st = db.transaction(STORE, mode).objectStore(STORE);
  const rq = fn(st);
  rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
}));
const dbGet = k => tx("readonly", s => s.get(k)).catch(() => null);
const dbPut = (k, v) => tx("readwrite", s => s.put(v, k));
const dbDel = k => tx("readwrite", s => s.delete(k));
const dbKeys = () => tx("readonly", s => s.getAllKeys()).catch(() => []);

/* ---------------------------------------------------------- normalise */
/* The f-ligatures often reach pdf.js with a spurious space inside the word
   ("Ofﬁ ce", "Denaziﬁ cation", "Pﬂ ege"), and the spacing combining marks and
   the Polish l-stroke are likewise separated from their base letter
   ("Chel /mek", "Z ˙ ydom"). Both are joined here before the plain substitutions
   below, or the word never matches a search for "Office" or "Chełmek". A
   following lowercase letter is required, so that a slash at a genuine word
   boundary is left alone. "ﬀ" is deliberately not joined: a word may end in
   "ff" ("staﬀ oﬃce"), whereas none ends in "fi", "fl", "ffi" or "ffl". */
const JOIN = [[/ﬁ (?=[a-z\u00e0-\u017e])/g, "fi"], [/ﬂ (?=[a-z\u00e0-\u017e])/g, "fl"],
  [/ﬃ (?=[a-z\u00e0-\u017e])/g, "ffi"], [/ﬄ (?=[a-z\u00e0-\u017e])/g, "ffl"]];
const MARK = { "˙": { z: "ż", Z: "Ż" }, "´": { z: "ź", n: "ń", s: "ś", c: "ć" },
  "˛": { e: "ę", a: "ą" }, "˘": { z: "ž", c: "č", s: "š", n: "ň", u: "ŭ" } };

const LIG = [...JOIN,
  [/ﬀ/g, "ff"], [/ﬁ/g, "fi"], [/ﬂ/g, "fl"], [/ﬃ/g, "ffi"], [/ﬄ/g, "ffl"],
  [/ﬅ/g, "ft"], [/ﬆ/g, "st"], [/­/g, ""], [/[‘’‚]/g, "'"],
  [/[“”„]/g, '"'], [/ /g, " "],
  // the 2009 typesetting reaches pdf.js with spacing combining marks and the
  // Polish l-stroke as a slash, with or without a space between the two; the
  // same table is applied in the build tools
  [/([lL]) ?[\/⁄](?=[a-z\u00e0-\u017e])/g, (_, c) => (c === "l" ? "ł" : "Ł")],
  [/([zZnsceau]) ?([˙´˛˘]) ?(?=[a-z\u00e0-\u017e])/g,
    (m, c, k) => (MARK[k] && MARK[k][c]) || m]];
export function normalize(s) {
  for (const [re, r] of LIG) s = s.replace(re, r);
  // drop the production footers ("34249_u04.indd 261 1/30/09 9:19:48 PM")
  s = s.replace(/34249_u[\w]+\.indd\s+\d+\s*/g, " ").replace(/\d{1,2}\/\d{1,2}\/09\s+\d{1,2}:\d{2}:\d{2} [AP]M/g, " ");
  return s;
}

const STOP = new Set(("the a an and or but of to in on at by for with from as is are was were be " +
  "been being it its this that these those he she they we you i his her their our your my me him " +
  "them us not no nor so such then than there here which who whom whose what when where while if " +
  "unless because shall should will would may might can could must let do does did done have has " +
  "had having more most much many other another same own also very just only even still yet upon " +
  "into unto out up down over under again further once all any both each few one two three about " +
  "after before between during camp camps subcamp prisoners prisoner also see").split(" "));

export function tokens(s) {
  return (s.toLowerCase().match(/[a-zà-žł][a-zà-žł0-9'\-]{1,}/g) || []);
}

/* ------------------------------------------------------- identification */
/* The two part-volumes of the 2016 USHMM distribution are typographically
   distinct: each carries its production unit names in the extractable text of
   nearly every page, and their extents differ by 78 pages. The common cues
   confirm that a file is this Encyclopedia at all; the unit marks and page
   counts separate Part A from Part B. */
const CUES = {
  parta: {
    titel: [/34249_u0?0_partA/i, /summary of contents/i],
    namen: [/megargee/i],
    marken: [/encyclopedia of camps and ghettos/i, /early national socialist\s+concentration camps/i,
      /united states holocaust memorial museum/i],
    gegen: [/34249_u0?0_partB/i, /organizations and enterprises index/i],
  },
  partb: {
    titel: [/34249_u0?0_partB/i, /34249_u11_B/i],
    namen: [/megargee/i],
    marken: [/encyclopedia of camps and ghettos/i, /krakau-?\s?plaszow/i,
      /united states holocaust memorial museum/i],
    gegen: [/34249_u0?0_partA/i, /summary of contents/i],
  },
};

const GEWICHT = { titel: 4, namen: 2, marken: 1, gegen: -4 };
const MARKEN_MAX = 3;
const GEGEN_MAX = 2;
const MIN_SCORE = 6;
const MIN_ABSTAND = 4;

function seitenIndiz(n, erwartet) {
  if (!erwartet || !n) return 0;
  const d = Math.abs(n - erwartet) / erwartet;
  if (d <= 0.02) return 4;
  if (d <= 0.10) return 2;
  if (d <= 0.35) return 0;
  return -3;
}

/** Rank both part-volumes against a PDF's front matter and extent. */
export function identify(pages) {
  const probe = pages.slice(0, 18).join(" ").replace(/\s+/g, " ");
  const ranked = Object.entries(CUES).map(([id, c]) => {
    const hits = rxs => (rxs || []).filter(r => r.test(probe)).length;
    const titel = hits(c.titel), namen = hits(c.namen);
    const marken = Math.min(MARKEN_MAX, hits(c.marken));
    const gegen = Math.min(GEGEN_MAX, hits(c.gegen));
    const seiten = seitenIndiz(pages.length, (workMeta(id) || {}).pdf_seiten);
    return {
      id, titel, namen, marken, gegen, seiten,
      score: titel * GEWICHT.titel + namen * GEWICHT.namen + marken * GEWICHT.marken +
             gegen * GEWICHT.gegen + seiten,
    };
  }).sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  const sicher = best.score >= MIN_SCORE && best.score - (next ? next.score : 0) >= MIN_ABSTAND;
  return { id: sicher ? best.id : null, sicher, score: best.score, ranked };
}

/* ------------------------------------------------------------- pdf.js */
export async function readPdf(file, onProgress) {
  const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "./vendor/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = doc.numPages, pages = new Array(n);
  for (let i = 1; i <= n; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    let last = null, out = "";
    for (const it of tc.items) {
      if (last !== null && Math.abs(it.transform[5] - last) > 2) out += "\n";
      out += it.str;
      if (it.hasEOL) out += "\n";
      last = it.transform[5];
    }
    pages[i - 1] = normalize(out)
      .replace(/([A-Za-z])-\n([a-z])/g, "$1$2")
      .replace(/[ \t]+/g, " ");
    if (onProgress && (i % 8 === 0 || i === n)) onProgress(i, n);
    if (i % 40 === 0) await new Promise(r => setTimeout(r, 0));
  }
  return pages;
}

/* ------------------------------------------------------------ install */
export async function install(id, pages, filename) {
  const meta = {
    id, n: pages.length, quelle: filename, geladen: new Date().toISOString(),
    seitenOk: pages.length === (workMeta(id) || {}).pdf_seiten,
  };
  corpus.works[id] = { pages, meta };
  await dbPut(id, { pages, meta });
  reindex();
  return meta;
}
export async function forget(id) {
  await dbDel(id);
  delete corpus.works[id];
  reindex();
}
export async function forgetAll() {
  for (const k of await dbKeys()) await dbDel(k);
  corpus.works = {};
  reindex();
}
export async function restore(meta, entries) {
  corpus.meta = meta;
  corpus.entries = entries;
  for (const k of await dbKeys()) {
    const rec = await dbGet(k);
    if (rec && rec.pages) corpus.works[k] = rec;
  }
  reindex();
}

export const workMeta = id => (corpus.meta || []).find(w => w.id === id);
export const isOpen = id => !!corpus.works[id];
export const openIds = () => (corpus.meta || []).filter(w => isOpen(w.id)).map(w => w.id);

/* --------------------------------------------------------- page access */
/** True when a PDF page carries entry text rather than front matter or the
    back-matter apparatus (abbreviations, contributors, indexes). */
export function inBody(id, p) {
  const w = workMeta(id);
  if (!w || w.body_von == null) return true;
  return p >= w.body_von && p <= w.body_bis;
}

export function pagesOf(id) {
  return corpus.works[id] ? corpus.works[id].pages : null;
}

/* ------------------------------------------------- canonical citation */
/** Printed page of a 0-based PDF page index. */
export function printedPage(id, p) {
  const w = workMeta(id);
  return w ? p + 1 - w.offset : null;
}

/** The register entry within which a printed page falls: the last body entry
    whose start page is not beyond it. Volume I is cited by page; the entry
    headword names the camp the page belongs to. */
export function entryFor(printed) {
  const es = corpus.entries || [];
  let best = null;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.roman || e.kind === "apparatus") continue;
    if (e.page <= printed) best = { ...e, index: i };
    else break;
  }
  return best;
}

export function citeFor(id, page) {
  const w = workMeta(id);
  if (!w) return null;
  const printed = printedPage(id, page);
  if (printed < 1) return { label: `Enc. I, ${w.kurz}, front matter`, seite: null, entry: null };
  const e = entryFor(printed);
  return {
    label: `Enc. I, p. ${printed}`,
    seite: printed,
    entry: e ? e.name : null,
    entryIndex: e ? e.index : null,
  };
}

/* ------------------------------------------------------------- index */
export function reindex() {
  corpus._idx = {};
  corpus._chunks = [];
  for (const w of corpus.meta || []) {
    const pages = pagesOf(w.id);
    if (!pages) continue;
    const inv = new Map();
    pages.forEach((txt, p) => {
      if (!inBody(w.id, p)) return;
      for (const t of new Set(tokens(txt))) {
        if (t.length < 3) continue;
        let a = inv.get(t); if (!a) inv.set(t, (a = []));
        a.push(p);
      }
      const clean = txt.replace(/\s+/g, " ").trim();
      if (clean.length < 90) return;
      const sents = clean.split(/(?<=[.!?:])\s+/);
      let cur = "";
      for (const s of sents) {
        if ((cur + " " + s).length > 950 && cur.length > 220) {
          corpus._chunks.push({ work: w.id, page: p, text: cur.trim() });
          cur = s;
        } else cur += " " + s;
      }
      if (cur.trim().length > 140) corpus._chunks.push({ work: w.id, page: p, text: cur.trim() });
    });
    corpus._idx[w.id] = inv;
  }
  buildBm25();
}

function buildBm25() {
  const df = new Map(); let total = 0;
  const docs = corpus._chunks.map(c => {
    const tf = new Map();
    const tk = tokens(c.text).filter(t => t.length > 2 && !STOP.has(t));
    for (const t of tk) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    total += tk.length;
    return { tf, len: tk.length };
  });
  corpus._bm25 = { df, docs, avg: total / Math.max(1, docs.length), N: docs.length };
}

/* ------------------------------------------------------------ search */
function pagesWith(id, terms) {
  const inv = corpus._idx[id];
  if (!inv) return [];
  let cand = null;
  for (const t of terms) {
    const s = new Set(inv.get(t) || []);
    cand = cand === null ? s : new Set([...cand].filter(x => s.has(x)));
    if (!cand.size) break;
  }
  return [...(cand || [])].sort((a, b) => a - b);
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Keyword-in-context across every open part. */
export function kwic(q, { win = 54, limit = 500, works = null } = {}) {
  const terms = tokens(q).filter(t => t.length > 2);
  if (!terms.length) return [];
  const rx = new RegExp("(" + q.trim().split(/\s+/).map(esc).join("\\s+") + ")", "gi");
  const out = [];
  for (const w of corpus.meta || []) {
    if (works && !works.includes(w.id)) continue;
    const pages = pagesOf(w.id);
    if (!pages) continue;
    for (const p of pagesWith(w.id, terms)) {
      if (!inBody(w.id, p)) continue;
      const txt = pages[p].replace(/\s+/g, " ");
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(txt))) {
        out.push({
          l: txt.slice(Math.max(0, m.index - win), m.index),
          k: m[0],
          r: txt.slice(m.index + m[0].length, m.index + m[0].length + win),
          work: w.id, page: p, cite: citeFor(w.id, p),
        });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/** Hits per part, for distribution displays. */
export function hitCounts(q) {
  const terms = tokens(q).filter(t => t.length > 2);
  const res = {};
  for (const w of corpus.meta || []) {
    const pages = pagesOf(w.id);
    if (!pages) { res[w.id] = null; continue; }
    const rx = new RegExp(q.trim().split(/\s+/).map(esc).join("\\s+"), "gi");
    let n = 0;
    for (const p of pagesWith(w.id, terms)) {
      if (!inBody(w.id, p)) continue;
      n += (pages[p].replace(/\s+/g, " ").match(rx) || []).length;
    }
    res[w.id] = n;
  }
  return res;
}

/** BM25 retrieval over everything currently available. */
export function retrieve(query, k = 8, works = null) {
  if (!corpus._bm25 || !corpus._chunks.length) return [];
  const { df, docs, avg, N } = corpus._bm25;
  const q = tokens(query).filter(t => t.length > 2 && !STOP.has(t));
  if (!q.length) return [];
  const k1 = 1.4, b = 0.72, scored = [];
  for (let i = 0; i < docs.length; i++) {
    if (works && !works.includes(corpus._chunks[i].work)) continue;
    const d = docs[i]; let s = 0;
    for (const t of q) {
      const f = d.tf.get(t); if (!f) continue;
      const n = df.get(t) || 0;
      s += Math.log(1 + (N - n + 0.5) / (n + 0.5)) *
           (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / avg));
    }
    if (s > 0) scored.push([i, s]);
  }
  scored.sort((a, c) => c[1] - a[1]);
  const perWork = new Map(), out = [];
  for (const [i, s] of scored) {
    const c = corpus._chunks[i];
    const used = perWork.get(c.work) || 0;
    if (used >= 12) continue;
    perWork.set(c.work, used + 1);
    out.push({ ...c, score: +s.toFixed(2), cite: citeFor(c.work, c.page) });
    if (out.length >= k) break;
  }
  return out;
}
