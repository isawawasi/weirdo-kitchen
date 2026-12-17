#!/usr/bin/env python3
"""
Build ONE html file of the whole game, to send to people (no folder, no install).

    python3 tools/build_single_html.py            # writes ../Weirdo_Kitchen.html
    python3 tools/build_single_html.py out.html   # or somewhere else

Everything goes inside the page: style.css, the fonts (fonts/), the data files, js/game.js and every
picture the game uses. Pictures are shrunk to the size the game shows them at, as AVIF (with
transparency) and the full-screen backgrounds (the cover, the counter scene) as JPEG, so the file stays
small enough to send. This uses macOS `sips`. Converted pictures are cached in dist/.cache, so running
it again is quick.
The page warns players whose browser cannot show AVIF pictures (very old Safari / Edge).
"""
import base64
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art")
CACHE = os.path.join(ROOT, "dist", ".cache")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), "Weirdo_Kitchen.html")

# Longest side in pixels for each kind of picture (about 1.5x the biggest size the game shows it at).
SIZE_COVER = 1672      # title screen and counter scene backgrounds (JPEG)
SIZE_CUSTOMER = 480    # classmates at the counter (shown up to 340 tall)
SIZE_FOOD = 320        # ingredients and dishes (shown up to 200, on the new-recipe card)
SIZE_UI = {"ui_wok.png": 560, "ui_awning.png": 800, "ui_cardback.png": 420, "ui_coin.png": 96, "ui_lock.png": 64,
           "delivery_jay.png": 440,  # Jay on his scooter, shown 290 wide
           # UI brief v5: order slips (shown 236 wide), their sheets (only pieces are shown), the stir-fry wok
           "ui_order_slip.png": 480, "ui_tasting_slip.png": 480, "icon_tasting.png": 128,  # (tasting requests, 12/13)
           "ui_clothespin.png": 160, "ui_order_string.png": 1100, "ui_stamps.png": 1100,
           "ui_pen_marks.png": 700, "ui_wok_side.png": 900,  # (the wok also stands on the cover, 560 wide, 12/17) "ui_flame.png": 420, "ui_steam.png": 260, "ui_smoke.png": 320,
           # UI brief v6: the panels as things (the wooden frame is stretched round whole panels; the shelf sheet's
           # board is shown 440 wide; the cubby 184; the stove 340; the tray about 600; the chalkboard 210x280)
           "panel_wood_frame.png": 640, "ui_market_shelf.png": 900, "ui_pantry_cubby.png": 300, "ui_stove.png": 520,
           "ui_dish_tray.png": 900, "ui_chalkboard.png": 420,
           "ui_title_logo.png": 1200,  # the cover's logo (the user's picture, 12/17), shown up to 740 wide
           "ui_price_tag.png": 360,  # 14.4: the market's price tags, shown about 115 wide (a 9-slice)
           "ui_menu_paper.png": 900,  # UI brief v7 (14.16): the serve picker's and the payment card's paper (a 9-slice)
           # the God of Food's shrine (12/15): the shrine (shown up to 260 tall), the God of Food cut out of it for the 供奉 page
           # (about 230 across, 12/16 night), the lucky bag and the stew pot (up to 110), Jay's figurine (up to 220 in a card)
           "ui_shrine.png": 400, "ui_shrine_god.png": 404, "ui_lucky_bag.png": 240, "ui_mystery_stew.png": 200,
           # the Temple Fair's stall (12/16 evening, the team's six pictures): the stall up to 860 wide, the awning 900, a lantern
           # 80 x 150, the 已售 board 150 wide, the sold-out board 490, a stand 175
           "ui_fair_stall.png": 1536, "ui_fair_awning.png": 1600, "ui_fair_lantern.png": 480, "ui_fair_sold.png": 512,
           "ui_fair_soldout.png": 1200, "ui_fair_stand.png": 600,
           # the steamer blind box (12/16): whole, its base and lid, shown up to 250 wide in the figurine's card
           **{f"ui_blindbox_{k}.png": 480 for k in ("closed", "base", "lid")},
           # the figurines (shown up to 220 in a card) and the tools' and rewards' pictures (shown up to 72)
           **{f"figure_{k}.png": 400 for k in ("boke", "feier", "fonda", "jessie", "junyu", "max", "sicheng", "ty", "xiaolong",
                                                "yuchen", "jay")},
           **{f"tool_{k}.png": 160 for k in ("flavor_smoker", "tasting_spoon", "seasoning_jar", "converter", "juicer")},
           **{f"item_{k}.png": 160 for k in ("juice", "lens", "recharge", "blessing", "lucky_die")},
           # the day's summary (the user's brief of 12/12): stat icons, shown 18-28 screen px
           **{f"icon_{k}.png": 96 for k in ("served", "perfect", "new_dish", "half_paid", "season_success", "season_fail",
                                            "swap", "discard", "restock", "unlock")}}
