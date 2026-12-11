"""Build the game's data files from the designer's spreadsheets.

Run after every edit to either spreadsheet (from the weirdo_kitchen_demo folder):
    python3 tools/build_data.py

Reads (one folder up from weirdo_kitchen_demo):
  Weirdo_Kitchen_Final_Menu.xlsx  -> sheets Ingredients, Tastes, Recipes
  Weirdo_Kitchen_Economy.xlsx     -> sheet Economy (Key / Value)
Writes:
  data/menu.js     ingredients, tastes, dishes (base prices from DISH_BASE_PRICE_nn)
  data/economy.js  every Economy key and value

It also checks the rules and prints any problems:
  - every dish uses two known, different ingredients; each pair makes at most one dish
  - only the starter dishes can be made from the starting ingredients alone
  - every random-pool ingredient has a dish with a starting ingredient
  - every ingredient has a price and every dish a base price
"""
import hashlib
import json
import os
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
MENU_XLSX = os.path.join(ROOT, "..", "Weirdo_Kitchen_Final_Menu.xlsx")
ECON_XLSX = os.path.join(ROOT, "..", "Weirdo_Kitchen_Economy.xlsx")
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}


# ---------- reading .xlsx with the standard library ----------

def read_sheets(path):
    """Return {sheet name: [row dicts keyed by the header row]} using cached cell values."""
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    target = {r.get("Id"): r.get("Target") for r in rels}
    sheets = {}
    for sheet in wb.find("m:sheets", NS):
        t = target[sheet.get("{%s}id" % NS["r"])].lstrip("/")
        t = t if t.startswith("xl/") else "xl/" + t
        rows = []
        for row in ET.fromstring(z.read(t)).iter("{%s}row" % NS["m"]):
            cells = {}
            for c in row.findall("m:c", NS):
                v, is_ = c.find("m:v", NS), c.find("m:is", NS)
                if c.get("t") == "s" and v is not None:
                    val = shared[int(v.text)]
                elif c.get("t") == "inlineStr" and is_ is not None:
                    val = "".join(x.text or "" for x in is_.iter("{%s}t" % NS["m"]))
                else:
                    val = v.text if v is not None else ""
                letters = re.match(r"[A-Z]+", c.get("r")).group(0)
                idx = 0
                for ch in letters:
                    idx = idx * 26 + ord(ch) - 64
                cells[idx - 1] = val
            if cells:
                rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
        if rows:
            header = [h.strip() for h in rows[0]]
            sheets[sheet.get("name")] = [dict(zip(header, r + [""] * (len(header) - len(r)))) for r in rows[1:]]
        else:
            sheets[sheet.get("name")] = []
    return sheets


def number(v):
    f = float(v)
    return int(f) if f == int(f) else f


def color_for(name):
    """A stable placeholder color per name (only shown when the art file is missing)."""
    return "#" + hashlib.md5(name.encode("utf-8")).hexdigest()[:6]


def slug(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def nfc(s):
    return unicodedata.normalize("NFC", s)


def plain(s):
    """Lowercase ASCII letters and digits only (accents dropped): "Soufflé & Co." -> "souffleco"."""
    s = unicodedata.normalize("NFKD", s)
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())


def words(name):
    return sorted(re.findall(r"[a-z0-9]+", plain_spaced(name)))


def plain_spaced(s):
    s = unicodedata.normalize("NFKD", s)
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c)).lower())


def underscored(name):
    """The art file name style used for new images: "Fire & Ice Cake" -> "Fire_Ice_Cake"."""
    s = unicodedata.normalize("NFKD", name)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_")


FIXED_ART = {"chef.png", "customer_student.png", "customer_regular.png", "customer_critic.png",
             "restaurant_bg.png", "counter_front.png", "title_screen.png"}


def resolve_art(ingredients, recipes, warnings):
    """Point every ingredient and dish at its image in art/. Two name styles both work:
         "Red Bean.png" / "Oyster Red Bean Rice Balls.png"          (English name)
         "ING_Red_Bean.png" / "D23_Oyster_Red_Bean_Rice_Balls.png"  (prefix + name with underscores)
    Case, spaces, underscores, &, hyphens and accents are ignored. A dish image whose words
    match in a different order is used too. Returns (have_art ids, unused files)."""
    art_dir = os.path.join(ROOT, "art")
    files = []
    for f in sorted(os.listdir(art_dir)):
        if not f.lower().endswith(".png"):
            continue
        f = nfc(f)
        m = re.match(r"^(?:(ING)|D(\d+))_(.+)$", f[:-4], re.I)
        kind = None if not m else ("ing" if m.group(1) else "dish")
        rest = m.group(3) if m else f[:-4]
        files.append({"file": f, "kind": kind, "num": int(m.group(2)) if m and m.group(2) else None,
                      "key": plain(rest), "words": words(rest)})
    used, have = set(), set()

    def take(item_id, hits, fallback):
        hits = [h for h in hits if h["file"] not in used]
        if hits:
            used.add(hits[0]["file"])
            have.add(item_id)
            return hits[0]["file"]
        return fallback

    for iid, v in ingredients.items():
        hits = [f for f in files if f["kind"] in (None, "ing") and f["key"] == plain(v["name"])]
        v["art"] = take(iid, hits, f"ING_{underscored(v['name'])}.png")
    for r in recipes:
        cand = [f for f in files if f["kind"] in (None, "dish")]
        hits = [f for f in cand if f["key"] == plain(r["name"])] or [f for f in cand if f["words"] == words(r["name"])]
        for h in hits:
            if h["num"] is not None and h["num"] != r["num"]:
                warnings.append(f"art {h['file']} has number {h['num']} but its name is dish #{r['num']}")
        r["art"] = take(r["id"], hits, f"D{r['num']:02d}_{underscored(r['name'])}.png")
    unused = [f["file"] for f in files if f["file"] not in used and f["file"] not in FIXED_ART
              and not re.match(r"^(ui_|cover_|customer_|delivery_)", f["file"])]  # delivery_: Jay's scooter
    return have, unused


