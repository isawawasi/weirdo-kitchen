#!/usr/bin/env python3
"""
Put the game's fonts in fonts/, so the page looks the same without internet, e.g. in class (UI brief 12/10).

    python3 tools/fetch_fonts.py

It downloads them once from Google Fonts. All of them are under the SIL Open Font License 1.1, which allows
bundling them with the game as long as their license goes along: it saves each one's OFL.txt (copyright +
license, from the google/fonts repository) next to the fonts.
  - Baloo 2 (titles, buttons) and Nunito (text): the Latin and Latin Extended files, weights 600-800;
  - Patrick Hand (English handwriting on the order slips, UI brief v5): Latin and Latin Extended;
  - ZCOOL KuaiLe (Chinese titles, buttons and handwriting) and Noto Sans SC (the Chinese fallback for every
    other label, weights 600-800, UI brief v3: Chinese must never fall back to a font without Chinese, e.g.
    on a Chromebook): only the Chinese characters the game uses (read from the data files, index.html and
    js/game.js), so the files stay small. After adding Chinese text with new characters, run this again;
    until then those characters show in the computer's own Chinese font.
It writes fonts/*.woff2 and fonts/fonts.css. index.html links fonts/fonts.css, and
tools/build_single_html.py puts the fonts inside the one-file version.
"""
import os
import re
import sys
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "fonts")
API = "https://fonts.googleapis.com/css2?"
# Google Fonts sends WOFF2 files to current browsers.
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
LATIN = ("Baloo 2", "Nunito")
WEIGHTS = "600;700;800"
HAND = "Patrick Hand"  # one weight (400)
KEEP_SUBSETS = ("latin", "latin-ext")
# each family's license file in the google/fonts repository
LICENSES = {"Baloo 2": "baloo2", "Nunito": "nunito", "Patrick Hand": "patrickhand", "ZCOOL KuaiLe": "zcoolkuaile",
            "Noto Sans SC": "notosanssc"}
LICENSE_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/{}/OFL.txt"
TEXT_FILES = ["data/strings_zh.js", "data/strings_en.js", "data/menu.js", "data/game_data.js", "index.html", "js/game.js"]
CHINESE_BATCH = 300  # Chinese characters per request (see main)


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def faces(css):
    """[(subset or None, {prop: value})] for each @font-face in a Google Fonts stylesheet."""
    out = []
    for m in re.finditer(r"(?:/\*\s*([\w-]+)\s*\*/\s*)?@font-face\s*\{([^}]*)\}", css):
        props = {}
        for part in m.group(2).split(";"):
            if ":" in part:
                k, v = part.split(":", 1)
                props[k.strip()] = v.strip()
        out.append((m.group(1), props))
    return out


def chinese_chars():
    chars = set()
    for rel in TEXT_FILES:
        with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
            chars |= {ch for ch in f.read() if ord(ch) >= 0x2E80}
    return "".join(sorted(chars))


def slug(family):
    return re.sub(r"[^a-z0-9]+", "-", family.lower()).strip("-")


def main():
    os.makedirs(OUT, exist_ok=True)
    rules, files = [], {}  # files: url -> local name

    def add(family, subset, props, name):
        url = re.search(r"url\(([^)]+)\)", props["src"]).group(1).strip("'\"")
        if url not in files:
            data = get(url)
            if data[:4] != b"wOF2":
                sys.exit(f"Not a WOFF2 font: {url}")
            with open(os.path.join(OUT, name), "wb") as f:
                f.write(data)
            files[url] = name
            print(f"  {name}  {len(data) / 1024:.0f} KB")
        rule = [f"  font-family: '{family}';", f"  font-style: {props.get('font-style', 'normal')};",
                f"  font-weight: {props.get('font-weight', '400')};", "  font-display: swap;",
                f"  src: url('{files[url]}') format('woff2');"]
        if "unicode-range" in props:
            rule.append(f"  unicode-range: {props['unicode-range']};")
        rules.append(f"/* {family}{' · ' + subset if subset else ''} */\n@font-face {{\n" + "\n".join(rule) + "\n}")

    query = "&".join(f"family={urllib.parse.quote_plus(f)}:wght@{WEIGHTS}" for f in LATIN) + "&display=swap"
    for subset, props in faces(get(API + query).decode("utf-8")):
        family = props["font-family"].strip("'\"")
        if subset in KEEP_SUBSETS:
            add(family, subset, props, f"{slug(family)}-{subset}.woff2")
    query = f"family={urllib.parse.quote_plus(HAND)}&display=swap"
    for subset, props in faces(get(API + query).decode("utf-8")):
        if subset in KEEP_SUBSETS:
            add(HAND, subset, props, f"{slug(HAND)}-{subset}.woff2")
    # The Chinese characters go in batches: with some 830 characters in one request (12/15) the address grew too long and
    # Google Fonts ignored the text, sending the whole font in about 100 slices instead. Each batch is one small file
    # with its own unicode-range, so the browser takes each character from the file that has it.
    text = chinese_chars()
    batches = [text[i:i + CHINESE_BATCH] for i in range(0, len(text), CHINESE_BATCH)]
    for family, family_query, name in (("ZCOOL KuaiLe", "ZCOOL+KuaiLe", "zcool-kuaile-game"),
                                       ("Noto Sans SC", "Noto+Sans+SC:wght@600..800", "noto-sans-sc-game")):  # (one variable file for weights 600-800)
        for n, batch in enumerate(batches, 1):
            query = f"family={family_query}&display=swap&text=" + urllib.parse.quote(batch)
            found = faces(get(API + query).decode("utf-8"))
            if len(found) != 1:
                sys.exit(f"{family}: Google Fonts sent {len(found)} font files for {len(batch)} characters (expected 1); "
                         "make CHINESE_BATCH smaller")
            add(family, f"characters {n} of {len(batches)} the game uses ({len(batch)})", found[0][1], f"{name}-{n}.woff2")

    for family, folder in LICENSES.items():
        text = get(LICENSE_URL.format(folder)).decode("utf-8")
        if "SIL OPEN FONT LICENSE" not in text.upper():
            sys.exit(f"Unexpected license file for {family}")
        with open(os.path.join(OUT, f"OFL-{slug(family)}.txt"), "w", encoding="utf-8") as f:
            f.write(text)

    head = ("/* The game's fonts, bundled so it looks the same offline. Made by tools/fetch_fonts.py from Google Fonts.\n"
            "   Baloo 2, Nunito, Patrick Hand, ZCOOL KuaiLe and Noto Sans SC: SIL Open Font License 1.1, see the\n"
            "   OFL-*.txt files here. */\n")
    with open(os.path.join(OUT, "fonts.css"), "w", encoding="utf-8") as f:
        f.write(head + "\n".join(rules) + "\n")
    total = sum(os.path.getsize(os.path.join(OUT, n)) for n in files.values())
    print(f"Wrote fonts/fonts.css and {len(files)} font files ({total / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
