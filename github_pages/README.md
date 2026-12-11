# Weirdo Kitchen - browser game

Built as a web page instead of Godot, so it needs no install.

## How to run
Double-click `index.html` (Chrome, Edge or Safari). Play on a computer: the game uses drag and drop.

## Send the game as one file
    python3 tools/build_single_html.py

writes `../Weirdo_Kitchen.html` (about 4-5 MB): the whole game in one page, pictures included (shrunk
to AVIF / JPEG with macOS `sips`). Anyone can double-click it in Chrome, Edge, Firefox or Safari on a
computer. Run it again after changing the game. The fonts are inside it too, so it looks the same offline.

## Fonts
The fonts (Baloo 2, Nunito, Patrick Hand, ZCOOL KuaiLe, Noto Sans SC; SIL Open Font License, see
`fonts/OFL-*.txt`) come with the game in `fonts/` (12/10 UI brief: "字体打包进文件,上课没网也不会变"). They were
downloaded once from Google Fonts with

    python3 tools/fetch_fonts.py

which keeps the Latin files of Baloo 2 and Nunito (weights 600-800) and Patrick Hand (the English handwriting on
the order slips) and, of ZCOOL KuaiLe (Chinese titles and handwriting) and Noto Sans SC (the Chinese fallback for
every other label, weights 600-800), only the Chinese characters the game uses (about 540; 60 KB and 153 KB).
Brief v3: Chinese labels such as the taste "重口" showed broken glyphs; every font stack now ends in a bundled
Chinese font, and the browser no longer fakes bold (`font-synthesis: none`: ZCOOL KuaiLe has one weight, and a
made-up bold smudged its strokes). After adding Chinese text with new characters, run it again (it needs
internet); until then such a character shows in the computer's own Chinese font.

## Where the content and numbers live
- `../Weirdo_Kitchen_Final_Menu.xlsx` - ingredients (with tastes), the 5 tastes and all 88 dishes.
- `../Weirdo_Kitchen_Economy.xlsx` - every balance number (currently the team's version of the evening of 12/10,
  `Weirdo_Kitchen_Economy (2) (3).xlsx`; the one from earlier that day is kept as
  `../Weirdo_Kitchen_Economy_old_2026-12-10.xlsx`, the 12/3 one as `../Weirdo_Kitchen_Economy_old_2026-12-03.xlsx`):
  ingredient prices, starting coins, pool size, market slots and stock, customer budgets and minimum stars,
  star bonuses, seasoning, taste tip, mismatch discount, discovery reward, unlock thresholds, dish base prices
  (`DISH_BASE_PRICE_nn`), test days, arrivals and swap rules. Its Economy tab has an "Old value" column (the 12/3
  number); the other tabs (Ingredients, Dishes, Customers, Unlocks, Settlement, Rules) explain the rules with
  formulas. The game reads only the Economy tab's Key / Value; many keys added on 12/10 only describe what the
  game already does.

After editing either spreadsheet, run from this folder:

    python3 tools/build_data.py