TYPE_ART = {"customer_student.png", "customer_regular.png", "customer_critic.png"}


def opaque_png(path):
    """True for a PNG without an alpha channel (a white background the game blends away)."""
    try:
        with open(path, "rb") as f:
            head = f.read(26)
        return head[:8] == b"\x89PNG\r\n\x1a\n" and head[25] not in (4, 6)
    except OSError:
        return False


def mark_opaque(ingredients, recipes):
    art = os.path.join(ROOT, "art")
    for item in list(ingredients.values()) + recipes:
        item["opaque"] = opaque_png(os.path.join(art, item["art"]))


def customer_looks():
    """Possible looks for an arriving customer: every art/customer_<name>.png except the three
    customer-type pictures (student / regular / critic), plus anything in art/classmates/."""
    art = os.path.join(ROOT, "art")
    looks = [nfc(f) for f in sorted(os.listdir(art))
             if re.match(r"^customer_.+\.png$", f, re.I) and nfc(f) not in TYPE_ART]
    folder = os.path.join(art, "classmates")
    if os.path.isdir(folder):
        looks += ["classmates/" + nfc(f) for f in sorted(os.listdir(folder)) if f.lower().endswith(".png")]
    return looks


def art_report(ingredients, recipes, zh_of, have, unused):
    """Write ../Weirdo_Kitchen_missing_art.md: every food or dish image the art folder lacks,
    plus images whose names match nothing (usually an old dish name)."""
    missing_ing = [(k, v) for k, v in ingredients.items() if k not in have]
    missing_dish = [r for r in recipes if r["id"] not in have]
    lines = ["# Weirdo Kitchen：还缺的图片", "",
             "> 由 tools/build_data.py 自动生成，每次运行都会更新。图片放进 weirdo_kitchen_demo/art/。",
             "> 文件名两种写法都可以：`D23_Oyster_Red_Bean_Rice_Balls.png` / `ING_Red_Bean.png`（编号或 ING_ + 英文名），",
             "> 或者直接用英文名 `Oyster Red Bean Rice Balls.png`。大小写、空格、下划线、&、连字符、é 都不影响。",
             "> 白底或透明底都可以，正方形最好。", "",
             f"共需要 {len(ingredients)} 张食材图 + {len(recipes)} 张菜的图；"
             f"还缺 **{len(missing_ing)} 张食材**、**{len(missing_dish)} 张菜**。", ""]
    lines += [f"## 缺图的食材（{len(missing_ing)}）", "", "| 中文 | 英文 | 口味 | 文件名 |", "|---|---|---|---|"]
    for k, v in missing_ing:
        lines.append(f"| {v['nameZh']} | {v['name']} | {v['taste']} | `{v['art']}` |")
    lines += ["", f"## 缺图的菜（{len(missing_dish)}）", "", "| # | 中文 | 英文 | 食材 | 文件名 |", "|---|---|---|---|---|"]
    for r in missing_dish:
        ing = " + ".join(zh_of[i] for i in r["ingredients"])
        lines.append(f"| {r['num']} | {r['nameZh']} | {r['name']} | {ing} | `{r['art']}` |")
    if unused:
        lines += ["", f"## 对不上任何食材或菜的图片（{len(unused)}）", "",
                  "这些图片游戏不会用到，多半是改名前的旧菜名，可以删掉或留着。", ""]
        lines += [f"- `{f}`" for f in unused]
    with open(os.path.join(ROOT, "..", "Weirdo_Kitchen_missing_art.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    return len(missing_ing), len(missing_dish), len(unused)


def main():
    menu = read_sheets(MENU_XLSX)
    econ_rows = read_sheets(ECON_XLSX)["Economy"]
    econ = {r["Key"].strip(): number(r["Value"]) for r in econ_rows if r.get("Key", "").strip()}
    problems = []

    tastes = [{"id": r["Taste"], "name": r["Taste"], "nameZh": r["Taste (ZH)"]}
              for r in menu["Tastes"] if r.get("Taste")]
    taste_ids = {x["id"] for x in tastes}

    ingredients, by_name = {}, {}
    for r in menu["Ingredients"]:
        iid, name = r["ID"].strip(), r["Name (EN)"].strip()
        if not iid:
            continue
        key = "INGREDIENT_PRICE_" + iid.upper()
        if key not in econ:
            problems.append(f"{name}: no {key} in the Economy sheet")
        if r["Taste"] not in taste_ids:
            problems.append(f"{name}: unknown taste '{r['Taste']}'")
        ingredients[iid] = {
            "name": name, "nameZh": r["Name (ZH)"], "art": name + ".png",
            "price": econ.get(key, 2), "taste": r["Taste"],
            "start": r["Type"].strip().lower() == "start", "color": color_for(name),
        }
        by_name[name.lower()] = iid
    start = {k for k, v in ingredients.items() if v["start"]}

    recipes, pairs = [], {}
    for r in menu["Recipes"]:
        if not r.get("#"):
            continue
        num = int(float(r["#"]))
        name = r["Dish (EN)"].strip()
        ids = [by_name.get(r["Ingredient A"].strip().lower()), by_name.get(r["Ingredient B"].strip().lower())]
        if None in ids:
            problems.append(f"#{num} {name}: unknown ingredient ({r['Ingredient A']} / {r['Ingredient B']})")
            continue
        a, b = ids
        if a == b:
            problems.append(f"#{num} {name}: uses the same ingredient twice")
        key = frozenset(ids)
        if key in pairs:
            problems.append(f"#{num} {name}: same pair as #{pairs[key]}")
        pairs[key] = num
        price_key = "DISH_BASE_PRICE_%02d" % num
        if price_key in econ:
            base = econ[price_key]
        else:
            base = number(r["Base price"])
            problems.append(f"#{num} {name}: no {price_key} in the Economy sheet (used menu price {base})")
        recipes.append({
            "id": slug(name), "num": num, "name": name, "nameZh": r["Dish (ZH)"], "ingredients": ids,
            "basePrice": base, "knownAtStart": a in start and b in start,
            "art": name + ".png", "color": color_for(name),
        })

    starters = [x for x in recipes if x["knownAtStart"]]
    if len(starters) != 2:
        problems.append(f"{len(starters)} dishes use only starting ingredients (expected the 2 starter dishes)")
    for iid, info in ingredients.items():
        if info["start"]:
            continue
        if not any(iid in x["ingredients"] and (set(x["ingredients"]) - {iid}) <= start for x in recipes):
            problems.append(f"{info['name']}: no dish with a starting ingredient (a random pool could get stuck)")

    pool_unlocks = int(econ.get("INGREDIENT_POOL_SIZE", len(ingredients))) - len(start)
    thresholds = [econ.get("UNLOCK_THRESHOLD_%02d" % i) for i in range(1, pool_unlocks + 1)]
    if None in thresholds:
        problems.append(f"need UNLOCK_THRESHOLD_01..{pool_unlocks:02d} for a pool of {pool_unlocks} unlocks")
    elif thresholds != sorted(thresholds):
        problems.append("unlock thresholds are not in increasing order")

    art_warnings = []
    have_art, unused_art = resolve_art(ingredients, recipes, art_warnings)
    mark_opaque(ingredients, recipes)
    looks = customer_looks()

    out_menu = os.path.join(ROOT, "data", "menu.js")
    out_econ = os.path.join(ROOT, "data", "economy.js")
    header = ("// GENERATED by tools/build_data.py from the designer's spreadsheets. Do not edit by hand:\n"
              "// edit the .xlsx, then run: python3 tools/build_data.py\n")
    with open(out_menu, "w", encoding="utf-8") as f:
        f.write(header)
        f.write("window.GAME_MENU = " + json.dumps(
            {"ingredients": ingredients, "tastes": tastes, "recipes": recipes, "customerLooks": looks},
            ensure_ascii=False, indent=1) + ";\n")
    with open(out_econ, "w", encoding="utf-8") as f:
        f.write(header)
        f.write("window.GAME_ECONOMY = " + json.dumps(econ, ensure_ascii=False, indent=1) + ";\n")

    print(f"Wrote data/menu.js: {len(ingredients)} ingredients ({len(start)} starting), "
          f"{len(tastes)} tastes, {len(recipes)} dishes")
    print(f"Wrote data/economy.js: {len(econ)} values; pool = {len(start)} starting + {pool_unlocks} random, "
          f"unlocks at {thresholds}")
    mi, md, un = art_report(ingredients, recipes, {k: v["nameZh"] for k, v in ingredients.items()},
                            have_art, unused_art)
    print(f"Art: missing {mi} ingredient and {md} dish images, {un} image(s) match no name "
          f"-> ../Weirdo_Kitchen_missing_art.md")
    for w in art_warnings:
        print("  art warning: " + w)
    print(f"Customer looks: {len(looks)} classmate image(s)"
          + ("" if looks else " (using the Student / Regular / Critic pictures until you add some)"))
    if problems:
        print("\nPROBLEMS:")
        for p in problems:
            print("  - " + p)
        sys.exit(1)
    print("OK: all rules pass")


if __name__ == "__main__":
    main()