SIZE_PHOTO = 1200      # the class photos (GAME_DATA.ui.classPhotos, 12/17): shown up to 780 wide, no transparency (JPEG)
SIZE_POSE = 640        # UI brief v7 (15.1): the classmates' reaction poses on the cover (shown up to 500 tall)
AVIF_QUALITY = "72"
JPEG_QUALITY = "80"


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def js_object(src):
    """The JSON object in a `window.X = {...};` data file."""
    return json.loads(src[src.index("{"):src.rindex("}") + 1])


_ART_FILES = None


def art_file(name):
    """The path of a picture under art/, in whatever folder it is (tools/organize_art.py sorts them, 12/17); None: not there."""
    global _ART_FILES
    if _ART_FILES is None:
        _ART_FILES = {}
        for folder, _dirs, files in os.walk(ART):
            for f in files:
                _ART_FILES.setdefault(f, os.path.join(folder, f))
    return _ART_FILES.get(name.split("/")[-1])


def used_art():
    """Every picture file the game can ask for."""
    menu = js_object(read("data/menu.js"))
    files = {i["art"] for i in menu["ingredients"].values()}
    files |= {r["art"] for r in menu["recipes"]}
    files |= set(menu.get("customerLooks", []))
    data = read("data/game_data.js")
    files |= set(re.findall(r'"([^"]+\.(?:png|jpe?g))"', data))
    files |= classmate_art(menu.get("customerLooks", []), data)
    return sorted(f for f in files if art_file(f))


def classmate_art(looks, data):
    """UI brief v7: each classmate's three faces (ui.faceArt) and cover pose (ui.coverArt), named by their short name
    (classmateArtNames), so they are not written out in the data files."""
    face = re.search(r'faceArt:\s*"([^"]+)"', data)
    pose = re.search(r'coverArt:\s*"([^"]+)"', data)
    alias = dict(re.findall(r'(\w+):\s*"(\w+)"', (re.search(r'classmateArtNames:\s*\{([^}]*)\}', data) or [None, ""])[1]))
    out = set()
    for look in looks:
        key = re.sub(r"\.[a-z]+$", "", os.path.basename(look), flags=re.I)
        key = re.sub(r"^customer_", "", key, flags=re.I).lower()
        name = alias.get(key, key)
        if face:
            out |= {face.group(1).replace("{name}", name).replace("{mood}", m) for m in ("wait", "happy", "disgust")}
        if pose:
            out.add(pose.group(1).replace("{name}", name))
    return out


def is_face(name):
    return re.search(r"_(wait|happy|disgust)\.png$", name) is not None


def backgrounds():
    """The full-screen pictures without transparency: GAME_DATA.ui.cover and .sceneBg (and old cover_ files)."""
    data = read("data/game_data.js")
    return {m.group(2) for m in re.finditer(r'\b(cover|sceneBg):\s*"([^"]+)"', data)}


