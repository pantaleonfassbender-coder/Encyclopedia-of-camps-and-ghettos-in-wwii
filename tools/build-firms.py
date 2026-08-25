# build-firms.py — derives a company↔camp concordance from the "Organizations
# and Enterprises Index" of the USHMM Encyclopedia of Camps and Ghettos,
# Volume I (printed pages 1639–1660, Part B), read from the reader's own PDF.
#
# What is derived: for every organization named in that index, the page
# references are resolved against the entry register (data/entries.json) to the
# camp entries in which the organization is mentioned. The result is a new
# dataset — organization → camps, with printed pages kept as citations — not a
# facsimile of the printed index.
#
# Run build-entries.py first; this script needs data/entries.json.
#
# Usage:  python tools/build-firms.py [folder-with-the-two-PDFs]

import json, re, sys
from pathlib import Path

try:
    import pypdf
except ImportError:
    sys.exit("pypdf is required:  pip install pypdf")

HERE = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent
PART_B = SRC / "EncyclopediaVol-I_PartB.pdf"
OFFSET_B = -838
INDEX_PRINTED = range(1639, 1661)       # Organizations and Enterprises Index

DIACRITICS = [
    ("l/", "ł"), ("l⁄", "ł"), ("L/", "Ł"), ("L⁄", "Ł"),
    ("z˙", "ż"), ("Z˙", "Ż"), ("z´", "ź"), ("n´", "ń"), ("s´", "ś"),
    ("c´", "ć"), ("e˛", "ę"), ("a˛", "ą"), ("z˘", "ž"), ("c˘", "č"), ("s˘", "š"),
]

# The f-ligatures reach pypdf with a spurious space inside the word
# ("Ofﬁ ce", "Denaziﬁ cation", "Pﬂ ege"), and the combining marks and the
# l-stroke are likewise separated from their base letter ("Chel /mek",
# "Z ˙ ydom"). Both are joined before the plain substitutions, or the name
# never matches a search for "Office" or "Chełmek". A following lowercase
# letter is required, so a slash at a genuine word boundary is left alone.
LIGATURES = [("ﬀ", "ff"), ("ﬁ", "fi"), ("ﬂ", "fl"), ("ﬃ", "ffi"),
             ("ﬄ", "ffl"), ("ﬅ", "ft"), ("ﬆ", "st")]
# "ﬀ" is deliberately not joined across the space: a word may end in "ff"
# ("staﬀ oﬃce"), whereas none ends in "fi", "fl", "ffi" or "ffl".
JOINABLE = {"ﬁ", "ﬂ", "ﬃ", "ﬄ"}
MARKS = {"˙": {"z": "ż", "Z": "Ż"}, "´": {"z": "ź", "n": "ń", "s": "ś", "c": "ć"},
         "˛": {"e": "ę", "a": "ą"}, "˘": {"z": "ž", "c": "č", "s": "š",
                                          "n": "ň", "u": "ŭ"}}
LOWER = "a-zà-ž"

def join_artefacts(s):
    for lig, rep in LIGATURES:
        if lig in JOINABLE:
            s = re.sub(re.escape(lig) + r" (?=[" + LOWER + r"])", rep, s)
        s = s.replace(lig, rep)
    s = re.sub(r"([lL]) ?[/\u2044](?=[" + LOWER + r"])",
               lambda m: "ł" if m.group(1) == "l" else "Ł", s)
    s = re.sub(r"([zZnsceau]) ?([˙´˛˘]) ?(?=[" + LOWER + r"])",
               lambda m: MARKS.get(m.group(2), {}).get(m.group(1), m.group(0)), s)
    return s

def clean(s):
    s = join_artefacts(s)
    for a, b in DIACRITICS:
        s = s.replace(a, b)
    s = re.sub(r"(\w)[-­]\s+(?=\w)", r"\1-", s)
    # the DTP hyphenates inside words with visible spaces: "De mo li tion"
    s = re.sub(r"\bDe mo li tion\b", "Demolition", s)
    s = re.sub(r"\s+", " ", s).strip(" ,")
    return s.replace("( ", "(").replace(" )", ")")

FURNITURE = [
    re.compile(r"34249_u\d+.*\.indd"),
    re.compile(r"^\s*\d{4}\s+ORGANIZATIONS AND ENTERPRISES INDEX\s*$"),
    re.compile(r"^\s*ORGANIZATIONS AND ENTERPRISES INDEX(\s+\d{4})?\s*$"),
    re.compile(r"^\s*—?-?[10+]\s*—\s*$"),   # margin marks "—-1 —0 —+1"
]