It writes `data/menu.js` and `data/economy.js` (don't edit those by hand), checks the menu rules,
matches the images in `art/` to ingredients and dishes (`ING_Red_Bean.png`, `D23_Oyster_Red_Bean_Rice_Balls.png`
and `Red Bean.png` styles all work), and rewrites `../Weirdo_Kitchen_missing_art.md` (every image still missing).
Run it again after adding images so the game picks them up.
`data/game_data.js` holds looks (star names, character art, the customer die table) and the customers' star and
order odds from the 12/4 playtest, which are now only fallbacks: since the 12/10 evening sheet the game reads the
sheet's `*_PROBABILITY` keys (see "Economy sheet of 12/10 (evening)" below).
`data/strings_en.js` and `data/strings_zh.js` hold all on-screen text in English and Chinese (same keys);
ingredient, dish and taste names come from the menu sheet's English and Chinese columns.
The 中文 / EN button (top bar and start screen) switches language mid-game; the choice is remembered.
(`../Weirdo_Kitchen_menu.json` is no longer used.)

## How the screen works
UI & Cover Update Brief (12/10; its v2, the same night, replaced the countertop dishes with a dish tray and
merge-game style orders): the screen follows the order of play. Left column: today's market on top, the pantry
under it (bought food drops from its crate into the pantry). Right: the counter scene, with only the customers
(behind the counter) and their order cards, no dishes; under it the kitchen row: the wok on its stove with Cook!
and Recipes, the dish tray, then the day on a small chalkboard (the day, coins earned today, customers still to
serve). The recipe book has one button, next to Cook!.
Brief v6 (12/11, "make the whole screen feel like one restaurant"): every panel is a thing in the restaurant. Each
sits in a wooden frame (`art/panel_wood_frame.png`, stretched round the panel as a 9-slice border, with the
frame's own colour inside) on a dark wood background; the market crates stand on shelf boards
(`ui_market_shelf.png`), the pantry piles stand right on their panel (14.9; at first each sat in a wooden cubby), the wok on a brick stove
(`ui_stove.png`), the dishes on a serving tray (`ui_dish_tray.png`), and the day is chalked on a chalkboard
(`ui_chalkboard.png`, drawn in its own shape). Food pictures are 1.3-1.5x bigger. The pictures are named in
`data/game_data.js` (`ui`); with `ui.panelFrame` empty the plain panels of before come back.
v6's later sections (14.4-14.8, 12/11): the market's foods stand on the shelf with hanging price tags, the pantry
never scrolls, and the order slips got a small ink type stamp, a clearer "won't eat" line and never cover a head (see
Market, Pantry and Order slips below). On the user's own request the same day, the taste on a slip is in its colour,
the food they'd like says what it earns ("+1"), and the recipe book can be looked through by ingredient.
Rules, Economy numbers, the menu and win/lose are unchanged. Before/after screenshots at 1600×950 and 1366×768
are in `../screenshots/` (`before_*` = before the brief, `before_v6_*` = before v6, `before_14.4_*` /
`after_14.4_*` = before and after 14.4-14.8 in a late game, `after_14.9_*` = after 14.9-14.10 (the 14.4 ones are
its before), `after_*` = the v6 panels, in Chinese like the earlier ones; `*_en` = the same in English;
`after_recipe_book_by_food.jpg` = the recipe book by ingredient; `after_14.10_slips.png` = the slips up close;
`after_wok_discovered.png` / `after_pantry_discovered.png` = the "Discovered ✓" reminder; `after_14.11_*` = after
14.11-14.14 (its before is `after_14.9_*`), `after_14.11_slip.png`, `after_14.12_swap_hover.png`,
`after_14.13_picker*.jpg`, `after_14.14_pay.jpg` = the slips, the swap corner, the picker and the coins up close).
Brief v7 (12/11 evening: 15.1-15.3 and 14.15-14.17) with the user's two reference pictures for the serve picker and the
payment ("上菜界面参考这个图，结算界面参考图2"; "上菜后 不要...在人头上面出现几个大小不一样的框 很怪"): the cover uses
the classmates' new reaction poses and moves a little; customers show a waiting / happy / disgusted face and say
nothing (no speech bubbles anywhere, Jay's "Delivery!" included); the order slips are wider and shorter with bigger
writing, a rectangular type stamp and the Serve stamp at the bottom; the picker follows the first reference picture
on the menu paper; after serving, one payment card (the second reference picture) replaces the boxes above the
customer's head. Screenshots: `after_15.1_*_title.jpg` (the cover; its before is `after_1600x950_title.jpg`),
`after_15_*_game*.jpg` (the counter; its before is `after_14.11_*`), `after_14.15_slips_closeup.jpg`,
`after_14.16_picker*.jpg`, `after_pay_card_happy.jpg` / `after_pay_card_disgust_en.jpg`.
- Start screen: the cover is built in layers so it can be rearranged without redrawing it: the round-table room
  (`ui.cover`, `art/restaurant_round_table_background_v2.png`), the ten classmates placed by the `coverLayout`
  table in `data/game_data.js` (one line per classmate: x% of the middle, y% of the feet, scale, flip, z; three
  depths: back 0.7, middle 0.85, front 1; `coverPersonHeight` = how tall a front-row classmate is). Brief v7 (15.1):
  the pictures are their reaction poses, `art/cover_<short name>.png` (`ui.coverArt`; the short names are in
  `classmateArtNames`, e.g. yuchen_wang -> yuchen; a missing pose falls back to the customer picture, which then
  gets its `classmateSizes` height); everyone faces the mystery dish (Yuchen, Sicheng, Fonda, Xiaolong and Feier
  face right in their poses, Boke, Ty and Max left, Junyu and Jessie right, so those two are flipped on the right
  side); no face is cut by the edge, the title (top 20%) or Start. Steam rises either side of the glowing "?" and
  sparkles twinkle round it (`coverDish`: the plate's x/y and the sparkle points, % of the screen); everyone bobs
  1-2px on their own 2-4 s beat, and the classmate under the mouse hops (judged on what is drawn, not the picture's
  box). With effects off (`__noFx`) or reduced motion it all stands still. Then the title "Weirdo Kitchen" in the display font at the top (or a drawn logo:
  put it in `art/` and set `ui.titleLogo`, e.g. "title_logo.png"), and Start at the bottom centre on the empty
  floor. Now and then Jay rides past a back window (`coverJay`: the window as [left, top, right, bottom] % and
  the seconds between rides; null = no Jay). Change the numbers
  and reload to see the cover move. (The old one-picture cover `art/cover_ten_customers.png`, with the in-game Ty
  and Jessie of earlier on 12/10, is no longer used; the replaced pictures are in `art_replaced_2026-12-10/`.)
  The game saves itself in the browser after every move (see "Saving" below); with a saved game the start screen
  shows Continue (its day, coins and recipes) and New game, which asks for a second click because it replaces the
  saved game.
- Counter scene: Feier's straight-on counter with a plain back wall, `art/restaurant_counter_plain_wall.png`
  (`sceneBg`, brief v6). (The brief first asked for `restaurant_round_table_background.png`, but both "round_table"
  pictures are rooms with no counter, so until v6 the scene used the older `cover_restaurant_background.png`, with
  a glowing question-mark plate and a red sign behind the customers.) It is drawn 13% wider than the scene
  (`sceneBgSize` "113% auto", from the top, `sceneBgY` 0%; brief v7 14.15 and the user's bigger slip writing, so the
  order slips still end above the tallest head: the counter line moved 62px down, `counterTopY` 74.7 -> 84.4), so its
  counter is the bottom sixth (brief v2: at most a
  third; the customers and their slips are the main thing; they are drawn 20% bigger there, `customerScale`), and
  the counter's edge throws a soft shadow on each customer just above it. Customers stand behind the counter
  (`customersBehindCounter: true`): the counter's front is the same picture drawn again over them, clipped to the
  counter (`counterTopY` = the countertop line, `counterLeftX` / `counterRightX` = its ends, all % of the scene;
  tune them together with `sceneBgSize` / `sceneBgY`). The countertop cuts every classmate at the waist, whatever
  their height (12/10, the user: "人物模型有点怪 站的不一致": Sicheng showed only his head). Each picture has its own
  figure (`classmateFigures` in `data/game_data.js`: where the hair starts and where the waist is, as parts of the
  picture's height; Ty's light bulb and Sicheng's speech bubble take room above their heads), so the line falls at
  the same place on everyone. Everyone keeps their size: the order slips are fitted above their heads instead (see
  Order slips). Their spots stay within the counter. The door (smaller) is in the back wall on the left, and
  the scene's sign text is hidden because the order cards use that space. `customersBehindCounter: false` puts
  everyone back on the floor in front of the counter. Without the picture, the cover's top band is the back wall
  (`coverWallFraction`).
- Dish tray (brief v2), next to the wok, on a wooden serving tray (`ui_dish_tray.png`, v6; empty, the tray says so
  in handwriting): each ready dish is its picture on a plate with a star badge (1★ plain, 2★ gold, 3★ dark). Hovering shows its name, ingredients, price, tastes, bonuses and seasoning in a tooltip;
  tapping selects it (red ring) and shows the same under the strip with its Season button (same rules and numbers).
  Drag a dish onto its twin (same dish, same ★) to merge, or onto a customer to serve. More dishes than fit: the
  strip scrolls (a "+N" chip, or the mouse wheel). Ready dishes still carry over to the next day.
- The bell (top-left of the scene): each press brings one customer in at once, who reaches the counter in 0.8 s
  (12/10, the user: "删除摇骰子等人进来这个操作，要等待的时间太长了" / "就点一下铃铛进一个人"; before, a die
  rolled on the bell and they walked 1.6 s). When the counter is full the bell stays as a readable, disabled
  button that says so ("Counter is full" / "柜台满了").
- Customers: every `art/customer_<name>.png` (except student / regular / critic) is a classmate look; each
  arriving customer is a random classmate. Their heights follow the cover: `classmateSizes` in
  `data/game_data.js` sets each picture's size (1 = full size; Jessie is the smallest). A new classmate picture
  gets `classmateSizeDefault`. Brief v7 (15.2, 15.3): each classmate has three faces, `art/<short name>_wait.png`,
  `_happy.png` and `_disgust.png` (`ui.faceArt`), the same size and crop as their customer picture: the waiting face
  at the counter; after a dish that meets every demand (taste, the food they'd like, no food they won't eat) the happy
  face, otherwise the disgusted one, for 1.2 s (`FACE_MS`) while the payment card shows, then they go as before; when
  seasoning ruins a dish everyone at the counter pulls the disgusted face for 1.2 s. A missing face falls back to the
  customer picture. No lines and no speech bubbles (the classmates' bubble pictures are not used any more).
- Order slips (brief v5, "Feier's chosen style", rewritten by v6 and v7: 14.11 one size for all, 14.12 the swap
  corner, 14.15 bigger writing and no gaps, 14.17 the type stamp): each order is a paper slip (`art/ui_order_slip.png`)
  clipped with a clothespin (`ui_clothespin.png`) to one red string across the top of the scene, over its customer's
  spot, all hanging from the same height, each tilted -2°..+2°. Every slip is the same size, 290 x 252 (`--w`, `--h`
  on `#order-rail` in style.css; it was 326 wide until the user found too much blank space: "订单条窄一点空白的太多了"), wider than tall: the picture is drawn as a 9-slice (`--k` = 0.13 px per picture px)
  so the torn top, the red band and the curled corner keep their shape and the paper between them stretches (the
  zigzag repeats, cut at two of its dips). It ends 8px or more above the tallest classmate's head (`sizeSlips`
  checks; if a scene change ever made it reach lower, every slip would be drawn smaller alike, never a customer).
  The art has no text; the game writes on it in one handwriting (Patrick Hand; ZCOOL KuaiLe for Chinese) and dark
  navy ink, at the brief's sizes at 1600×950 (lines 17px, foods 26px; at 1366×768 still above the 14px minimum), and
  bigger where the user asked the same night ("星级大一点 金币大一点 名字大一点 类型tag大一点 右下角刷新的那个折角大一点"): the
  name 26px (a name too long for its row next to the stamp, like "Yuchen Wang", is drawn smaller until it fits, never
  below 18px: `fitSlip` in js/game.js), the type stamp's word 18px, the stars and the budget 21px with a 20px
  coin, the curl 1.4 times its size in the picture (`--cs`). The lines are one block in the middle of the slip, all
  starting at its left edge, the English labels one width so what follows them lines up, and the Serve stamp starts
  at that edge too when there is room (the user: "不要太靠左 居中一点，然后图标文字横向纵向尽量对齐"; `fitSlip`); the Serve
  stamp, the swap price and the ↻ share one centre line. From the top, 5-6px apart, with no empty
  line between them (free space is at the bottom): the name under the red band with the type on its right as a
  rectangular ink stamp (14.17: the word across it in bold, 15px then 18px, a 2px border and a 12% fill in its colour, a
  slightly rough edge from `#ink-rough` in index.html on the frame only, -6°; Student #2F5FA8, Regular #276A43, Food
  Critic #7A3FA0 in `ui.typeStampColors`: the brief's Regular green #2E7D4F gives only 3.7:1 on the paper, so it is
  a little darker to pass 4.5:1); "Wants: <taste>" with the taste in its own colour and a red pen underline; one
  line for the foods, "Likes: <food> +1" (the bonus a dish with it adds, `INGREDIENT_MATCH_BONUS`, on a little gold
  coin; "Must have:" if the sheet's `INGREDIENT_REQUIRED_FOR_FULL_PRICE` is 1) and "No: <food>" (faded, one thin red
  pen line across it) side by side, left out when they have neither; then the minimum stars as "N★+" and the budget
  (coin + number in a clear font, never handwritten numbers). The pieces of the sprite sheets are set in
  `data/game_data.js` (`ui.sprites`), and the string is drawn by the game with the knots of `ui_order_string.png`.
  At the bottom left, the Serve stamp (brief v2's states, v5's colours, 14.15: at the bottom, so an empty slot leaves
  the space at the bottom, not in the middle; a flat ink stamp, clear of the curled corner): it only shows what the
  payment rules (`paymentFor`) already say. No ready dish has the stars they need: no stamp. Some do but none matches (wrong
  taste, or a food they won't eat: the mismatch rate): yellow "Serve ½" / "半价上菜". One matches: red "Serve ✓",
  with "+n" when a matching dish also has the food they'd like. Pressing it opens the picker (14.13), also for one
  dish, and never picks for you. v7 (14.16, laid out like the user's reference picture): the game dimmed behind, a
  wooden frame with the blank menu paper inside (`ui.menuPaper`, `art/ui_menu_paper.png` as a 9-slice; missing: the
  frame's board colour); the question in red ("Which dish for Ty?"); the customer's request in a dashed box (taste,
  the food they'd like, the food they won't eat, budget); then one paper ticket per dish (best paying first;
  identical dishes, same dish, stars, price and seasoning, are one ticket with "×n", and of those the selected one is
  served), in the slip's paper colour with a perforated left edge and a thin outline (green = every demand met,
  yellow = some, brown = none): the dish (80px), its name and stars in handwriting (22px), ✓/✗ for each demand
  (taste, the food they'd like, "No durian" / "Has durian"; 16px), then ink tags without pills (15px): Full / Half
  price, "Taste tip +n", "Liked food +n", "📖 New discovery +n" (the first-sale reward); on the right the price this
  customer pays for the dish (30px with a 28px coin, "Dish price" 13px) and a Serve stamp (18px), green when every
  demand is met, otherwise yellow; Cancel is a smaller button at the bottom. 14.16's CHECK ("Tip +1" next to
  "✗ Likes: Scallop"): the tip is the taste tip (`TASTE_TIP`, paid whenever the taste matches and there is no food
  they won't eat), not the liked-food bonus, which has its own tag; every tag comes from `paymentFor`, which also
  pays the coins, so the tag now says "Taste tip" / "口味小费".
  Swapping (14.12, 14.15): the paper's own curled corner is the button, drawn 1.4x its size in the picture: ↻ written
  on it in dark ink (27px at 1600×950), and next to it, small, what a swap costs, saying what it is for ("Free swap" / "免费换人", "Swap 2" / "换人 2"
  with a coin; it used to sit by the budget and read like part of it); on hover the corner lifts a little (the curl
  is the slip picture's corner piece again, cut to the curl's shape, rotated 8° with a shadow, the slip picture under
  it masked out); the button covers the curl and the words.
  Served (14.14, redone after the user's reference picture, 12/11): one paper card (the menu paper) pops up on the
  counter in front of the customer, below their face (which shows their reaction): the title ("Served!", or "New
  dish, first sale!" for a first sale), the dish and its name, a line each for the dish payment (half price says so),
  the taste tip and the liked food (green) and the discovery reward (purple, when the recipe book glows once), then
  "Total earned" in big numbers counting up; its coins fly into the coin counter, which counts up too, and the card
  goes. A first sale adds a purple note. About 2.5 s, a click skips it, none with effects off. The numbers are the
  ones serve() added; an unlock, the first-sale tip and the end of the day wait for it. The "Served" stamp lands on
  the slip, then the slip tears off and flies away (swapped or closing time: it slides back up). A new customer's slip slides down onto the string as they walk in.
  While a dish is dragged or selected in the tray, the customers who would take it, and their slips, glow: green =
  full match, yellow = half price. A dish dragged over a customer or their slip ticks what it meets and greys out
  the rest; too few stars or a food they won't eat is marked red, and a refusal makes the stars flash.
  The budget: v1 and v3 of the brief put it with the stars; the user first kept it next to the name ("预算放在名字旁
  边", "放回名字旁"), then v5, her chosen slip style, puts it with the stars again, which is what the slip shows; asked, she
  kept it there ("保持现在").
- Behind the slips the picture is a little less saturated and a soft warm dark band covers the top third of the
  scene (brief v4), so the slips stand out.
- Unlock road (top bar): the last food unlocked, the stretch to the next one (filled as far as Total Sales go),
  the next food in colour, the three after it as dark silhouettes, then "+N" for the rest; the text "Total sales
  X / Y · next: ___" stays. The next unlocks are drawn ahead in that order (`state.upcoming`, by the same rule as
  before; saves from before 12/10 get theirs when loaded). An unlock plays the celebration as before, and when
  it is closed the road moves on one stop.
- Market ("Today's market", v6 14.4): the foods stand right on the boards of a market shelf (`ui_market_shelf.png`),
  four to a board, five smaller ones when there are more than eight, so it stays two boards; no card behind them,
  a soft shadow under each. Every picture fills the same square by what is drawn in it, standing on its bottom
  (`fitArt` in js/game.js measures the drawn part of each picture once, so cilantro and durian look the same size
  whatever margin their files have). Under each food a paper price tag (`ui_price_tag.png`, a 9-slice so the
  string, the hole and the cut corners keep their shape when a two-line name makes it taller) hangs from the board:
  the name in the title's rounded font, then coin + price (the regular one crossed out once open, the new one in
  red). How many are left is a "×N" badge at the food's top right, like the pantry's. Sold out: the food turns grey
  and a red "Sold out" stamp lands on its tag. "New" sits at the tag's top right. The sign on the awning says
  "Morning: regular prices" until the first bell of the day, then "Open: prices +50%". A new day pops the new
  foods onto the shelf, without a message listing them and today's known recipe (the user, 12/11: the shelf shows both). The two foods of today's known recipe (rule 3) come first: their tags glow gold with a "+"
  between them (level with the prices) and a "Known recipe" ribbon with the dish's picture hangs under them;
  hovering one says "Coffee + Scallop = Espresso Scallops ...". (12/9: playtesters didn't understand the old "Safe
  pick" tag.)
- Delivery: bought food drops from the shelf straight into the pantry (12/10 brief), and Jay rides by on his
  scooter (`art/delivery_jay.png`, `ui.delivery` in `data/game_data.js`; not a `customer_` picture, so he never
  comes in as a customer): along the back behind the counter and the customers, a wave by the door, then off (with a
  honk; v7 15.3 took his "Delivery!" bubble away with the rest).
- Pantry (v6 14.5 and 14.9, which took the cubby frames away again): one pile per food and star tier (higher stars
  first, next to each other), standing right on the panel with a soft round shadow, fitted by its drawn part like
  the market's foods. Its "×N" is a dark brown circle at the top right on every pile (×1 and starred ones too), its
  stars sit at the top left, outlined so they show on light foods, and its name is always under it, in the panel
  title's bold rounded font (two lines for a long English name while there is room, else one line cut short, the
  whole name in the tooltip). It never scrolls (`fitPantry` in js/game.js): the foods are about 73px, 5 a row, 16px
  apart; with more piles they get smaller and more fit a row (down to 56px); if even that is too much, the market's
  foods are drawn smaller so the market panel is shorter, and only then (some 30 piles) the foods go below 56px.
  (`ui_pantry_cubby.png` is no longer used.) Click a pile to put one in the wok; drop a pile on itself or
  double-click it to merge two into one with an extra star. With one food in the wok, piles already tried
  with it (no recipe) get a "Tried ✗" stamp; two such foods in the wok stamp the wok. Likewise (the user, 12/11:
  "已经制作过的菜 再放到锅子旁边的时候 可以提醒 已经发现这道菜了"), piles that make a dish already discovered with it
  say "Known ✓" / "已发现 ✓", and two such foods put a green "Discovered ✓" stamp with the dish's picture on the wok,
  with the dish named in the hint under Cook! (it can still be cooked). The stamps go while the foods are in the wok.
- The stir-fry (brief v5): the wok is the side view (`ui_wok_side.png`) on a brick stove (`ui_stove.png`, v6); the
  two food spots are dashed circles on the stove top, either side of the wok ("+" while empty). Cook!:
  the two foods fly into the wok, it rocks and tosses them 2-3 times over flickering flames (`ui_flame.png`) with
  steam rising (`ui_steam.png`), about 1.2 s; then the dish pops out with a sparkle and drops onto its plate in the
  tray (the new-recipe card flips after it, first time only), or a grey puff of smoke (`ui_smoke.png`) and the
  usual "no recipe" message. A click on the wok (or on Cook! again) skips it; with effects off or when the player
  prefers reduced motion there is no animation. Only the animation is new: the rules, messages and log are as
  before, and the result is applied once, at the end of the animation or on skip.
- Recipes: the book button sits next to Cook! (it was in the top bar; playtesters couldn't find it); since v6 it is
  the only one (the Today box had a second). It
  glows after a new discovery; the new-recipe card says the dish was saved there. The book has a tab per taste
  (All, Sweet, Seafood, Fresh, Strong, Spicy, each with found/total), since customers order a taste: a dish of
  two tastes is under both. Each tab lists the known dishes with their taste chips, hints for that taste's
  undiscovered dishes and how many still need a locked ingredient; failed pairs are on the All tab.
  Hints are only for dishes whose two ingredients are both unlocked, and show the one unlocked later
  ("??? = Wasabi + ???"). A note under the hints says the hidden one is already unlocked (a starter, or unlocked
  before the one shown) and may have to be bought at the market (12/10: the user asked whether ??? could be locked).
  Under the tabs is a row of the unlocked ingredients (on a taste tab only that taste's, e.g. Sweet: strawberry,
  jelly, cheese, red bean, durian): pick one to see only the discovered dishes with it, then how it goes with every
  other unlocked ingredient: ✓ = a dish you know (with its picture), ? = not tried yet, ✗ = tried, no dish; and how
  many of its dishes are still to find (12/11, the user: "甜的里面细化到具体哪几个食材 … 然后可以搭配什么"). It gives
  nothing away that the hints don't.
- First-time tips follow the onboarding script; "?" in the top bar lists them all. The merging tip (and a note in
  the serving tip) says customers only want 1★ at first: 2★ from `CUSTOMER_GROWTH_TRANSITION_SALES` (53) total
  sales, Food Critics' 3★ from `CUSTOMER_GROWTH_LATE_SALES` (120) (12/10, the user: "新手教程里面需要告诉大家
  两星三星不会很早出来"). Tips show once per browser. Sounds are generated in the
  browser; the speaker button turns them off. Interface art (`art/ui_*.png`) comes from the paper-prototype art.
- Taste tag colors are in `data/game_data.js` (`tasteColors`).
- Every food and dish picture is a transparent PNG (12/4: 8 ingredients and 11 dishes had white backgrounds,
  removed keeping all white that belongs to the food). The white-background originals are in
  `art_white_bg_originals/`. `tools/build_data.py` still marks any PNG without transparency as `opaque`,
  and the game blends those into light surfaces.

## Rules the game follows (from the Economy sheet)
1. Each game uses `INGREDIENT_POOL_SIZE` ingredients: the 4 starters + a random draw from the rest.
   The recipe book only counts dishes this pool can make. The game is won when every pool ingredient is unlocked
   and every one of those dishes is discovered (12/10, the user: "胜利条件是解锁全部食材和菜谱"; the sheet's
   `RECIPE_COMPLETION_REQUIRED` = 1, `SCORE_ON_ALL_INGREDIENTS_UNLOCKED` = 0). Every ingredient is in some dish,
   so the last discovery always comes after the last unlock; the win screen shows the day.
2. Start with `STARTING_COINS` coins and `INITIAL_INGREDIENT_UNITS` 1★ units of each starter.
3. Market: each day offers up to `MARKET_SLOTS_PER_DAY` unlocked types, `MARKET_STOCK_PER_DAY` 1★ units
   each, at each ingredient's own price: first both ingredients of one dish already in the recipe book
   (`MARKET_KNOWN_RECIPE_GUARANTEE`, never yesterday's dish when 2+ are known: `MARKET_AVOID_PREVIOUS_ANCHOR`;
   shown as the gold "Known recipe" pair), then the oldest unlocked ingredient never offered yet
   (`MARKET_NEW_INGREDIENT_PRIORITY_SLOTS`; tagged "New"), then random picks. Unsold stock resets daily.
4. Merge two items of the same type and stars: 1★+1★ → 2★, 2★+2★ → 3★. A dish has the lower star tier.
   Two identical ready dishes (same dish, same stars) also merge into one with an extra star (drag one
   onto the other), priced like a dish cooked from higher-star ingredients; their seasoning bonuses add up.
   Price = base price + star bonus, where the bonus is `C x QUALITY_COST_MULTIPLIER_n_STAR +
   QUALITY_FLAT_PREMIUM_n_STAR` and C is the sum of both ingredients' prices.
5. Seasoning: up to `SEASONING_MAX_ATTEMPTS` rolls; success (`SEASONING_SUCCESS_PROBABILITY`, 3-6 on a die)
   multiplies the dish's current price by `SEASONING_MULTIPLIER_FIRST`, then `SEASONING_MULTIPLIER_SECOND` (both
   1.6), rounding each step to `SEASONING_ROUND_DIGITS` (0: whole coins, halves up), e.g. 10 → 16 → 26; the
   gain is the dish's seasoning bonus, which merged dishes add up. Failure destroys the dish. Without the
   multipliers the fixed `SEASONING_BONUS_FIRST` / `_SECOND` would apply (now 0; they were +3 / +4).
6. Customers: each bell press draws one with a die's odds, without showing a die (1-3 Student, 4-5 Regular,
   6 Food Critic; a locked type is drawn again on the spot; a swap draws its replacement the same way). Each has
   their own minimum star tier and budget, and orders 1-3 things (see "Economy sheet of 12/10 (evening)"
   below: the odds grow with Total Sales). The taste is random
   among the tastes of the ingredients unlocked so far (at the start: the starters' Sweet, Seafood, Strong),
   so every request can be met; unlocking the first ingredient of a new taste opens that taste and the
   unlock popup says so. A liked ingredient ("Sweet + Garlic") and a disliked one ("No Scallop") are taken
   from one dish of that taste the player can make TODAY, so that dish meets the whole order the day the
   customer comes (12/10, the user: "人们如果不想要某个食材 那拿到菜必须是可以做出来的"): both of its ingredients
   are in the pantry or the wok, or still on sale at today's market, or the dish is already made; discovered or
   not. Such orders only take a taste that has such a dish; only if none exists at all does the order fall back
   to any dish of unlocked ingredients (the sheet's wording: "may be undiscovered or unavailable today").
   Checked in the browser: 0 of ~11,600 such orders could not be made from that day's market with an empty
   pantry (before: 20-56% once more than 10 ingredients were unlocked, since the market sells 10 kinds a day),
   and swaps still change the taste and the wanted ingredient. Dragging a dish over a
   customer ticks what it matches and marks a disliked ingredient in red.
   The Food Critic opens at `FOOD_CRITIC_UNLOCK_STAGE` (since the 12/10 evening sheet: the 2nd unlock, at 53
   Total Sales; from earlier that day the 4th, before that the 2nd).
   Exactly `CUSTOMERS_SERVED_PER_DAY` customers come each day (12/9: no more than that; before, more kept
   coming and the rest were sent home at the 5th sale). Up to `COUNTER_CAPACITY` wait at once; once today's
   customers have all come the bell says so. A customer swapped in (rule 10) takes the place of the one who
   left, so a swap doesn't add a customer. The day ends when all of today's customers have been served.
   The user kept exactly 5 on 12/10; the sheet agrees since its 12/10 evening version
   (`MAX_NON_REFRESH_ARRIVALS_PER_DAY` = 5, earlier that day 7). The game takes the number from
   `CUSTOMERS_SERVED_PER_DAY`.
7. A sale pays min(price, budget). A dish with the customer's taste adds `TASTE_TIP`; a dish without it,
   or with an ingredient they won't eat, pays `MISMATCH_MULTIPLIER` of that (rounded down), no tip.
   A recipe's first sale adds `DISCOVERY_BONUS`.
   A dish with the ingredient they asked for adds `INGREDIENT_MATCH_BONUS` (1, the same as `TASTE_TIP`), even
   at half price. `INGREDIENT_REQUIRED_FOR_FULL_PRICE` = 1 would pay full price only when the dish has both
   the taste and the ingredient (the sheet has 0).
   Everything received counts toward coins and toward Total Sales Earned.
8. Unlocks at `UNLOCK_THRESHOLD_01..` of Total Sales Earned (since 12/10 1.5x the 12/3 numbers: 23, 53, 83,
   120, 158, 203, 248, 293, 345, 398, 450, 510, 570, 630, 698, 765, 840): a random pool ingredient, plus
   `UNLOCK_GIFT_UNITS` free 1★ unit. With `MARKET_FILL_EMPTY_ON_UNLOCK` = 0 it reaches the market from
   the next day (it is first in line for the "New" slot).
10. Swap a customer (↻ on their bubble, `CUSTOMER_REFRESH_*`): they leave and a new customer is rolled
   into the same spot. The first swap each day is free, then each costs 2 more (0, 2, 4, ...). Fees come
   out of coins only (not Total Sales); a swap is not a sale.
   Since 12/10 the new customer never repeats the order of the one sent away ("Double Exclusion"): another
   taste (`CUSTOMER_REFRESH_EXCLUDE_TASTE`) and, if that customer wanted an ingredient, not that ingredient
   (`CUSTOMER_REFRESH_EXCLUDE_WANTED_INGREDIENT`). Only the customer sent away counts, not earlier swaps; type
   and minimum stars are rolled as usual, and customers who come with the bell are not filtered.
11. No closing early: taken out after the 12/4 playtest (the sheet has `EARLY_CLOSE_ALLOWED` = 0 since 12/10).
9. The game ends when every ingredient is unlocked and the book is complete (rule 1), after `TEST_DAYS` days
   (0 = no limit, the current setting), or
   when today is stuck: no ready dish anyone at the counter takes, no dish that can still be made with the
   coins, food and market at today's price, and swapping can't help. If a swap could help (a dish you have
   or can make, and coins for the next swap), the game says so once a day and the ↻ buttons pulse.
   There is no free rescue (12/10, the user: "免费兜底机制不要保留"): the sheet's `FREE_FALLBACK_UNITS` is
   not read at all.

## Playtest rules (12/4)
Set in `data/game_data.js`. The sheet has them too, and its keys win (`DAYTIME_PURCHASE_MARKUP`,
`CUSTOMER_BUDGET_SPREAD`, and since the 12/10 evening version the star and order odds); minimum stars, budgets and
the Food Critic's orders changed that evening (see "Economy sheet of 12/10 (evening)").
- Morning market: food costs its regular price until the first bell of the day ("Open & ring"); after that
  the same crates cost `daytimeMarkup` (0.5 = +50%, rounded up: 2 → 3, 3 → 5, 4 → 6) more
  (`DAYTIME_PURCHASE_MARKUP`). Unsold stock still resets the next morning.
- Minimum stars per customer (`stars` per customer type, now a fallback): Students 1★; Regulars 1★ 40% / 2★ 60%;
  Food Critics 3★ (they only come on a 6, after `FOOD_CRITIC_UNLOCK_STAGE`).
- Budgets: the sheet's budget ± up to `budgetSpread` (0.2 = 20%), rounded, per customer (`CUSTOMER_BUDGET_SPREAD`);
  Students no longer (12/10 evening).
- Orders (`demands`): 1 = a taste; 2 = + an ingredient they'd like (bonus); 3 = + an ingredient they won't eat
  (half price). Equal odds of 1, 2 or 3; Students order at most 2.

## Playtest changes (12/9)
- "Safe pick means what?": the known-recipe crates are now one gold frame with "+" and a "Known recipe" tag with
  the dish's picture (see the market above); the morning-market tip and the day's market note say what it is.
- Saving: the whole game is saved in the browser's local storage (`wk_save`) after every move and when the page
  closes; Continue on the start screen picks it up where it was left (a game left on the day's summary shows the
  summary again). One saved game; it is deleted when the game ends. It stays in that browser on that computer
  (the single-file version, `index.html` and the claude.ai link each keep their own unless the browser shares
  storage between them), and clearing the browser's data deletes it. Where the browser keeps no storage the
  start screen doesn't mention saving. A save that names foods or dishes the menu no longer has is not offered.
- Account save (the claude.ai link only): the artifact declares the `db` and `user` capabilities, and the game
  also keeps the save in each player's own Claude account, at `data/users/<their id>/save` (gzip-compressed;
  a document holds at most 256 KiB). Only that player can read or write it, the artifact's owner included
  (declared rules: shared paths admin-only, `data/users/{self}` read and write at Contributor). The game reads
  it once when the page opens and never writes before that read answers; then it writes after a pause in play
  (3 s, at most every 15 s) and when the page is hidden or closed, and deletes it when the game ends. The start
  screen offers the newer of the browser's and the account's save. If the player started before the account
  answered and the account holds another game (or a newer save of this one), a popup asks which to keep.
  The start screen says "kept in your Claude account" only once it is known to work (a save was found there);
  otherwise the first successful write shows a toast. People with view-only access on the link cannot write
  there: for them the game quietly keeps the browser save. For classmates to get account saves, the owner gives
  them Contributor access in the share menu, and they must be served the newest version.
- Recipe book tabs per taste (see Recipes above).

## Economy sheet of 12/10
- Unlock thresholds are 1.5x the 12/3 ones (23, 53, 83, 120, ... 840); the Food Critic opens at the 4th unlock
  (120 Total Sales) instead of the 2nd.
- Still exactly 5 customers a day: the sheet's `MAX_NON_REFRESH_ARRIVALS_PER_DAY` = 7 (up to 7 arrive, the 5th sale
  sends the rest home) is not used; the user kept 5 on 12/10.
- A swapped-in customer never repeats the order of the one sent away: another taste, and not the ingredient that
  customer wanted (rule 10).
- `FOOD_CRITIC_MIN_STARS` = 3 and `EARLY_CLOSE_ALLOWED` = 0 now match what the game does. Apart from the two
  swap keys above, the 44 new keys (`CUSTOMER_BUDGET_SPREAD`, `DAYTIME_PURCHASE_MARKUP`, `INGREDIENT_MATCH_BONUS`,
  the `*_PROBABILITY` odds, ...) describe what the game already did, or are not used
  (`MAX_NON_REFRESH_ARRIVALS_PER_DAY`), so they change nothing.
- Saves made before keep their progress; the next unlock uses the new thresholds, and a Food Critic who already
  comes keeps coming.
(The evening version below changed the Food Critic back to the 2nd unlock and the arrivals key to 5.)

## Economy sheet of 12/10 (evening)
The team's `Weirdo_Kitchen_Economy (2) (3).xlsx`; the user: "最新的表格 你照着改" (follow the latest sheet).
- Customer growth (`CUSTOMER_GROWTH_*`): the minimum-star odds depend on Total Sales. Early (0-52): Regulars
  always 1★, no Food Critics. Transition (53-119, from the 2nd unlock): Regulars 1★ 80% / 2★ 20%, Food Critics
  open and always want 2★. Late (120+, from the 4th unlock): Regulars 40% / 60%, Food Critics 2★ 30% / 3★ 70%.
  Students are always 1★. (`REGULAR_EARLY_*`, `*_TRANSITION_*`, then `<KEY>_MIN_STARS_<n>_PROBABILITY`.)
- Budgets per star tier, each ± up to 20%: Regular 1★ 14, Regular 2★ 20 (`REGULAR_BUDGET_2_STAR`), Food Critic
  2★ 22 (`FOOD_CRITIC_BUDGET_2_STAR`), Food Critic 3★ 48. Students: MAX(7, M + 0 or 1, each 50%), no ±20%, where M
  is the cheapest 1★ base price of a dish that fills their whole order with unlocked ingredients (discovered or
  not, whatever today's market has) (`STUDENT_DYNAMIC_BUDGET_ENABLED`, `STUDENT_BUDGET_MINIMUM`, ...).
- Order size (`<KEY>_DEMANDS_<n>_PROBABILITY`): Students 1 or 2, Regulars 1, 2 or 3 (equal odds as before); Food
  Critics never taste only: 2 things 2/3, 3 things 1/3.
- Seasoning multiplies the price by 1.6 per success (rule 5) instead of +3 / +4.
- Everything is fixed when the customer walks in (`CUSTOMER_ORDER_FIXED_AT_ARRIVAL`), as before.
- Old saves: customers already waiting keep their orders and budgets; a save already past the 2nd unlock gets the
  Food Critic when it is loaded.
- Checked in the browser (3000 customers per type and phase): the star odds, order sizes and budget ranges match
  the sheet (Regular 1★ 11-17, 2★ 16-24; Critic 2★ 18-26, 3★ 38-58; Students 7 with only the starters, 7-11 with
  everything unlocked), seasoning 10 → 16 → 26, two seasoned 1★ jams merge to 14, and the Food Critic opens at
  the 2nd unlock.
