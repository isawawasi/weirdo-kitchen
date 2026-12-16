// =====================================================================
// Weirdo Kitchen - presentation settings that are NOT in the spreadsheets.
//
// Ingredients, tastes and dishes come from Weirdo_Kitchen_Final_Menu.xlsx and every
// balance number (prices, budgets, market, rewards, thresholds, seasoning) comes from
// Weirdo_Kitchen_Economy.xlsx. Both are converted by tools/build_data.py into
// data/menu.js and data/economy.js. Edit the spreadsheets, then run:
//     python3 tools/build_data.py
// (These are .js files instead of .json so the game runs by double-clicking index.html;
//  browsers block loading .json files from disk.)
// =====================================================================
window.GAME_DATA = {
  // Star tiers, lowest first. Two items of the same type and stars merge into the next tier.
  // A dish has the LOWER star tier of its two ingredients.
  qualities: [
    { id: "1", name: "1★" },
    { id: "2", name: "2★" },
    { id: "3", name: "3★" }
  ],

  // Colors of the five taste tags (keys = the Taste names in the menu sheet).
  tasteColors: {
    Sweet:   "#F07AA6",
    Seafood: "#3B8ED8",
    Fresh:   "#43A85A",
    Strong:  "#8A5A3B",
    Spicy:   "#F0701E"
  },

  // Interface art in art/ (copied from the paper-prototype art).
  ui: {
    coin: "ui_coin.png",
    wok: "ui_wok.png",
    awning: "ui_awning.png",
    lock: "ui_lock.png",
    cardBack: "ui_cardback.png",
    // The title screen's background: the round-table room. The classmates and the title are drawn over it
    // (coverLayout below), so the team can move people without redrawing the picture (UI brief 12/10).
    cover: "restaurant_round_table_background_v2.png",
    // A drawn title logo for the cover, e.g. "title_logo.png" in art/. Empty: "Weirdo Kitchen" in the display font.
    titleLogo: "",
    // Jay rides in on his scooter with every order (2026-12-04). Not a customer, so not "customer_".
    delivery: "delivery_jay.png",
    // Order slips (UI brief v5, Feier's chosen style): each order is a slip clipped with a clothespin to one red
    // string over the counter. The art has no text: names and labels are written on it by the game.
    orderSlip: "ui_order_slip.png",
    // Tasting requests (the user's spec "Tasting Request V1", 12/13 evening): the request's icon (the pill under the slip,
    // the top bar, the tray's "Can complete tasting" tag, the serve picker, the reward picker). (ui_tasting_slip.png, the
    // request card's paper in the spec, is no longer used: the request is a card of its own since the user's pictures.)
    tastingIcon: "icon_tasting.png",
    // The team's sheet of 12/15 (js/game.js, the shrine section): the God of Food's shrine (where the kitchen's chalkboard
    // was, and its window), the lucky bag a tasting request gives, and the mystery stew's pot.
    shrine: "ui_shrine.png",
    // the God of Food alone (the bun, his halo and spoon) for the 供奉 page once every tool is owned: cut out of ui_shrine.png,
    // nothing drawn (the user, 12/16 night: "中间就放一个包子立绘不要底下的红色背景"; a picture of him from the team can replace it)
    shrineGod: "ui_shrine_god.png",
    // the class photo once every figurine is collected (the team's two pictures, 12/17): the figurines on their stands, and the
    // classmates themselves; the photo's page switches between them (file, then the name's string key)
    classPhotos: [["class_photo_figurines.png", "figPhotoFigurines"], ["class_photo_live.png", "figPhotoLive"]],
    luckyBag: "ui_lucky_bag.png",
    mysteryStew: "ui_mystery_stew.png",
    // The steamer blind box (the team's pictures, 12/16): whole, its empty base and its lid. The three share one frame
    // (same size, the lid and the base drawn where they sit on the whole one), so laid on top of each other they make it.
    blindBox: { closed: "ui_blindbox_closed.png", base: "ui_blindbox_base.png", lid: "ui_blindbox_lid.png" },
    // the Temple Fair's stall (the team's six pictures and brief, 12/16 evening): each picture's canvas and the box its
    // drawing fills inside its transparent margins (measured), so js/game.js places the drawing itself, whatever size the
    // file is (the publish copy and the one-file build shrink them); the steamer is blindBox.closed's picture
    fair: {
      stall:   { file: "ui_fair_stall.png",   size: [1536, 1024], box: [94, 63, 1440, 961] },
      awning:  { file: "ui_fair_awning.png",  size: [2172, 724],  box: [9, 164, 2163, 540] },
      lantern: { file: "ui_fair_lantern.png", size: [887, 1774],  box: [6, 106, 871, 1674] },
      sold:    { file: "ui_fair_sold.png",    size: [1536, 1024], box: [137, 80, 1398, 939], text: [200, 427, 1336, 877] },
      soldout: { file: "ui_fair_soldout.png", size: [2896, 724],  box: [378, 0, 2517, 663], text: [466, 304, 2429, 575] },
      stand:   { file: "ui_fair_stand.png",   size: [1774, 887],  box: [163, 302, 1610, 654], face: 416 }, // (face: the middle of its top)
      steamer: { file: "ui_blindbox_closed.png", size: [1254, 1254], box: [167, 111, 1076, 1176] }
    },
    // the five magic tools and the bag rewards (the team's pictures, 12/15; a missing one falls back to an icon the game
    // draws). The summon ticket takes the God of Food's blessing (item_blessing.png: the reward the sheet had before it).
    toolArt: { infuser: "tool_flavor_smoker.png", spoon: "tool_tasting_spoon.png", jar: "tool_seasoning_jar.png",
      converter: "tool_converter.png", juicer: "tool_juicer.png" },
    itemArt: { juice: "item_juice.png", lens: "item_lens.png", recharge: "item_recharge.png", summon: "item_blessing.png",
      stew: "ui_mystery_stew.png", seasonTicket: "item_lucky_die.png" },
    // UI brief v7 (14.16): the serve picker's paper and the payment card after serving, a blank menu sheet drawn as a
    // 9-slice (missing: the wooden frame's own board colour instead)
    menuPaper: "ui_menu_paper.png",
    // UI brief v7 (14.17): the customer-type stamp on the slip, darker than the types' own colours so the words read
    // on the cream paper (at least 4.5:1 with the stamp's 12% fill). Regular is a little darker than the brief's
    // #2E7D4F, which gives only 3.7:1 there.
    typeStampColors: { student: "#2F5FA8", regular: "#276A43", critic: "#7A3FA0" },
    clothespin: "ui_clothespin.png",
    orderString: "ui_order_string.png", // only its two knots are used; the string itself is drawn by the game
    stamps: "ui_stamps.png",
    penMarks: "ui_pen_marks.png",
    // Pieces of the sheets above: [x, y, width, height] in pixels of the sheet (sheetSizes = the sheet's size).
    // If a sheet is redrawn with its pieces elsewhere, change these numbers.
    sheetSizes: { stamps: [2172, 724], penMarks: [1774, 887], orderString: [2172, 724], marketShelf: [1774, 887] },
    sprites: {
      stampRound:  { sheet: "stamps", rect: [60, 90, 540, 545] },
      stampRect:   { sheet: "stamps", rect: [712, 160, 726, 420] },
      stampSquare: { sheet: "stamps", rect: [1550, 95, 555, 535] },
      penX:        { sheet: "penMarks", rect: [180, 165, 585, 585] },
      penStar:     { sheet: "penMarks", rect: [980, 150, 610, 580] },
      knotLeft:    { sheet: "orderString", rect: [62, 196, 215, 360] },
      knotRight:   { sheet: "orderString", rect: [1895, 196, 215, 360] },
      shelfPost:   { sheet: "marketShelf", rect: [138, 122, 126, 656] },
      shelfBoard:  { sheet: "marketShelf", rect: [190, 205, 1395, 162] }
    },
    // UI brief v6: every panel is a physical object in the restaurant: a wooden frame (9-slice), the market's
    // shelf, a cubby per food in the pantry, the brick stove under the wok, the serving tray, the chalkboard.
    panelFrame: "panel_wood_frame.png",
    marketShelf: "ui_market_shelf.png",
    // (UI brief v6 14.9: the pantry no longer draws a cubby frame per food, so ui_pantry_cubby is not used)
    stove: "ui_stove.png",
    dishTray: "ui_dish_tray.png",
    chalkboard: "ui_chalkboard.png",
    // UI brief v7 (15.2): each classmate's three faces, the same size and crop as their customer picture, so they
    // swap without jumping: {name}_wait while waiting, {name}_happy after a dish that meets every demand,
    // {name}_disgust after one that doesn't (or when a dish is ruined in front of them). {name} = the classmate's
    // short name (classmateArtNames below). A missing face falls back to art/customer_<name>.png.
    faceArt: "{name}_{mood}.png",
    // (15.1) the cover's reaction poses, one per classmate; a missing one falls back to the customer picture
    coverArt: "cover_{name}.png",
    // UI brief v6 (14.4): the paper price tag that hangs from the market shelf under each food (its string and
    // hole at the top; drawn as a 9-slice, so the tag can grow taller for a two-line name)
    priceTag: "ui_price_tag.png",
    // The stir-fry wok (UI brief v5): the side view replaces the top-down wok; flames, steam and smoke for Cook.
    wokSide: "ui_wok_side.png",
    flame: "ui_flame.png",
    steam: "ui_steam.png",
    smoke: "ui_smoke.png",
    // The counter scene: the diner background without characters (lanterns, windows,
    // steamers, counter, floor). sceneBgSize = how big it is drawn (CSS background-size: "cover", or
    // "118% auto" = 118% of the scene's width); sceneBgY = which part shows vertically (0% top .. 100% bottom).
    // UI brief v6: Feier's plain-wall counter (no glowing "?" plate or sign behind the customers), drawn the
    // width of the scene from its top, so the counter is the bottom quarter.
    // UI brief v7 (14.15) and the user's bigger slip writing (12/11 night): drawn 13% bigger than the scene's width
    // ("113% auto", from its top), so the counter line is 62px lower than with "cover" (counterTopY 74.7 -> 84.4) and
    // the order slips still end above the tallest classmate's head. Change counterTopY with it: the counter line is at
    // 63.58% of the picture's height; counterTopY = 63.58 x (scene width x zoom x 941 / 1672) / scene height (640).
    sceneBg: "restaurant_counter_plain_wall.png",
    sceneBgSize: "113% auto",
    sceneBgY: "0%",
    // Customers stand behind the counter (UI brief 12/10): the front of the counter in sceneBg is drawn
    // again over them, so the countertop cuts each one at the waist, and the ready dishes stand on it.
    // counterTopY = the countertop's line, counterLeftX / counterRightX = the counter's two ends, all in %
    // of the scene (0 = top / left). Tune them together with sceneBgSize / sceneBgY.
    // false = everyone stands on the floor, in front of the counter, as before.
    // UI brief v2: the counter takes at most the bottom third of the scene, so the customers and their order cards
    // are the main thing; customerScale = how much bigger the classmates are drawn behind the counter.
    customersBehindCounter: true,
    // (90.9 since 12/12: the kitchen row grew 46px for the bigger stove, the scene is 594 tall instead of 640, and the
    // counter stays on the same line, 540px down, so the customers and their slips stay where they were)
    counterTopY: 90.9,
    // where the counter's figurines stand (12/16, the user: "位置不太对": at counterTopY they floated level with the ledge of
    // the steamers by the door; the countertop itself starts 1.8% of the picture lower), in % of the scene like counterTopY
    figurineStandY: 97.5,
    counterLeftX: 0,
    counterRightX: 100,
    customerScale: 1.2,
    // The day's summary (the user's brief of 12/12): its stat icons; a missing file shows just the words.
    sumIcons: { served: "icon_served.png", perfect: "icon_perfect.png", newDish: "icon_new_dish.png",
      halfPaid: "icon_half_paid.png", seasonOk: "icon_season_success.png", seasonBad: "icon_season_fail.png",
      swap: "icon_swap.png", discard: "icon_discard.png", restock: "icon_restock.png", unlock: "icon_unlock.png" },
    // The phone layout (portrait, the user 12/12): the scene there is narrow and short, so the picture is drawn by its
    // height (138.5% of the scene's, from its top: the counter line, 63.58% down the picture, lands 88% down the scene),
    // the classmates smaller so their order slips still end above their heads, and no door on the left.
    // On a tall phone the counter is up to 140px taller (js/game.js fitStage, "roomy": 12/13 playtest) and the
    // classmates a little bigger there (roomyCustomerScale), still below their bigger slips.
    // A phone held sideways (12/13) has the counter on the left, as tall as the stage under the top bar: the classmates
    // are drawn bigger there (landCustomerScale).
    // (12/13: the counter line 88% -> 91% down the scene, the picture 138.5% -> 143.1%, and the classmates 0.55 -> 0.52:
    // some 18px more above their heads, for a taller Serve stamp on a short phone, e.g. an iPhone under Safari's bars)
    portrait: { sceneBgSize: "auto 143.1%", sceneBgY: "0%", counterTopY: 91, figurineStandY: 97.5, customerScale: 0.52, roomyCustomerScale: 0.66, landCustomerScale: 0.85, doorArea: 3 },
    // If sceneBg is missing, the back wall is the top part of the cover instead, down to this fraction of
    // its height, with a drawn counter and floor.
    coverWallFraction: 0.45
  },

  // The title screen, in layers (UI brief 12/10): ui.cover, then the ten classmates placed by this table,
  // then the title and the Start button. One line per classmate; change the numbers to move people:
  //   name  = the picture art/customer_<name>.png
  //   x     = the middle of the classmate, in % of the screen's width from the left
  //   y     = where the feet are, in % of the screen's height from the top
  //   scale = 1 for the front row, smaller further back (with the old customer pictures each classmate's own
  //           height, classmateSizes, is applied on top; the cover poses (ui.coverArt) are all drawn alike)
  //   flip  = true to face the other way
  //   z     = depth: 1 back, 2 middle, 3 front (front covers back)
  coverPersonHeight: 46, // % of the screen's height for a front-row classmate (scale 1)
  // UI brief v7 (15.1): the pictures are the reaction poses (ui.coverArt, cover_<short name>.png); everyone looks
  // at the mystery dish, so the left side faces right and the right side faces left (flip). Back row behind the
  // table's ends (~0.7), middle row beside it (~0.85), front row in the bottom corners (1; cut at the bottom only).
  // The top ~20% (the title) and the bottom middle (Start) stay clear of faces.
  // (flip: the poses of Yuchen, Sicheng, Fonda, Xiaolong, Feier face right; Boke, Ty, Max face left; Junyu and
  // Jessie face right, so on the right side they are flipped)
  coverLayout: [
    { name: "yuchen_wang", x: 21,   y: 57, scale: 0.7,  flip: false, z: 1 },
    { name: "sicheng",     x: 29,   y: 55, scale: 0.7,  flip: false, z: 1 },
    { name: "boke",        x: 71,   y: 55, scale: 0.7,  flip: false, z: 1 },
    { name: "ty",          x: 79,   y: 57, scale: 0.7,  flip: false, z: 1 },
    { name: "fonda",       x: 11,   y: 76, scale: 0.85, flip: false, z: 2 },
    { name: "xiaolong",    x: 32,   y: 81, scale: 0.85, flip: false, z: 2 },
    { name: "max",         x: 68,   y: 81, scale: 0.85, flip: false, z: 2 },
    { name: "junyu",       x: 89,   y: 76, scale: 0.85, flip: true,  z: 2 },
    { name: "feier",       x: 8,    y: 104, scale: 1,   flip: false, z: 3 },
    { name: "jessie",      x: 92,   y: 102, scale: 1,   flip: true,  z: 3 }
  ],
  // (15.1) the mystery dish on the cover: steam rises from (x, y) (% of the screen; the plate), and sparkles
  // twinkle at the points in sparkles. null = a still cover.
  coverDish: { x: 50.5, y: 40.5, sparkles: [[45, 16.5], [41.5, 24.5], [58.5, 23.5], [44.5, 33], [56, 34.5], [53.5, 11]] },
  // the short names the newer art files use (yuchen_wang -> yuchen_wait.png, cover_yuchen.png)
  classmateArtNames: { yuchen_wang: "yuchen" },
  // the names the game shows, where they differ from the picture's file name (the user, 12/12 night: "Fonda叫Fangda 然后
  // Yuchen Wang改为Yuchen"); the files, the faces and saved games keep the old file names
  classmateNames: { fonda: "Fangda", yuchen_wang: "Yuchen" },
  // Optional: Jay on his scooter rides past a back window of the cover now and then. window = the part of
  // ui.cover he is seen through [left, top, right, bottom] in % of the screen; every = seconds between rides.
  // null = no Jay on the cover.
  coverJay: { window: [85.2, 33.6, 92.2, 42.6], every: 12 },

  // The Temple Fair's figurines (the team's sheet of 12/15, tab 04_Temple_Fair: the fair is in the God of Food's shrine), in
  // their order on the collection shelf: the classmates (regular designs, FIGURINE_REGULAR_DESIGNS = 10; key = their picture
  // name, customer_<key>.png) and Jay, the hidden one (hidden: true; HIDDEN_DESIGNS = 1), who is never on a regular shelf or
  // in a classmate's mystery box: once every classmate is owned he comes alone, in a steamer of his own (12/16: his name and
  // picture stay hidden until it opens). name = the name shown (else the classmate's name); art = the figurine's picture in
  // art/ (all eleven drawn by the team, 12/15; one without art would show the classmate's cover pose on a wooden base
  // instead); drop = how far the picture is moved down, in % of its box, so its wooden base stands level with the others'
  // (Jessie's picture ends 7% above the others' feet).
  figurines: [
    { key: "boke", art: "figure_boke.png" }, { key: "feier", art: "figure_feier.png" }, { key: "fonda", art: "figure_fonda.png" },
    { key: "jessie", art: "figure_jessie.png", drop: 6.4 }, { key: "junyu", art: "figure_junyu.png" }, { key: "max", art: "figure_max.png" },
    { key: "sicheng", art: "figure_sicheng.png" }, { key: "ty", art: "figure_ty.png" }, { key: "xiaolong", art: "figure_xiaolong.png" },
    { key: "yuchen_wang", art: "figure_yuchen.png" },
    { key: "jay", name: "Jay", art: "figure_jay.png", hidden: true }
  ],

  // two figurines of a pair (the strings' figPairs) on the counter: a tap on either starts their little talk this often (the
  // user, 12/16: 30%); otherwise one of the tapped figurine's five lines
  // 手办互动 (the user's table "手办互动与隐藏 Combo" V1.1, 12/16 night): who speaks, in that order; their words are in the strings
  // files (figTalkLines, figEventLines). Only the figurines on the counter (up to 3) take part. A: two on a click, B: three on a
  // click, C: two on an event, D: three on an event (the event first), eventSingles: who has a line for an event.
  figTalks: {
    pairs: { A01: ["xiaolong", "max"], A02: ["boke", "junyu"], A03: ["jessie", "feier"], A04: ["fonda", "sicheng"], A05: ["ty", "jay"],
      A06: ["yuchen_wang", "jessie"], A07: ["max", "junyu"], A08: ["feier", "yuchen_wang"], A09: ["xiaolong", "junyu"], A10: ["fonda", "max"],
      A11: ["boke", "fonda"], A12: ["jessie", "ty"], A13: ["sicheng", "xiaolong"], A14: ["max", "yuchen_wang"], A15: ["feier", "max"],
      A16: ["boke", "xiaolong"], A17: ["junyu", "sicheng"], A18: ["fonda", "yuchen_wang"], A19: ["xiaolong", "jay"], A20: ["ty", "sicheng"],
      A21: ["boke", "feier"], A22: ["fonda", "ty"], A23: ["junyu", "feier"], A24: ["yuchen_wang", "ty"], A25: ["jessie", "xiaolong"],
      A26: ["boke", "ty"], A27: ["fonda", "feier"], A28: ["jessie", "jay"], A29: ["feier", "jay"], A30: ["boke", "jay"], A31: ["fonda", "jay"],
      A32: ["junyu", "jay"], A33: ["max", "jay"], A34: ["yuchen_wang", "jay"], A35: ["sicheng", "jay"], A36: ["ty", "feier"], A37: ["jessie", "boke"],
      A38: ["xiaolong", "yuchen_wang"] },
    trios: { B01: ["max", "yuchen_wang", "junyu"], B02: ["xiaolong", "max", "jay"], B03: ["ty", "sicheng", "jessie"], B04: ["fonda", "feier", "junyu"],
      B05: ["boke", "junyu", "xiaolong"], B06: ["feier", "jessie", "jay"], B07: ["feier", "ty", "yuchen_wang"], B08: ["max", "boke", "fonda"],
      B09: ["jay", "ty", "sicheng"], B10: ["yuchen_wang", "fonda", "jessie"], B11: ["jay", "ty", "jessie"], B12: ["feier", "max", "junyu"],
      B13: ["boke", "ty", "yuchen_wang"], B14: ["fonda", "xiaolong", "junyu"], B15: ["jay", "boke", "sicheng"], B16: ["max", "jessie", "fonda"],
      B17: ["yuchen_wang", "boke", "jay"], B18: ["jessie", "sicheng", "jay"] },
    eventPairs: { C01: ["cookFail", "ty", "jay"], C02: ["cookFail3", "boke", "jessie"], C03: ["newDish", "feier", "ty"], C04: ["seasonFail", "xiaolong", "max"],
      C05: ["seasonOk2", "junyu", "jay"], C06: ["season3Fail", "boke", "sicheng"], C07: ["halfPrice", "yuchen_wang", "jay"], C08: ["perfect", "max", "feier"],
      C09: ["noCoins", "fonda", "yuchen_wang"], C10: ["swap3", "jessie", "sicheng"], C11: ["lateBuy", "feier", "jay"], C12: ["figBought", "ty", "jay"],
      C13: ["offering", "boke", "max"], C14: ["marketEmpty", "fonda", "jay"], C15: ["tastingDone", "ty", "jessie"], C16: ["idle", "jessie", "jay"],
      C17: ["leftovers", "boke", "jay"], C18: ["recipes87", "feier", "xiaolong"] },
    eventTrios: { D01: ["seasonFail", "junyu", "xiaolong", "jay"], D02: ["figBought", "max", "yuchen_wang", "jay"], D03: ["merge", "boke", "yuchen_wang", "max"],
      D04: ["seasonOneFail", "xiaolong", "ty", "jay"], D05: ["boxOpen", "fonda", "ty", "jay"], D06: ["cookFail3", "ty", "boke", "jessie"],
      D07: ["offering", "junyu", "fonda", "jay"], D08: ["newDish", "feier", "fonda", "ty"], D09: ["recipes87", "feier", "max", "jay"],
      D10: ["lateBuy", "yuchen_wang", "feier", "jay"], D11: ["cookFail", "fonda", "junyu", "max"], D12: ["halfPrice2", "ty", "yuchen_wang", "jay"],
      D13: ["tastingDone", "xiaolong", "max", "ty"], D14: ["idle", "jessie", "sicheng", "jay"], D15: ["juicer", "yuchen_wang", "boke", "ty"],
      D16: ["poke5", "boke", "jessie", "ty"], D17: ["allTools", "fonda", "max", "jay"], D18: ["swap3", "sicheng", "jessie", "feier"] },
    eventSingles: { newDish: ["feier", "ty"], cookFail: ["fonda", "boke"], cookFail3: ["jay"], repeatFail: ["jessie"], merge2: ["max"], merge3: ["xiaolong"],
      dishOnion: ["boke"], dishSeaweed: ["jessie"], dishDurian: ["fonda"], dishSquid: ["ty"], seasonOk: ["junyu", "xiaolong"], seasonFail: ["jay", "boke"],
      seasonOk2: ["ty"], jarRetry: ["yuchen_wang"], seasonTicket: ["feier"], season3Fail: ["jessie"], firstBell: ["jay"], critic: ["sicheng"],
      perfect: ["max"], halfPrice: ["jay"], overBudget: ["yuchen_wang"], swap3: ["jessie"], tastingDone: ["ty"], bagGot: ["feier"], noCoins: ["boke"],
      lateBuy: ["jay"], marketEmpty: ["fonda"], fifthGone: ["jay"], offering: ["max"], toolGot: ["ty"], allTools: ["jay"], converter: ["yuchen_wang"],
      juicer: ["yuchen_wang"], fairOpen: ["xiaolong"], figBought: ["ty"], boxOpen: ["boke"], allFigs: ["max"], recipes80: ["feier"], recipes87: ["jay"],
      idle60: ["jessie"], idle90: ["jay"], poke5: ["boke", "sicheng", "xiaolong", "ty"], book3: ["feier"], display: ["jay"] },
    // the table's play-test numbers: a click (single / pair / trio by what the counter allows), an event (the best kind on the counter
    // judged once), at most 2 events a game day, 45 s apart, each event once a day; an event waits for the player to finish what
    // they are doing (0.5 s after) and is dropped after maxWait seconds; idle after 60 and 90 s; milestones play for sure
    clickOdds: { pairsOnly: [0.6, 0.4, 0], both: [0.3, 0.3, 0.4], triosOnly: [0.6, 0, 0.4] },
    eventChance: { single: 0.2, pair: 0.4, trio: 0.7 }, perDay: 2, gapSec: 45, quietMs: 500, maxWaitSec: 15, idleSec: [60, 90],
    milestones: ["allTools", "allFigs", "recipes80", "recipes87"], pokeTimes: 5, pokeSec: 3, bookTimes: 3, bookSec: 30
  },

  counterSlotsFallback: 3, // only used if COUNTER_CAPACITY is missing from the Economy sheet

  // Customer types. Budgets come from the Economy sheet (<KEY>_BUDGET); "key" is the prefix used
  // there. Each arriving customer looks like a random classmate (art/customer_<name>.png); "art" is
  // used only if there are none.
  // Rules from the 2026-12-04 playtest. Since the 12/10 evening Economy sheet these are only fallbacks:
  // the sheet's <KEY>_..._MIN_STARS_<n>_PROBABILITY and <KEY>_DEMANDS_<n>_PROBABILITY win (js/game.js starOdds):
  //   stars:   chance of each minimum star tier. Students 1★; regulars 1★ 40% / 2★ 60%; critics 3★.
  //   demands: relative odds of ordering 1, 2 or 3 things. 1 = a taste; 2 = a taste + an ingredient
  //            they'd like; 3 = both + an ingredient they won't eat. Students order at most 2.
  customerTypes: {
    student: { key: "STUDENT",     name: "Student",     openAtStart: true,  art: "customer_student.png", color: "#5B8DD6",
               stars: { 1: 1 },          demands: { 1: 1, 2: 1 } },
    regular: { key: "REGULAR",     name: "Regular",     openAtStart: true,  art: "customer_regular.png", color: "#5FA35A",
               stars: { 1: 0.4, 2: 0.6 }, demands: { 1: 1, 2: 1, 3: 1 } },
    critic:  { key: "FOOD_CRITIC", name: "Food Critic", openAtStart: false, art: "customer_critic.png",  color: "#8E5BB5",
               stars: { 3: 1 },          demands: { 1: 1, 2: 1, 3: 1 } }
  },

  // Also from the 2026-12-04 playtest (an Economy sheet key of the same name in capitals wins):
  // each customer's budget is the sheet's budget for the type, up to this much higher or lower (rounded),
  budgetSpread: 0.2,     // CUSTOMER_BUDGET_SPREAD
  // and food bought after the shop opens (the first bell of the day) costs this much more, rounded up.
  daytimeMarkup: 0.5,    // DAYTIME_PURCHASE_MARKUP
  // Dishes don't keep overnight (the user, 2026-12-11 night: "到了第二天没卖出去的菜会在开业前回收，让jay骑车来收走"):
  // the next morning, before the shop opens, Jay rides by and takes away every dish that was not sold; no coins back.
  // false = ready dishes carry over to the next day, as before. (Since 12/14 the sheet's READY_DISH_CARRYOVER decides; this
  // is only used without it.)
  collectLeftoverDishes: true,

  // One six-sided die roll picks the arriving customer. A roll for a type that is not open
  // yet is rolled again (Economy: "Reroll locked customer outcomes").
  customerRollTable: [
    { min: 1, max: 3, type: "student" },
    { min: 4, max: 5, type: "regular" },
    { min: 6, max: 6, type: "critic" }
  ],

  // Which customer type opens once Total Sales reach CUSTOMER_GROWTH_TRANSITION_SALES (53; until the 12/13 sheet: at the
  // FOOD_CRITIC_UNLOCK_STAGE-th new ingredient).
  stageCustomer: "critic",

  // Size of each classmate's picture at the counter (1 = full size). Measured from the cover so
  // their real heights match: Yuchen Wang is the tallest, Jessie the smallest. Ty's and Sicheng's
  // pictures have room above the head (light bulb, empty space), so their numbers are a bit
  // higher than their heights. Ty's new picture (2026-12-04, bulb beside the head) keeps his height:
  // hair to feet is 82% of it, as in the old one. Key = the file name without "customer_" and ".png".
  classmateSizes: {
    yuchen_wang: 1, sicheng: 0.94, boke: 0.84, ty: 0.83, fonda: 0.78,
    xiaolong: 0.77, max: 0.75, junyu: 0.75, feier: 0.71, jessie: 0.52
  },
  classmateSizeDefault: 0.8, // a new classmate picture that is not listed above
  // Behind the counter, where each classmate's figure is in their picture, as parts of its height from the top:
  // top = where the hair starts, waist = where the top (hoodie, jacket, coat) ends. The counter cuts everyone at the
  // waist, so they all stand alike (the user, 12/10: "人物模型有点怪 站的不一致"). Ty's light bulb and Sicheng's speech
  // bubble take room above the head, so their figures start lower. Measured from the pictures; a new classmate
  // gets classmateFigureDefault.
  classmateFigures: {
    yuchen_wang: { top: 0.05, waist: 0.75 }, sicheng: { top: 0.09, waist: 0.75 }, boke: { top: 0.02, waist: 0.77 },
    ty: { top: 0.17, waist: 0.83 }, fonda: { top: 0.04, waist: 0.80 }, xiaolong: { top: 0.01, waist: 0.77 },
    max: { top: 0.01, waist: 0.70 }, junyu: { top: 0.01, waist: 0.77 }, feier: { top: 0.01, waist: 0.77 },
    jessie: { top: 0.02, waist: 0.72 }
  },
  classmateFigureDefault: { top: 0.02, waist: 0.76 },
  // Each classmate's face in their face pictures (wait / happy / disgust share one frame, 1145x1374): x, y = the middle
  // of the face (hair line to chin, ear to ear) as parts of the picture's width and height; d = how wide the round crop
  // around it is, as a part of the picture's width. The round pictures (the tasting request's card, 厨房回忆) show the
  // face alone (the user, 12/14: "只保留人脸": Ty's light bulb showed in the round picture). Measured from the pictures;
  // anyone not listed keeps the usual crop.
  classmateFaces: {
    boke: { x: 0.385, y: 0.33, d: 0.58 }, feier: { x: 0.455, y: 0.36, d: 0.52 }, fonda: { x: 0.40, y: 0.385, d: 0.66 },
    jessie: { x: 0.46, y: 0.335, d: 0.48 }, junyu: { x: 0.45, y: 0.38, d: 0.56 }, max: { x: 0.475, y: 0.32, d: 0.48 },
    sicheng: { x: 0.44, y: 0.40, d: 0.52 }, ty: { x: 0.43, y: 0.44, d: 0.52 }, xiaolong: { x: 0.49, y: 0.40, d: 0.54 },
    yuchen_wang: { x: 0.485, y: 0.31, d: 0.68 }
  },
  classmateFaceAspect: 1374 / 1145 // (the face pictures' height over their width)
};