def convert(name):
    """(mime, bytes) of one picture, shrunk and re-encoded; cached by content."""
    src = art_file(name)
    with open(src, "rb") as f:
        raw = f.read()
    cover = name in backgrounds()  # (the cover_<name>.png poses are see-through: AVIF like the rest)
    if cover or name.startswith("class_photo_"):
        size, fmt, ext, opts, mime = SIZE_COVER if cover else SIZE_PHOTO, "jpeg", "jpg", JPEG_QUALITY, "image/jpeg"
    else:
        size = SIZE_UI.get(name, SIZE_CUSTOMER if name.startswith("customer_") or is_face(name)
                           else SIZE_POSE if name.startswith("cover_") else SIZE_FOOD)
        fmt, ext, opts, mime = "avif", "avif", AVIF_QUALITY, "image/avif"
    key = hashlib.sha1(raw + f"{size}{fmt}{opts}even".encode()).hexdigest()[:16]
    out = os.path.join(CACHE, f"{key}.{ext}")
    if not os.path.exists(out):
        # Both sides even (12/17): Chrome showed nothing for some of sips' AVIF pictures with an odd side (the cover's logo
        # at 1200 x 519, the fair's awning at 1600 x 533; 1200 x 520 shows), while it still knew their size, so nothing
        # failed visibly. The longest side is `size` (never enlarged), each side rounded down to an even number.
        w, h = picture_size(src)
        f = min(1.0, size / max(w, h))
        w2, h2 = max(2, round(w * f) // 2 * 2), max(2, round(h * f) // 2 * 2)
        subprocess.run(["sips", "-z", str(h2), str(w2), "-s", "format", fmt, "-s", "formatOptions", opts, src, "--out", out],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with open(out, "rb") as f:
        return mime, f.read()


def picture_size(path):
    r = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", path], check=True, capture_output=True, text=True).stdout
    return int(re.search(r"pixelWidth: (\d+)", r).group(1)), int(re.search(r"pixelHeight: (\d+)", r).group(1))


def fonts_css():
    """fonts/fonts.css with each font file inside it (made by tools/fetch_fonts.py)."""
    css = read("fonts/fonts.css")

    def embed(m):
        with open(os.path.join(ROOT, "fonts", m.group(1)), "rb") as f:
            return "url(data:font/woff2;base64," + base64.b64encode(f.read()).decode("ascii") + ")"
    return re.sub(r"url\('([^']+\.woff2)'\)", embed, css)


def inline_js(code):
    return "<script>\n" + code.replace("</script", "<\\/script") + "\n</script>"


# Shown on the title screen if the browser can't decode the embedded AVIF pictures.
AVIF_CHECK = """<script>
(function () {
  var test = new Image();
  test.onerror = function () {
    var box = document.createElement("div");
    box.style.cssText = "position:absolute;left:50%;top:24px;transform:translateX(-50%);z-index:70;max-width:900px;" +
      "background:#FFFBF1;color:#3B2516;border-radius:16px;padding:12px 20px;font:700 20px/1.4 sans-serif;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.3);text-align:center";
    box.textContent = "这个浏览器显示不了游戏图片，请用最新版 Chrome、Edge、Firefox 或 Safari 打开。 " +
      "This browser can't show the game's pictures: please open the file in the latest Chrome, Edge, Firefox or Safari.";
    (document.getElementById("stage") || document.body).appendChild(box);
  };
  test.src = window.EMBEDDED_ART["ui_coin.png"];
})();
</script>"""


def main():
    os.makedirs(CACHE, exist_ok=True)
    html = read("index.html")

    files = used_art()
    art, total = {}, 0
    for name in files:
        mime, data = convert(name)
        total += len(data)
        art[name] = f"data:{mime};base64," + base64.b64encode(data).decode("ascii")
    art_js = "window.EMBEDDED_ART = " + json.dumps(art, ensure_ascii=False, separators=(",", ":")) + ";"

    html = re.sub(r'\s*<link rel="artifact-thumbnail"[^>]*>', "", html)
    html = html.replace('<link rel="stylesheet" href="fonts/fonts.css">', "<style>\n" + fonts_css() + "\n</style>")
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + read("style.css") + "\n</style>")
    scripts = re.findall(r'<script src="([^"]+)"></script>', html)
    for i, rel in enumerate(scripts):
        code = inline_js(read(rel))
        if rel == "data/art_small.js":  # (the smaller copies online, tools/build_small_art.py: here the pictures are inside)
            code = inline_js("window.ART_SMALL = {};")
        if rel == "js/game.js":  # the pictures go in just before the game starts
            code = inline_js(art_js) + "\n" + AVIF_CHECK + "\n" + code
        html = html.replace(f'<script src="{rel}"></script>', code, 1)
    if "<script src=" in html or 'href="style.css"' in html or 'href="fonts/' in html:
        sys.exit("Something was not put inside the page: " + ", ".join(re.findall(r'<script src="([^"]+)"', html)))

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    mb = os.path.getsize(OUT) / 1e6
    print(f"Wrote {OUT}")
    print(f"  {len(files)} pictures ({total / 1e6:.1f} MB after shrinking), file size {mb:.1f} MB")


if __name__ == "__main__":
    main()
