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
- `../Weirdo_Kitchen_Economy.xlsx` - every balance number (currently the team's version of 12/11,
  `Weirdo_Kitchen_Economy (2) (4).xlsx`; the one of the evening of 12/10 is kept as
  `../Weirdo_Kitchen_Economy_old_2026-12-10_evening.xlsx`, the one from earlier that day as
  `../Weirdo_Kitchen_Economy_old_2026-12-10.xlsx`, the 12/3 one as `../Weirdo_Kitchen_Economy_old_2026-12-03.xlsx`):
  ingredient prices, starting coins, pool size, market slots and stock, customer budgets and minimum stars,
  star bonuses, seasoning, the payment rules (liked-food markup, discounts, full-match reward, Food Critic
  refusals), discovery reward, unlock thresholds, dish base prices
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
  sparkles twinkle round it (`coverDish`: the plate's x/y and the sparkle points, % of the screen); the "?" glows
  softly, every few seconds one classmate hops (never all at once, since 12/12 night), and the classmate under the mouse
  hops (judged on what is drawn, not the picture's box). With effects off (`__noFx`) or reduced motion it all stands still. Then the title "Weirdo Kitchen" in the display font at the top (or a drawn logo:
  put it in `art/` and set `ui.titleLogo`, e.g. "title_logo.png"), and Start at the bottom centre on the empty
  floor. Now and then Jay rides past a back window (`coverJay`: the window as [left, top, right, bottom] % and
  the seconds between rides; null = no Jay). Change the numbers
  and reload to see the cover move. (The old one-picture cover `art/cover_ten_customers.png`, with the in-game Ty
  and Jessie of earlier on 12/10, is no longer used; the replaced pictures are in `art_replaced_2026-12-10/`.)
  The game saves itself in the browser after every move (see "Saving" below); with a saved game the start screen
  shows 继续营业 with "第 X 天 · 菜谱 Y/88" under it, and 新游戏, which asks first because it replaces the saved game
  (the buttons since 12/12 night: see "Clear summary, kitchen memories, clear records, the cover" at the end).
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
  strip scrolls (a "+N" chip, or the mouse wheel). Dishes don't keep overnight (the user, 12/11 night: "到了第二天没卖出去的菜
  会在开业前回收，让jay骑车来收走"): the day's summary says how many are left, and the next morning, before the shop
  opens, Jay rides in along the back, the dishes fly from the tray onto his scooter and he rides off ("Jay took away
  the dishes left from yesterday (n)"); no coins back. `collectLeftoverDishes: false` in `data/game_data.js` keeps
  them for the next day as before.
- The bell (top-left of the scene): each press brings one customer in at once, who reaches the counter in 0.8 s
  (12/10, the user: "删除摇骰子等人进来这个操作，要等待的时间太长了" / "就点一下铃铛进一个人"; before, a die
  rolled on the bell and they walked 1.6 s). When the counter is full the bell stays as a readable, disabled
  button that says so ("Counter is full" / "柜台满了").
- Customers: every `art/customer_<name>.png` (except student / regular / critic) is a classmate look; each
  arriving customer is a random classmate. Their heights follow the cover: `classmateSizes` in
  `data/game_data.js` sets each picture's size (1 = full size; Jessie is the smallest). A new classmate picture
  gets `classmateSizeDefault`. Brief v7 (15.2, 15.3): each classmate has three faces, `art/<short name>_wait.png`,
  `_happy.png` and `_disgust.png` (`ui.faceArt`), the same size and crop as their customer picture: the waiting face
  at the counter; after every successful serve the happy face and a little hop, whatever the price (the user, 12/12
  night: "上菜成功应该是开心的表情哦 有些角色并不是"; from 12/11 night until then the face followed the price: happy only at
  full price, the waiting face at 80% / 70%, disgusted at half), for 1.2 s (`FACE_MS`) while the payment card shows,
  then they go as before. A customer who refuses a dish pulls the
  disgusted face for 1.2 s and keeps waiting (my addition for the 12/11 refusals), and when seasoning ruins a dish
  everyone at the counter does. A missing face falls back to the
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
  coin, the curl 1.4 times its size in the picture (`--cs`). Every line is centred on the slip, the same way whatever
  the slip holds (the user: "不要太靠左 居中一点", then "为什么有些居中有些不是": a centred block of lines left-aligned
  looked different from slip to slip): the name with its stamp as one group, each line of wants, the stars with the
  budget; the Serve stamp sits in the middle of the room left of the swap price (`fitSlip`); the Serve stamp, the swap
  price and the ↻ share one centre line. From the top, 5-6px apart, with no empty
  line between them (free space is at the bottom): the name under the red band with the type on its right as a
  rectangular ink stamp (14.17: the word across it in bold, 15px then 18px, a 2px border and a 12% fill in its colour, a
  slightly rough edge from `#ink-rough` in index.html on the frame only, -6°; Student #2F5FA8, Regular #276A43, Food
  Critic #7A3FA0 in `ui.typeStampColors`: the brief's Regular green #2E7D4F gives only 3.7:1 on the paper, so it is
  a little darker to pass 4.5:1); "Wants: <taste>" with the taste in its own colour and a red pen underline; one
  line for the foods, "Likes: <food> +6" (on a little gold coin the full-match reward their taste with that food
  brings, `FULL_MATCH_REWARD_<tier>`: Student 2, Regular 6, Critic 10 / 16; the tooltip adds the markup and what a
  dish of their taste without it pays) and "No: <food>" (faded, one thin red
  pen line across it) side by side, left out when they have neither; then the minimum stars as "N★+" and the budget
  (coin + number in a clear font, never handwritten numbers). The pieces of the sprite sheets are set in
  `data/game_data.js` (`ui.sprites`), and the string is drawn by the game with the knots of `ui_order_string.png`.
  At the bottom left, the Serve stamp (brief v2's states, v5's colours, 14.15: at the bottom, so an empty slot leaves
  the space at the bottom, not in the middle; a flat ink stamp, clear of the curled corner): it only shows what the
  payment rules (`paymentFor`) already say, for the best-paying of the ready dishes they'd take (`serveOptions`). None
  they'd take (too few stars, or a Food Critic's refusal): no stamp. The best pays full price: red "Serve ✓", with
  "+n" when a dish also earns the full-match reward. The best has their taste but not the food they'd like: yellow
  "Serve 80%" (Regular) / "Serve 70%" (Critic) ("上菜 80%"). Otherwise (wrong taste, or a food a Regular won't eat):
  yellow "Serve ½" / "半价上菜". Pressing it opens the picker (14.13), also for one
  dish, and never picks for you. v7 (14.16, laid out like the user's reference picture): the game dimmed behind, a
  wooden frame with the blank menu paper inside (`ui.menuPaper`, `art/ui_menu_paper.png` as a 9-slice; missing: the
  frame's board colour); the question in red ("Which dish for Ty?"); the customer's request in a dashed box (taste,
  the food they'd like, the food they won't eat, budget); then one paper ticket per dish (best paying first;
  identical dishes, same dish, stars, price and seasoning, are one ticket with "×n", and of those the selected one is
  served), in the slip's paper colour with a perforated left edge and a thin outline (green = every demand met,
  yellow = some, brown = none): the dish (80px), its name and stars in handwriting (22px), ✓/✗ for each demand
  (taste, the food they'd like, "No durian" / "Has durian"; 16px), then ink tags without pills (15px): Full price /
  "80% price" / Half price, "Full match +n" (the full-match reward), "Liked food +n" (what the liked food's markup
  added to the price, after the budget cap), "📖 New discovery +n" (the first-sale reward); on the right the price this
  customer pays for the dish (30px with a 28px coin, "Dish price" 13px) and a Serve stamp (18px), green when every
  demand is met, otherwise yellow; Cancel is a smaller button at the bottom. Dishes they'd refuse are not listed.
  Every tag comes from `paymentFor`, which also pays the coins (the taste tip of 14.16's CHECK is retired since the
  12/11 sheet).
  Swapping (14.12, 14.15): the paper's own curled corner is the button, drawn 1.4x its size in the picture: ↻ written
  on it in dark ink (27px at 1600×950), and next to it, small, what a swap costs, saying what it is for ("Free swap" / "免费换人", "Swap 2" / "换人 2"
  with a coin; it used to sit by the budget and read like part of it); on hover the corner lifts a little (the curl
  is the slip picture's corner piece again, cut to the curl's shape, rotated 8° with a shadow, the slip picture under
  it masked out); the button covers the curl and the words.
  Served (14.14, redone after the user's reference picture, 12/11): one paper card (the menu paper) pops up on the
  counter in front of the customer, below their face (which shows their reaction): the title ("Served!", or "New
  dish, first sale!" for a first sale), the dish and its name, a line each for the dish payment (80%, 70% or half price
  says so), what the liked food's markup added and the full-match reward (green) and the discovery reward (purple,
  when the recipe book glows once), then
  "Total earned" in big numbers counting up; its coins fly into the coin counter, which counts up too, and the card
  goes. A first sale adds a purple note. About 2.5 s, a click skips it, none with effects off. The numbers are the
  ones serve() added; an unlock, the first-sale tip and closing time wait for it. The "Served" stamp lands on
  the slip, then the slip tears off and flies away (swapped or closing time: it slides back up). A new customer's slip slides down onto the string as they walk in.
  While a dish is dragged or selected in the tray, the customers who would take it, and their slips, glow: green =
  full price, yellow = less (80%, 70% or half). A dish dragged over a customer or their slip ticks what it meets and
  greys out the rest; too few stars or a food they won't eat is marked red, and a refusal makes the stars flash, with
  a message saying why (too few stars; a Food Critic won't eat one of its foods; neither their taste nor their food).
  The budget: v1 and v3 of the brief put it with the stars; the user first kept it next to the name ("预算放在名字旁
  边", "放回名字旁"), then v5, her chosen slip style, puts it with the stars again, which is what the slip shows; asked, she
  kept it there ("保持现在").
- Behind the slips the picture is a little less saturated and a soft warm dark band covers the top third of the
  scene (brief v4), so the slips stand out.
- Top bar, middle (12/12, the user: "中间放两个进度块，每块都有图标、数字和一条进度条"): two progress blocks, each an
  icon, a number and a bar. Ingredients (a basket): "Ingredients 7/21" (unlocked / this game's foods), the bar
  filling as far as Total Sales go towards the next unlock with "Total sales X / Y · next: ___" above its end, then
  the next food in colour, the three after it as dark silhouettes and "+N" for the rest (the next unlocks are drawn
  ahead in that order, `state.upcoming`). An unlock plays the celebration as before; when it is closed the number
  hops, the bar starts again from empty and the foods move on one stop. Every food unlocked: "✓ All ingredients
  unlocked" in 16px bold with a small gold stamp (★) and the bar full; no food picture (the unlock road of 12/10
  kept the last food unlocked at its start, a lone garlic once everything was unlocked). Recipes (a book):
  "Recipes 4/88" (found / the dishes this game can make) and a bar; the number hops on a new recipe. The book
  button next to Cook! still opens the book.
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
  (`ui_pantry_cubby.png` is no longer used.) Tabs by taste next to the title (the user, 12/11 night: "食材柜也按按照
  口味来个按钮吧"), like the recipe book's: All and each taste unlocked so far, a dot in its colour, how many foods in
  the tooltip, a taste with none greyed out; only that taste's piles show, and a food of another taste arriving
  (bought, a gift) switches back to All. Click a pile to put one in the wok; drop a pile on itself or
  double-click it to merge two into one with an extra star. With one food in the wok, piles already tried
  with it (no recipe) get a "Tried ✗" stamp; two such foods in the wok stamp the wok. Likewise (the user, 12/11:
  "已经制作过的菜 再放到锅子旁边的时候 可以提醒 已经发现这道菜了"), piles that make a dish already discovered with it
  say "Known ✓" / "已发现 ✓", and two such foods put a green "Discovered ✓" stamp with the dish's picture on the wok,
  with the dish named in the hint under Cook! (it can still be cooked). The stamps go while the foods are in the wok.
- The stir-fry (brief v5): the wok is the side view (`ui_wok_side.png`) on a brick stove (`ui_stove.png`, v6); the
  two food spots are dashed circles on the stove top, either side of the wok ("+" while empty). Cook!:
  the two foods fly into the wok, it rocks and tosses them 2-3 times over flickering flames (`ui_flame.png`) with
  steam rising (`ui_steam.png`), about 1.2 s; then the dish pops out with a sparkle and drops onto its plate in the
  tray (the 发现新菜 popup opens after it, first time only), or a grey puff of smoke (`ui_smoke.png`) and the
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
   left, so a swap doesn't add a customer. When all of today's customers have been served it is closing time
   (12/12, below): no more customers, but the day ends only when the player closes up.
   The user kept exactly 5 on 12/10; the sheet agrees since its 12/10 evening version
   (`MAX_NON_REFRESH_ARRIVALS_PER_DAY` = 5, earlier that day 7). The game takes the number from
   `CUSTOMERS_SERVED_PER_DAY`.
7. Payment (since the 12/11 sheet, its "Settlement order"; `paymentFor` in js/game.js):
   1. Refusal (`refusalOf`): everyone refuses too few stars; Food Critics also refuse a dish with the food they won't
      eat (`FOOD_CRITIC_REJECT_DISLIKED_INGREDIENT`) and one with neither their taste nor the food they'd like
      (`FOOD_CRITIC_REJECT_NEITHER_MATCH`). The dish stays, no sale, no coins.
   2. The food they'd like in the dish raises this customer's quote by `INGREDIENT_MATCH_MARKUP_<tier>` (Student 1,
      Regular 1★ 2 / 2★ 3, Critic 2★ 4 / 3★ 6), even with the wrong taste; the dish's price is unchanged.
   3. A multiplier, rounded down: wrong taste, or a food they won't eat, `MISMATCH_MULTIPLIER` (½); their taste
      without the food they'd like `MISSING_INGREDIENT_MULTIPLIER_<type>` (Student 1, Regular 0.8, Critic 0.7).
   4. What is left is cut to the budget.
   Steps 3 and 4 in this order since the smooth-unlock sheet (12/14, `MISMATCH_BEFORE_BUDGET_CAP` = 1); with 0 (the
   sheets before it) the quote was cut to the budget first and then discounted.
   5. Outside the budget: `FULL_MATCH_REWARD_<tier>` (Student 2, Regular 6, Critic 2★ 10 / 3★ 16) for their taste +
      the food they'd like + nothing they won't eat (none for an order of only a taste).
   6. Outside the budget: `DISCOVERY_BONUS` for a recipe's first sale.
   The tier is the customer's type and the stars they ordered, never the stars of the dish
   (`econFor`: `<PREFIX>_<TYPE>_<n>_STAR`, else `<PREFIX>_<TYPE>`). The old `TASTE_TIP` and `INGREDIENT_MATCH_BONUS`
   are 0 in the sheet and no longer read; `INGREDIENT_REQUIRED_FOR_FULL_PRICE` is retired.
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
   when today is stuck: no ready dish anyone at the counter takes (stars, and a Food Critic's refusals), no dish
   that can still be made with the coins, food and market at today's price that a customer still to come (1★) or
   one waiting would take, and swapping can't help. If a swap could help (a dish you have or can make, and coins
   for the next swap), the game says so once a day and the ↻ buttons pulse.
   Before that loss comes the sheet's once-a-day emergency rescue (`FREE_FALLBACK_*`, since 12/14; see "The team's
   smooth-unlock sheet"): a free 1★ Strawberry and Garlic, then the check again when its card is closed. (12/10 the
   user had said "免费兜底机制不要保留" and on 12/11 "不加，保持现在"; on 12/14 they had the game follow the sheet.)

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
- Orders (`demands`): 1 = a taste; 2 = + an ingredient they'd like; 3 = + an ingredient they won't eat (what each
  does to the price: rule 7). Equal odds of 1, 2 or 3; Students order at most 2.

## Playtest changes (12/9)
- "Safe pick means what?": the known-recipe crates are now one gold frame with "+" and a "Known recipe" tag with
  the dish's picture (see the market above); the morning-market tip and the day's market note say what it is.
- Saving: the whole game is saved in the browser's local storage (`wk_save`) after every move and when the page
  closes; Continue on the start screen picks it up where it was left (a game left on the day's summary shows the
  summary again; one left at closing time comes back to closing time). One saved game; it is deleted when the game ends
  (since 12/12 night a won game first goes into the clear records, `wk_clears`: see the last section). It stays in that browser on that computer
  (the single-file version, `index.html` and the claude.ai link each keep their own unless the browser shares
  storage between them), and clearing the browser's data deletes it. Where the browser keeps no storage the
  start screen doesn't mention saving. A save that names foods or dishes the menu no longer has is not offered.
- (Removed on 12/13, see the last section: from 12/9 to 12/13 the claude.ai link also kept each player's save in
  their own Claude account.)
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

## Economy sheet of 12/11
The team's `Weirdo_Kitchen_Economy (2) (4).xlsx` (the user: "最新的经济系统 你看下更改"); the evening one of 12/10 is
kept as `../Weirdo_Kitchen_Economy_old_2026-12-10_evening.xlsx`. Menu, unlocks, market, seasoning and customer
growth are unchanged.
- Payment redone (rule 7): no taste tip and no +1 liked-food bonus any more; instead a liked-food markup inside the
  budget, 80% / 70% for a Regular's / Critic's taste without the food they'd like, a full-match reward outside the
  budget, and Food Critics refuse a dish with the food they won't eat or with neither their taste nor their food.
  The slips, the Serve stamp ("Serve 80%" / "Serve 70%"), the picker's tags, the payment card, the glow, the faces,
  the day summary ("Full-match rewards · discovery rewards · sales below full price") and the tips follow.
- Food Critic budgets: 2★ 24 (19-29), 3★ 54 (43-65) (were 22 and 48).
- Not used: the "emergency rescue" (`FREE_FALLBACK_*`), on the user's choice (rule 9). (In the game since 12/14.)
- Checked in the browser: `paymentFor` against the sheet's Settlement formulas for all 5 order tiers x taste /
  liked food / disliked food / stars / three prices / three budgets / first sale or not: 1620 cases, no difference;
  the slips, stamps, picker, payment card, refusals (both kinds, English and Chinese) and the stuck check with a
  Critic who refuses every dish. Old saves: their log's taste tips count as rewards in the summaries.

## Progress blocks and closing time (12/12)
- Top bar: the unlock road became two progress blocks, Ingredients and Recipes (see Top bar, middle, above).
- Closing time (the user: "第五位客人服务完不要直接进入下一天 得有时间采购囤货的物资"): after the day's last customer
  no one else comes, but the day goes on until the player closes up. A slip of its own hangs in the middle of the
  order string ("Closing time · All 5 of today's customers are served", and while the market still has food "市场里有
  食材，可以囤货" / "The market has food: stock up for tomorrow": the user, 12/12, "市场里面没食材的时候不要提醒这一句"; its words
  centred on the paper with room around them and the button always at the same place near its foot: "居中 不要很紧凑
  打烊下一天按钮就固定偏下方一点") with a
  red "Close up · next day" button, which shows the day's summary as before; its "Next day" starts tomorrow. Meanwhile
  everything but serving works: buy from today's market (food keeps overnight), cook, merge, season. The market keeps
  the daytime price (+50%), as the sheet's `DAYTIME_PURCHASE_MARKUP` holds from the first bell; dishes still don't keep
  overnight (Jay). A first-time tip by the market explains it (and 怎么玩's 调味与打烊 page). Saved as `state.dayEnded` (false
  until the player closes up): a game left at closing time comes back to it, one left on the summary to the summary;
  saves from before 12/12 left on the summary come back to closing time. Logged as `closing_time`, then `day_end`.
- Checked in the browser: the 5th customer rung in and served leads to closing time (no summary), buying then costs
  the daytime price and lands in the pantry, a reload comes back to closing time, "Close up · next day" shows the
  summary, a reload there shows the summary again, and "Next day" starts day 4 with the bell back; the progress
  blocks before and during an unlock celebration, after it (number hop, bar from empty, the foods moving on) and with
  every food unlocked, in Chinese and English; the single-file build; no console errors.

## Phone layout (12/12)
The user: "你帮我做一个移动端适配"; asked, she chose a portrait-only layout ("竖屏专用布局").
- Before: on a phone the page zoomed out to fit the 1920px stage before it was scaled, so the game was a thin strip
  or off the screen, and dragging did nothing (phones have no HTML drag and drop). Now the viewport has
  `minimum-scale=1` (no zooming out, no pinch zoom), the stage is `position: fixed`, and `fitStage` measures the
  window with `visualViewport`.
- A window taller than wide (`width < 0.82 x height`: a phone held upright, a tablet standing) gets the portrait
  layout: the stage is 720 wide and as tall as the window's shape (at least 1220; shorter screens get side margins),
  shown at about half size on a phone. One column (`#stage.portrait` in style.css): the top bar (the stats and the
  buttons, then the two progress blocks, with 2 silhouettes and the note "9/23"), the counter scene (422 tall), the
  kitchen (the stove at 64% with Cook! and the recipe book under it, the tray beside it; no chalkboard), a bar with
  two tabs and the bell, then the market or the pantry. Any other window keeps the 1920x1080 desktop layout; turning
  the phone switches between them (`relayout`).
- The tabs: "Market" with the price note (regular / +50%: the market's sign has no room) and "Pantry" with how much
  food is on hand. The game switches at its moments (the morning and closing time: the market; the first bell: the
  pantry); a tap switches any time. Food bought while the pantry is hidden flies onto its tab. The bell (and the
  morning caption, left out) moved from the scene's corner into this bar, where it covers no customer.
- The scene on a phone (`data/game_data.js ui.portrait`): the picture drawn by the scene's height (`auto 138.5%`, the
  counter line 88% down), the classmates at 0.58 so the slips still end above their heads, no door. The slips are
  206 x 206 (`--k` .095), the writing bigger than the desktop's relative to the stage, the liked / disliked foods
  without their labels (the coin and the struck-out food say which is which), and the swap price just "Free" / "2" +
  coin beside the curl's ↻.
- Fingers: hold a food or a dish for 0.17 s, then move it: a copy follows the finger, whatever would take it lights
  up (the same drop targets as the mouse: wok spots, piles, customers, slips, twin dishes) and letting go there drops
  it; a quick swipe still scrolls, a pile lifted and let go in place does nothing. One tap on a pile puts it in the
  wok, two quick taps merge (counted by the game, so it works where phones send no double click; a slower mouse
  double click still merges). Long-press menus are off in the game.
- Popups on a phone: as wide as the screen (684), one column (help, recipe book), the serve picker's Serve button
  on its own row; the title screen shows the cover as a band, the title above, the buttons under it.
- Checked in the browser at 375x812 and 390x664 (iPhone with Safari's bars): new game, morning market, bell, slips,
  finger drag into the wok, swipe vs. hold, tap and double tap, cooking, serving by dragging onto a customer and by
  the slip's stamp and the picker, the payment card, seasoning, closing time, the day summary, a 10-food market (two
  shelves, at most a few px of scrolling on the shorter screen), help, recipe book, Chinese and English, switching
  to the desktop size and back, and the single-file build; no errors.

## Day-end summary (12/12)
The user's brief "Day-end summary pop-up redesign" (replacing section 16 of the UI brief), then laid out like her
reference picture 2 ("这个界面不对 应该是参考图2"). No game value or payment rule changed (`showDaySummary` /
`buildDaySummary` / `fitDaySummary` in js/game.js, `.day-sum` in style.css).
- A red "打烊啦" sign with a gold rim hangs on two ropes over the card's top edge; "第 X 天" in red between two gold
  flourishes; a gold band with a pile of coins | "今日收入" **54** "金币" (the income is `state.coinsToday`: everything the
  customers paid today, rewards included, swap fees not taken off).
- The day's six stats in a 2 x 3 table with thin lines between the cells: an icon, the label, the number in red and its
  unit (上菜 5 道 · 全对奖励 8 · 新菜奖励 5 · 未付全价 2 单 · 调味成功 0 次 · 调味失败 0 次); the two bonuses are parts of
  the income, shown once. Always all six.
- A pill in two halves with the swaps ("换客 4 次 | 花费 12 金币"), only on a day with swaps.
- A gold panel with the dish found today: its picture with a red "发现新菜" tag, its name, a rule, and today's unlocks
  under it ("今日解锁：无", or the foods as chips). Two or three dishes: their pictures fanned out ("发现新菜 · 3道") and
  the names one a line; more: three pictures and "+N", the names in a list that scrolls with a fade. No dish that day:
  a slim panel with just the unlocks.
- When Jay will take away dishes nobody bought (`collectLeftoverDishes`, and there are some): "未售菜品将被丢弃，食材保留 ·
  丢弃 N 道" in a red-tinted pill.
- The restock note in a pill with little rays either side, then a red "下一天 →".
- Sized in screen pixels (`--px` from `fitStage`): at most 560 wide; on a short screen the whole card is drawn smaller
  (down to 80%, `fitDaySummary`) so it shows at once like the picture; only below that does its middle scroll. The sign,
  day and income band and the footer stay put. Icons: `art/icon_*.png` (`ui.sumIcons`), a missing file leaves just the
  words.
- Fonts: `tools/fetch_fonts.py` was run again (the user OK'd the download) for the new characters, so every Chinese
  character the game uses is in its fonts again (only the 📖 emoji comes from the system).
- Checked in the browser at 1600x950, 1366x768, 1024x768 and 390x844, Chinese and English: no dish, one, two, three and
  ten (very long names, six unlocks), swaps on and off, leftovers on and off; a real served day's income equals the
  log's totals; Next day starts the next day; the one-file build; no errors, no sideways scrolling.

## Wok spots (12/12)
The user: "小锅旁边的两个食材圈需要做大一点 判定范围很不准确 每次都得点到最下边才能取消放到锅里". The wok's picture
(`#wok-img`, above the spots) covered the top 70% of the right spot, so a click there missed it. Now the wok takes no
clicks (`#wok-pan`: a click on it still reaches `#wok`, which skips the stir-fry), the spots are above it and bigger
(72, were 54; 84 on the phone, where the stove is drawn at 64%), at the same centres, and a click up to 12 px off the
circle (20 on the phone) still counts. Checked: every point of both spots takes a click, removing a food by its top
edge, the stir-fry and skipping it by a click on the wok; on a 390-wide phone the spots are 29 px with a ~44 px reach.

## A bigger stove (12/12)
The user, after the bigger spots: "料理台也大一点吧？对应的比例". The whole stove (the brick stove, the wok and the two
spots) is drawn 4/3 bigger (453 x 261 on the desktop stage, `transform: scale(1.3333)` on `#wok`, whose numbers stay the
picture's own 340 x 196), so the spots are back in the stove's own proportion (54 in its numbers, 72 on screen, as
they were made big). The kitchen row grew from 260 to 306 (its panel's padding 16 -> 5 above and below), the counter
scene got 46px shorter (640 -> 594) and `counterTopY` went 84.4 -> 90.9, so the counter line stays 540px down: the
customers and their slips are where they were, only the counter's front under them is narrower. On the phone the stove
is drawn at 76% (was 64%), its spots 70 (29 screen px, a ~44 px reach for a finger), the scene 404 (was 422) and the
classmates 0.55 (was 0.58), so the two market shelves still fit. Checked: both spots take a click everywhere, cooking,
the slips (unchanged on the desktop, 95% on a short phone), no errors.
- Then (the user: "这里的比例很奇怪 文字和图片都不在一起了要居中"): the kitchen's pieces are kept together and centred in the
  row: Cook!, the recipe book and the hint under them as one group beside the stove (a little bigger with it: 32 / 22 /
  17), the tray's title, the tray and the chosen dish's line as another (the empty line no longer takes room), and the
  chalkboard; all on the row's middle line. Desktop only (`#stage.framed:not(.portrait)`); the phone layout is as it was.
- Then ("这个可以短一点 然后做好的菜盘子可以长一点"): Cook! and the recipe book are only as wide as their words (both the same
  width: about 155 in Chinese, 190 in English, were 224), the hint wraps under them in two lines, and the dish tray
  takes the room they leave (about 494 wide in Chinese, was 425).
- Then the user's table of 12/12 (现有元素 / 位置调整 / 字体调整) and her note on fonts, for the desktop kitchen row (her
  sizes x 1.16 = stage px): one baseline near the bottom for the stove, the tray and the chalkboard's feet; Cook! and the
  tray's title on one top line; Cook! 170 x 66 (30, the game font), the recipe book under it 10 apart, as wide, 52 tall
  (23, the clear body font for its word and numbers, a 20 book); the cook hint 9 under it (16, medium, two fixed lines
  "把 2 种不同的食材 / 拖进锅里"); the tray's title (23, game font, dark brown) on the tray's inner edge with the merge
  hint under it (15, medium, a lighter brown), the tray 8 under that, "点一道菜…" under the tray; a chosen dish's facts and
  Season take the title's place (no room under the tray); the chalkboard's day 21, coins 18.5, customers to come 16,
  9 apart; the two "+" drawn as two bars, exactly centred and the same size. Game font for Cook!, the tray's title and
  the chalkboard's day; the clear font for the hints and the recipe progress; titles bold, hints medium.

## The Season button (12/12)
The user's note (按钮突出结果 / 风险提示 / 只在有收益时提醒 / 成功后让加价明显发生); no rule or number changed.
- Two lines: "撒点调料？" over "成功售价 7 → 11" (this dish's price now and after one more success); the times stay in the
  dish's line ("已调味 0/2"). Under it, always: "掷出 3–6 加价，1–2 菜品损毁" (from `SEASON_MIN_ROLL`).
- Picking a dish that one more success would make the best-paying customer at the counter pay more for: the button
  glows once and "试试调味，让这道菜卖得更贵！" shows for a moment, once per dish. If that customer's budget is already
  reached, "已达这位顾客的预算，继续调味不会增加菜钱" shows for a moment instead (again at each new price), no glow.
  Nobody at the counter takes it: nothing is said. (`seasonOutlook`, `nudgeSeason`)
- A success: the price in the dish's line runs from the old number to the new, "调味成功 · 售价 +4" rises over the dish,
  and the dish shines with a little steam (`showSeasoned`).
- The payment card has a line "调味加价" with what the seasoning added to what the customer paid (`paymentFor`'s
  `seasonGain`: the price paid minus the same without the seasoning, after the budget and the multiplier; the dish line
  shows the rest, so the lines still add up to the total). The fonts were filled again for the new characters.

## Orders, picker, recipe book (12/12)
- Orders a ready dish would serve (no more green halo; the customers never glow): a 2px warm gold line round the slip
  (#E8AD45) with a small faint glow at full price, a thin static dark-ochre line (#BA813C) at less, nothing otherwise,
  like their Serve stamps; with a dish picked or dragged, for that dish only. A dish just cooked that an order takes at
  full price: that slip's line breathes twice, then stays still (`glowAcceptors`, `flashOrdersFor`).
- The serve picker is one cream rounded panel (no wooden frame, orange board, metal corners or red inner line): the
  title centred, the request centred ("顾客想要", the taste big, the foods, then the budget smaller), dish cards with one
  thin line, an upright Serve button on the card's middle line, Cancel centred under the list and quieter.
- The kitchen's cook hint can no longer widen the buttons (a long "you'd make … already found" did): it wraps under them,
  at most 3 lines.
- The recipe book: three views under the title, one at a time: 已发现 (default; two-column cards, the recipe and base
  price quieter), 待探索 (a table by food, "果冻 · 还有 4 道"; a row opens its clue once, "果冻 + 未知食材", and the unlocked
  foods not tried with it yet; one sentence, "另一种食材已解锁，试着搭配看看。", the rules behind "?"; locked dishes
  counted), 失败记录 ("选择一种食材，查看试过的失败搭配。", the foods with failed pairs to pick, "查看全部"). One row of taste
  tabs (sliding on a phone; hidden for failed pairs) and the ingredient filter folded into "按食材：全部 ▾", which all
  three views follow. Fonts filled again for the new characters.
- Then tidied ("建议再收一下"): the book always opens with the ingredient filter folded, so dish rows show at once; its
  foods appear only while one is being chosen (left-aligned in even rows, 8 apart) and fold again after a pick; their
  first chip is "重置筛选" / "Clear filter", not a second "全部". Three font sizes, at the user's screen scale x 1.16: the
  title 35 (the game font), the three views 18.5 bold, the taste tabs, their counts and the food filter 16 (all one clear
  body font); on a phone a size up (42 / 22 / 19). 14 between the filter and the list, and only the list scrolls: the
  title, the views, the tabs, the filter and OK stay put (`.modal-card.book-card`, set by `showModal({cardClass})`).

## Day summary digest, market highlight, pantry order (12/12 night)
- The day's summary keeps one size whatever the day found ("固定弹窗＋新菜摘要"; a summary shows results, the full list
  only on demand): one new dish shows its picture and full name; two or three, a small picture and the name each (17 on
  screen, at most 3 lines) in one row; four or more, the first three and "另有 N 道 · 查看全部", which opens the whole list
  over the middle of the card ("‹ 收起" goes back; the card keeps its size, 下一天 its place). No more fanned pictures
  or scrolling name list. "今日解锁" only on a day with unlocks (no "今日解锁：无"). The dishes Jay takes are one quiet
  14 line, "未售菜品丢弃3道 · 食材保留", without the box. No scroll bar: a short screen draws the card smaller (down to
  60%, `fitDaySummary`). On a phone each dish's small picture stands over its name (16).
- The market marks the foods you have none of ("每日市场会高亮你食材柜里没有的食材"): a warm light behind the food and
  round its outline, its name on the tag marked in yellow like a highlighter, the tooltip "食材柜里没有"; not when sold
  out, quieter when you can't afford it. Food on its way with Jay and the wok's two count as had, so a bought food stops
  glowing at once. The morning-market tip says what the glow means.
- The pantry puts the biggest piles first ("食材柜的食材要按照数量从高到低排列"); the same count keeps the foods' usual
  order, a food's starred pile after its plain one.

## Tray, picker, merge hints, Economy sheet (2) (5) (12/12 night)
- The dish tray keeps its length on the desktop (its grid column was `auto` and grew with the dishes, under the
  chalkboard: "菜多了这个就被挡住了"); now `minmax(0, 1fr)`, and "+N" scrolls to the rest.
- The serve picker (the user's table): full price first, then 八折 / 七折, then half price (a first-sale reward no
  longer lifts a dish that doesn't match); a compact request (顾客想要 16, the taste 25 bold, budget 17); cards 96 tall,
  9 apart, the dish 72; the name 21 bold with its stars beside it; line 2 "✓ 辣 · 全价"; line 3 the extras in a quiet
  brown-gold, "首次出售 +5" (no purple, no book); price 27.5 over "菜价" 14; Serve 101 x 46 in its own column, green and
  solid at full price, else cream with brown words and a thin line, saying "半价上菜" / "八折卖出".
- Part prices in Chinese say 折, not % ("折扣上菜不要叫上菜80% 要叫 八折卖出"): the slip stamp "八折卖出", the picker's
  "八折", the payment card's "菜钱（八折）" (`zheOf`); English keeps the percent.
- Over the tray (the user's table, "上方信息、下方托盘"): the dish's facts from the tray's inner left edge (name 20.5 bold
  + its foods, "1★ · 售价 7" with the price in red and its tastes, "首卖 +5 · 已调味 0/2"), the Season button level
  with the name at the right edge (162 x 58, "调味" over "成功售价 7 → 11"), the risk under it in two lines ("3–6：加价"
  / "1–2：菜品损毁"), the tray 13 below; a picked plate has only a red ring.
- A dish is always shown there while the tray has any ("调味这个按钮没显示出来 玩家会忘记有这个选项"): the one tapped, else
  the one just cooked or the newest, scrolled into view. Only a dish the player tapped narrows the slips' outline.
- Merge hints ("对方想要高星级的菜但是我合成了一个一星的 他没有提醒我"): when no ready dish has a customer's stars but one
  they would otherwise take is on the tray, their slip's Serve spot says "再做1份合成" (or "合成后上菜" when the tray already
  has enough of it), counted in 1★ dishes; pressing it explains and picks the dish; cooking one says it once.
- Economy sheet "Weirdo_Kitchen_Economy (2) (5).xlsx" (now ../Weirdo_Kitchen_Economy.xlsx; data/economy.js values
  unchanged): a Student's budget is MAX(7, M + B + R), B = INGREDIENT_MATCH_MARKUP_STUDENT (1) when the order names a food
  (`rollBudget`, `maxBudgetOf`: the highest Student budget is 14).

## Haggling, wok lines, the Season popup (12/12 night)
- A dish over a customer's budget (the user: "把'已经到最高预算了'换成顾客在讨价还价的语气"): in the serve picker, under
  that dish's card, the customer haggles (one line at random; "老板，便宜点呗！我只有7金币。" about a third of the time) and
  a fixed line says what the sale comes to ("菜价 9 → 按预算收 7 金币"; with 八折 or half price, "菜价 11 → 按预算 8，半价收 4
  金币"); its button says "7金币成交" (not "卖给他": the customers are boys and girls). At the budget: a happy line and
  "菜价 7 · 刚好够买". A note under the list: "以上金额只表示菜钱，小费及首卖奖励另算。" The dish keeps its price on the tray;
  the old "已经到最高预算了" notes (dish tooltip, the Season nudge) are gone.
- Under Cook!: a known dish's name, then one line in the kitchen's voice ("老配方，熟悉的怪味！"); an untried pair and a
  pair that failed before get lines of their own; picked again only when the pair changes (`tPick`, strings
  potLinesKnown / potLinesNew / potLinesTried).
- Seasoning: the line over the tray keeps the name, foods, stars, price and tastes; the button says "调味（0/2）" (off at
  2/2) and only opens "给这道菜调味？": what a success sells for ("调味成功，售价变为 21 金币", "当前售价 13 金币 → 21 金币"),
  the faces as dice and numbers (3、4、5、6 win, 1、2 ruin it), 取消 | 掷骰调味 (`askSeason`); only the roll uses a chance.
- A customer's reaction to the dish the player picked (the user: "选中菜品时…在对应顾客订单底部的空白处显示风味文字"): in
  warm brown 14 on their slip, in the blank under the order (a taste-only order) or on a small tag just under the slip
  (an order with a liked or refused food fills the slip): "老板，便宜2金币呗！" when the price is over their budget, "这道才
  1★，我要2★！" when the stars are too few (no haggling then). Another pick changes it; a tap on the picked dish un-picks it
  (its red ring and the reactions go; it stays shown over the tray with its Season button). `updateSlipReactions`.
- The full-match reward ("这个海苔旁边的+2是啥意思", then the user's four points): no coin badge by the food they'd like
  (that row only says what they'd like); "全对奖励 +2" on a quiet brown-gold line under the stars and the budget (those
  slips sit their rows a little closer so it clears the Serve stamp); the stamp is just "上菜 ✓"; the serve picker's
  request box says what each does and what sets it off ("指定食材加价 +1：菜里有芝士 · 全对奖励 +2：甜口味、有芝士"), and
  each card lists the ones it earns ("想吃加价" renamed "指定食材加价").
- The slip's minimum stars are that many hand-drawn stars, no number and no "+" ("订单上只用星星的数量来表明几星级 不需要1+ /2+了").
- Then "订单上不要显示全对奖励了": the slip has no full-match reward line either (the stamp stays "上菜 ✓"); the serve
  picker's request box still says what the ingredient markup and the full-match reward are and what sets them off.
- The pantry puts the most stars first ("食材柜里高星级的排在最前面"), then the biggest piles, then the foods' usual order.
- Budget lines compare what the customer is charged before a discount, the dish's price plus the markup for the food
  they'd like ("预算和售价相等的时候风味文字直接没有了是为啥": a dish of 8 with +1 for 腐乳 against a budget of 9 showed
  nothing). Over it: haggling, "菜价 8 + 指定食材 1 → 按预算收 8 金币", the price column captioned "成交价"; just at it, and
  only at full price (at 八折 or half they pay less): a happy line and "菜价 7 + 指定食材 1 · 刚好够买", now also on the
  picked dish's slips, the same line in both places (`pairHash`).

## Clear summary, kitchen memories, clear records, the cover (12/12 night)
The user's reference picture (17.webp) and their two notes. No rule, price or Economy number changed.
- The summary of a won game (`clearSummaryOpts` / `buildClearSummary`, `.clear-sum`): a gold medal over the card,
  "怪味菜单集齐！", "天才厨师的怪味菜单完成了。", "88 / 88 道菜谱" on a gold band, "全部食材已解锁", three big numbers (经营天数,
  总销售额, 接待顾客), six small ones with icons (全对奖励, 新菜奖励, 未付全价, 合成次数, 无效组合尝试, 调味 成功/失败), then
  厨房回忆 | 再玩一次 (red, in the middle) | 回顾菜单. 再玩一次 asks first. Sized in screen px like the day summary and drawn
  smaller on a short screen (`fitCardU`, down to 60%); in English the six small numbers sit in two columns.
- 厨房回忆 (`showMemories`), two tabs. 招牌记忆 (the default): 第一份灵感 (the first dish found and its day), 店里的人气王 (the
  dish sold most; ties side by side with "并列"), 最值钱的一单 (the customer's face and name, the day, "这单赚到 X 金币", then
  the dish's money and the rewards apart), 菜单的最后一块拼图 (the last dish found, or "还有菜谱等你发现"). 店里的朋友: 头号熟客
  ("在你这里吃了 X 顿"), 招待过哪些顾客 (Students / Regulars / Food Critics by successful serves), 熟客榜 (places 1-3; equal
  meals share a place and say "并列"; a tie past the third row opens with "展开"). Only successful serves count; a
  classmate is counted by their picture (`look`, logged with every serve since this version) whatever type they came
  as, a type by each serve. A game without its whole log (no `game_start`) shows "本局暂无完整记录"; serves logged before
  this version have no picture, so a game with such serves shows 本局暂无完整记录 for the friends instead of guessing.
  One button: 返回总结.
- Clear records: `wk_clears` in the browser's local storage, apart from the save. One record per game (its `gameId`:
  recording the same game twice keeps one), written at the win before anything can start a new game: the numbers, the
  memories worked out from that game's own log (`kitchenMemories`) and what its recipe book needs (`book`). If it can't
  be written, the summary says so and 再玩一次 warns that the result will be gone; a stored list that can't be read is
  never written over. No accounts, cloud sync or export.
- 通关记录 (from the cover, `showClears`): the latest first; each row "第 N 次通关 · date", "经营 X 天 · 菜谱 88/88 · 总销售额 …
  · 接待 … 位" and 查看总结, which opens that game's own summary ("第 N 次通关 · date" over the title; 厨房回忆 | 返回通关记录
  (red) | 回顾菜单; from the record only, anything missing says 暂无记录). Empty: "这里还没有通关记录，第一份怪味菜单等你完成！";
  a note that the records live in this browser; 返回封面. Only the list scrolls; on a phone 查看总结 goes under the row's words.
- 回顾菜单: that game's recipe book, read only (`bookSrc`: the book reads the record instead of the game); its button
  says 返回总结. A record without its book says 本局暂无完整记录.
- The cover: "开始营业", or "继续营业" with "第 X 天 · 菜谱 Y/88"; 怎么玩 | 通关记录 (and 新游戏 when there is a save, which asks
  first; the clear records stay) as cream buttons (#E8D3AD, words #654022, 1px #BD945E, hover #F0DEBC, pressed #DCC398,
  a lighter shadow than the red one); the sound button beside the language button; "进度与通关记录保存在当前浏览器" at the
  foot. 怎么玩 is the current rules in eight lines (`howToLines`).
- The game the user had just won before this version can't be replayed from the game: the old version deleted its save
  at the win and kept no record of it. The user confirmed the numbers on their reference picture are that game's real
  result, so its summary was laid out in the new design as a picture only (`../screenshots/clear_summary_2026-12-12_40days.png`,
  headless Chrome at 2x); it is not in the game's clear records.
- Then two fixes from the user's play: every successful serve now shows the happy face (see the customers above), and a
  dish's green check on a slip sits right after the words it ticks, on the paper ("订单上的绿色勾要和文字靠近 不应该超出订单":
  the "Wants" row was the slip's whole width, so its check hung over the slip's right edge; now that row is only as wide
  as its words).
- Checked in the browser at 1366x768 and 390x664, Chinese and English: no save, a save in progress (an old one, without
  pictures in its log), a first clear, two clears (order, numbers, dates), the same game recorded twice, old results
  after a new game, an old record without memories or book, ties at the top and at the board's edge (展开 / 收起), the
  longest dish names, one classmate as three types, a record that couldn't be saved, the in-game recipe book unchanged;
  the single-file build; no errors.

## How to play, the serve picker, the haggling bubble, the market rows (12/12 late night)
- 怎么玩 (the user's four reference pictures; "根据已有的素材来制作就好"): the title; four tabs down the left (开始营业 | 做菜探索 |
  接待顾客 | 调味与打烊), the chosen one on a beige pill (#F0DEBC) with a red bar; on the right the page's heading and three
  or four rows, each a picture, a bold title and two lines (numbers bold; the die's two lines gold and red); 返回游戏 at
  the foot. The words are the reference pictures' (every rule in them checked against the code: the swap cost 0, 2, 4…;
  merged dishes keep their seasoning; a dish has the lower ★ of its two foods; Food Critics 2★ at first, then 70% 3★).
  They live in `howPages` in data/strings_*.js (`**…**` = bold; `{ c, t }` = a coloured line), replacing `howToLines`.
  The pictures are the game's own art (`howIcon` in js/game.js): the recipe-book, basket, cloche, swap and salt-shaker
  icons (`ui.sumIcons`), the wok over its flame, the order slip with a coin, the slip with the purple 美食家 stamp and
  ★★★, the bell of the "按铃迎客" button in gold, two of the game's dice, a small hanging 打烊 sign like the day
  summary's, and two strawberries / two dishes -> one with the game's 2★ stars. The page area has one size, so the tabs
  never move the card; only the page scrolls; a short screen draws the card smaller (`fitHowTo`); on a phone the tabs sit
  in two rows over the page. Pictures: `../screenshots/howto_*.png`.
- The serve picker: the title has the customer's type stamp after their name, as on their slip ("上菜的界面需要显示这个顾客
  的类型"); a card's "指定食材加价" is the rule's amount (+2 for a Regular), as in the request box and the deal line, not
  what the budget left of it (it said +1 when the budget capped the price); an over-budget card's button says just "成交"
  ("不需要再重复一遍 12金币成交").
- A dish dragged over a customer it costs too much for (price + ingredient markup over the budget) makes them haggle in a
  speech bubble by their head, one of the picker's haggling lines, the same one for that dish and customer
  (`haggleBubble`; the user: "做好的菜拖动到人身上的时候如果超过预算 得弹出一个气泡说风味文字吧？"). It goes when the dish
  leaves them (a mouse: 0.6 s after the last dragover; a finger: when it moves off), is dropped or the drag ends.
- The market's boards fill from the left in order, each food under the one above it ("今日市场不满10个的时候第二排不要居中
  放在左侧 按顺序排列就好了"): the rows start where a full board's foods would (`--per-row`, `.shelf-row` padding).
- Fonts re-fetched for the new characters. Checked at 1440x900, 1366x768 and 390x664, Chinese and English: all four
  pages, the picker (a Regular over budget: 常客 stamp, +2, 成交), the bubble appearing and going, a 5-food market on
  the desktop and the phone; no errors.
- Then the top bar's "?" opens the same 怎么玩 (the user: "改，也打开它"; its 返回游戏 goes back to the game), in place of the
  old list of every first-time tip, which is gone (`showHelp`, `helpTitle`, `.help-list`). The first-time tips still pop
  up once each. Checked in the game at 1440x900 and 390x664: "?" opens it over the kitchen, 返回游戏 closes it, the game
  is as it was.
- Then ("这个很怪 你画风统一一下，食材超出格子了"): the two merge pictures stay inside the picture column (they hung over its
  left edge): the column is 140 wide (the tab column 214, so the longest line still fits on one line) and the two foods,
  the arrow and the merged one share it by percentages (on the phone 76); the arrow is gold with a dark brown outline like
  the bell; the dice are drawn like the other pictures (a dark brown outline, a warm cream face with a little shading,
  dark pips), and the 打烊 sign got the same outline. Checked: nothing past its column on any page, desktop or phone.

## The serve picker, the user's five notes (12/12 late night)
- The button says what happens, never a sum: 上菜 (green, full price), 八折卖出 / 七折卖出 or 半价上菜 (cream); level, 88 x 40,
  18px bold ("12只是菜钱，用'成交'容易被理解成全部收入"; it had said "成交" over the budget).
- On the right, big: "本单到账" and the order's total (`paymentFor`'s `total`: the dish's money plus the full-match and
  first-sale rewards); under it, small, what it is made of: "菜钱12 · 全对奖励＋6" (two to a line; "首卖奖励＋5" under them
  on a first sale). The card's third line keeps only the ingredient markup, at the rule's standard amount ("指定食材加价
  +2", never the +1 the budget left).
- The price's working is folded under "价格明细 ▸" (on a card with a markup, the budget's cap or a discount): "原价11＋
  食材加价2＝13，按预算收12", "原价10，八折后8", "原价10＋食材加价2＝12，半价后6". The customer's haggling words (over the
  budget) or happy line (just at it) stay on that bar.
- The request box keeps the demands and "菜钱预算 12"; the line of what the bonuses need is gone (the cards' checks say it).
- The note under the list, when a total has rewards: "全对奖励、首卖奖励另计，不受菜钱预算限制。" (the old "小费" note is gone:
  the latest sheet has no separate tip).
- Checked at 1440x900 and 390x664, Chinese and English: a Regular over budget with a first sale (本单到账 26: 菜钱15 · 全对
  奖励＋6 / 首卖奖励＋5; 原价14＋食材加价2＝16，按预算收15), an 八折 card (本单到账 8, 原价10，八折后8), nothing past its card.

## Orders makeable at their stars (12/12 late night)
The user: "新解锁一个原材料的时候只会给你免费的一份 市场里是不会能买到的，所以 来的客人不能是想要两星菜的人". An order was
built around a dish whose two foods could be had today, but the customer's stars were rolled apart from it, so a Regular
could ask for 2★ with a food just unlocked (one free portion, not at the market until tomorrow): two portions are needed
for 2★ (merged foods or merged dishes alike), so it could not be served that day.
- `dishesToday(taste, minQ)` counts portions (`portionsNow`: the pantry and the wok, a 2★ food = 2, a 3★ = 4, plus what
  today's market still has): a dish of N★ needs 2^(N-1) of each of its foods, or that much of the dish on the tray.
- `makeCustomer` rolls the stars first, then takes a taste (and, for an order naming a food, a dish) makeable at those
  stars today; now for taste-only orders too. If no taste is makeable at the stars rolled, the customer asks for one star
  fewer, never below the fewest their type asks for now (`lowestStarIdx`: a Food Critic stays at 2★ or more). The star
  odds are otherwise unchanged (a test of 400 Regulars at 53+ sales: 20.8% 2★, against the sheet's 20%).
- Checked with a food given as one free portion and missing from the market: 1,000 customers (Regulars and Food
  Critics, early and 53+ sales) never asked for it at 2★ or more (17 asked for it at 1★), and every order was makeable
  that day. With the market empty and one portion of each food, Regulars asked for 1★ and Food Critics kept 2★ (they
  cannot be served that day; the swap is the way out).
- Then the user's spec for the request box ("左边看需求，右边看预算，下方选菜"): one row, 72 high, 24 in from each side: on the
  left "顾客需求" (16, brown), the taste (22 bold, in its colour), then "想吃：榴莲" and "不要：草莓" (16) after thin bars; on
  the right the dish budget alone ("菜钱预算 7", 16), level with them. When there is no room, the foods go to a second line,
  and a food that starts a line has no bar (checked after layout: it starts a line when it begins below the part before
  it). The title's type stamp is smaller (.48em) beside the name. The note "全对奖励、首卖奖励另计，不受菜钱预算限制。" moved
  from under the list into each card's 价格明细 (shown on cards with rewards too). Phone: 84 high, 19 / 26 / 19.
- Then the user's notes on the haggling bubble (its point aimed at the dish, as if the dish spoke; a font and a pale
  colour off the game's style): it is placed by the customer, never by the dish or the pointer (`placeBubble`): 14px
  off the head's outline on its right (on its left for the right-hand customer), from the top of the hair and at least
  8px under their slip, its point towards the face; the head's outline is read once per picture from its see-through
  pixels (`headSpan`: the widest part from the top of the hair to 30% down). Cream (#FBF1DC) with a 1.5px dark brown
  line and a light shadow, the slips' handwriting (the font of "想要 / 想吃"), 16px dark brown, normal weight, line
  height 1.4, 10-12px padding, as wide as its words (232 at most, so two lines at most). Its class for the left side is
  `on-left`: a plain `.flip` was the old new-dish card's turn (300 x 400) and stretched it.

## Classmates' names (12/12 late night)
The user: "Fonda叫Fangda 然后Yuchen Wang改为Yuchen". A classmate's name comes from their picture's file name
(`lookName`: customer_sicheng.png -> "Sicheng"); `classmateNames` in data/game_data.js now overrides it: fonda -> "Fangda",
yuchen_wang -> "Yuchen". The files (customer_fonda.png, fonda_*.png, cover_fonda.png, customer_yuchen_wang.png, ...) keep
their names, so saved games and clear records, which store the file, show the new names too.

## The serve card: the total outside, every figure in 价格明细 (12/12 late night)
- Outside, a card shows only the dish name (no ★ after it since the user's note; "×2" for identical dishes), the checks,
  "本单到账 🪙22" and the button. "菜钱16 · 全对奖励＋6" under the total and the card's "指定食材加价 +3" line are gone.
- "价格明细 ▾" under the button on every card, a drop-down folded by default (▾ folded, ▴ open: "价格明细那个箭头要保留的呀
  还是下拉菜单"), lists one figure a line, label left, value right: 菜品原价, 指定食材加价 (the rule's standard amount),
  预算封顶 19 → 16, 八折 / 七折 / 半价 X → Y, 全对奖励, 首卖奖励 (only when there is one), 本单到账 (under a dashed line),
  and, with rewards, "全对奖励、首卖奖励另计，不受菜钱预算限制。". English uses a plain "+".
- 怎么玩, 接待顾客 page ("美食家来了左边图标不要边框 你想一个更好的处理方式"): the Food Critic's own picture
  (customer_critic.png, an old picture on white, so `mix-blend-mode: multiply`) with three of the slips' stars, instead
  of an order slip with the purple stamp; and every "★" in the how-to words is drawn as the slips' star (`penStar`,
  "星星的那个黑字用我们游戏里的星星标记").

## 发现新菜 after the user's reference picture 2 (12/12 late night)
The user sent the old popup next to their reference picture 2 with a spec ("去掉内层白色卡片和“新菜！”小标签，保留奶油色弹窗 …
按钮改成“收下菜谱”，点击仍只是关闭弹窗"). `newDishBody(recipe, q)` replaces the flipping card (`flipCard`, the `.flip*`
styles and `@keyframes flip` are gone):
- The cream popup itself, no inner white card, no "新菜！" tag; the title 发现新菜！ sits in the middle (`hangTitle` lets the
  empty right half of a full-width "！" hang out of the centring, which pushed the words to the left).
- The dish picture in the middle, 170px (it pops in; not with reduced motion), the name 22px bold, its taste tags once, under
  the name.
- Two 16px lines: the two foods (pictures and names, "草莓 + 大蒜"), then 基础售价 + coin + the price in red.
- 15px brown-gold (#A86F12) "首次卖出再获 +5 金币" (DISCOVERY_BONUS; left out when it is 0): the reward comes with the first
  sale, the discovery itself pays nothing.
- 13px "已收录至菜谱" (no more "next to the wok" explanation).
- The button "收下菜谱" / "Keep the recipe" only closes the popup, as before.
- Short gaps: 440 wide, padding 24 / 30 / 22; on phones 600 wide with every size about x1.3.
- Strings: firstSaleHint "首次卖出再获 +{n} 金币", newRecipeSaved "已收录至菜谱", basePriceLabel, takeRecipe (new);
  newRecipeTag and recipeLine removed. Fonts re-fetched (tools/fetch_fonts.py) for 至 and 获.

## The serve card after the user's reference picture; a straight Serve stamp (12/12 late night)
The user sent a picture of the picker as they want it ("上菜界面改成这个样子") and "订单上的上菜按钮不要斜着".
- The slip's Serve stamp (`.serve-stamp`) is no longer tilted (it was `rotate(-3deg)`, also on hover / press); it keeps its
  rough ink edge.
- A card's checks are just "✓甜 · ✓鱿鱼" (each mark right before its word); 全价 / 八折 / 半价 is no longer written after them,
  the button (上菜 / 八折卖出 / 半价上菜) and the card's colour say it.
- The name 22, the checks 18, "本单到账" 17 and the sum 32 in green; "价格明细" 18 in dark brown right under the button, with a
  drawn solid triangle (▼ folded, ▲ open) instead of the ▾ / ▴ characters; no dashed line above it any more.
- Opened, the details sit under a dashed gold line, left to right, two lines: "实收菜钱 7" (21 bold) and its working in
  brackets (18, lighter): "（原价 6＋指定食材加价 1）"; over the budget "（原价 11＋指定食材加价 2＝13，按预算收 12）"; discounted
  "（原价 10，打八折）" or "（原价 10，算半价）"; then the rewards side by side, "全对奖励 +2　首卖奖励 +5" (only those there are).
  "本单到账" is no longer repeated in the details, and the note "全对奖励、首卖奖励另计，不受菜钱预算限制。" is gone (the
  picture has none). English: "Dish payment 7 (price 6 + ingredient markup 1)", "capped at the budget: 12", "at 80%",
  "at half price", "Full-match reward +2", "First-sale reward +5".
- Strings: detailPay, detailWhy, detailWhyBase / Markup / Sum / Cap / Part / Half, detailReward, detailFirst (new or
  reworded); pickFull, pickPart, pickHalf, detailBase, detailMarkup, detailCap, detailPart, detailHalf, detailTotal and
  dealNote removed.

## The price details as a column again; "预算" (12/12 late night)
The user sent a second picture ("还是按照这样 然后菜钱预算把菜钱两个字删了"), so the details are back to the right-hand column of
the version before, without the note:
- Under the card's top line a light dashed line; under it, on the right, "价格明细 ▼" (17, rust, the drawn ▼ / ▲); opened,
  a column on the right, label left and figure right, 19 bold: 菜品原价, 指定食材加价 (＋N), 预算封顶 12 → 9, 八折 / 七折 /
  半价 5 → 4, 全对奖励, 首卖奖励 (only when there is one), then under a dashed line 本单到账 in green. No note under it
  (the user: "按图就好"), and no "实收菜钱" line.
- The checks stay "✓ 甜 · ✓ 鱿鱼" (6px between a mark and its word) with nothing after them; "本单到账" 17 in a lighter brown.
- The request row's budget reads "预算 8" ("菜钱" dropped) / "Budget: 8".
- Strings: pickBudget; detailBase … detailTotal back; detailPay and detailWhy* removed.

## The game's star in pop-up and tip words (12/12 late night)
The user pointed at the unlock pop-up ("那里是一星海苔": "送你 1 份 1★ 海苔！" still had a black text ★). Like 怎么玩 before
("星星的那个黑字用我们游戏里的星星标记"), every "★" in a pop-up's words (`showModal`'s sub, lines and list) and in a first-time
tip (title and text) is now drawn as the slips' pen star (`starred(node, text)`, class `.pen-star`, 1.08em); 怎么玩's
`boldParts` uses the same helper. Still text stars: toasts, the dish line by the wok ("1★ · 售价 6"), slip reactions and
tooltips.

## Every text star drawn as the game's star; 16 Chinese dish names (12/12 late night)
- "也一起换": toasts (`toast()`), the dish line by the wok ("1★ · 售价 6"), the slips' reactions ("这道才1★，我要2★！") and the
  tray's star badges now draw each "★" as the slips' pen star too (`starred()`; the badges keep their cream / gold / dark
  pills). Only tooltips and screen-reader labels keep a text ★ (they can't hold pictures).
- "刷牙味都改成牙膏味" and "有些重复的名字也改": the user picked new Chinese names, five rounds of options, one dish keeping each
  repeated word. Changed in the Recipes sheet of `Weirdo_Kitchen_Final_Menu.xlsx` (column "Dish (ZH)"), then
  `python3 tools/build_data.py`: 醒脑双杀拌面 → 提神芥末拌面, 冲鼻草莓苏打 → 呛口草莓汽水, 黑金洋葱马卡龙 → 暗黑洋葱马卡龙,
  老姜皮蛋糊糊粥 → 皮蛋姜末糊糊, 冰牙拉丝凉皮 → 冰牙奶酪凉皮, 麻舌绿泥饭团 → 椒麻牛油果饭团, 拉丝芝士浓缩 → 芝士浓缩特调,
  拉丝果冻块 → 芝士冻冻, 姜汁拉丝糖水 → 姜汁芝士糖水, 金色触手千层酥 → 金色鱿鱼千层酥, 触手红豆冰粉 → 鱿鱼红豆冰粉,
  刷牙味腐乳拌面 → 牙膏味腐乳拌面, 刷牙豆沙烩饭 → 薄荷豆沙烩饭, 麻辣红豆炖锅 → 川味红豆炖锅, 麻辣草莓糖葫芦 → 麻香草莓糖葫芦,
  麻辣榴莲挞 → 椒盐榴莲挞. Kept by the user: 全绿催泪蒸饺, 冰牙绿泥烫饭.
- The English names are unchanged on purpose: a dish's id, picture and colour come from its English name, so renaming it
  would break saved games and clear records. Fonts re-fetched (tools/fetch_fonts.py) for 呛川暗汽特盐神酪.

## The cover's buttons in one column (12/12 late night)
"封面的几个按钮竖着排布": 开始营业 / 继续营业 (its progress under it), then 怎么玩, 通关记录 and, with a saved game, 新游戏,
top to bottom, each as wide as the main button (`.title-actions` stretches its children; `.title-row` is a column). The
column sits 80px above the stage's foot on computers so it stays clear of the save note. On phones the cover picture moved
up from 29% to `min(25%, 88.5% - 732px)` and the column sits at 11.5% from the foot, buttons a little tighter, so the column
fits between the picture and the save note on short phones too.

## Saves in this browser only (12/13)
"存档改成 localStorage 不要claude": the game keeps its save only in the browser's local storage (`wk_save`, with the clear
records in `wk_clears`), on every copy: the claude.ai link, GitHub Pages, `index.html` and the single file. The account
save of 12/9 is gone: no `window.claude` calls, no popup about a save in the account, no "also in your Claude account"
on the start screen, and the claude.ai artifact no longer declares the `db` and `user` capabilities. Saves already in
players' accounts stay stored on claude.ai but the game no longer reads them; each browser that played still has its
own save. A game moves to another computer or browser only by playing it there from the start.

## Unlocks need new recipes too (12/13)
"解锁方式有修改 对应的游戏内的也要修改一下哈", with the team's `Weirdo_Kitchen_Economy_Unlock_Multistage_Candidate.xlsx`
(kept as `../Weirdo_Kitchen_Economy_old_2026-12-13_multistage.xlsx`; the sheet before it as
`../Weirdo_Kitchen_Economy_old_2026-12-12.xlsx`). At midday "新的解锁 更新一下" brought the team's
`Weirdo_Kitchen_Economy_Unlock_2345_Paced_Candidate.xlsx`, now `../Weirdo_Kitchen_Economy.xlsx`: only the unlock numbers
differ from the morning's sheet; `python3 tools/build_data.py` rebuilt `data/economy.js` (the menu did not change).
- Stage k unlocks once Total Sales reach `UNLOCK_THRESHOLD_k` (23, 85, 220, 255, 315, 385, 465, 565, 650, 725, 800, 875,
  950, 1025, 1100, 1170, 1240; the morning's sheet: 23, 48, 78, 110, 155, 200, 250, 300, 355, 415, 480, 550, 630, 725,
  835, 960, 1100) and `UNLOCK_NEW_RECIPES_k` recipes (2 for stages 1-7, 3 for 8-12, 4 for 13-15, 5 for 16-17; the
  morning's: 1 for 1-4, 2 for 5-9, 3 for 10-13, 4 for 14-16, 5 for 17) have been discovered since the last unlock (`state.unlockBaseline`: the recipes known at that unlock). With
  `UNLOCK_ALLOW_FEWER_RECIPES` the target is never more than the recipes still to find with the unlocked foods, so stage 1
  needs sales only (the starters make just the two recipes known at the start). Checked after every sale and every
  discovery (a discovery's unlock pops up after its 发现新菜 card). Recipes found beyond a target while the sales are
  still short count towards the next stage (the user, 12/13: "新菜做完了 但是销售额没到，在这期间新做出来的菜 得计入下一阶段吧？";
  until then they did not carry over): an unlock moves `unlockBaseline` on by the stage's need, not to all known.
- A save from before this version keeps its place: its baseline comes from its log (recipes found since its last unlock).
- The foods block's note: "总销售额 50 / 48 · 新菜 0/1 · 下一个：…" (the recipe part only when the stage needs recipes).
  Sales reached and recipes still missing: the block is `.wait` and the recipe count is underlined. On phones the note
  has room for one count: the sales, or "新菜 0/1" once they are reached (English: a book mark + 0/1; the English phone
  label is "Foods" so the note fits, which "Ingredients" did not even before).
- Food Critics come at 53 Total Sales (`CUSTOMER_GROWTH_TRANSITION_SALES`) with a popup of their own ("新客人来了！"), no
  longer with the 2nd unlock (`FOOD_CRITIC_UNLOCK_STAGE` is a legacy key now).
- With all 21 foods unlocked (`SECOND_INGREDIENT_TASTE_HINT`) the recipe book's 待探索 view shows, for an opened food, the
  taste of the unknown food of each recipe still to find (one taste tag per recipe, never its name); the last unlock's
  popup says so.
- Bots on the same seeds (10 smart, 2 rich, 2 random on each sheet; no script errors on either): with the morning's
  sheet 8 of the 10 smart bots reached 18-21 foods and the rich ones won in 49 and 53 days; with the midday sheet 8 of
  the 10 smart bots were held at 6-8 foods by days 5-11 (two lost, stuck; the rest met a Food Critic order the bot cannot
  fill), one rich bot won in 61 days and the other was stuck on day 5. Food Critics come at 53 sales and orders want
  more stars from 120, both now before the 3rd unlock (220). Reported to the user; no numbers were changed.
- Not in the game (the user chose "只改解锁"): the sheet's character budgets (`JUNYU_BUDGET_ADD`, `BOKE_*`,
  `FEIER_BUDGET_SPREAD`) are in `data/economy.js` but nothing uses them. On 12/14 the user dropped them for good
  ("角色预算彩蛋删除").

## The top bar after the user's reference picture; 首页 (12/13)
One row, as in the reference picture (same wood, dark brown panels, thin gold-brown lines and gold bars):
- Left: a milk-tea "⌂ 首页" button (`#home-btn`), the title, a thin line, then the day, the customers still to serve and
  the coins. 首页 saves the game and shows the cover, where 继续营业 loads it again (`goHome`). While a stir-fry, a new
  recipe's popup, a customer walking in, a seasoning roll or a sale's payment card is under way (`busyNow`: `cookAnim`,
  `cookPending`, `customerRolling`, `seasoning`, `payingNow`) it waits for that to finish and be saved; popups still queued
  are dropped (the save has their outcome); where the browser keeps no save the game stays open with a toast.
- Middle, one dark panel (`#road`), left to right: 下一项解锁 (the food's picture on a cream disc and its name), 本阶段新菜
  f/n with a cell per new recipe the stage needs (lit as they are found, as many cells as the stage's real target; the
  group is hidden when the stage needs sales only: `.sales-only`), 累计销售额 sales/threshold over a gold bar filled as
  sales ÷ threshold (the threshold moves on at each unlock, the sales keep counting). Sales reached and recipes still
  missing (`.wait`): the cells still to light are ringed in orange. "食材 19/21" is only in the panel's tooltip now; the
  silhouettes of the foods after the next one and the "+N" are gone. All unlocked (`.done`): "✓ 食材全部解锁" with the
  gold stamp, then the sales with a full bar.
- Right: the recipe book's own panel ("菜谱 27/88" over a thin gold bar), then the language, help and sound buttons.
- The yellow button by the wok only says 菜谱 (`recipeBtn`) and still opens the recipe book.
- Phones: two rows (首页, day, customers, coins and the three buttons; then the unlock panel and the recipe panel), the
  labels shortened to 新菜 / 销售额 (English: New / Sales, a long food name set smaller, the recipe panel showing the book
  mark and the count). Fonts re-fetched (tools/fetch_fonts.py) for 阶段累计区.

## Season only a picked dish (12/13)
"有两道菜这个调味按钮为啥是这样的 不应该是选中某个菜的时候才会选择是否调味？" — with the tray holding two dishes nobody could
tell which one the Season button meant (the newest stood in when none was picked). The user chose 先选菜再调味:
- Only a picked dish (red ring) shows over the tray with its name, stars, price and "调味（0/2）"; a tap on it again un-picks.
- With dishes but none picked: "点一道菜，再调味" beside a greyed 调味 button (it stays in sight, the 12/12 night worry that
  players forget seasoning).
- A dish just cooked is picked for you (red ring), so cooking then seasoning stays one tap; a picked dish narrows the
  order slips' outline to the customers who'd take it, as before.

## Tutorial tips after the user's picture and copy (12/13)
The nine tips use the user's final copy word for word (data/strings_zh.js `tips`; English written to match): 早市, 开门迎客,
做菜, 合成升星, 发现新菜, 上菜, 解锁食材, 调味, 美食家来了！. The four other tips (welcome, closing time, dish merging, swap)
keep their words and take the same look.
- A tip is `{ title, icon, paras }`: `icon` is the small picture before the title (existing art only: the food basket
  `icon_restock`, the gold bell of 按铃迎客, the wok `ui_wok`, the game's pen star, the recipe book `icon_new_dish`, the
  serving cloche `icon_served`, the coin, a drawn die, `icon_swap`); each paragraph is a string or `{ icon, text }` /
  `{ icon, lines: [{ cls, text }] }`; in a line, `\n` starts a new line (each sentence on its own), `|` marks where a long
  Chinese sentence may break (pieces never break inside, so 指定食材 / 5 位客人 stay whole), `**…**` is stressed (贵一半,
  最高 3 星, the dice numbers: 3–6 green, 1–2 red), and ↻ is drawn in orange.
- 解锁食材: a coin before the first sentence and the recipe book's picture before the second (the user: "解锁食材左边的小图标用
  现成的菜谱的logo"); 调味: one small die beside the two result lines; 美食家来了！: no extra picture, the ↻ in its text.
- The bubble: cream, rounded, the red title (20px) over a thin line, the text dark brown (16px, weight 600, line height
  1.5), "知道了" in gold at the bottom right; as wide as its lines need (260–480px; phones up to 620px with larger type).
- One tip at a time. Its point aims at what it is about (the market, the bell, the wok, an order's 上菜 stamp, the Season
  button, the unlock panel, a slip's swap corner); `showTip` takes a selector or a list of `[selector, side]` tried in
  order (上菜: an order's stamp, else the tray; 调味: the Season button, else the tray). Where the asked side has no room the
  bubble goes to the other side, then above / below, so it never covers its target. Fonts re-fetched for 「」供厅噢拒越足错.

## Phone checks (night of 12/13)
"手机版拖动无法合成2星 然后人物下边有黑色灰蒙蒙的 还有一些适配的按钮 还有大小 还有想吃的文字漏了 ，以及超出边框的 都检查一下".
Checked at phone sizes (375×667, 375×812, 600×1067/1298/1022, 768×1024) and on the desktop in both languages, with an
overflow audit of every screen and 32 automated playthroughs (no script errors).
- Finger drag: what a lifted food or dish is dropped on is what lies under its picture (drawn a little above the finger),
  not under the finger, so players aim with the picture. The drag also keeps working when the pantry or tray is drawn
  anew while the finger is down (the move / end listeners sit on the lifted node too, which a redraw takes out of the
  page). Letting go of a pile where it was lifted, without moving, still merges nothing; two quick taps still merge.
- The shade under the customers is sized to each figure (14% of its height, at most 60px) instead of a fixed 60px band
  that covered a third of a phone's smaller figures; lighter in the phone layout.
- Phone order slips show "想吃" / "不要" again (16px) beside their pictures (26px); the slip names and the next unlock's
  name have room for letters that hang below the line; the recipe book's taste chips wrap to two rows on a phone.
- On a phone the 上菜 stamp and the Season button take a finger more easily (an unseen larger hit area; a bigger button).
  The tab bar is 60px (was 52) and the bell (开门迎客) as tall as the tabs beside it (it was its text's height, some 18
  screen px on a 375px phone); 首页, EN, ?, the sound, 开炒! and 菜谱 reach a little further, unseen.
- A touch phone held sideways (under 560px tall) shows "把手机竖过来玩吧" with a 仍然横着玩 button (not asked again that
  visit): sideways the desktop stage is drawn at about a third of its size.
- Words: the seasoning caption breaks into two even lines; "明早市场补货 · 开门前购买享原价" breaks only at its dot in
  Chinese; paragraphs avoid a lone last character (text-wrap: pretty, where the browser has it). In the serve picker the
  stars stay over the dish's picture, clear of its name. A new day starts with no dish picked.
- Found while playing: the pantry piles kept their places only until a food went into the wok, then re-sorted by count,
  so a second tap could land on another food (草莓 then 大蒜 put 咖啡 in the wok). Now a food in the wok still counts
  towards its pile's place, and a pile whose last food is in the wok leaves its cell empty; the piles take their
  sorted places again once the wok is emptied. The 上菜 tip waits until an order on the string would take a ready
  dish (it used to open over an empty counter when the first dish was cooked before the bell, pointing at the tray).

## Playtest fixes (12/13 midday)
From a playtest report the user pasted (50 fresh starts to the first sale at 1280x720, 390x844, 360x640 and 844x390, and
one full day), its own order: the lost tap first, then the small orders on a phone.
- Two foods tapped quickly both go into the wok: a tap on another pile puts the last tap's food in first (`runPileTap`);
  two quick taps on the same pile still merge. (All piles shared one 300ms wait: coffee then scallop within 40ms left
  only the scallop, and 开炒! stayed grey.)
- A tall phone (390x844 with no browser bars, say): the counter scene grows by up to 140px into the height the market
  and the pantry don't need (`--scene-row`, class `roomy`, `PORTRAIT_SCENE*` in js/game.js; the bottom panel keeps 420px,
  room for a full market), the classmates are drawn at 0.66 (`roomyCustomerScale`), and the slips are 222 wide and up
  to 290 tall with bigger writing, a 104x48 Serve stamp (23px words, 20px in English) and a bigger swap corner. On a
  390x844 screen the Serve stamp went from some 36x15 to 57x27 screen px.
- Every phone: the counter line 91% down the scene (was 88%; the picture 143.1%, was 138.5%) and the classmates at 0.52
  (was 0.55), so the slips are 213 tall and no longer drawn at 95% to clear the heads, with an 84x36 Serve stamp in 20px
  words (was 70x29, 17px): 46x21 screen px on a 390x664 screen (an iPhone under Safari's bars), was 36x16. The swap price
  17px (was 15).
- (Undone the same afternoon, the user: "只剩一份菜可以上的时候也需要上菜按钮 点开的那个界面吧？": the picker opens for one
  dish too.) One dish a customer would take (copies of it count as one), at full price and within their budget: Serve gave it to
  them at once, without the picker. A choice of dishes, a discount (80% / 70% / half) or a haggle still opens the picker,
  and so does a player's first Serve (the 上菜 tip describes the picker; kept with the tips seen as `servePicker`).
- The payment card hangs over the order just served, from the top of the scene, instead of on the counter in front of the
  customer, where it covered the stove and the dish tray for two seconds (on a computer too); 330 wide on a phone.
- The 早市 tip ("记得开门前囤货"): a player's first ring while it is unread shows it (`promoteTip`) and the shop stays shut;
  the next ring opens. On a phone showing the pantry it points at the market's tab.
- Tips wait, unseen, while a pop-up is open: the 调味 tip had hung behind the first unlock's pop-up.
- (Undone that afternoon on the slip, the user: "这里只显示想吃和不要的食材 含半价这三个字删除": every slip says "不要："
  again, its tooltip still says a Regular pays half.) A Regular's slip said "含🍓半价" for the food they won't eat, and
  the picker says "含草莓只付半价" (kept): "不要" read as a refusal. A Food Critic's slip still says "不要：🍓" (they refuse it): `refusesDisliked`.
  Fonts re-fetched for 含.
- The swap corner's title and aria-label said "[object HTMLSpanElement]" for the price (a variable named price hid the
  price's words); they say "免费" / "2 金币" again.
- 怎么玩 on a small phone (320x568): a page that runs on below the card fades at its foot with "↓ 下滑查看更多" until its
  end (`.how-more`).
- Already fixed when the report came: the recipe book's taste chips at 360x640 (two rows since the night of 12/13). Not
  done: a layout for a phone held sideways (844x390); the user chose a portrait-only phone layout, and a touch phone held
  sideways is asked to turn upright (仍然横着玩 keeps it). Asked whether to build one, the user: "先不做".
- Ten bot games on this version (phone sizes and the desktop): no script errors.

## Phone fixes from the user's screenshots; a layout for a phone held sideways (12/13 afternoon)
The user's screenshots came from the GitHub Pages copy, which did not have the night's or the day's changes yet.
- The bell on a phone: as tall as the tabs since the night; ready to ring it no longer grows 6% and tilts 2 degrees out
  of the bar (the whole pill did, `nudge`): it stays straight, glows, and its bell rings (`bell-glow`, `bell-ring`).
- Closing time: the slip's button says "下一天" (was "打烊 · 下一天", the user: "把打烊俩字删了 就保留下一天"; English "Next
  day"); the 打烊时间 tip is shorter (four lines, ending "准备好了，就点纸条上的「下一天」"; the user: "就用这版"), and 怎么玩 says
  "点击纸条上的“下一天”".
- The empty tray says "还没有菜，先去开炒吧。" (was "做好的菜会放在这里。", the tray's title again).
- What a customer says about the dish the player picked ("老板，便宜2金币呗！", "这道才1★，我要2★！", a happy line at their
  budget) is a speech bubble on the countertop in front of them, centred on them, its point up at them, never on their
  slip (the user: "谈价还价风味文字只能以气泡的形式出现在人物附近 不可以出现在订单上"). The bubbles are in a layer of their own
  over the counter (`#say-layer`: the counter is drawn over the customers and would hide one of theirs), so three at
  once never meet; beside the heads they covered the middle customer on a phone and met on a computer. While a dragged
  dish makes someone haggle, that bubble by their head speaks instead.
- 开炒! and 菜谱 are the same size (30px on a computer, 24px on a phone, the same font, as tall) and the book is bigger
  (32 / 30px).
- The payment card has more room at its top and foot (the title sat on the frame's line, the purple note on its foot);
  the note breaks evenly.
- A phone held sideways (the user: "移动端横屏你也做一下适配吧"): a window lower than 560px and wider than tall gets a stage
  720 tall and as wide as the window's shape (`land` in js/game.js fitStage, `LAND_*`; at least 1280), with the phone
  layout's parts (classes `portrait land`): the top bar on one row across, the counter on the left as tall as the rest
  (the classmates at 0.85, `landCustomerScale`; the slips as wide as the three spots allow, 200-250px, the bigger ones
  from 222px), and on the right (45% of the stage, 520-700px) the kitchen, the tabs and the market or the pantry. The
  cover fits (a smaller column of buttons, the note under it), 怎么玩 has its tabs in a column again, the tabs' words
  keep to one line. "把手机竖过来玩吧" is no longer shown. At 844x390 the writing is as big on the screen as upright.
- Ten bot games (upright, sideways at 844x390, 667x375 and 932x430, and the desktop): no script errors.

## The cell of a pile in the wok; Serve always asks (12/13, later)
- A pile whose last food sits in the wok keeps its cell (the night's fix, so a quick second tap lands where it was
  aimed), no longer empty: the food is drawn faded with "锅里" across it ("In wok"), its name faded, and tapping it takes
  the food back out of the wok (the user: "食材柜怎么第一个空了", then "改成淡色剪影"). `.stack.ghost`, `.wok-mark`.
- Serve opens the picker for a single dish too, as designed on 12/12 ("只剩一份菜可以上的时候也需要上菜按钮 点开的那个界面吧？");
  the midday change that served one full-price dish at once is gone.
- A food's or a dish's stars on its picture (the pantry, the wok's spots, the picker, the payment card, 怎么玩) are the
  order slips' pen-drawn star, as on the tray (the user: "这里的五角星换成订单上的那种五角星"; they were a text ★ in pale gold).
- Every slip says "不要：" for the food a customer won't eat again ("含半价这三个字删除"); the picker keeps "含草莓只付半价".
- On a small picture (the wok's spots, the picker, the payment card) the pen stars are smaller and sit along its top edge, clear
  of the food ("挡住食材了 缩小": three 26px stars covered a 46px oyster).

## 价目表 (12/13 evening)
"我觉得可以加一个价目表的按钮 就是告诉大家这些食材原价多少 然后早市多少 方便我们计算价格": a "价目表" button in the market
panel's top right corner (`#price-list-btn`) opens every unlocked food by taste with its morning price (the base price:
the morning market sells at it) and its price once the shop is open (+50%, rounded up); the column that applies now is
dark and marked "现在". Under the table: the markup's rule, how a dish's star bonus comes from C, its two foods' base
prices ("2★ 加 C + 2，3★ 加 3C + 4", from the sheet's QUALITY_* numbers), and how many foods are still locked.
`showPriceList`, `.price-*` in style.css. Fonts re-fetched for 向.


## The serve picker as a bill; 完美匹配 and 首次出售; a shorter payment card (12/13 evening)
After the user's two screenshots, their sorting table and their written spec for the serve picker:
- Every dish on the tray is listed, in four groups, and the payout only orders the dishes inside a group (`pickGroups`):
  1. it can be served and meets the whole order (green frame);
  2. the taste is right but something is off (the liked food is missing, or it has the food they won't eat): 八折 or
     half price (gold frame);
  3. the taste is wrong, half price (pale frame);
  4. the customer refuses it (faded, at the bottom): the button is greyed and says why: "需 N 星", "含忌口食材" or
     "口味与指定食材均不符"; a dish that only lacks stars also says "升到 N 星即可上菜". Dishes short of stars come first
     in this group.
- Each row's price block reads "菜价 🪙36" with a small green "实际到账 58" under it. 价格明细 opens a bill in two groups:
  顾客支付 (菜品售价, 指定食材加价 in blue, 预算封顶 / 八折 / 半价 adjustments, 菜钱小计) and 系统奖励 (完美匹配,
  首次出售, in brown), then 实际到账 in green. Labels have no colons.
- A slip whose customer would refuse every dish on the tray says "查看菜品" (it used to be greyed out); it opens the
  picker so the player sees why. "再做1份合成" still comes first when one more dish would make a merge.
- Only the list scrolls: the title, the customer's request and "取消" stay put (`.modal-card.picker` is a flex column).
- Six settlement cases checked against the spec's own numbers (36 + 6 = 42, +16 = 58; the budget cap 42 → 40; 八折
  after the cap 23 → 18; a 八折 dish above a 半价 dish; a critic's 2★ dish refused with "升到 3 星即可上菜"; 首次出售
  only on a first sale).
- Names (the user: "全对奖励改为 完美匹配", "系统奖励分为完美匹配 首次出售"): the full-match reward is 完美匹配 ("Perfect
  match") and the first-sale reward 首次出售 ("First sale") everywhere: the slip's titles, the picker, the payment card,
  the day's summary, the clear screen, 厨房回忆 and the tips.
- The payment card after a serve (the user: "这个新菜首卖的窗口会和价格明细太重复吗 以及挪到屏幕正中间会不会好一点"):
  the picker shows the whole bill just before, so the card no longer lists it. With a reward it shows 顾客支付 (one
  line, the picker's 菜钱小计), then 完美匹配 and 首次出售 when earned, then 实际到账 (was 这单赚到); with no reward,
  only 实际到账. A new dish's first sale ("新菜首卖！") stands in the middle of the screen; every other sale's card stays
  over the order just served (the midday playtest fix, so it does not cover the stove). Removed strings: payDish,
  payDishPart, payDishHalf, paySeason, payWant; new: payCustomer.
- Fonts re-fetched for 匹即均支系统.

## 价格明细 left and right (12/13 evening)
After the user's reference picture ("上菜界面应该是这样的设计 左右的 你参考着改一下"): the bill under each picker card is
two columns, 顾客支付 on the left (菜品售价, 指定食材加价 in blue, 预算封顶 / 折扣, 菜钱小计) and 系统奖励 on the right
(完美匹配, 首次出售 in brown; "无" when there is none), each under a pill-shaped heading, a thin line between them and
dashed lines between the rows; under a dashed line, 实际到账 in a pale band across both, the figure green and larger.
"价格明细 ▼" is a small outlined tab sitting on the card's dashed line (`--row-bg` behind it hides the line), and
"实际到账 58" under the price is a little stronger (dark label, bigger green figure). `.pick-detail` is a two-column grid,
`.pick-detail-col.pay` / `.bonus`, `.pick-detail-none`; new string detailNoBonus. The picture's "完美匹配奖励" is kept as
"完美匹配", the name the user chose earlier the same day.

## 价目表 after the user's picture (12/13 evening)
"价目表按钮位置需要调整，然后里面显示也需要参考参考图来摆放", with a reference picture. The button now hangs beside the
market's sign, level with it, a butter-yellow pill with a dark brown line (a phone has no sign, so `fitStage` moves it into
the market's top right corner, like the bell). The card, laid out like the picture: the red title "食材价目表", one line
"开门后贵 50%，向上取整。", then a light table 食材 | 早市价 | 开门后; the column that applies now has the "现在" pill and a
pale yellow band from its head to its foot, its prices dark, the other column's faded (coin and figure). Foods by taste
under the taste's name in its colour, cheapest first, a dashed line under each row; only the rows scroll (a thin bar);
"好的！". The notes under the old table (star bonus from C, foods still locked) are gone: the picture has none.
The card opens beside the market and only the rest of the screen is dimmed (`placeBeside`, `#modal.beside`, the dim a
`clip-path` with a hole): on a computer the whole left column (market + pantry) stays clear and the card is centred to
its right; upright phones get it above the market, sideways phones left of it. A click outside the card closes it
(`dismiss`); the market can't be used behind it. `showModal` options `beside`, `dismiss`; ordinary pop-ups now call their
`fit` on opening too. Strings: priceListMorning "早市价" / "Morning", priceListSub (was priceListNote); priceListStars and
priceListLocked removed.
Then "英文版这里不太适配" (a screenshot: "After opening" + "now" ran out of its column): the head's names now sit on one
line at its foot (13px up, so Chinese looks as before) and in English the "now" pill always sits above the current
column's name (`html[lang="en"] .price-col`, column-reverse), in the morning too; in any language a pill with no room beside
its name wraps above it (`flex-wrap: wrap-reverse`). The head's 食材 / Food cell takes the head's size and line height.

## The finger drag on an iPad (12/13 evening)
"pad玩怎么不能拖拽菜给客人": the finger drag started from `touchstart`, and Safari on an iPad shows sites in its desktop
mode, where it may send no touch events at all, so nothing ever lifted (iPhones are in the mobile mode and kept working).
It now listens to pointer events (`fingerHold` on `pointerdown` with a finger or a pen, then `pointermove` / `pointerup` /
`pointercancel` on the document in the capture phase), which every current browser sends, the iPad's desktop mode
included. The same press decides the browser's own drag: a mouse turns `draggable` on (the browser's drag and drop, as
before), a finger or a pen turns it off for that gesture (an iPad lifts a draggable thing by itself after a long press,
which would take the finger away). Piles and dishes have `touch-action: none`, so no browser takes a lifted food away to
scroll (that ends a pointer's gesture); a finger that moves before the lift is a swipe, and the game scrolls the tray
(sideways) or the pantry (up and down) it started in by hand. A drag the system cancels drops nothing. Also
`-webkit-user-select: none` beside `user-select` (Safari knows only the prefixed one): a finger held still on a pile's
name no longer starts a text selection. Checked with simulated finger presses in a touch-enabled window, in the computer
layout (what an iPad held sideways gets) and the phone layout (an iPad held upright): dish onto a slip and onto a
customer, pile into the wok, two dishes merged, a quick tap, a cancelled drag, a swipe on a full tray; the mouse drag on
a computer still serves. Not tried on a real iPad.

## The Apple Pencil drags like a mouse (12/13 night)
"移动端我用apple pencil就很不灵敏": with a pen the finger drag waited for the 170ms hold, so a quick pen stroke was taken as
a swipe, and the lifted picture was drawn above the tip, so it dropped above where the pen pointed. A pen
(`pointerType` "pen") now lifts as soon as it moves 4px (`PEN_SLOP`), with no hold and no swipe, and its picture sits
right under the tip, where it drops (`touchDrag.up` 0, fingers keep .35). Fingers are unchanged. Published alone, from
the GitHub copy's game.js, while the tasting request below was being built.

## Tasting requests (试吃委托, 12/13 night)
The user's spec "Tasting Request V1" (pasted in full), built as written; the late game only. js/game.js "tasting requests"
section, hooks in rollForCustomer (`offerTasting`, never for a swapped-in customer), refreshCustomer (cancelled),
finishCook (`noteTastingFind`), serve (mode "tasting": `tastingPaymentFor`; a usual-order serve ends it), makeMarket
(the requested food), checkUnlocks (`state.allUnlockedDay`), showDaySummary (`nextDayAfterPick`), renderCounter
(`renderTastingMarks`), renderTray (the "可完成委托" tag), drawRoad (the top bar's state), renderShop ("指定进货"),
drawExploreView (the theme row highlighted), the serve picker (`tastingGroups`, a section of its own first).
- State: `state.allUnlockedDay`, `tastingDay` (one a day), `tastingPick` (a reward to pick), `marketPick` (tomorrow's
  food, used and cleared by makeMarket); on the customer `tasting = { theme, state: offered | accepted | declined | done |
  cancelled, acceptedAt, qualifyingRecipeIds }`. Saved with the game; saveFits checks the foods; a save from before
  with every food unlocked takes its last unlock's day from the log.
- Art: `art/icon_tasting.png` (the user's, data/game_data.js `ui.tastingIcon`), published as a 128px copy;
  tools/build_single_html.py sizes it. `art/ui_tasting_slip.png` (the spec's card paper) is no longer used since the
  pill + card below: it stays in art/ but is neither published nor bundled.
- The first card (my layout, replaced the same night by the pill + card below): the string has only ~60px between slips on a computer, so the order slip and
  the gold card hang fanned on the spot, both at 88%, ±29% of a slip's width, tilted apart, with a red "二选一" pill on
  the string; on phones (no room sideways) the card hangs over the order slip, full size, 30% lower. The paper touched
  comes to the front (`frontPaper`). Offered: 接受委托 / 今天不了; accepted: 查看菜谱 (and 完成试吃 once a dish is ready).
- A dish dropped on this customer that would complete the request opens the serve picker (the player chooses how it is
  settled, 二选一).
- The reward picker: 21 foods, "试吃成功" stamp, 稍后再选 (the top bar keeps asking, a click there reopens it) except when
  "下一天" asks for it before the next day.
- Checked with an automated page of the spec's section-11 checks (36 checks, 9 seeds, Chinese and English: all pass) and
  screenshots at 1600x950, 1366x768, phone portrait and landscape (pitch/screenshots/tasting_request_2026-12-13/).
  Strings: tasting*, pickTasting*, pickOrderHead, pickOrNote, detailTastingReward*, payTitleTasting, payTastingReward,
  reward*, requested*. Fonts re-fetched for 〈〉委理稍普.

## The tasting request as a pill and a card, after the user's two pictures (12/13 late night)
The user: "改成这样的委托形式" with two pictures (a pill under the slip, a request card). The order slip stays as it is;
js/game.js `renderTastingMarks` (called at the end of renderCounter) puts the request's marks on the Student's counter spot:
- `button.tasting-pill` inside the slip, under its paper: "✉ 你接到了新委托！ | 查看委托 ›" (offered; `ENVELOPE_SVG`, drawn in
  code), "试吃委托进行中 | 查看委托 ›" (accepted) and, in green, "可以完成委托了！ | 去上菜 ›" once a dish would complete it
  (`fillTastingPill`; redrawn only when its kind or the language changes). A click opens the card, or the serve picker
  when ready.
- `span.tasting-bulb` by the head (`BULB_SVG`, drawn in code, a slow glow), placed from the picture's figure data like
  the haggling bubble (`placeTastingBulb`); hidden while the customer walks in or leaves.
- The card (`showTastingCard` / `buildTastingCard`, a modal `tasting-offer`): 试吃委托; the face in a ring (`memoAvatar`),
  the name, "我想吃一道你还没做过的 / 含有[食材]的新菜！" (tastingAsk, split at "|", the food in a green tag, its picture
  after), 至少 N 星; a dashed line; the basket (`ui.sumIcons.restock`, standing in for the picture's crate) with 完成奖励 /
  指定一种食材，明天早市上架。; 拒绝委托 / 接受委托. Once accepted (my calls, told to the user): a line
  委托进行中：做好了就端给我吧！ (or 新菜做好了，可以上菜！) and 查看菜谱 / 好的！ (完成试吃 once ready).
- Gone with the old card: createTastingCard, fillTastingCard, frontPaper, renderTastingCards, takeTastingCard,
  dropOnTasting, tastingNodes, the slips' fanned CSS and the 二选一 seal on the counter (二选一 stays in the serve picker).
- Strings: tastingCardHead, tastingAsk, tastingMinStars, tastingRewardHead/Text, tastingStateOn/Ready, tastingPill*,
  tastingDecline. Fonts re-fetched for 绝 (and 敏, only in comments).
- Checked: the section-11 page (now 41 checks, the pill and card included) on 8 seeds, 4 Chinese and 4 English: all
  pass; 6 bot games (one a full win on day 51): no errors. Screenshots: pitch/screenshots/tasting_request_2026-12-14/
  (7 scenes x 4 sizes + 3 overview sheets; the phone portrait ones from the in-app browser at 375x812, since headless
  Chrome will not make a window that narrow). The 12/13 folder shows the first card.
- The card's round picture shows the face alone (the user, 12/14: "只保留人脸", with a picture of Ty's card, whose light
  bulb is drawn in his face pictures): `memoAvatar` → `cropToFace`, from data/game_data.js `classmateFaces` (each
  classmate's face middle and crop width, measured from the pictures; the background's percent position is worked out
  from them, so it fits a ring of any size). Then "Yes, use it there": every round picture, 厨房回忆's (最值钱的一单, 头号熟客,
  熟客榜) included; a plain type picture keeps the usual crop.
- The button that serves the request's dish (the serve picker's tasting row, and the card's button once a dish is ready)
  says 完成委托 / Complete request (tastingServe; the user, 12/14, with a picture of the picker: "按钮改成完成委托").
  Then ("Yes, change both") the pill says 可以完成委托了！ and the tray's tag 可完成委托 (English "Request dish": the old
  "Can complete tasting" was wider than a dish on an upright phone and the first dish's tag was cut at the tray's
  edge, so it is shorter, at 11px there; style.css html[lang="en"] #stage.portrait .tray-dish .dish-tasting).

## The team's smooth-unlock sheet (12/14)
The user sent `Weirdo_Kitchen_Economy_Smooth_Unlock_Candidate.xlsx` (the team's, of 12/13 14:51; never applied until now)
with "你这个真的是对的吗", then a tester's table "版本不同步" (rules they had settled vs what GitHub plays) and
"角色预算彩蛋删除 别的你看这个表格". The sheet is now `../Weirdo_Kitchen_Economy.xlsx` (the 2345 one kept as
`../Weirdo_Kitchen_Economy_old_2026-12-13_2345paced.xlsx`); `python3 tools/build_data.py` rebuilt `data/economy.js`
(menu unchanged). Against the sheet the game used before, it changes:
- Unlock thresholds 23, 85, 175, 225, 270, 310, 370, 455, 555, 660, 755, 845, 930, 1020, 1120, 1230, 1350 (were 23, 85,
  220 ... 1240) and new recipes 2 for stages 1-6, 3 for 7-12, 4 for 13-15, 5 for 16-17 (stage 7 was 2). Data only.
- `MISMATCH_BEFORE_BUDGET_CAP` = 1: the discount (½, 80%, 70%) is taken off the quote and rounded down BEFORE the budget
  cuts it (rule 7). The sheet's own example: a 2★ Regular, budget 23, liked food in the dish but the wrong taste, a 2★
  Double-Kill Green Chili Slush seasoned once (14 -> 22): 22 + 3 = 25, half 12, under 23, pays 12 (the old order: 11).
  `paymentFor` reads the key (0 = the old order) and returns `quote`, `offer` (what is set against the budget) and
  `steps` (discount / cap in the order applied); the serve picker's bill lists `steps`, so it reads 八折 35 → 28, then
  预算封顶 28 → 20; the haggling bubble and the countertop reactions compare `offer` with the budget.
- `UNLOCK_RECIPE_CARRYOVER` = 1 (new key): what the game already did since 12/13 evening (credits carried over; the cap
  "credits + recipes still possible" equals the game's "possible - baseline"). Now read: 0 would drop the surplus.
- The emergency rescue (`FREE_FALLBACK_ENABLED` = 1, `_MAX_PER_DAY` 1, one 1★ Strawberry + one 1★ Garlic, not from the
  market's stock, no sales): in `checkStuck`, after the swap hint and before `endGame` (`rescueLeft`, `emergencyRescue`);
  `state.rescuesToday`, reset in `startNextDay`; its card "应急食材到了！" / "Emergency supplies!" (strings rescue*, CSS
  `.rescue-art`); closing it runs `checkStuck` again, which ends the game if the kitchen is still stuck. The user had
  kept it out on 12/10 and 12/11; this follows the sheet as asked on 12/14.
- Character budgets (`JUNYU_BUDGET_ADD`, `BOKE_*`, `FEIER_BUDGET_SPREAD`): deleted by the user ("角色预算彩蛋删除"). The game
  never used them; the keys stay in the sheet and `data/economy.js` (rows 306-310 of its Economy tab, Customers rows
  40-44, Settlement rows 40-46, Rules rows 45-48 still describe them: the team's own sheet should drop them).
- A merged dish starts its seasoning count again (the user, asked: "改成重置"): the tester's table had "重置" (reset) as
  the settled rule while the sheet says MAX (`SEASONING_MAX_ATTEMPTS` note, `DISH_MERGE_USES_MAX_ATTEMPTS` = 1, Rules
  "keep MAX(attempt counts)"). `mergeDishes` sets `seasonUsed` 0 while data/game_data.js `mergedDishSeasonReset` is true
  (false = the sheet's MAX); both halves' seasoning gains still add up. The dishMerge tip says so ("调味次数重新算" / "it can
  be seasoned again", my words); 怎么玩 (the user's copy) is unchanged. Rules docs section 17 lists it as a 6th difference.
- Checked: a new test page (32 checks: the numbers, the sheet's example and three other settlements, the bill's order, a tasting row's cap,
  the haggling, the rescue in six situations, a reload, the next day, the stage-5 carry-over example of the Unlocks
  tab, stage 7's 3 recipes, a merge resetting the count) passes in Chinese and English; the tasting-request page (41 checks) passes in both; 8 bot
  games, no errors (a rich bot won on day 59; the smart ones stop at a Food Critic order they cannot fill, as before);
  after the reset, 4 more (two rich wins, days 79 and 53) and 6 random games whose logs show the rescue given once a
  day in real play (test_bot.js now reports `rescueLog` from the game's log).
  Screenshots: pitch/screenshots/smooth_unlock_2026-12-14/. Fonts re-fetched for 应急 and 库存.

## The team's Commission Updated sheet (12/14)
"最新的有改动 你看看", then "加载进去": the team's `Weirdo_Kitchen_Economy_Commission_Updated.xlsx` is now
`../Weirdo_Kitchen_Economy.xlsx` (the smooth-unlock one kept as `../Weirdo_Kitchen_Economy_old_2026-12-14_smooth.xlsx`);
`python3 tools/build_data.py` rebuilt `data/economy.js` (menu unchanged). Most of its changes are notes ("Fixed rule",
"Legacy", "Derived"), a Playtest tab (the team's paired simulations of tasting offers) and the rules the game already
had (orders makeable that day, Jay clearing unsold dishes, a merged dish's seasoning back to 0/2). What changed in the game:
- Tasting requests (Rules rows 50-61, Settlement 50-64, keys `TASTING_*`): each customer rung in rolls once, a Student with
  `TASTING_STUDENT_PROBABILITY` (0.8), a Regular of either star tier with `TASTING_REGULAR_PROBABILITY` (0.5), never a Food
  Critic or a swapped-in customer; at most `TASTING_DAILY_OFFER_LIMIT` (2) offers a day (`state.tastingOffers` = { day, n },
  declined / swapped / ordinary-served all count); from `TASTING_FIRST_DAY_OFFSET` (1) days after the last unlock; only
  while `TASTING_MIN_UNDISCOVERED` (2) recipes are left. A dish completes a request when it has the theme food, enough stars
  and its recipe has NEVER BEEN SOLD (`unsoldRecipe`; found before accepting counts too; any sale, a tasting included, rules
  every copy out, checked at handoff); the theme comes from such a recipe that can be served now (a tray dish, or foods
  owned / on today's market within today's coins). Every sale now marks `soldRecipes`. Several requests at once
  (`tastingCusts`, `tastingThemesOn`; the tray tag, the book's highlight and the top bar handle all of them). Each
  completion gives a pick (`state.tastingPicks`, a count) of a different food (`state.marketPicks`, a list; picked foods
  greyed "已选" in the picker, "还有 N 次选择…", the picker comes again after a pick); `makeMarket` lists every picked food
  with `TASTING_MARKET_UNITS` (3), never pushing out the known pair or another picked food. Old saves convert
  (`tastingDay` / `tastingPick` / `marketPick` → the new fields). Texts: the card asks for "一道你还没卖过的…的菜" ("a dish
  you've never sold"), the top bar "试吃委托：没卖过的〈X〉料理", "试吃成功！还有 N 种明日食材待选", "明日指定进货：〈A〉〈B〉", the swap
  toast no longer says no new request comes that day (my wording).
- The stuck check counts a swap only if the coins cover its fee AND the food for a 1★ dish (Rules C24, "then a swap
  including food costs"): `canMakeDish(…, coins)` with `state.coins - refreshCost()`.
- `DISH_MERGE_USES_MAX_ATTEMPTS` (now 0) and `READY_DISH_CARRYOVER` (now 0) are read by the game; the game_data knob
  `mergedDishSeasonReset` is gone, `collectLeftoverDishes` is only the fallback (`leftoversCollected`).
- NOT taken: `PORTRAIT_BUDGET_ENABLED` = 1 (the character budgets): asked, the user kept them deleted ("保持删除"); nothing
  reads the key. The rules docs' section 17 now lists only two differences (closing time, the character budgets).
- Checked: the tasting page rewritten for the new rules (58 checks: the odds over 600 rolls, 2 a day, Regulars yes / Critics
  no, never-sold dishes found before accepting, a sale ruling the other copy out, two requests and two picks, the next
  market with both, an old save converted) passes on 8 seeds, Chinese and English; the sheet page (35 checks, incl. the
  swap-plus-food case) passes in both; 4 bot games (3 rich wins, days 51-63), no errors. Screenshots:
  pitch/screenshots/commission_2026-12-14/.
- The request card's two rows (face + words, basket + reward) are centred as one block (the user, 12/14, with a picture of
  Sicheng's card: "不够居中"; on a phone the right third of the card was empty): `.toffer-body`, a grid `1fr auto 1fr`
  with both rows in the middle column and the dashed line across all three; the basket's box is as wide as the face, so
  the two thin lines stand one above the other. Checked on desktop, phone portrait and landscape, Chinese and English,
  offered and accepted.

## No star badges in the wok (12/14)
"炒菜的时候不要把星级显示在锅里": the stir-fry's two foods are drawn without their star badge (`cook`: `ingredientArt(type)`),
and so is the dish popping out of the wok on its way to the tray (`dishPopsOut`); the spots by the wok before cooking and
the dish on the tray keep their stars. Checked in the browser with a 2★ and a 3★ food (no `.star` in `#wok-food` nor on
the flying dish, 2 pen stars on the 2★ dish once on the tray). Screenshot: pitch/screenshots/wok_no_stars_2026-12-14.png.

## Wording of the slip stamp and the tasting request's serve window (12/14 night)
From a pasted list of the team's wording:
- The order slip's stamp when the best dish is paid half said 普通上菜 (key `slipServeHalf`; undone on 12/15, it says
  半价上菜 again, see the last section); the serve picker's button for such a dish kept 半价上菜 (`serveHalf`). 免费换人
  on the swap corner is unchanged.
- The green pill under a slip whose request can be completed: 可以完成委托了！ | 交委托菜 › (`tastingPillServe`, was 去上菜 ›).
- The serve picker opened from the request's own controls (that pill, the request card's 完成委托, the top bar's 等待上菜)
  is titled 选一道菜完成委托 (`pickTitleTasting`; `serveClicked(id, { tasting: true })`); opened from the slip's stamp or
  by dragging a dish it keeps 给 {name} 上哪道菜？. Its contents were as before at first (the request's dishes, then the
  usual order's, 二选一; since 12/15 the request's dishes alone, see the next section); a dish that completes the request
  has the button 上菜并完成委托 (`pickTastingServe`); the request card's own button stays 完成委托 (`tastingServe`).
- English: only the new keys got English words (Pick a dish to complete the request); the rest of the English is as before.
- Checked: screenshots on desktop and a 390x844 phone (the longer button fits in one line), the tasting page (58 checks)
  and the sheet page (35 checks) pass.

## The request's serve window lists only the request's dishes (12/15)
Asked whether the window 选一道菜完成委托 should still list the usual order's dishes, the user chose "只留委托的菜":
- Opened from the request's own controls (the green pill 交委托菜 ›, the request card's 完成委托, the top bar's 等待上菜),
  the serve picker shows the request's section alone: no 普通订单 section and no 二选一 note (`serveClicked(id, { tasting:
  true })`, `forTasting`). The customer's row at the top (taste, 想吃 / 不要, 预算) stays; the budget still caps the
  request's payment.
- Opened from the slip's stamp, or by dropping a dish that completes the request on the customer, it is unchanged: the
  request's dishes, then the usual order's, 二选一.
- If no dish can complete the request any more when one of those controls is pressed, the usual window opens, as before.
- Checked: the tasting page has 62 checks now (4 new: the pill, the card's button and the top bar each open the window with
  the request's dishes alone; the slip's stamp still lists both), passing in Chinese and English; the sheet page's 35 pass;
  screenshots on desktop and a 390x844 phone.

## The slip's half-price stamp says 半价上菜 again (12/15)
The user, with a phone screenshot of a Regular who wants 重口 and likes 香菜 and a dish with neither: "他想吃香菜但是我做好的菜
没有香菜 不应该显示普通上菜".
- From 12/14 night every half-price slip said 普通上菜. First the stamp said 半价上菜 again except while that customer's
  tasting request could be completed (my reading of the team's list, which was written for that screen); asked, the user:
  "也改回半价上菜". So the stamp says 半价上菜 for a half-price dish, request or not, as the serve picker's button does; the
  key `slipServeHalf` is gone. `tastingReady(c)` (an accepted request with a dish that completes it) stays, used by the
  pill and the request card.
- The slip's other stamps are unchanged (上菜 ✓, 八折卖出 / 七折卖出, 再做1份合成 / 合成后上菜, 查看菜品).
- Checked: the tasting page has 64 checks (2 new: 半价上菜 with a request to complete and without one), passing; the sheet
  page's 35 pass; a desktop screenshot of both slips.

## The God of Food's shrine, lucky bags, mystery stew and the Temple Fair (12/15 night)
The team's Economy sheet of 12/15 ("Weirdo_Kitchen_Economy_Commission_Updated (1).xlsx", the user: "加新功能"; 5,152
simulation runs), then its second version the same night ("(2)", "Quick Update – Figurine Collection": Jay's Mystery Shop
became the Temple Fair inside the shrine). The second one is now ../Weirdo_Kitchen_Economy.xlsx (the 12/14 one kept as
Weirdo_Kitchen_Economy_old_2026-12-14_commission.xlsx). Its Economy tab changed one key (TASTING_MARKET_UNITS ->
TASTING_LUCKY_BAGS_PER_COMPLETION = 1); its four numbered tabs are new.
- tools/build_data.py reads the numbered tabs too, by the words in their rows (they are not Key / Value tables), into
  data/economy.js: SHRINE_<TOOL>_COST / _USES / _FEE / _UNITS / _ORDER, LUCKY_BAG_<REWARD>_WEIGHT / _QUANTITY, STEW_*,
  FAIR_*, FIGURINE_*, HIDDEN_*, COUNTER_FIGURINES and the settings rows (80 values). A row the sheet loses is reported and
  the game uses its own default.
- 食神神龛 (the top bar's 食神 button, beside the coins; the picture alone on a phone): five pages.
  - 供奉: coins offered 1, 5 or "补足" (what is missing to the next tool) at a time; Total Sales Earned untouched; at 12 / 35
    / 75 / 125 / 185 the five magic tools unlock in order, for the rest of the game, each with a card. Once all five are
    unlocked the shrine takes no more coins (my call: there is nothing left to give).
  - 魔法厨具: Flavor Infuser (风味注入器: "加风味" under the picked dish's tastes on the tray; one more unlocked taste, 3
    coins, once a day; only that dish: foods, stars and price stay, a liked food must really be in it; orders, refusals and
    the payment read the added taste; a dish can take more than one over days or with a recharge; a merged dish keeps
    them, my call). Magic Tasting Spoon (魔法试味勺: the day's first failed pair never tried before gives both foods back,
    stars kept, the failure still recorded; a pair ruled out by a juice counts as known). Lucky Seasoning Jar (幸运调味罐:
    a failed seasoning roll waits on the tray, greyed, with a card: pay 3, then 6, 9, 12... to roll again with no attempt
    used, or let it go; too few coins and only letting go is left; a game closed meanwhile asks again when continued).
    Ingredient Converter (食材转换器: two identical 1★ foods for one 1★ unlocked food of your choice, once a day). Inspiration
    Juicer (灵感榨汁机: pick a food with recipes still to find and put in two 1★ foods; up to 3 wrong pairs never tried are
    ruled out, partners of the final clue's tastes first; nothing is used when none qualifies). Daily uses come back each
    morning.
  - 福袋道具: each completed tasting request gives a lucky bag (instead of the 12/14 sheet's food for tomorrow's market,
    which is gone, with its picker, the market's 指定进货 tag and the top bar's 明日指定进货): a card right after the serve,
    three different rewards drawn by weight (drawn the first time the bag is shown and saved, so a reload never draws them
    again), keep one; 稍后再开 lets it wait (the top bar says 福袋待开 ×N; the day no longer waits for it). The rewards stack
    here: Inspiration Juice (the juicer's ruling-out, free), Recipe Lens (the picture of a dish still to find with a food
    you pick, never its name, price or other food; kept under that food in the recipe book's 待探索), Tool Recharge Ticket
    (one more use today for a tool used up today; not the jar), Temple Fair Summon Ticket, Mystery Stew Ticket (three
    different 1★ foods test their up to 3 pairs not found, failed or ruled out; found recipes count at once, as if cooked,
    with no dish and the first-sale reward kept for a real sale; the failed ones are recorded; nothing used when no pair is
    new; the last recipe wins there and then) and Lucky Seasoning Ticket (a button in the seasoning popup: that attempt
    succeeds for sure, still one of the two). A reward that can never be used again (the summon ticket once the collection
    is complete) is left out of new bags.
  - 庙会: from day 5 a roll each morning, 20% (50% when every food is unlocked that morning); after 3 misses in a row the
    4th morning opens one for sure; a summoned fair changes neither the odds nor the count. A fair lasts until the next
    morning: up to 2 classmate figurines face up (never-seen first, 20 coins), and with 3 or more classmates still missing a
    mystery box (16) with another one inside (drawn with the shelf, never a face-up one, opened on purchase); sold slots are
    marked and never refilled. Once all 10 classmates are owned, every later fair offers only Jay, the hidden figurine (44);
    buying him completes the collection, unlocks the class photo and stops the fairs. The summon ticket opens a fair, or
    gives today's unsold face-up figurines other classmates, or (every classmate owned) calls Jay alone; when it would
    change nothing it is not used. Purchases are no offerings and no sales.
  - 手办收藏: owned figurines in colour, the others as black silhouettes, Jay a "?" until every classmate is owned; the class
    photo (the cover's room and classmates, with Jay's figurine in front) once he is. The three bought last stand on the
    restaurant counter (by the door; at the left end on a phone); a click opens the collection.
- Figurine art: only Jay's exists (art/figure_jay.png). Until a classmate's figurine is drawn, their cover pose stands on a
  wooden base drawn by the game (data/game_data.js `figurines`: add `art: "figure_<name>.png"` to a classmate's entry when
  it exists). The shrine, the bag and the stew pot are the team's pictures (ui_shrine.png, ui_lucky_bag.png,
  ui_mystery_stew.png); the tools' and the other rewards' icons are drawn by the game. The figurine rules are not settled
  (the user: "手办机制待定").
- Kept: a won game keeps its collection (厨房回忆 has a third tab, 手办收藏). The recipe book lists the pairs ruled out
  apart from the failed ones (失败记录's 灵感排除, and 灵感排除了 under a food in 待探索), and the wok marks such a pair 已排除.
  Discoveries made in the stew count in the day's summary and the clear's records.
- Saves: the new fields are saved; an older save turns a reward still to pick, or a food picked for a market not yet
  opened, into a lucky bag, and its first fair check is the next morning.
- Not done: no tutorial tips or 怎么玩 text for the new parts (their copy is the user's); character budgets stay deleted
  (PORTRAIT_BUDGET_ENABLED in the sheet is still not read).
- Checked: a new test page (77 checks: the sheet's numbers, offerings, every tool and reward, the stew, the fair's morning
  rolls, shelves, box, Jay, summons, the photo, saves), the tasting page (63 checks, its reward checks now about the bags)
  and the sheet page (35), in Chinese and English; screenshots of every new card on desktop, in English and on a 390x844
  phone.

## The shrine where the chalkboard was; tasting requests take only recipes found after accepting (12/15 late night)
The user, with two screenshots (the recipe book on a request's food, "不显示没卖过的", and the request card): "这个食神的位置是代替
原来菜板右边的那个小画板噢，还有就是已经做过但是没卖出去的菜 不要算作新菜了 必须是接了委托之后新的菜才行".
- The shrine's picture stands where the kitchen's "today" chalkboard was (right of the tray, 150 x 192), a gold 食神神龛 plaque
  under it, "庙会" / the bags' number on it, a glow while today's fair has something left; a click opens it. The chalkboard
  (the day, coins earned today, customers left) is gone: the day and the customers left are in the top bar, the day's
  takings in its summary (keys chalkDay / chalkCoins / chalkLeft / todayCoins removed). On the computer the top bar's small
  shrine button is hidden; a phone has no chalkboard (it was never shown there), so it keeps the top bar's button.
- Tasting requests: only a recipe found after the request was accepted (cooked, or found in the mystery stew, which then
  needs a real dish) and not sold since completes it (`tastingQualifies` checks `qualifyingRecipeIds` again, the V1 rule of
  12/13; from 12/14 to now any recipe never sold counted, as the team's sheet says). A request's theme now comes from a
  recipe not found yet that can be made now at the customer's stars (owned food and today's market, today's coins); a dish
  already on the tray no longer gives one. The card says 我想吃一道你还没做过的含有…的新菜！ again (EN: a new dish you've
  never made), the top bar 试吃委托：新的〈…〉料理. The rules doc lists this as a difference from the sheet.
- Fonts: the Chinese subsets are fetched in batches of 300 characters (tools/fetch_fonts.py): with about 830 characters in
  one request Google Fonts ignored the text and sent the whole font in some 100 slices, which the old script wrote over
  one file. Now three files per font (zcool-kuaile-game-1..3, noto-sans-sc-game-1..3), each with its own unicode-range;
  the script stops if a batch comes back in slices.
- Checked: the tasting page (64 checks: a recipe found before accepting no longer counts, a dish on the tray gives no theme,
  a second new recipe counts until it sells), the shrine page (77) and the sheet page (35), in Chinese and English;
  screenshots of the kitchen with and without a fair.

## 锅里 on every pile with a food in the wok (12/15 late night)
The user: "其他星级的拿了 也需要留在原地 有这个锅里的标记". A pile whose last food was put in the wok already kept its cell,
faded, with 锅里 (12/13), at any stars; a pile with more left only showed one fewer. Now such a pile says 锅里 too, at the
food's foot (锅里 ×2 if two of it are in the wok), its tooltip "1 份在锅里" (keys `inWokMarkN`, `inWokPart`), at every star
level; every pile keeps its place while the wok is filled, as before. When every food on hand is in the wok, their faded
cells show too (until now the pantry showed "…" alone).

## The team's pictures for the figurines, tools and rewards; locked tools hidden (12/15 late night)
- The user listed the pictures (already in art/ since 12/15 evening; I had only noticed Jay's): figure_<name>.png for all
  eleven figurines (data/game_data.js `figurines`: yuchen_wang -> figure_yuchen.png, fonda -> figure_fonda.png), the tools
  (`ui.toolArt`: tool_flavor_smoker = Flavor Infuser, tool_tasting_spoon, tool_seasoning_jar (a lucky cat with a die),
  tool_converter, tool_juicer) and the rewards (`ui.itemArt`: item_juice, item_lens, item_recharge, item_lucky_die = the
  seasoning ticket, ui_mystery_stew for the stew ticket, and item_blessing, the God of Food's blessing, for the summon
  ticket: the reward the sheet replaced with it). The silhouettes of the figurines not owned are now their own pictures in
  black; the counter, the fair, the box and the collection show the pictures. The game's drawn icons remain only for a
  picture that fails to load and for the fair's mystery box. tools/build_single_html.py sizes them (figurines 400, tools
  and rewards 160).
- The user: "功效不显示，解锁之后再显示，名字也隐藏", then for the offerings page "这里也不要显示名字": a tool not unlocked yet
  shows its grey picture and ？？？ with "供奉够了才揭晓它的本事" on the tools page, as the next tool and in the track on the
  offerings page (keys `toolHiddenName`, `toolHiddenEffect`); the card that comes with it, and the pages afterwards, tell
  its name and what it does.
- The publish copy (scratchpad/weirdo_publish) had lost most of its pictures to the system's clean-up of /tmp; refilled
  with web-sized copies made from art/ (the live artifact never lost any: only changed files are sent).

## A bigger shrine, figurine names hidden until owned, one added taste a dish, rewards' effects once had, tools likewise (12/16)
- The user: "这个食神神龛可以再大一点 这个比例". On the computer the shrine is now as tall as the kitchen row (260, the
  stove's height; the gold plaque's foot level with the stove's), in its own proportions: ui_shrine.png has clear margins
  around the drawing (15.2% above, 14.8% below, 16% at each side), so style.css draws the picture 142.9% of its box's
  height and 21.1% below it (`.shrine-spot-pic`, a new wrapper in index.html), and the drawing itself fills the box. The
  spot keeps its 150px width (186 made the tray narrower, which wrapped a picked dish's name and pushed its facts out of
  the top); the drawing, about 179 wide, reaches some 15px into the empty room on either side, and its margins never take
  a click. Its bounce is 1.1 instead of the small buttons' 1.35. A phone keeps the top bar's small button.
- The user: "手办也不显示名字打问号". A figurine not owned shows ？？？ instead of its name: the black silhouettes in the
  collection (the shrine's 手办收藏 page and 厨房回忆) and Jay until owned. (For an hour the Temple Fair's shelf hid them
  too, my call; the user: "庙会货架上可以显示名字", so the shelf names every figurine it shows again.)
- The user: "风味注入器只能加一个口味" (it was my call that a dish could take several). A dish with an added taste can't be
  infused again (the greyed button says 这道菜已经加过一种风味了, key `infuseOnce`); the tool's rule and its card say 每道菜只能加
  一种口味. Two twins merged keep one added taste: the one of the dish dropped on, else the dragged one's. A dish saved
  with two (the 12/15 night version) keeps them.
- "加风味" now stands under the Season button, on the computer and on a phone (as a third line of facts it pushed a long
  English name, wrapped in two, out of the top of the kitchen; on a phone three taste chips ran under Season). The picked
  dish's tastes go on a line of their own when they don't fit beside the price, and on the computer a long name keeps its
  two foods after its last word.
- The user: "福袋里的道具只在你拥有以后才显示功效". A bag reward shows what it does only once it has been had in this game
  (`state.itemsKnown`, filled by `addItem`; `itemKnown(id)`): until then the bag's three choices and the shrine's 福袋道具
  page give its name and picture and 拥有以后才会显示它的功效 (key `itemHiddenEffect`), and the page has no button or how-to
  for it. Used up, it stays known. A save from before knows the rewards it holds and those its log shows taken from a bag.
  The new 拥 sent tools/fetch_fonts.py again: only fonts.css and the Chinese files 2 and 3 of each font changed (Google's
  Latin files came back with other bytes and the same coverage; the old ones were kept).
- Tests (scratchpad test pages, now parked in test_pages_parked_1216 with pages rebuilt from the new index.html):
  test_shrine 88 checks (11 new: one added taste, the merge, the next morning, the fair's and the collection's names,
  rewards' effects hidden until had, kept when used up, after a reload and from an older save), test_tasting 64,
  test_smooth 35, all passing in both languages.
- The user: "魔法厨具也是拥有以后才显示功效". The tools already did (since 12/15 night: ？？？, a grey picture and
  供奉够了才揭晓它的本事 on the 供奉 and 魔法厨具 pages until the offerings reach a tool). The one place that still told a locked
  tool's name and rule was the Tool Recharge Ticket ("当天有效，调味罐不用充能"): until the jar is owned its effect reads
  only 当天有效 and "nothing to recharge" names no jar (keys `rechargeEffectNoJar` and `rechargeNoneNoJar`, used by
  `itemWords` and `rechargeNoneText`). test_shrine now has 96 checks (8 new: a new game starts with no tool, both pages
  show only ？？？ and the hidden line with no tool's name or effect anywhere, the card and the page once one is owned, and
  the ticket's words before and after the jar).
- Asked whether the locked tools' line should read as the bag rewards', the user: "改成一样". `toolHiddenEffect` is now
  拥有以后才会显示它的功效 (English "Its effect shows once you own it", as the rewards' "...once you have had one"), on the
  魔法厨具 page and under 下一件：？？？ on the 供奉 page; test_shrine 97 checks (one more: the two Chinese lines are the same).

## The steamer blind box, the figurine cards, the counter chosen by the player, the fair's lines, the red dots (12/16)
- The team's brief (pasted 12/16): a figurine bought at the Temple Fair settles everything at once (coins, collection,
  counter, class photo) and saves before anything is shown, so a skip, a click too many or a reload never charges or
  draws again; the economy, the odds, the collection rules and the hidden figurine's conditions are unchanged.
  - A mystery box opens the steamer first, in the same card (js/game.js `figShowPlay`, about 2.4 s; Jay 3.1 s): the
    steamer drops in and bounces, shakes harder and faster on its foot with steam and a growing gold light at its seam,
    then turns into its base and lid (the three new pictures art/ui_blindbox_closed / base / lid.png share one frame, so
    laid on top of each other they make the whole one: checked pixel by pixel, 3% differ, along the seam the light
    covers), the lid flies off up and right, gold light, steam, stars and confetti come out, the figurine rises out of it
    from 55% to 110% and lands at 100% (only what is above the steamer's front rim shows while it is inside: a CSS mask
    of the opening), the base sinks and fades, and the result's words come one after another. 点击跳过 at the bottom
    skips to the result; the button waits 0.35 s after a skip, so the skipping tap's click never closes the card. The
    pictures are loaded and decoded first (`preloadArt`; also when the shelf with a steamer is drawn). With
    prefers-reduced-motion there is no steamer. Everything made for it is removed when it ends or the card closes.
  - The result card (`buildFigCard`, sized in screen pixels like the day's summary, 470 wide, smaller on a phone or a
    short screen: `fitFigCard`): 新手办入手！ between two gold stars, the figurine with slow gold rays, five twinkling
    stars and a 2.5 px float, its name, its line in 「」, 已收藏 n/11 with a bar growing from the old count, 收下！. A
    face-up classmate opens the same card without the steamer. The last classmate adds 同学手办全部集齐！….
  - The eleven lines are the team's final words (strings `figQuotes`, by figurine id, both languages), read by the
    result card, a figurine's page and the counter's bubble.
  - Jay comes alone in a gold steamer once every classmate is owned (44 coins and the conditions as before): the brief
    says his name and picture never show before it opens, so the shelf says 神秘盲盒 · 最后一位，会是谁呢？. His opening
    has one shake more, a 0.4 s pause, a brighter light, more stars and coloured confetti, a gold ring, a bounce on landing
    and its own chimes (`sfx.jackpot`); the card says 居然是隐藏款！, a gold 隐藏款 tag, 太幸运了！. After it, the whole
    set's card (first time only): 全员到齐！ / 怪味餐厅，一个都不能少！, the class photo, stars and a little confetti,
    查看纪念合照 (the photo large; the collection's 查看合照 opens that view again).
  - The collection: cards of one size, 6 then 5, each row centred (on a phone too), bases and names level (Jessie's
    picture moved down 6.4% in data/game_data.js `drop`), the 隐藏款 tag in a corner, the hidden one "?" until owned. A
    click on an owned figurine opens its page (no title or count, 关闭 back to where the page was scrolled).
- The user (12/16): the counter holds up to 3 figurines the player chooses: one bought goes up while there is room, never
  by itself once full; the collection's 柜台展示 row orders them (‹ ›) and takes one off (×), and a figurine's page puts
  it on (with the counter full: which one it replaces). State `fair.display`; an older save shows its newest three. A tap
  on a counter figurine makes it hop and say its line in a bubble for 2.5 s (one at a time, never taking a click).
- The user, "位置不太对": the counter's figurines floated level with the steamers' ledge by the door (counterTopY); they
  stand on the countertop now (`figurineStandY` 97.5% of the scene, the computer and the phone).
- The user, the fair page: one line for each state (their words: before day 5, no fair, two misses, three misses, open),
  the steamer and the count when there is no fair, and the odds and the guarantee behind a "?" in the corner.
- The user, "红点应该直接跳转": the shrine's red dot only shows what is new (lucky bags not seen, a tool unlocked, today's
  fair not looked at, figurines got) and goes once that page is seen, never for bags or rewards still unused; the shrine
  opens on the first of these (that order), else where it was last left. State: `bag.seen`, `shrine.toolsSeen`,
  `fair.figsSeen`, `fair.fairSeen` (a fair's id and its rotations).
- New Chinese text: tools/fetch_fonts.py again (the Chinese files 1-3 of each font and fonts.css; the old Latin files kept).
- Tests (scratchpad test pages): test_figs 65 checks (new), test_shrine 99 (its fair checks follow the new cards and
  counter), test_tasting 64, test_smooth 35, all passing in both languages. The opening was checked frame by frame.
- The user, the same afternoon: 怎么玩 and the first-time tips should cover the new parts, without what is still hidden.
  怎么玩 has a fifth tab, 食神与庙会 (the shrine, offerings for magic tools, tasting requests and lucky bags, the fair and
  figurines: how they work only, never a tool's, item's or figurine's name or effect; its pictures: the shrine, a coin, the
  lucky bag, the steamer). Five new tips, once each: 食神神龛 (the second morning), 庙会来了！ (the first fair's morning),
  试吃委托 (the first request's pill), 福袋道具 (the first lucky bag closed outside the shrine), 柜台上的手办 (the first
  figurine on the counter); the copy of the page and the tips is Claude's draft. Fonts fetched again for 事, 体, 攒.
  test_figs now 73 checks (the page names nothing hidden; each tip comes at its moment).

## 怎么玩 after the user's picture, the counter's tip, five lines and pair talks, a smaller bubble (12/16 afternoon)
- The user: "怎么玩里面食神庙会的部分改成参考图这样的". The fifth tab (食神与庙会) opens with a header like their picture:
  the shrine, 食神神龛 large and 出现**红点**时，记得来看看！ (红点 in red), then three rows: 供奉食神, 试吃委托 and 庙会收藏
  (their day and count come from the game: {day} = the fair's first day, {figs} = the number of figurines). A page of
  `howPages` may have `head: { icon, title, sub }`; `boldParts` reads `**bold**`, `==gold==` and `!!red!!`.
- The user's words for the counter's first-time tip (kept as given): 柜台上的手办 / 柜台最多可以展示 3 个手办。/
  点一点，听听它们的专属台词！/ 在「手办收藏」中可以更换展示的手办。
- The user's five lines for each figurine (strings `figQuotes`, an array of five by id; the first one is the figurine's
  line on the result card and its page) and eight pairs (`figPairs`: Xiaolong×Max, Boke×Junyu, Jessie×Feier,
  Fangda×Sicheng, Ty×Jay, Yuchen×Jessie, Max×Junyu, Feier×Yuchen). A tap on a counter figurine: one of its five,
  never the one it said last (`figLastLine`); with its partner on the counter too, 30% of the time
  (`figurinePairChance` in data/game_data.js) their talk instead, the second bubble 2.4 s after the first, never both at
  once (`figPairTalk`). No rewards. The English lines beyond the team's first one, and the pairs, are Claude's
  translations.
- The user's bubble brief (about half the size, about the tips' text or smaller): 14px body font, weight 600, in the
  stage's pixels so it scales with the game once (18px on a phone, whose tips are 21px), as wide as its words and two
  lines at most (`text-wrap: balance`), cream with a thin warm-brown border and a light shadow, its tail at the
  figurine, right above it, floating up as it comes, gone after 2.5 s; none while a first-time tip is up.

## The Temple Fair as a stall; the shrine's four pages after the user's pictures (12/16 evening)
- The user's brief for the fair (their mock-up picture didn't come; the stall followed the brief, then their fair page
  picture of the four below): one wooden stall (`drawFairPage`): a red and yellow awning drawn by the game
  (`awningSvg`), a red lantern at each side, a warm spotlight over each place, the figurines on wooden stands on one
  shared shelf, under each its name and one red button with a coin, the price and 买下. Not enough coins: the button
  greys and says 还差 N 金币; the figurine keeps its colours.
  - Back from a result card, the place bought is empty: a red 已售 board drops on two strings and swings to a stop, a
    gold ✓ by the name, its spotlight dims (`stallSold`). A mystery box's figurine never goes back on the shelf.
  - All sold: the lights dim, the lanterns sway, 今日售罄！ and 今天生意真好，连最后一个都被带走啦！ come down in the middle,
    once a batch (`today.soldOutShown`).
  - The opening, once a fair (`today.introShown`): the awning unrolls, the lanterns light one after the other, the
    places pop up 0.12 s apart.
  - The foot (`fairFoot`): 关闭 (red when alone, cream beside another); with summon tickets a gold 换一批 ×N (the real
    count; 开庙会 / 召唤隐藏款 when that is what it does); sold out and no ticket: 下次再逛; everything collected:
    查看收藏. 换一批 (`stallRefresh`): the awning's cloth comes down over the shelf, the ticket is used and the new stock
    saved behind it, the cloth rolls up and the new figurines pop up; the buttons wait meanwhile (`stallBusy`), so one
    ticket a time.
  - A summon ticket on a fair sold out brings a new batch (`fairSummonPlan` "restock", the user's brief: 如果仍拥有召唤券，
    则允许玩家使用召唤券换一批); the sheet only had it open a fair or change the unsold face-up figurines.
  - With reduced motion none of these animations play.
- The user, four pictures of the shrine's pages:
  - 魔法厨具 (`drawToolsPage`): a row each: picture, name, one line of what it does (`toolLine_*`), on the right the uses
    left today (green, 1/1) and how it is used (托盘使用 / 自动生效 / 失败时触发) or a 使用 button (the converter and the
    juicer); ▼ opens the whole rule. A locked tool: ？？？ and 拥有以后才会显示它的功效.
  - 福袋道具 (`drawItemsPage`): on the left the lucky bags (×N, 打开福袋, or 完成试吃委托就能得到福袋。) and the six rewards
    in two rows of three (picture, name, ×N; a click picks one, a gold edge); on the right the one picked: a large
    picture, its name, what it does, a small note and its button (使用, or why not: 暂无可充能厨具…; the Lucky Seasoning
    Ticket: 调味时使用). The recharge ticket's words are their picture's: 为今天已用完次数的厨具恢复 1 次使用机会。, and its
    note 调味罐除外 shows only once the jar is owned (`itemNote`).
  - 手办收藏 (`drawFigsPage`): 柜台展示 n/3 and 点手办，摆上柜台 over a wooden shelf with three stands (a gold + on an
    empty one, ‹ × › over a figurine on it), 已收藏 n/11 with a bar and its percent, the cards (one not owned is a soft
    silhouette with no name, the hidden one "?"), 集齐 11 款，解锁全员合照 (then the class photo's button).
  - 庙会: 明早收摊 at the top while the fair is open (the state lines stay for the other days), and the "?" by the coins
    opens a bubble (`fairHelp`): 庙会什么时候开？, three rows (from day 5: 20% each morning; every food unlocked: 50%;
    three mornings without: the fourth for sure) and 手办仅供收藏。这次没买到，以后还有机会遇见。; a tap anywhere else closes it.
- Fonts fetched again for the new Chinese characters: the Chinese text now needs four files of each font
  (noto-sans-sc-game-1..4, zcool-kuaile-game-1..4; the old Latin files kept).
- Tests (scratchpad test pages): test_figs 99 checks, test_shrine 100, test_tasting 64, test_smooth 35, all passing in
  both languages. The phone views were checked as still pictures; the animations were checked frame by frame on the
  computer's layout.

## The Temple Fair stall from the team's six pictures; 供奉 once every tool is owned; the user's words for three tips (12/16 night)
- The team's brief (pasted, 12/16 night) with six pictures in art/: ui_fair_stall.png (the stall and its counter),
  ui_fair_awning.png, ui_fair_lantern.png (both sides), ui_fair_sold.png (the small 已售 board), ui_fair_soldout.png (the
  big board), ui_fair_stand.png (a stand under each place). data/game_data.js `ui.fair` gives each picture's canvas and
  the box its drawing fills (measured inside the transparent margins), so js/game.js places the drawings themselves
  (`stallPic`), whatever size the file is. The stall is laid out in the stall picture's own pixels (`STALL`) and drawn in
  cqw of the stall (a CSS container), so every piece scales with it while the words keep their px sizes. Back to front, as
  the brief lists: the stall, the spotlights, the stands, the figurines and the steamer, the 已售 boards, the names (on
  the counter's front edge, cream with a brown outline) and the buttons (on its red front panel: the red button got a cream
  ring so it shows on the red), the lanterns (in front of the posts), the awning (its rod over the posts' tops), the
  sold-out board. The places stand at 1/6, 1/2 and 5/6 of the cloth (fewer: evenly spread); each figurine's base foot
  (at 99% of its picture; Jessie's `drop`) stands on its stand's top. The words on the boards are the game's, in the
  game's language. Coins short: the button light brown-grey with 还差 X 金币, the figurine in its colours.
  - Size (`fitShrine`, the card's `fit`): the stall 93% of the page's width, the card within 85% of the screen's height
    (a short screen, a phone held sideways: the stall narrower, up to the card's own limit); no scroll bar. The buy
    buttons are 156 x 46, smaller on a narrow stall.
  - The opening (once a fair, natural or summoned; `today.introShown`): it waits for the stall's pictures to decode, then
    0.95 s: the stall rises and fades in, the awning unrolls (a clip, never a stretch), the lanterns light one after the
    other, the stands, figurines and spotlights come 0.12 s apart (90% -> 105% -> 100%), then the words, the stars around
    the steamer and the lanterns' slow sway; the buttons wait for it. A hover lifts a place's figurine about 4px.
  - Buying: the figurine (or steamer) hops on its stand (0.34 s, nothing else bought meanwhile), then its card as before.
    Back on the fair it leaves its stand and the 已售 board drops from under the awning (0.3 s) and swings twice (5° at
    most) to a stop; the stand stays, the spotlight dims to 60%, the name stays, the price and button go.
  - Sold out (once a batch; `today.soldOutShown`): after the last board, the spotlights dim, the lanterns sway, the small
    boards fade, the big board drops in with a little bounce (今日售罄！) and its line under it (about 1 s). Then only
    下次再逛, in the middle, whatever tickets there are.
  - The summon ticket, strictly the sheet's two uses (`fairSummonPlan`): no fair today: open one (召唤庙会; every classmate
    owned: Jay's); a fair open: change only its unsold face-up figurines (换一批 ×N), never the steamer, never what is
    sold; sold out, only the steamer left, or no other classmate to bring: nothing, and the ticket stays. My 12/16 call that
    a sold-out fair could be restocked with a ticket is gone (the brief: 售罄后不允许通过召唤券重新补货). 换一批: a striped
    cloth (drawn by the game, in line with the awning's stripes) comes down from under the awning, the change is saved
    and the new figurines loaded behind it, then it rolls up and only the changed places pop up (about 1 s, one ticket).
  - Every figurine collected: the stall lit with 全员到齐！ and 11 款手办，全部收入囊中！, 关闭 and 查看收藏.
  - The brief's words: 第5天起，庙会就有机会开张啦！ / 今天摊主没来，明天再来看看吧！ / 明天庙会一定开张！ (the brief lists no
    line for two misses in a row: those days show the normal line), 明早收摊 while open, the box is 蒸笼盲盒 (Jay's too; his
    "最后一位，会是谁呢？" on hover), the "?" bubble ends with 召唤券只能更换未售出的明面手办，不能更换盲盒或补充已售商品。
  - With reduced motion none of it plays. The publish copy shrinks the pictures (stall 1536, awning 1600, lantern 480,
    已售 512, sold-out 1200, stand 600 longest side); tools/build_single_html.py has the same in SIZE_UI.
- The user's picture for 供奉 once every tool is owned ("供奉完了之后的界面参考中间是包子食神", `drawOfferDone`): the God
  of Food in the middle, taken from the shrine's picture (`ui.shrineGod`: the bun and its halo; no picture of him alone
  exists) in a gold round frame with rays behind, a gold ring through the five tools (the first one unlocked on top, then
  clockwise), each with its name and how many times it was used this game (`toolUseCounts`, from the game's log: an
  infusion, a failure the spoon gave back, a paid retry of the jar, a conversion, a juicer's rule-out), 五件厨具已集齐 and
  累计供奉 N 金币, 关闭. The shrine's picture is now 1200 tall in the publish copy and 1000 in the one-file build (the
  bun is shown enlarged).
- The user's words for three first-time tips, kept as given: 试吃委托 (用客人指定的食材，做一道新菜！/ 端给这位客人，就能获得一个
  福袋。), 福袋道具 (暂时用不上？先存起来吧！/ 随时可以在「食神神龛」中查看和使用。// 至于道具有什么妙用，拿到就知道啦！), 食神神龛
  (食神喜欢金币，也喜欢送礼！/ 累计供奉金币，就能获得神秘魔法厨具。// 福袋、庙会和手办收藏都在这里噢！); the English is Claude's.
- New Chinese text: fonts fetched again for 囊 (the Chinese files 1, 3 and 4 of each font and fonts.css; the old Latin
  files kept).
- Tests (scratchpad test pages): test_figs 115 checks (the stall's pictures and places, the hop, the board, sold out with
  only 下次再逛, a ticket kept when sold out, 换一批 changing only the unsold face-up one, 召唤庙会, 全员到齐！, the 供奉
  page's ring and counts, the three tips' words), test_shrine 101, test_tasting 64, test_smooth 35, all passing in both
  languages, and test_figs and test_shrine on the one-file build too. The animations were checked frame by frame on the
  computer's layout; the phone (upright and sideways) as still pictures.
- The user, the same night: "已售牌子不要放在顶上". The 已售 board now hangs just over the empty stand (its foot 40px of the
  stall's picture above the stand), on a cord from under the awning (drawn by the game, into the board's knot); it drops
  from behind the awning and swings from the cord's top, inside a box that hides what is above it (`.stall-board-wrap`).
  test_figs 116 checks (one more: the board's place).

## The God of Food alone; requests only with dishes to find, 放弃委托; the converter's 没有; a bolder 加风味; Jay on the shelf; art in folders; 手办互动 V1.1 (12/16 night - 12/17)
- The user: "中间就放一个包子立绘不要底下的红色背景". The 供奉 page's middle shows the God of Food alone: art/shrine/ui_shrine_god.png, cut out of
  the team's ui_shrine.png (nothing drawn: the bun's light body with all it encloses, grown by its outline's width; the halo the same), on a
  cloud drawn by the game (`OFFER_CLOUD_SVG`), rays behind. A picture of him from the team can replace the file.
- The user: "如果是没有待探索的菜是不可以上委托的". A request lives only while its food has a dish still to find (or, accepted, a dish found
  since that was never sold): `themeLeft`, `tastingPossible`; `dropDeadTastings` ends one that can no longer be completed (after a recipe is
  found, a dish sold, a game loaded) with a toast, the usual order kept. "还得有一个放弃委托的按钮": an accepted request's card has 放弃委托 under
  its buttons, a second tap confirms (`giveUpTasting`: no bag). test_tasting 73 checks.
- The user: "食材转换器里要标记出来 哪些食材是你没有的". The converter's 换成 list marks a food with none in the pantry or the wok 没有.
- The user: "加风味不够明显". 加风味 is a real button in the infuser's purple with today's uses (加风味（0/1）), greyed but readable when it can't.
- The user: "Jay手办一直没显示出来 应该是44金币". Found: the stall's place for Jay had the class "jay", which took the delivery scooter's `.jay`
  rule and moved the place out of sight below the stall (the steamer before, the figure now). The place's kind is now a "k-…" class; Jay
  stands on the shelf face up (figure_jay.png, a gold glow, 隐藏款, Jay, 44), his card without the steamer.
- The user: "人物模型你全都给我刷新一遍 确保是最新的文件" and "整理art文件夹 食材/菜品/装饰/人物/手办/食神/不同的功能". art/ is sorted into
  ingredients, dishes, characters, figurines, shrine, fair, kitchen, icons, backgrounds (tools/organize_art.py; art/README.md says what is
  where). The data keep naming pictures by file name: data/art_index.js (written by the tool) gives each one's folder, `artPath` looks it up;
  tools/build_single_html.py and tools/build_data.py find pictures in any folder. New pictures can go straight into art/ and the tool run
  again. The publish copy keeps its pictures flat (an empty index). All its pictures were made again from the latest originals at their
  sizes: Junyu's four (customer and faces, changed 12/16) and ui_cardback, ui_wok were older there and in the GitHub copy.
- The user's table "手办互动与隐藏 Combo" V1.1 (Chinese lines kept as given, English Claude's): data/game_data.js `figTalks` (A01-A38 pairs
  and B01-B18 trios on a click, C01-C18 and D01-D18 on events, the event lines, the table's odds and limits), the strings' `figTalkLines`
  and `figEventLines`; four single lines changed (Boke, Fangda, Max, Xiaolong). A click (`figSay`): a line of its five, or a pair or trio it
  is in, by what the counter allows (single only 100%; pairs 60/40; both 30/30/40; trios 60/–/40), an unheard trio first; another click cuts
  a talk short. Events (`figEvent`, about 30 hooks: cooking, merging, seasoning, the bell, customers, serving, buying, the shrine, the fair,
  the recipe count, idle 60/90 s, poking, the book, the counter, closing time): the best kind judged once (70/40/20%, a first milestone
  100%), 2 a game day, 45 s apart, once a day each, paused while dragging, seasoning, a popup, a tip or a talk, played 0.5 s after, dropped
  after 15 s; cleared on a new game or a load. Speakers hop 5px. 柜台趣事 on the collection page lists the talks of two or three heard and
  plays them again (no count, nothing hidden shown). test_figs 130 checks; all four suites pass in both languages and on the one-file build.
- 12/17, the user: "柜台趣事这个回放 怎么点开之后啥也没有". A replayed talk's lines never showed: `.figtalk-line` had opacity 0 and its fade
  (`fs-fade`, a from frame only) ended at that same 0. The rule's opacity is gone (the fill "both" still hides a line until its turn). The
  screenshot scene had forced the lines visible, so the shots and tests missed it; the scene now seeks the animations instead, and
  test_figs has a check that a line waits hidden, then every line shows (131 checks; it fails on the old style).
- 12/17, the class photo from the team's two pictures (the user: "手办解锁之后的合照有2张 已经在art文件夹里了"): art/backgrounds/
  class_photo_figurines.png (手办合照, the figurines on their stands) and class_photo_live.png (角色合照, the classmates), named in
  data/game_data.js `ui.classPhotos`. `classPhoto` was already switched to them in the code (a 17:07 change found in js/game.js,
  style.css and the strings, kept): the celebration (全员到齐！) shows 手办合照 alone; 查看纪念合照 / 查看合照 and 厨房回忆 show it
  with a 手办合照 / 角色合照 switch under it. Since then: the file names moved into the data file, so the one-file build embeds them
  (as JPEG, 1200 wide: SIZE_PHOTO), and the switch in the figurine card is sized in --u like its other buttons (it was 13px, drawn
  tiny). The cover-room photo with the classmates' poses and Jay's figurine is gone. test_figs 133 checks (the celebration's picture,
  the switch both ways, both pictures load).
- 12/17, the user: "趣事按钮去哪里了". 柜台趣事 waited for the first talk of two or three heard, so in a new game (or before any
  talk) the collection page had no button. It is always there now; with nothing heard its card shows figTalkNone (点点柜台上的手办，
  它们聊过的趣事会记在这里。). test_figs 134 checks.
- 12/17, the cover after the user's reference picture ("参考这个布局做封面 不需要有食材 但是要有锅子 都用现成的素材就行 logo在
  参考图2"): a warm cream wall with a window's soft light, a honey wooden table across the bottom third (both drawn in
  style.css), the logo on top (art/kitchen/ui_title_logo.png, the user's picture 2, `ui.titleLogo`), the kitchen's own wok
  (ui_wok_side.png, `ui.coverWok`) on the table with its shadow, steam (ui_steam.png) and a soft "?" rising and four gold
  sparkles; 继续营业 / 开始营业 as a red pill, the progress under it, 怎么玩 | 通关记录 | 新游戏 in one row (a column before),
  the save note small in the bottom left corner (bottom centre on a phone). Upright phones: the same in a column, the table's
  edge following the buttons, the logo halfway between the top and the steam; sideways: the computer's cover two thirds its
  size. The classmates around the round table, the mystery dish and Jay riding past the window are no longer on the cover
  (coverLayout, coverDish, coverJay removed from the data; ui.cover stays as the counter scene's fallback wall). The cover's
  logo class is "has-logo": the phone layout hides the top bar's `.logo`, which hid the cover's logo too.
- 12/17, the cover again after the user's second reference picture ("参考这个 但是不要人物，锅子出来的可以是包子神 都用现有的素材
  搭建"; before it, "用灶台的那个锅 然后你文字啥的都居中一点" had put the kitchen's stove under the wok for a while): the counter
  scene's own room (`ui.coverBg` = restaurant_counter_plain_wall.png: wooden frames, lanterns, steamers, the counter) instead
  of the drawn wall and table; the logo on top; the kitchen's wok on the counter, the bowl in the middle of the screen, with
  the bun God of Food (ui_shrine_god.png) rising out of it: the wok drawn twice, the bun between, the front copy cut along the
  front half of the rim (an ellipse measured from the picture: centre 32% / 41.9%, 30% / 22.5%), so he sits inside; a golden
  glow, a gently rocking golden swirl, steam, a soft "?" behind his shoulder, gold sparkles. No classmates, no foods. The
  progress and the save note are light on the counter's dark wood, the save note centred under the buttons. Upright phones:
  the room drawn as tall as the stage (its middle), one fair lantern (`ui.coverLantern`) at the top left; sideways: two thirds
  of the computer's size. The stove version and the drawn wall/table/window are gone.
- 12/17, the testers' table "尚未解决的游戏问题" (GDD p.41, 39 edge cases) — fixed, with test_stuck (24 checks; 14 fail on the old code):
  P0 a dish the Flavor Infuser made right seemed refused when merged (readyBestQ lost `extraTastes`: now `readyCandidates`, each
  dish and each merge with either added taste); P0 a ready dish merged up with freshly cooked ones was only tried one star
  short with one dish (now `canMakeDish` adds up the ready dishes below the stars wanted as 2^q units and costs the rest as
  the dishes the missing units' binary digits say, `starsCost` placing owned items tier by tier, merging smaller ones, buying
  the rest); P0 the Ingredient Converter (`converterTrades`) and the infuser (`infuserReady`/`infusedFor`) are tried before a
  loss; P0 at 87/88 (every food unlocked) the game does not end while the last recipes' foods are affordable (`canFinishMenu`;
  cooking it wins); these say so once a day in a toast (`stuckToolHint` / `stuckMenuHint`); P1 buying a figurine checks the day
  at once (the loss waited for a reload); P1 the lucky bag leaves out the Inspiration Juice when no food has a wrong pair left
  to rule out (`juiceTargets`; 252 in 500 draws before) and the Recipe Lens with no recipe left among the unlocked foods.
- 12/17, the user: "取消免费兜底": `D.emergencyRescue = false` in data/game_data.js turns the once-a-day emergency rescue off
  whatever the Economy sheet says (FREE_FALLBACK_ENABLED is still 1 there; test_smooth switches it on to check it still works).
- 12/17, English: 继续营业 is "Keep the kitchen going" (smaller on an upright phone); "dearer" → "more expensive".
- 12/17, the user: "合照上面的northeastern的logo相关的去掉吧": both class photos edited (originals kept outside the project): the
  projector's "Northeastern University" and the red banner's paw on the figurine photo, the podium's sign and the "N" street
  banners on the classmates' photo, painted out with the colours around them (a canvas script; nothing new drawn).
- 12/17: English "rule out" → "cross out" everywhere (the Juicer/Juice lines and buttons, "Crossed out ✗" on the wok, the
  recipe book's list); it fits on the computer and the phone. The 合成升星 tip (the user's copy) came only with the first food
  bought, and a game starts with 3 of each food: now also after a cook and when a customer wants 2★ or more, whichever comes
  first (`mergeTipWhenUseful`), pointing at the pantry or, on a phone showing the market, the Pantry tab; English "Double-click
  (or double-tap)". test_stuck 27 checks.
- 12/17, the user: "Junyu的手办图有更新 你刷新一下" / "记得剪影也同步修改" / "合照里的替换上去吧": the team's new
  art/figurines/figure_junyu.png (Junyu holding two plush dolls; the old one had a puff of air on the left) is in the game. Its
  top and wooden base sit where the other ten's do, so no `drop`. A figurine not owned yet is drawn from its own picture (a CSS
  mask, `.fig-sil`), so the silhouette changed with it. On the figurine class photo the old Junyu was painted out (each row
  filled from the colours on either side, taking only the projector screen's own colour beside its dark frame and its seam,
  the seam carried down to the new head) and the new picture put in its place at the old one's size (0.695 of 400 px, at
  827,142), found by matching the old picture to the photo; the photo before this is kept outside the project.
- 12/17 evening, the user: "免费兜底机制为啥取消了，这几个bug修一下" and "不要取消免费兜底", with the testers' second round:
  - the emergency rescue is on again (`D.emergencyRescue = true`: as the Economy sheet says). In the testers' 384 runs the
    clear rate had fallen from 89.1% to 53.9%, every failure at the spot where the rescue used to come first.
  - P0 the Ingredient Converter more than one step away: the loss check now counts foods in the wok, buying the second 1★ food
    of a pair, a Recharge Ticket for one more use (up to two trades are tried), and an offering still to finish when the coins
    in hand cover it (`toolReach`, `convertedHands`, `canMakeDish(..., convUses)`); the Flavor Infuser likewise, and both tools
    together (the converter's food, then the infuser's taste). New hints: an offering first names no tool (a tool's name shows
    only once owned, `stuckOfferHint`); a Recharge Ticket first names the ticket (`stuckRechargeHint`).
  - P0 the Mystery Stew: with every food unlocked, finding the last recipes counts a stew that finds two or three of them at
    once (86/88: the last two share a food, three 1★ foods are enough; `menuCost`, `stewSets`, `cookAllCost`).
  - P1 柜台趣事: the talks heard, the milestone lines used and the 80/87 recipe marks are kept in the save (`loadGame` rebuilt
    `state.fair` without them).
  - P2 the figurines' noCoins line: a market crate you can't afford is greyed but clickable (`.poor`, `aria-disabled`); a try
    buys nothing, says "金币不够：X 要 N 金币。" and starts the line's draw (20% for a single line, the team's table). The fair's
    还差 N 金币 button likewise.
  - P2 the recipe panel's tooltip said "found since the last unlock" for recipes carried over from the stage before: now
    "本阶段的新菜", and how many were carried over (`carriedRecipes`, from the log's last unlock).
  - test_stuck 50 checks, 16 of them failing on the code before (each with a counter-case that still ends the game);
    test_figs, test_shrine, test_tasting, test_smooth pass.
- 12/17 evening, the testers' third round (the user: "修"):
  - P0 three trades in a row (10 Coffee, 1 Scallop, two Recharge Tickets → a 3★ dish) were missed: `convertedHands` tried at
    most two. Now every use counts (at most 8; 4 when more than 4 kinds are wanted), fewer trades first, at most `CONV_PLANS`
    (3000) ways. A trade takes another food's pair (cheapest first) or one wanted kind into another.
  - P0 84/88: two trades, a stew finding three, the last one cooked: `canFinishMenu` tried only one trade with more than three
    recipes left. Now all of them; for the last recipes trades go only to a kind with fewer on hand than needed, and a wanted
    kind is traded away only beyond its need (else the ways to try ran into the millions). The worst true loss checked takes
    about 0.2 s, once.
  - P0 a swap then a trade (a 3★ Food Critic, three Coffees, a free swap: a student swapped in takes the 1★ dish two of them
    traded for Scallop make): the swap check now counts the converter after the swap's fee.
  - P1 two infused dishes merged seemed to have no added taste, so the infuser seemed able to add the critic's: `readyCandidates`
    now lists what some of a recipe's dishes really merge into (their units add up to one dish), keeping one of their added
    tastes whenever any had one (never none then); the merge-up path of `canMakeDish` likewise. `readyBestQ` is gone.
  - test_stuck 59 checks (the 4 new problems fail on the code before).
- 12/17 night, the testers' fourth round (the user: "这几个问题你给我解释一下 然后还需要修复"): the third round's search still
  missed ways. It listed trades one by one and stopped at 3000 ways (the testers found a way at the 7331st), at 4 trades when
  more than 4 kinds were wanted and at 8 otherwise (they cleared with 5 and with 9), and it kept a food back by its 1★ count
  alone (87/88: two 1★ Avocados traded for Ginger while the 2★ one cooks the last dish). The infuser was not tried on a dish
  before a merge, and the merge-up path counted the added taste of a ready dish left out of the merge. The search is now
  counted, not listed, and nothing cuts it off:
  - `coverUnits`: for one kind of food, the fewest 1★ foods to buy so each use gets one (any stars, exactly a tier, merged up
    from smaller ones); every way is tried. `kindTable` keeps its result for each number of trades into and out of that kind.
  - the converter by how many trades go into and out of each kind, any number (`pairCost` for a dish, `menuCoins` for the last
    recipes: every split of the trades among the kinds; a kind never both gives and takes, which never does better).
  - a dish (`canMakeDish`, `dishWays`): which ready dishes go into a merge (only those count for its taste), the new dishes for
    the rest in every split of tiers, each new dish with one food at exactly its tier (a dish has the lower tier of its two
    foods); with the infuser (`inf`), the customer's taste added to a plain dish of the merge before it. `readyCandidates`
    takes the tray by groups (no 12-dish limit).
  - the last recipes (`menuSearch`): the plans of Mystery Stews (each finding two or more not found before), each one's foods
    counted as above; a lower bound (each kind needs at least max(⌈c/2⌉, c − stews left) foods for its c recipes left) skips a
    plan and all that add stews to it. This is the only part that can grow: after `MENU_STEPS` (200) plans the rest of the
    search goes on in the background, 12 ms at a time (`followUpStuck`), and only its end can end the game (a change in the
    game meanwhile starts the check afresh). A stew rule the search does not model (other than 3 foods and 3 pairs) counts as
    "maybe": no loss.
  - `convertedHands`, `CONV_PLANS`, `starsCost`, `menuCost`, `cookAllCost` and `infusedFor` are gone.
  - test_stuck 70 checks (the 6 new problems fail on the code before); test_exact (test only) compares the check with an
    exhaustive search of every move on random small days: 10,600 days agree; on 12,000 such days the code before was wrong 269
    times (267 early losses, 2 wrong hints to go on), on 2,400 with many trades 10 times. Timed in the browser: a dish check
    about 35 ms at worst, the last recipes about 50 ms at once, the hardest case tried (20 recipes left, 6 stew tickets, 10
    trades) then 0.7 s in the background.
  - then the lucky bags still to open (the user: "算进去"): `bagWayOut` draws a bag's rewards if it was never shown (and keeps
    them, as when it is first shown), and checks the swap, the tools and the last recipes again with each mix of Recharge and
    Mystery Stew Tickets the bags could give (one reward a bag; mixes another one beats are skipped). It comes after the tools
    and the last recipes and before the emergency rescue (`stuckEnd`). Hint: "还有办法：打开福袋，选「厨具充能券」。"
    (`stuckBagHint`; `stuckBagsHint` when both tickets are needed). Taking the last bag's reward checks the day again at once.
    test_stuck 77 checks.
- 12/17 night, the user: "自己玩的时候能导出所有步骤来分析吗 能不能有个开发者模式" — a developer mode, off for players:
  - on and off: five quick taps on the day counter (within 3 s), or `?dev=1` / `?dev=0` in the address (localStorage `wk_dev`).
    While it is on, a DEV button sits first among the top bar's buttons.
  - its card: the game so far (day, coins, recipes, today's customers, steps) and the last 300 steps, one line each (day,
    time, action, coins after it, what happened); 下载 JSON (every step + this game's whole save, its state without the log,
    which is the steps), 下载表格 (the steps as CSV, UTF-8 with a BOM for Excel: #, day, time, time_utc, action, coins,
    details), 复制 JSON (in a page that may not copy, the JSON stays in a box to copy by hand), 导入存档 (paste or pick such a
    JSON, or a plain save: the game is replaced and saved; a lost game goes back to the moment before its end and the loss
    check waits for the next move; a won game is refused), 关闭开发者模式.
  - the steps are the game's own log (`state.log`), which every step now also gives the coins after it (`logAction`), and the
    loss check's hints are steps too (`hint`: swap, a tool, the menu, a lucky bag). `devInit`, `showDev`, `devJson`, `devCsv`,
    `devImport`; `loadGame` skips its loss check while `devHoldCheck` is set.
  - test_dev (test only): 26 checks.
- 12/17 night, the team's note "网页卡顿 … 需要检查新旧版本的实际性能，包括内存占用、动画、界面刷新及后台计算": measured (test
  only, scratchpad probes, real-time headless Chrome on a Mac, the automated player playing 57 days with saving on; also with the
  CPU slowed 4x in a phone-sized window) the morning-of-12/17 version, the testers' third-round version and the live one:
  - animations: 60 fps idle, stir-frying, customers walking in, with the recipe book, shrine or price list open, with or
    without the popups' blurred backdrop, in every version (the slowed CPU too; a real phone's graphics chip was not measured);
  - the loss check: 0.02-0.2 ms a check on average, never the cause;
  - a regression of the fourth round, fixed: `kindTable` made a 61 x 61 table for each kind of food and use at every check,
    garbage enough for the browser's clean-up pauses (long tasks 9 instead of 3, memory peak 36 MB instead of 17-28): it keeps
    only the cells asked for now (long tasks 4, peak 15 MB);
  - a refresh after a move: about 4 ms, 14 ms with the CPU slowed 4x (a move 15-35 ms there); its biggest parts are
    `fitPantry` (about 40%: it measures the pantry and market several times, each forcing the page's layout), `saveGame`
    (about 20%, growing with the game: 240 KB of save at day 57) and `refreshOrders`; memory 3-28 MB of script, 500-1150 page
    elements, no leak; the art is 252 PNGs, 68 MB (268 MB decoded if all shown; the one-file version shrinks them to 5 MB).
- 12/17 night, the user: "三项都做" (the three speed-ups the measuring found), and "庙会和手办收藏这俩页面加载很卡":
  - `fitPantry` measures again only when something it depends on changed (the piles and their labels, the market's shelf,
    the layout, the language, the fonts) or the pantry's own box changed size (a ResizeObserver); tabs and the window force
    it. Checked: after every step of three days' play, in five window sizes, what it set equals a forced measure.
  - a move's save waits until the moves pause for `SAVE_DELAY` (400 ms, `saveSoon`); leaving or hiding the page saves at
    once; `saveGame` itself still saves at once.
  - smaller pictures online: `tools/build_small_art.py` shrinks every picture the game uses the way the one-file version does
    (AVIF; the backgrounds and class photos JPEG) into art/small/ and lists them in data/art_small.js (234 pictures, 68 MB of
    PNG in the artifact -> 5.2 MB). `artPath` takes the copy; a browser that can't show AVIF is found out once (wk_avif) and
    gets the originals (one reload the first time); a copy that fails in an <img> is swapped for its original. The one-file
    build writes an empty list (its pictures are inside it). Run the tool again after a picture changes.
  - the shrine's pictures (the fair's stall, the figurines, the class photos, the tools and rewards) are fetched and decoded
    4 s after the game starts (`prefetchShrineArt`, the small copies only): the fair's page needed 2.4 MB of downloads the
    first time it opened, the figurines' 1.2 MB; now 133 KB and 150 KB, already fetched.
  - measured with the CPU slowed 4x in a phone window: a move's refresh 15.5 -> 12.1 ms (the pantry's fit 6.6 -> 3.1 ms),
    long tasks 116 (8.3 s) -> 43 (3.1 s) over 57 days of play, saves written 1517 -> 154 times; on a Mac the worst refresh
    75 -> 14 ms. test_speed (test only) checks all of it; every other suite passes.
- 12/17 night, the user on what a browser that can't show AVIF sees: "还是要显示原图 不能穿模 或者是显示文字". Testing
  it (Chrome with AVIF switched off; the AVIF files broken; every small copy failing to download) found what they feared: a
  food whose small copy failed was swapped for its original and then, all the same, for `artEl`'s coloured stand-in with its
  name (its own onerror ran after the swap) and stayed so for that food; the panels' frames, the figurines' silhouettes and
  the customers' shadows (pictures used from CSS, no error event) went blank; a failed diner background fell back to the
  drawn wall; and the first visit reloaded once. Now:
  - `artFormat` decides before the game starts (`init` waits for it, a few ms the first time): a 4 x 4 see-through AVIF made
    by the same encoder is drawn and its pixels read back; a browser that can't show it right gets the originals from the
    first picture on, with no reload. Kept as wk_avif = "1|" or "0|" + the browser's name (an updated browser is asked
    again; no answer within 1.5 s = the originals that time, asked again next time).
  - a copy that fails all the same is swapped for its original and not used again (`smallFailed`): the page's listener runs
    before the picture's own onerror (`artRetry`, then `stopImmediatePropagation`), so the stand-in with the name is only for
    a missing original, as before; the <img> stays hidden while its original loads (`data-art-wait`). Pictures used from CSS
    go through `artCss` (tried once on the side; the original if the copy fails). Images not on the page (the diner
    background, the cover wall, the round faces in 厨房回忆) retry the original before their own fallback.
  - until a small copy has loaded once, an <img> given it (`setArt`, used wherever a picture goes into an <img>) is hidden
    (`data-art-wait`, taken off when it loads); it shows nothing while loading anyway, and a copy seen once shows at once
    from then on. Without this a failed copy was drawn broken for a frame or two before its error event. (Tried first: a
    stylesheet listing the copies not seen yet; rewriting it each time a picture loaded meant more long tasks on a slowed
    phone, 41-56 against 31-47 over 57 days.) `artCss` does nothing more for a copy already seen loaded.
  - food pictures carry their name as aria-label instead of alt text: Chrome draws a failed picture's alt text in a box
    shrunk to the text.
  - checked in a real-time headless Chrome, title -> kitchen -> fair -> figurines, every frame watched: in all three failure
    cases (10 runs) no reload, no stand-in with a name, no broken picture in any frame, every picture the original; normally
    every picture still the small copy. Same in a phone window. test_speed (now 12 checks, five window sizes) and the other
    suites pass; test pages set wk_avif so the game starts at once there. No cost in play: with the CPU slowed 4x in a phone
    window, 57 days, three rounds side by side, long tasks 25.3 against 26.0 before, 1.77 s against 1.80 s, a refresh
    10.25 ms against 10.14 ms.
  - the same night, the user: "手机版的logo不见了 首页的logo快加回来", "电脑版的也不见了". The cover's logo is loaded off
    the page and put on it only once loaded (drawCover), so the page's listener never saw it load and its data-art-wait
    stayed: hidden for good. Now `setArt` adds the load listener (`artShown`) and an error listener (`artFailed`: its
    original, before the picture's own onerror) to the picture itself; a failed logo copy had also left the plain text
    "Weirdo Kitchen". cdp_art.py (test only) now also looks for the logo and for any picture loaded but still hidden: none,
    in all four cases on a phone and a desktop.
- 12/17 night, the user: "上一次的通关记录可以导出存档吗" — it could not: a won game's own save is removed (saveGame) and its
  clear record holds the numbers, 厨房回忆, figurines and recipe book only, with no steps. "两项都加":
  - `keepClearSave` (called by `recordClear`) keeps the whole won game, every step in it, apart from the records. At first
    only the last 3; then the user: "不是只留最近三次 一直留着". Now every clear, for good: one key a clear,
    "wk_clear_save:<gameId>", never removed, gzipped where the browser can (CompressionStream; a real 57-day game, 1314
    steps: 256 KB -> 25 KB, 33 KB as stored text), so a site's few MB hold over a hundred. A clear is not kept only if that
    would leave less than `CLEAR_SAVE_ROOM` (1,000,000 characters) for the game being played (a probe written and removed):
    its record then says so (`full: "nospace"`; kept: `full: true`). The hour-old one-key format ("wk_clear_saves") is
    still read. Clears won before this have their record only.
  - 通关记录: 导出 beside 查看总结 opens a card (`showClearExport`, after unpacking the kept game): 下载 JSON
    (`clearExportJson`: kind "clear", the record with its number and date, `steps` and `save` like developer mode's, or null
    for a clear without its whole game), 下载表格 (the steps, developer mode's `devCsv`; only with the whole game), 复制 JSON
    (the box to copy by hand), 返回通关记录. The card says which it has, and why not (won before this, or no room). A won game
    still can't be loaded to play on (developer mode's 导入存档 refuses it).
  - test_export (test only, 21 checks): the win keeps its game packed, the button and card, the JSON / table / copy, all 5
    of 5 clears kept, the old format, no room, no gzip, a clear from before, English. Downloads inside claude.ai not tried
    (copy is the fallback).

## The testers' fifth round; at most 2 jar retries on a 3★ dish (12/18)
The user sent the testers' report (a picture) with "修，然后三星菜品调味罐最多2次":
- Developer mode's log: an offering wrote the amount given as `coins`, over the balance every step carries (8 coins, 3 given,
  5 left: the line said 3). Now `offered: 3`, `coins: 5` (offerCoins).
- The last Tool Recharge Ticket given to a tool that can't save the day left it waiting (no hint, rescue or end) until a
  reload: `doRecharge` now checks the day again, as the converter does.
- One bag's reward taken, the next bag left with 稍后再开: the day was not checked again, so the emergency rescue (or the next
  step) could be missed. The bag card now checks it on 稍后再开 when a reward was taken in it (`run.took`).
- With two or more bags the hint said neither how many nor which bag gives which ("打开福袋，选「厨具充能券」" for two). Now
  `bagPicks` works out each bag's reward in the order they open (a bag offering only one of the two tickets serves that one
  first), and the hint says it: "还有办法：按顺序打开 3 个福袋——第 1 个随便选，第 2 个选「厨具充能券」，第 3 个选「厨具充能券」。"
  (7 s on screen; one bag first in line: the old one-line hint). Each way is now hinted once a day (`waysHinted`), not one
  hint a day, so the next step is told: the tickets taken, which tool the Recharge Ticket is for.
- The user: "三星菜品调味罐最多2次". A 3★ dish gets at most 2 Lucky Seasoning Jar retries in all, over both its seasoning
  attempts (`dish.jarUsed`, `jarCap`, `jarLeft`; `JAR_MAX_RETRIES_3_STAR`, 2 in the code until the team's sheet has it). Then a
  failure ruins it as without the jar ("……这道三星菜的 2 次幸运调味罐已经用完，菜没了。"). Said in the seasoning popup ("三星菜每道最多
  2 次，这道还剩 N 次" / "已经用完：这次失败，菜就没了"), the jar's card ("三星菜每道最多重掷 2 次，这道还剩 N 次。"), the dish's facts
  ("调味罐重掷 1/2", the jar owned) and the jar's rule. 1★ and 2★ dishes as before; a merge makes a new dish (count 0). My call:
  2 for the whole dish, not 2 per attempt.
- The fair's first figurine card stalled (the testers: 119-179 ms the first time, 9-18 ms after; reproduced here once on the
  real GPU, and every time with software drawing: 1.2-1.7 s then 0.4 s; no long task in the page: the browser building the
  GPU programs of the card's effects and decoding its pictures the first time). `figWarmUp`: 1.4 s after the fair is shown
  (its opening over), the card (the steamer open, lid off, the figurine rising, the fair's figurines, steam, confetti, the
  ring) is drawn once, still, at 1% opacity, inert and aria-hidden, for a few frames, then removed; once a page load, not
  with motion off. With software drawing the first card then matches the second (worst frames after the largest ~140 ms
  against ~350 ms); on the real GPU the fair page stays at 60 fps while it runs.
- test_r5 (test only, 34 checks, Chinese and English; 9 of them fail on the code before): the offering line and table, the
  ticket on the wrong / right tool, 稍后再开, the bags' hints and order, one hint per way, the jar on 3★ / 2★ / merged dishes,
  the rehearsal. The other suites pass (stuck 77, dev 26, figs 134, shrine 101, tasting 73, smooth 36, exact 2, speed 12 on
  desktop and phone, export 21).
- The testers' suggestion of a free "再次放入相同食材" button: asked first, then built (next section).

## 再次放入相同食材: one tap puts the last dish's two foods back in the wok (12/18)
The testers (round 5): making a 3★ dish took 12 taps and 3 drags (11.6 s; two in a row 22.85 s); they suggested a free button
that puts the last two foods in again, says what's missing, and keeps cooking, merging and seasoning by hand. The user: "加上".
- `recook` / `drawRecook`: a cream pill like 价目表 on the stove's brick front, under the wok, while the wok is empty and a
  dish has been made: a turning arrow, the two foods' pictures, "再次放入相同食材" ("Same foods again"). One tap puts the two
  foods in their spots; 开炒！ is still pressed by hand. Free, no unlock, logged (`recook`: the foods, their stars, what was
  missing). The tooltip names the foods and the dish.
- What it remembers (`state.lastPair`, saved): the last pair that made a dish. A pair that made nothing is not remembered
  (cooking it again would make nothing again); after one the button still offers the last dish's foods. A new game: none.
- Stars: the same as last time; else the nearest below; else the nearest above, and a toast says so ("「咖啡」没有 2★ 的了，放了
  1★ 的。").
- A food not on hand (Jay's cart counts as not yet): its picture on the button is faded, and a tap puts nothing in and names it
  ("食材柜里没有「扇贝」了，放不进锅里。"; both: "……「咖啡」和「扇贝」……"). Bought again, one more tap does it.
- Hidden while the wok has a food, while the stir-fry runs and when the game is over. A tap on a pile still waiting to go in
  (the 300 ms that tells one tap from two) is dropped: the button's two foods go in.
- On a phone the stove is drawn small: the words at 18 on the stage like the other small labels there, the arrow left out.
- test_recook (test only, 37 checks, Chinese and English); the other suites pass (r5 34 in both languages, stuck 77, dev 26,
  figs 134, shrine 101, tasting 73, smooth 36, exact 2, export 21, speed 12 on desktop and phone).
- My calls: the button on the stove (one place for the desktop, phone and landscape layouts); only a pair that made a dish
  remembered; the star order; nothing put in when a food is missing; the words on the phone without the arrow; no new tip.
