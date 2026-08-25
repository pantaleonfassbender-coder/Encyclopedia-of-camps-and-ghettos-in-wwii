# build-entries.py — derives the entry register of the USHMM Encyclopedia of
# Camps and Ghettos, Volume I (Megargee ed., Indiana UP, 2009) from the table
# of contents of the reader's own PDF copy (Part A), and verifies the result
# against the body text of both parts.
#
# The PDFs themselves never enter the repository. This script reads them from
# the folder given on the command line (default: the parent of the repo) and
# writes only derived data: data/entries.json and data/systems.json.
#
# Pagination of the reference PDFs (the 2016 USHMM distribution):
#   Part A: 900 pages, printed page n = PDF page n + 40  (printed 1–860)
#   Part B: 822 pages, printed page n = PDF page n - 838  (printed 861–1660)
# Both offsets are constant across every production unit; verified below.
#
# Usage:  python tools/build-entries.py [folder-with-the-two-PDFs]

import json, re, sys, unicodedata
from pathlib import Path

try:
    import pypdf
except ImportError:
    sys.exit("pypdf is required:  pip install pypdf")

HERE = Path(__file__).resolve().parent.parent
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
SRC = Path(ARGS[0]) if ARGS else HERE.parent
PART_A = SRC / "EncyclopediaVol-I_PartA.pdf"
PART_B = SRC / "EncyclopediaVol-I_PartB.pdf"
OFFSET = {"A": 40, "B": -838}
PART_B_FROM = 861          # first printed page of Part B
CONTENTS_PDF_PAGES = range(10, 24)   # 0-based: printed XI–XXIV