# heuristic: does a name look like a commercial enterprise rather than an
# agency, party or association? Used only as a UI filter, never to drop data.
FIRM_RX = re.compile(
    r"\b(AG|GmbH|KG|OHG|Co\.|& Co|& Cie|& Sohn|& Söhne|e\.G\.|"
    r"Werke?|Werk|Fabrik(en)?|Werft|Hütte(n)?|Grube(n)?|mine|company|factor(y|ies)|"
    r"Bau(gesellschaft|firma|unternehmen)?|Motoren|Stahl\w*|Elektr\w*|Flugzeug\w*|"
    r"Metall\w*|Maschinen\w*|Chemie|Chemische|Zement\w*|Ziegel\w*|Textil\w*|"
    r"Bergbau\w*|Braunkohle\w*|Mineralöl\w*|Öl\w*|Gesellschaft|Industrie\w*|"
    r"Krupp|Siemens|IG Farben|I\.G\. Farben|Junkers|Messerschmitt|Heinkel|BMW|"
    r"Daimler|Porsche|Bosch|Continental|Rheinmetall|Dynamit|Nobel|Hermann Göring|"
    r"Bank|Brauerei|Mühle(n)?|Sägewerk|Steinbruch|firm)\b")

def read_index_lines():
    r = pypdf.PdfReader(str(PART_B))
    lines = []
    for printed in INDEX_PRINTED:
        p = printed + OFFSET_B - 1
        if p >= len(r.pages):
            break
        lines += (r.pages[p].extract_text() or "").split("\n")
    return lines

def parse(lines):
    """Join wrapped lines into index entries: a buffer is complete when it ends
    in a page number without a trailing comma; a line starting with a digit
    always continues the current buffer."""
    raw, buf = [], ""
    started = False
    for line in lines:
        line = line.rstrip()
        if not line.strip():
            continue
        if any(rx.search(line) for rx in FURNITURE):
            continue
        if not started:
            # skip the head-note; the first entry line follows "…their captions."
            if re.search(r"illustrations and their captions", line):
                started = True
            continue
        complete = re.search(r"\d\s*$", buf) and not re.search(r",\s*$", buf)
        # a cross-reference entry carries no page numbers; once a line opens a
        # new entry it is dropped rather than glued onto that entry's name
        xref = (buf and not re.search(r"\d", buf) and re.search(r"\bSee( also)?\b", buf)
                and not re.search(r"[,;&\-–(]\s*$|\b(for|of|und|and|under)\s*$", buf))
        if buf and complete and not re.match(r"^\s*\d", line):
            raw.append(buf); buf = line.strip()
        elif xref and re.match(r"^[A-ZĄĆŁŚŻŹ“\"']", line):
            buf = line.strip()
        else:
            buf = (buf + " " + line).strip()
    if buf:
        raw.append(buf)
    out = []
    for e in raw:
        e = clean(e)
        e = re.sub(r"\.\s*See( also)?\b.*$", "", e).strip(" .,")
        pages = [int(x) for x in re.findall(r"\b(\d{1,4})\b", e)]
        # the name is everything before the first page reference
        m = re.search(r",\s*\d", e)
        if not m or not pages:
            continue
        name = e[:m.start()].strip(" ,")
        pages = [p for p in pages if 3 <= p <= 1534]
        if not name or len(name) < 3 or not pages:
            continue
        out.append({"name": name, "pages": sorted(set(pages))})
    return out

def main():
    entries_file = HERE / "data" / "entries.json"
    if not entries_file.exists():
        sys.exit("run build-entries.py first (data/entries.json missing)")
    entries = json.loads(entries_file.read_text(encoding="utf-8"))
    body = [(i, e) for i, e in enumerate(entries)
            if not e["roman"] and e["kind"] != "apparatus"]

    def entry_for(printed):
        best = None
        for i, e in body:
            if e["page"] <= printed:
                best = i
            else:
                break
        return best

    print("reading the Organizations and Enterprises Index …")
    firms = parse(read_index_lines())
    print(f"  {len(firms)} organizations with page references")

    linked = 0
    for f in firms:
        camps = {}
        for p in f["pages"]:
            i = entry_for(p)
            if i is None:
                continue
            camps.setdefault(i, []).append(p)
        f["camps"] = [{"e": i, "pp": pp} for i, pp in sorted(camps.items())]
        f["firm"] = bool(FIRM_RX.search(f["name"]))
        del f["pages"]
        linked += bool(f["camps"])
    print(f"  {linked} resolved to camp entries; "
          f"{sum(f['firm'] for f in firms)} classified as enterprises")

    out = HERE / "data" / "firms.json"
    out.write_text(json.dumps(firms, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out}")

if __name__ == "__main__":
    main()