# ---------------------------------------------------------------- cleaning
# The typesetting of the 2009 edition reaches pypdf with three classes of
# artefact: a space after every intra-word hyphen ("Bergen- Belsen"), spacing
# combining marks printed as separate glyphs ("Bliz˙yn"), and the Polish
# l-with-stroke extracted as "l/" or "l⁄" ("Chel/mek").
DIACRITICS = [
    ("l/", "ł"), ("l⁄", "ł"), ("L/", "Ł"), ("L⁄", "Ł"),
    ("z˙", "ż"), ("Z˙", "Ż"), ("z´", "ź"), ("n´", "ń"), ("s´", "ś"),
    ("c´", "ć"), ("e˛", "ę"), ("a˛", "ą"), ("z˘", "ž"), ("c˘", "č"),
    ("s˘", "š"), ("n˘", "ň"), ("u˘", "ŭ"), ("o˜", "õ"),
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
    s = re.sub(r"(\w)[-­]\s+(?=\w)", r"\1-", s)     # "Bergen- Belsen"
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace("( ", "(").replace(" )", ")").replace("[ ", "[").replace(" ]", "]")
    return s

# lines that are page furniture, not contents
FURNITURE = [
    re.compile(r"34249_u\d+.*\.indd"),
    re.compile(r"^\s*(CONTENTS\s+)?[IVXLC]+\s*(CONTENTS)?\s*$"),
    re.compile(r"^\s*[IVXLC]+\s+CONTENTS\s*$"),
    re.compile(r"^\s*CONTENTS\s+[IVXLC]+\s*$"),
    re.compile(r"^\s*CONTENTS\s*$"),
    re.compile(r"^\s*PART [AB]\s*$"),
]
# the three section headings, dropped line by line (the page-bearing
# introduction entries that follow them are kept)
SECTION_LINES = [
    re.compile(r"^\s*SECTION I:?\s*$"),
    re.compile(r"^\s*THE EARLY NATIONAL SOCIALIST\s*$"),
    re.compile(r"^\s*CONCENTRATION CAMPS\s*$"),
    re.compile(r"^\s*SECTION II:?\s*$"),
    re.compile(r"^\s*CAMPS AND SUBCAMPS UNDER THE\s*$"),
    re.compile(r"^\s*SS-?\s*INSPECTORATE OF CONCENTRA-?\s*$"),
    re.compile(r"^\s*TION CAMPS/BUSINESS ADMINISTRA-?\s*$"),
    re.compile(r"^\s*TION MAIN OFFICE\s*$"),
    re.compile(r"^\s*SECTION III:?\s*(YOUTH CAMPS)?\s*$"),
]
SECTION_AT = {  # printed page at which each section begins
    3: "early", 183: "wvha", 1525: "youth", 1535: "apparatus",
}

ROMAN = {"i":1,"v":5,"x":10,"l":50,"c":100}
def roman_to_int(s):
    v, prev = 0, 0
    for ch in reversed(s.lower()):
        d = ROMAN[ch]
        v = v - d if d < prev else v + d
        prev = max(prev, d)
    return v

def read_contents():
    r = pypdf.PdfReader(str(PART_A))
    lines = []
    for p in CONTENTS_PDF_PAGES:
        lines += (r.pages[p].extract_text() or "").split("\n")
    return lines

def parse(lines):
    entries, buf = [], ""
    section = "front"
    for raw in lines:
        line = raw.rstrip()
        if not line.strip():
            continue
        if any(rx.search(line) for rx in FURNITURE):
            continue
        if any(rx.match(line) for rx in SECTION_LINES):
            buf = ""
            continue
        buf = (buf + " " + line).strip()
        m = re.match(r"^(.*?)\s+(\d{1,4})$", buf) or re.match(r"^(.*?)\s+([ivxlc]{1,7})$", buf)
        if not m:
            continue
        name, page = clean(m.group(1)), m.group(2)
        buf = ""
        if not name:
            continue
        if page.isdigit():
            page = int(page)
            if page in SECTION_AT:
                section = SECTION_AT[page]
        else:
            page = roman_to_int(page)
        entries.append({"name": name, "page": page, "section": section,
                        "roman": not str(m.group(2)).isdigit()})
    return entries

# ------------------------------------------------------- classify + systems
def caps(name):
    letters = re.sub(r"[^A-Za-zÀ-žł]", "", re.sub(r"\[.*?\]", "", name))
    return bool(letters) and letters == letters.upper()

def split_aka(name):
    aka = []
    for m in re.finditer(r"\[(?:aka|also)\s+([^\]]+)\]", name, re.I):
        aka += [clean(x) for x in re.split(r",| or ", m.group(1)) if clean(x)]
    main = clean(re.sub(r"\s*\[[^\]]*\]", "", name))
    return main, aka

def titlecase(s):
    small = {"and","of","the","to","under","bei","an","der","im","or"}
    out = []
    for i, w in enumerate(re.split(r"(\s+|-|/|\(|\))", s.lower())):
        if re.match(r"^[a-zà-ž]", w):
            out.append(w if (w in small and i > 0) else w[:1].upper() + w[1:])
        else:
            out.append(w)
    t = "".join(out)
    t = re.sub(r"\bSs-", "SS-", t)
    t = re.sub(r"\bOt\b", "OT", t)
    t = re.sub(r"\b(I{1,3}|Iv|Vi{0,3}|Ix|Xi{0,3})\b",
               lambda m: m.group(1).upper(), t)
    return t

SYSTEM_OF_MAIN = {  # main-camp headings that belong to one system
    "Arbeitsdorf": "Arbeitsdorf", "Auschwitz": "Auschwitz",
    "Bergen-Belsen": "Bergen-Belsen", "Buchenwald": "Buchenwald",
    "Dachau": "Dachau", "Flossenbürg": "Flossenbürg",
    "Gross-Rosen": "Gross-Rosen", "Herzogenbusch": "Herzogenbusch",
    "Hinzert": "Hinzert", "Kauen": "Kauen", "Krakau-Plaszow": "Krakau-Plaszow",
    "Lublin": "Lublin-Majdanek", "Mauthausen": "Mauthausen",
    "Mittelbau": "Mittelbau", "Natzweiler": "Natzweiler",
    "Natzweiler-Struthof": "Natzweiler",
    "Neuengamme": "Neuengamme", "Ravensbrück": "Ravensbrück",
    "Riga-Kaiserwald": "Riga-Kaiserwald", "Sachsenhausen": "Sachsenhausen",
    "SS-Baubrigaden": "SS-Baubrigaden", "Stutthof": "Stutthof",
    "Vaivara": "Vaivara", "Warschau": "Warschau", "Wewelsburg": "Wewelsburg",
}

def classify(entries):
    out, system = [], None
    for e in entries:
        name, aka = split_aka(e["name"])
        kind = "entry"
        if e["section"] in ("front", "apparatus") or e["roman"]:
            kind = "apparatus"; system = None
        elif caps(e["name"]):
            t = titlecase(name)
            if "Subcamp System" in t:
                kind = "system"
            elif "Main Camp" in t:
                kind = "main"
            elif t.startswith("SS-Baubrigaden"):
                kind = "system"; t = "SS-Baubrigaden"
            else:
                kind = "intro"
            name = t
            aka = [titlecase(a) for a in aka]
            base = re.sub(r"\s*(Main Camp|Subcamp System).*$", "", t).strip()
            base = re.sub(r"^(Auschwitz)\b.*", r"\1", base)
            if kind == "intro":
                # a sub-heading inside a subcamp list (Gruppe "Wüste") stays in
                # its system; a section introduction starts with none
                if e["page"] in SECTION_AT:
                    system = None
            else:
                system = SYSTEM_OF_MAIN.get(base, base)
        elif e["section"] == "early":
            system = "Early Camps"
        elif e["section"] == "youth":
            system = "Youth Camps"
        part = "A" if e["roman"] or e["page"] < PART_B_FROM else "B"
        pdf = e["page"] if e["roman"] else e["page"] + OFFSET[part]
        out.append({"name": name, "aka": aka, "page": e["page"], "part": part,
                    "pdf": pdf, "section": e["section"], "system": system,
                    "kind": kind, "roman": e["roman"]})
    return out

# ------------------------------------------------------------ verification
def verify_offsets():
    """Every body page prints its folio inside the .indd footer; the offset
    must be one constant per part."""
    bad = 0
    for part, path in (("A", PART_A), ("B", PART_B)):
        r = pypdf.PdfReader(str(path))
        checked = 0
        for p in range(0, len(r.pages), 37):
            t = r.pages[p].extract_text() or ""
            m = re.search(r"\.indd\s+(\d{1,4})\s", t)
            if not m:
                continue
            printed = int(m.group(1))
            if printed + OFFSET[part] != p + 1:
                bad += 1
                print(f"  offset mismatch {path.name} pdf {p+1}: folio {printed}")
            checked += 1
        print(f"  part {part}: {checked} folios sampled, offset {OFFSET[part]:+d}")
    return bad == 0

def strip_letters(s):
    s = unicodedata.normalize("NFD", s)
    return re.sub(r"[^a-z]", "", s.lower())

def verify_entries(entries):
    """The headword of each entry should appear on its target PDF page."""
    readers = {"A": pypdf.PdfReader(str(PART_A)), "B": pypdf.PdfReader(str(PART_B))}
    cache = {}
    ok, miss = 0, []
    for e in entries:
        if e["roman"] or e["kind"] == "apparatus":
            ok += 1
            continue
        key = (e["part"], e["pdf"])
        if key not in cache:
            cache[key] = strip_letters(readers[e["part"]].pages[e["pdf"] - 1].extract_text() or "")
        probe = strip_letters(re.split(r"[\(\[]", e["name"])[0])[:10]
        if len(probe) >= 4 and probe in cache[key]:
            ok += 1
        else:
            miss.append(e)
    print(f"  headword check: {ok}/{len(entries)} found on their page")
    for e in miss[:30]:
        print(f"    not found: {e['name']!r} → printed {e['page']} (part {e['part']}, pdf {e['pdf']})")
    if len(miss) > 30:
        print(f"    … and {len(miss)-30} more")
    return miss

# ------------------------------------------------------------------ output
def build_systems(entries):
    order, sys_map = [], {}
    for e in entries:
        s = e["system"]
        if not s:
            continue
        if s not in sys_map:
            sys_map[s] = {"name": s, "entries": 0, "mains": 0, "from": e["page"], "to": e["page"]}
            order.append(s)
        m = sys_map[s]
        m["entries"] += e["kind"] == "entry"
        m["mains"] += e["kind"] == "main"
        if not e["roman"]:
            m["from"] = min(m["from"], e["page"]); m["to"] = max(m["to"], e["page"])
    return [sys_map[s] for s in order]

def main():
    for p in (PART_A, PART_B):
        if not p.exists():
            sys.exit(f"missing source PDF: {p}")
    print("verifying printed→PDF offsets …")
    if not verify_offsets():
        sys.exit("offset verification failed")
    print("parsing the contents …")
    entries = classify(parse(read_contents()))
    body = [e for e in entries if e["kind"] != "apparatus"]
    print(f"  {len(entries)} contents lines → {len(body)} body entries "
          f"({sum(e['kind']=='entry' for e in body)} camp entries, "
          f"{sum(e['kind']=='main' for e in body)} main camps)")
    if "--skip-verify" in sys.argv:
        print("headword verification skipped (--skip-verify)")
    else:
        print("verifying headwords against the body text …")
        verify_entries(entries)
    data = HERE / "data"
    data.mkdir(exist_ok=True)
    (data / "entries.json").write_text(
        json.dumps(entries, ensure_ascii=False, indent=1), encoding="utf-8")
    (data / "systems.json").write_text(
        json.dumps(build_systems(entries), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {data/'entries.json'} and {data/'systems.json'}")

if __name__ == "__main__":
    main()
