// =====================================================================
// Weirdo Kitchen
// Menu (ingredients, tastes, dishes, classmate looks) from data/menu.js, balance numbers from
// data/economy.js (both built from the designer's spreadsheets by tools/build_data.py),
// looks from data/game_data.js and all text from data/strings_en.js / data/strings_zh.js.
// =====================================================================

const D = Object.assign({}, window.GAME_DATA, window.GAME_MENU);
const E = window.GAME_ECONOMY;
// Text in English or Chinese (the "中文 / EN" button); the choice is remembered.
const LANGS = { en: window.STRINGS_EN || window.STRINGS, zh: window.STRINGS_ZH };
let lang = "en";
try { const saved = localStorage.getItem("wk_lang"); if (saved && LANGS[saved]) lang = saved; } catch (e) {}
let S = LANGS[lang];
const QUALITY_COUNT = D.qualities.length;

// Economy value with a fallback for keys the sheet does not have.
function econ(key, fallback) { return E[key] !== undefined ? E[key] : fallback; }

const START = Object.keys(D.ingredients).filter(k => D.ingredients[k].start);
const CUSTOMERS_PER_DAY = econ("CUSTOMERS_SERVED_PER_DAY", 5);
const COUNTER_SLOTS = econ("COUNTER_CAPACITY", D.counterSlotsFallback);
// Customers who may walk in during a day, swaps not counted: exactly CUSTOMERS_SERVED_PER_DAY (the user,
// 12/9 and again 12/10). The sheet agrees since its 12/10 evening version (MAX_NON_REFRESH_ARRIVALS_PER_DAY
// = 5; the version before said 7).
const MAX_ARRIVALS = CUSTOMERS_PER_DAY;
const POOL_SIZE = econ("INGREDIENT_POOL_SIZE", Object.keys(D.ingredients).length);
// Unlock stage k needs Total Sales of UNLOCK_THRESHOLD_k and, since the Economy sheet's unlock candidate of 12/13
// ("解锁方式有修改"), UNLOCK_NEW_RECIPES_k recipes discovered since the last unlock (see stageNeeds).
const THRESHOLDS = [], RECIPE_TARGETS = [];
for (let i = 1; i <= POOL_SIZE - START.length; i++) {
  const nn = String(i).padStart(2, "0");
  THRESHOLDS.push(econ("UNLOCK_THRESHOLD_" + nn, Infinity));
  RECIPE_TARGETS.push(econ("UNLOCK_REQUIRES_BOTH", 0) === 1 ? econ("UNLOCK_NEW_RECIPES_" + nn, 0) : 0);
}
const SEASON_MAX = econ("SEASONING_MAX_ATTEMPTS", 2);
// Success chance as a d6 roll: 2/3 -> 3 or higher.
const SEASON_MIN_ROLL = 7 - Math.round(6 * econ("SEASONING_SUCCESS_PROBABILITY", 2 / 3));
const TEST_DAYS = econ("TEST_DAYS", 0); // 0 = no day limit

// Customers (Economy sheet; its 12/10 evening version added "customer growth" and budgets per star tier).
// - Minimum stars: each type's odds in the current growth phase, by total sales: "EARLY" before
//   CUSTOMER_GROWTH_TRANSITION_SALES (53), "TRANSITION" from it, "LATE" from CUSTOMER_GROWTH_LATE_SALES (120).
//   The sheet's <KEY>_<PHASE>_MIN_STARS_<n>_PROBABILITY first, then <KEY>_MIN_STARS_<n>_PROBABILITY (the late
//   odds), then data/game_data.js "stars", then <KEY>_MIN_STARS.
// - Order size: <KEY>_DEMANDS_<n>_PROBABILITY, else data/game_data.js "demands".
// - Budget: <KEY>_BUDGET_<n>_STAR for an order of n minimum stars when the sheet has one (Regular 2★: 20,
//   Food Critic 2★: 22), else <KEY>_BUDGET (Regular 1★: 14, Food Critic 3★: 48); each customer gets up to
//   BUDGET_SPREAD more or less (<KEY>_BUDGET_USE_SPREAD = 0 turns that off). A type with
//   <KEY>_DYNAMIC_BUDGET_ENABLED = 1 (Students) gets MAX(<KEY>_BUDGET_MINIMUM, M + B + R) instead (Economy sheet of
//   12/12), where M is the cheapest 1★ base price of a dish that fills the whole order with unlocked ingredients
//   (discovered or not, whatever today's market has), B is INGREDIENT_MATCH_MARKUP_<KEY> when the order names a food
//   they'd like (else 0: the markup that food adds to the quote then fits the budget), R is 0 or 1.
// All of it is drawn once when the customer walks in and kept (CUSTOMER_ORDER_FIXED_AT_ARRIVAL).
const BUDGET_SPREAD = econ("CUSTOMER_BUDGET_SPREAD", D.budgetSpread ?? 0);
function typeKey(type) { return D.customerTypes[type].key; }
// a customer who turns down a dish with the food they won't eat (Food Critics); the others pay half for it
function refusesDisliked(c) { return econ(typeKey(c.type) + "_REJECT_DISLIKED_INGREDIENT", 0) === 1; }
function customerPhase() {
  const sales = state.earnedTotal || 0;
  if (sales >= econ("CUSTOMER_GROWTH_LATE_SALES", Infinity)) return "LATE";
  if (sales >= econ("CUSTOMER_GROWTH_TRANSITION_SALES", Infinity)) return "TRANSITION";
  return "EARLY";
}
// { n: weight } from the sheet's <prefix>_<what>_<n>_PROBABILITY keys (zero weights left out), or null.
function sheetOdds(prefix, what, max) {
  const odds = {};
  for (let n = 1; n <= max; n++) { const p = econ(`${prefix}_${what}_${n}_PROBABILITY`, 0); if (p > 0) odds[n] = p; }
  return Object.keys(odds).length ? odds : null;
}
function starOdds(type) {
  const k = typeKey(type), phase = customerPhase();
  return (phase !== "LATE" && sheetOdds(`${k}_${phase}`, "MIN_STARS", QUALITY_COUNT)) || sheetOdds(k, "MIN_STARS", QUALITY_COUNT)
    || D.customerTypes[type].stars || { [econ(k + "_MIN_STARS", 1)]: 1 };
}
function demandOdds(type) { return sheetOdds(typeKey(type), "DEMANDS", 3) || D.customerTypes[type].demands || { 2: 1 }; }
function lowestStarIdx(type) { return Math.min(...Object.keys(starOdds(type)).map(Number)) - 1; } // easiest a type can be now
function budgetOf(type, stars) { return econ(`${typeKey(type)}_BUDGET_${stars}_STAR`, econ(typeKey(type) + "_BUDGET", 10)); }
function dynamicBudget(type) { return econ(typeKey(type) + "_DYNAMIC_BUDGET_ENABLED", 0) === 1; }
function spreadOf(type) { return econ(typeKey(type) + "_BUDGET_USE_SPREAD", 1) === 1 ? BUDGET_SPREAD : 0; }
function unlockedRecipes() {
  return D.recipes.filter(r => state.poolRecipes.includes(r.id) && r.ingredients.every(i => state.unlocked.includes(i)));
}
// `order`: { taste, want, dislike } of the customer walking in (used by a dynamic budget).
function rollBudget(type, stars, order) {
  if (!dynamicBudget(type)) return Math.max(1, Math.round(budgetOf(type, stars) * (1 + (Math.random() * 2 - 1) * spreadOf(type))));
  const k = typeKey(type);
  const fits = unlockedRecipes().filter(r => recipeTastes(r).includes(order.taste) &&
    (!order.want || r.ingredients.includes(order.want)) && !(order.dislike && r.ingredients.includes(order.dislike)));
  const m = fits.length ? Math.min(...fits.map(r => r.basePrice)) : budgetOf(type, stars);
  const b = order.want ? econFor("INGREDIENT_MATCH_MARKUP", { type, minQ: stars - 1 }, 0) : 0;
  const add = Math.random() < econ(k + "_BUDGET_RANDOM_PLUS_ONE_PROBABILITY", 0.5)
    ? econ(k + "_BUDGET_RANDOM_MAX", 1) : econ(k + "_BUDGET_RANDOM_MIN", 0);
  return Math.max(econ(k + "_BUDGET_MINIMUM", 1), m + b + add);
}
// The most a customer of this type who would take a dish of star index q could have now (for the budget
// cap note), or null if none would take it.
function maxBudgetOf(type, q) {
  const tiers = Object.keys(starOdds(type)).map(Number).filter(n => q >= n - 1);
  if (!tiers.length) return null;
  if (!dynamicBudget(type)) return Math.max(...tiers.map(n => Math.round(budgetOf(type, n) * (1 + spreadOf(type)))));
  const k = typeKey(type), b = Math.max(0, ...tiers.map(n => econFor("INGREDIENT_MATCH_MARKUP", { type, minQ: n - 1 }, 0)));
  return Math.max(econ(k + "_BUDGET_MINIMUM", 1), Math.max(0, ...unlockedRecipes().map(r => r.basePrice)) + b + econ(k + "_BUDGET_RANDOM_MAX", 1));
}
// Seasoning (Economy sheet, 12/10 evening): a success multiplies the dish's current price by
// SEASONING_MULTIPLIER_FIRST / _SECOND (1.6) and rounds to SEASONING_ROUND_DIGITS decimals (0: whole coins,
// halves up); this returns the gain. Without multipliers: the fixed SEASONING_BONUS_FIRST / _SECOND (once +3 / +4).
function seasonBonusFor(attempt, price) {
  const mult = econ(attempt === 1 ? "SEASONING_MULTIPLIER_FIRST" : "SEASONING_MULTIPLIER_SECOND", 0);
  if (mult <= 0) return attempt === 1 ? econ("SEASONING_BONUS_FIRST", 3) : econ("SEASONING_BONUS_SECOND", 4);
  const f = 10 ** econ("SEASONING_ROUND_DIGITS", 0);
  return Math.round(price * mult * f + 1e-9) / f - price;
}
// Food bought after the shop opens (the first bell of the day) costs DAYTIME_MARKUP more, rounded up.
const DAYTIME_MARKUP = econ("DAYTIME_PURCHASE_MARKUP", D.daytimeMarkup ?? 0);
const MARKUP_PCT = Math.round(DAYTIME_MARKUP * 100);

// ---------- small helpers ----------

// Fill {placeholders} in a string from the strings file.
function t(key, params = {}) {
  let s = S[key] ?? LANGS.en[key] ?? key;
  for (const k in params) s = s.replaceAll("{" + k + "}", params[k]);
  return s;
}
// One of a few lines (an array in the strings files): the i-th, wrapping round, with its {params} filled in
function tPick(key, i, params = {}) {
  const list = S[key] ?? LANGS.en[key] ?? [key];
  let s = list[((i % list.length) + list.length) % list.length];
  for (const k in params) s = s.replaceAll("{" + k + "}", params[k]);
  return s;
}
// Values from data files are text: escape them before they go into innerHTML.
function esc(v) { return String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }

function qName(i) { return D.qualities[i].name; }
function rollD6() { return 1 + Math.floor(Math.random() * 6); }
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
// A random key of { key: weight }, e.g. { 1: 0.4, 2: 0.6 } -> 1 or 2, as a number.
function pickWeighted(odds) {
  const entries = Object.entries(odds);
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) if ((r -= w) < 0) return +k;
  return +entries[entries.length - 1][0];
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function $(id) { return document.getElementById(id); }
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
// Names in the current language (the menu sheet has an English and a Chinese name for each).
function isZh() { return lang === "zh"; }
function tasteName(id) { const x = D.tastes.find(x => x.id === id); return x ? (isZh() && x.nameZh) || x.name : id; }
function ingName(type) { const i = D.ingredients[type]; return (isZh() && i.nameZh) || i.name; }
function dishName(r) { return (isZh() && r.nameZh) || r.name; }
function typeName(type) { return (S.customerTypes && S.customerTypes[type]) || D.customerTypes[type].name; }
function typeStampName(type) { return (S.typeStamp && S.typeStamp[type]) || typeName(type); }
function listJoin(items) { return items.join(t("listSep")); }
function tasteChip(id) {
  const c = el("span", "taste-chip", tasteName(id));
  c.style.background = (D.tasteColors && D.tasteColors[id]) || "#8A5632";
  return c;
}
function recipeById(id) { return D.recipes.find(r => r.id === id); }
function recipeTastes(r) { return [...new Set(r.ingredients.map(i => D.ingredients[i].taste))]; }
// Pictures come from art/; the single-file version (tools/build_single_html.py) carries them inside
// the page instead, in window.EMBEDDED_ART.
// a picture's address: the one-file build's embedded copy, else art/<its folder>/<file> (data/art_index.js, written by
// tools/organize_art.py: the pictures are sorted into folders since 12/17), else art/<file>
// Smaller copies of the pictures (12/17 night, the team's note on lag: the 252 PNGs are 68 MB): data/art_small.js
// (tools/build_small_art.py) lists for each picture a copy shrunk to the size the game shows it at (AVIF; the backgrounds
// JPEG). They are used only where they show; anywhere else the original shows (the user, 12/17 night: "还是要显示原图
// 不能穿模 或者是显示文字"):
//  - before the game starts (artFormat; init waits for it), a tiny see-through AVIF made the same way is drawn and its
//    pixels read back; a browser that can't show it right gets the originals from the first picture on, with no reload.
//    The answer is kept in localStorage ("wk_avif", with the browser's name, so an updated browser is asked again);
//  - a copy that fails all the same (a lost download, a picture this browser can't decode) is swapped for its original and
//    not used again (smallFailed): an <img> stays hidden meanwhile (data-art-wait, style.css), so there is never a broken
//    picture, its alt text, or artImg's coloured stand-in with the food's name (that one is only for a missing original);
//    a picture used from CSS (no error event there) is tried once on the side (artCss).
const ART_SMALL = window.ART_SMALL && !window.EMBEDDED_ART && Object.keys(window.ART_SMALL).length ? window.ART_SMALL : null;
let artSmallOn = false; // (artFormat decides it before init)
const smallFailed = new Set(); // pictures whose smaller copy didn't load: their originals from then on
function artFormat(start) {
  if (!ART_SMALL) return start();
  const ua = navigator.userAgent;
  let known = null;
  try { known = localStorage.getItem("wk_avif"); } catch (e) { known = null; }
  if (known === "1|" + ua || known === "0|" + ua) { artSmallOn = known[0] === "1"; return start(); }
  let started = false;
  const decide = (ok, keep) => {
    if (keep) { try { localStorage.setItem("wk_avif", (ok ? "1|" : "0|") + ua); } catch (e) { /* (asked again next time) */ } }
    if (started) return;
    started = true;
    artSmallOn = ok;
    start();
  };
  const probe = new Image();
  probe.onload = () => {
    let ok = probe.naturalWidth === 4 && probe.naturalHeight === 4;
    try { // (4 x 4: the left half see-through, the right half red)
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      const g = c.getContext("2d");
      g.drawImage(probe, 0, 0);
      const px = g.getImageData(0, 0, 4, 4).data, at = (x, y) => px.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 4);
      const clear = at(0, 1), red = at(3, 1);
      ok = ok && clear[3] < 64 && red[3] > 192 && red[0] > 160 && red[1] < 96;
    } catch (e) { /* (no canvas to read: the size alone) */ }
    decide(ok, true);
  };
  probe.onerror = () => decide(false, true);
  setTimeout(() => decide(false, false), 1500); // (no answer: the originals this time, asked again next time)
  probe.src = "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAE1pUHJhdmlmbWlhZm1pZjEAAAG3bWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAAOcGl0bQAAAAAAAQAAADhpaW5mAAAAAAACAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAFWluZmUCAAABAAIAAGF2MDEAAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAADaaXBycAAAALFpcGNvAAAAE2NvbHJuY2x4AAIAAgAGgAAAAAxjbGxpAMsAQAAAABRpc3BlAAAAAAAAAAQAAAAEAAAACWlyb3QAAAAAEHBpeGkAAAAAAwgICAAAAA5waXhpAAAAAAEIAAAAN2F1eEMAAAAAdXJuOm1wZWc6aGV2YzoyMDE1OmF1eGlkOjEAAAAADAAAAAhOAaUEAAH+QAAAAAxhdjFDgQAMAAAAAAxhdjFDgQAcAAAAACFpcG1hAAAAAAAAAAIAAQaBAgMFiIQAAgUDBoeJhAAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAHnAAAALgACAAAAAQAAAhUAAAAkAAAAAW1kYXQAAAAAAAAAYhIACgwAAAAAj5//AgQEDQgyHBABogAYYYYoQbJEpm4A9/GS/y1seDacV7AsU9wSAAoJAAAAAI+f/wVAMhUQAY4AIIoKb2tG7DdqNzxjW+9t2lo=";
}
function artPath(file) {
  if (window.EMBEDDED_ART && window.EMBEDDED_ART[file]) return window.EMBEDDED_ART[file];
  if (artSmallOn && ART_SMALL[file] && !smallFailed.has(file)) return smallPath(file);
  return artOriginal(file);
}
function smallPath(file) { return "art/" + ART_SMALL[file].split("/").map(encodeURIComponent).join("/"); }
function artOriginal(file) {
  const dir = window.ART_DIRS && window.ART_DIRS[file];
  return "art/" + (dir ? dir.split("/").map(encodeURIComponent).join("/") + "/" : "") + file.split("/").map(encodeURIComponent).join("/");
}
// the picture whose smaller copy is at `src` (a full address), marked as failed; null if `src` is not a smaller copy
let smallBack = null;
function smallLost(src) {
  if (!artSmallOn || !src || !src.includes("/art/small/")) return null;
  if (!smallBack) smallBack = new Map(Object.keys(ART_SMALL).map(k => [new URL(smallPath(k), location.href).href, k]));
  const name = smallBack.get(src);
  if (name) smallFailed.add(name);
  return name || null;
}
// A picture (an <img> or an Image()) whose smaller copy failed: hidden until its original has loaded. False if it wasn't
// a smaller copy (then the caller's own fallback, as before).
function artRetry(img) {
  const name = smallLost(img.src);
  if (!name) return false;
  img.setAttribute("data-art-wait", "");
  img.addEventListener("load", () => img.removeAttribute("data-art-wait"), { once: true });
  img.src = artOriginal(name);
  return true;
}
// Until a smaller copy has loaded once, an <img> given it (setArt) is hidden (a picture still loading shows nothing anyway),
// so a copy that fails is never drawn broken in the frame before its error event reaches artRetry; a copy seen once shows
// at once from then on. (A mark on the picture itself: a stylesheet listing the copies not seen yet restyled the whole
// page each time one loaded.)
const smallSeenSet = new Set(); // smaller copies' paths (as artPath gives them) seen loaded
function smallSeen(path) { if (path) smallSeenSet.add(path); }
function setArt(img, file) {
  const path = artPath(file);
  if (artSmallOn && path.startsWith("art/small/") && !smallSeenSet.has(path)) {
    img.setAttribute("data-art-wait", "");
    // (on the picture itself, not the page: a picture put on the page only once it has loaded, like the cover's logo,
    // loads off the page, and stayed hidden when the page's listener took the mark off)
    img.addEventListener("load", artShown, { once: true });
  } else if (img.hasAttribute("data-art-wait")) img.removeAttribute("data-art-wait");
  // likewise a copy that fails off the page: its original, before the picture's own onerror (added after this, or with
  // its place kept from an earlier setArt: the same listener is added only once)
  if (artSmallOn && path.startsWith("art/small/")) img.addEventListener("error", artFailed);
  img.src = path;
}
function artShown(e) {
  const img = e.currentTarget;
  smallSeen(img.getAttribute("src"));
  img.removeAttribute("data-art-wait");
}
function artFailed(e) { if (artRetry(e.currentTarget)) e.stopImmediatePropagation(); }
// every <img> on the page: before its own onerror, which is for a missing original (artImg's stand-in, a face's plain picture)
document.addEventListener("error", e => {
  const img = e.target;
  if (img && img.tagName === "IMG" && artRetry(img)) e.stopImmediatePropagation();
}, true);
// A picture used from CSS (`prop` of `style`, e.g. "background-image" or "--pic"): set now; if its smaller copy turns out
// not to load (tried once per picture), its original instead, unless something else was set there since.
const smallChecks = new Map(); // picture -> Promise of whether its smaller copy loads (only while that is not known yet)
const cssArtSet = new WeakMap(); // style -> { prop: the url artCss set there last, while its check is pending }
function artCss(style, prop, file) {
  const path = artPath(file), url = `url("${path}")`;
  style.setProperty(prop, url);
  let m = cssArtSet.get(style);
  if (m) m[prop] = url; // (a newer picture here: an older check still pending must not replace it)
  // (nothing more for an original, or a copy already seen loaded: the usual case, e.g. every sprite after the first)
  if (!artSmallOn || !path.startsWith("art/small/") || smallSeenSet.has(path)) return;
  let check = smallChecks.get(file);
  if (!check) {
    check = new Promise(done => {
      const im = new Image();
      im.onload = () => { if (im.naturalWidth > 0) smallSeen(path); done(im.naturalWidth > 0); };
      im.onerror = () => done(false);
      im.src = path;
    });
    smallChecks.set(file, check);
  }
  if (!m) cssArtSet.set(style, m = {});
  m[prop] = url;
  check.then(ok => {
    smallChecks.delete(file);
    if (ok) return;
    smallFailed.add(file);
    if (m[prop] === url) style.setProperty(prop, `url("${artOriginal(file)}")`);
  });
}

let nextId = 1;
function newId() { return nextId++; }

// ---------- art loading ----------
// Loads art/<file>. If the file is missing, shows a colored placeholder with the item name.
// Missing files are remembered so we only try once. "opaque" art (white background) is
// blended into light surfaces and gets a small plate on dark ones (see style.css).
const missingArt = new Set();
function artEl(file, label, color, qualityIdx = 0, opaque = false) {
  const box = el("div", "art" + (opaque ? " white-bg" : ""));
  const addStars = () => {
    // 2★ and 3★ show that many stars on the same image: the order slips' pen-drawn star (the user, 12/13: "这里的五角星
    // 换成订单上的那种五角星"; they were text ★ in pale gold)
    if (qualityIdx <= 0) return;
    const stars = el("div", "star");
    stars.setAttribute("role", "img");
    stars.setAttribute("aria-label", "★".repeat(qualityIdx + 1));
    for (let i = 0; i <= qualityIdx; i++) stars.appendChild(sprite("penStar", "pen-star"));
    box.appendChild(stars);
  };
  const showPlaceholder = () => {
    box.innerHTML = "";
    const ph = el("div", "ph", label);
    ph.style.background = color;
    box.prepend(ph);
    addStars();
  };
  if (missingArt.has(file)) {
    showPlaceholder();
  } else {
    const img = document.createElement("img");
    setArt(img, file);
    // (the name for screen readers only: a picture that fails draws its alt text instead, in a box shrunk to the text)
    img.alt = "";
    img.setAttribute("aria-label", label);
    img.draggable = false;
    img.onerror = () => { if (artRetry(img)) return; missingArt.add(file); showPlaceholder(); };
    box.appendChild(img);
    addStars();
  }
  return box;
}
function ingredientArt(type, q = 0) {
  const info = D.ingredients[type];
  return artEl(info.art, ingName(type), info.color, q, info.opaque);
}
function dishArt(r, q = 0) { return artEl(r.art, dishName(r), r.color, q, r.opaque); }
// UI brief v6 (14.4): a food picture fitted to its box by what is drawn in it, not by the picture file. The files have
// more or less see-through margin round the food, so the drawn part is made to fill the same square (contain),
// standing on the bottom of the box: cilantro and durian look the same size. The drawn part is measured once per
// picture on a small canvas; a picture the page may not read (the folder version opened from the disk) shows whole.
const artBounds = new Map(); // picture url -> [left, top, right, bottom] of the drawn part (0..1), width / height
function measureArt(img) {
  try {
    const n = 96, c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const a = g.getImageData(0, 0, n, n).data;
    let x0 = n, y0 = n, x1 = -1, y1 = -1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (a[(y * n + x) * 4 + 3] < 48) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : [x0 / n, y0 / n, (x1 + 1) / n, (y1 + 1) / n, img.naturalWidth / img.naturalHeight];
  } catch (e) { return null; }
}
function fitArt(box) {
  const img = box.querySelector("img");
  if (!img) return box;
  box.classList.add("fit");
  const apply = b => {
    if (!b) return;
    const [x0, y0, x1, y1, r] = b, cw = (x1 - x0) * r, ch = y1 - y0, k = Math.min(1 / cw, 1 / ch);
    Object.assign(img.style, { width: k * r * 100 + "%", height: k * 100 + "%",
      left: ((1 - k * cw) / 2 - k * x0 * r) * 100 + "%", top: (1 - k * ch - k * y0) * 100 + "%" });
  };
  const key = img.src;
  const measure = () => { if (!artBounds.has(key)) artBounds.set(key, measureArt(img)); apply(artBounds.get(key)); };
  if (artBounds.has(key)) apply(artBounds.get(key));
  else if (img.complete && img.naturalWidth) measure();
  else img.addEventListener("load", measure, { once: true });
  return box;
}
function uiImg(file, cls = "") {
  const img = document.createElement("img");
  setArt(img, file); img.alt = ""; img.draggable = false;
  if (cls) img.className = cls;
  return img;
}

// ---------- sound: tiny synthesized effects (no audio files needed) ----------
const sfx = (() => {
  let ctx = null, muted = false;
  try { muted = localStorage.getItem("wk_muted") === "1"; } catch (e) {}
  const ac = () => {
    if (window.__noFx) return null;
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const tone = (freq, start, dur, type = "sine", vol = .16, slideTo = 0) => {
    const c = ac(); if (!c || muted) return;
    const t0 = c.currentTime + start, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + .05);
  };
  const noise = (start, dur, vol = .08, freq = 2400) => {
    const c = ac(); if (!c || muted) return;
    const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = .8; g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination); src.start(c.currentTime + start);
  };
  return {
    unlock() { ac(); },
    bell() { tone(1318.5, 0, 1.1, "sine", .14); tone(1046.5, .2, 1.3, "sine", .12); tone(2637, 0, .4, "sine", .03); },
    coin() { tone(1568, 0, .1, "square", .045); tone(2093, .06, .16, "square", .045); },
    merge() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * .055, .28, "triangle", .1)); },
    cook() { noise(0, 1.1, .09, 2600); tone(180, 0, .25, "triangle", .06, 120); },
    miss() { tone(330, 0, .18, "triangle", .1, 220); tone(247, .15, .3, "triangle", .09, 160); },
    success() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .32, "triangle", .12)); },
    fail() { tone(196, 0, .4, "sawtooth", .06, 98); noise(.05, .35, .06, 600); },
    fanfare() { [[523, 0], [659, .1], [784, .2], [1047, .32], [1319, .44]].forEach(([f, s]) => tone(f, s, .45, "triangle", .11)); },
    // the hidden figurine (12/16): the fanfare and a run of bright chimes after it
    jackpot() {
      [[523, 0], [659, .1], [784, .2], [1047, .32], [1319, .44]].forEach(([f, s]) => tone(f, s, .45, "triangle", .11));
      [1568, 1976, 2349, 2637, 3136].forEach((f, i) => tone(f, .6 + i * .07, .5, "sine", .06));
    },
    tick() { tone(600 + Math.random() * 300, 0, .03, "square", .025); },
    pop() { tone(660, 0, .09, "sine", .1, 990); },
    refuse() { tone(260, 0, .14, "square", .05); tone(200, .12, .18, "square", .05); },
    honk() { tone(740, 0, .1, "square", .05); tone(740, .16, .14, "square", .05); },
    toggle() { muted = !muted; try { localStorage.setItem("wk_muted", muted ? "1" : "0"); } catch (e) {} return muted; },
    get muted() { return muted; }
  };
})();

// ---------- visual effects ----------
let stageScale = 1;
// The phone layout (the user, 12/12: "你帮我做一个移动端适配"; asked, she chose a portrait-only layout): a window taller
// than wide gets a stage PORTRAIT_W wide and as tall as the window (at least PORTRAIT_MIN_H), in one column: the top
// bar, the counter scene, the kitchen, then the market or the pantry under two tabs (style.css #stage.portrait).
// Any other window keeps the 1920x1080 stage. sceneUi(): the scene's numbers for this layout (data/game_data.js ui.portrait).
const PORTRAIT_W = 720, PORTRAIT_MIN_H = 1220;
// A tall phone (12/13 playtest at 390x844: the orders were the tightest part, the pantry the loosest): the counter scene
// (404px) takes the height that the market or the pantry below don't need, up to PORTRAIT_SCENE_GROW more. The rows
// other than the scene and the bottom panel take some 508px, and the bottom keeps at least 420px (a full market, 10
// foods in two rows), so the scene can grow on a stage taller than PORTRAIT_SCENE_FROM; it does from 90px more on.
const PORTRAIT_SCENE = 404, PORTRAIT_SCENE_GROW = 140, PORTRAIT_SCENE_FROM = 1334;
// A phone held sideways (12/13): a window lower than LAND_MAX_VH screen px and wider than tall gets a stage LAND_H tall
// (about the phone layout's size on the screen) and as wide as the window's shape, at least LAND_MIN_W (16:9).
const LAND_H = 720, LAND_MIN_W = 1280, LAND_MAX_VH = 560;
let land = false;
let portrait = false, STAGE_W = 1920, STAGE_H = 1080, viewW = 1920; // viewW: the window's width in screen pixels
function sceneUi(key) { const p = portrait && D.ui.portrait; return p && p[key] !== undefined ? p[key] : D.ui[key]; }
// Centre of an element in stage coordinates (the stage is scaled to fit the window).
function stageXY(node) {
  const r = node.getBoundingClientRect(), s = $("stage").getBoundingClientRect();
  return { x: (r.left + r.width / 2 - s.left) / stageScale, y: (r.top + r.height / 2 - s.top) / stageScale };
}
function fxOn() { return !window.__noFx; }
function sparkle(x, y, n = 12, spread = 90) {
  if (!fxOn()) return;
  for (let i = 0; i < n; i++) {
    const p = el("div", "spark", "★");
    p.style.left = x + "px"; p.style.top = y + "px";
    $("fx").appendChild(p);
    const a = (Math.PI * 2 * i) / n + Math.random() * .4, d = spread * (.6 + Math.random() * .6);
    p.animate([{ transform: "translate(0,0) scale(.4)", opacity: 1 },
               { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(1.2) rotate(90deg)`, opacity: 0 }],
              { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => p.remove();
  }
}
function puff(x, y, n = 6) {
  if (!fxOn()) return;
  for (let i = 0; i < n; i++) {
    const p = el("div", "puff");
    p.style.left = x + (Math.random() * 60 - 30) + "px"; p.style.top = y + (Math.random() * 30 - 15) + "px";
    $("fx").appendChild(p);
    p.animate([{ transform: "scale(.4)", opacity: .9 }, { transform: `translateY(-70px) scale(1.8)`, opacity: 0 }],
              { duration: 800 + Math.random() * 300, easing: "ease-out" }).onfinish = () => p.remove();
  }
}
// Coins fly from a point to the coin counter in the top bar.
function flyCoins(from, total) {
  const target = stageXY($("coin-icon"));
  if (!fxOn()) return bumpCoins();
  const n = Math.max(1, Math.min(8, Math.ceil(total / 3)));
  for (let i = 0; i < n; i++) {
    const c = uiImg(D.ui.coin, "fly-coin");
    c.style.left = from.x + "px"; c.style.top = from.y + "px";
    $("fx").appendChild(c);
    const midX = (from.x + target.x) / 2 + (Math.random() * 160 - 80), midY = Math.min(from.y, target.y) - 120 - Math.random() * 80;
    c.animate([{ transform: "translate(0,0) scale(.6)", opacity: 0 },
               { transform: `translate(${midX - from.x}px, ${midY - from.y}px) scale(1.1)`, opacity: 1, offset: .45 },
               { transform: `translate(${target.x - from.x}px, ${target.y - from.y}px) scale(.7)`, opacity: 1 }],
              { duration: 800, delay: i * 70, easing: "cubic-bezier(.5,0,.6,1)", fill: "backwards" }).onfinish = () => {
      c.remove(); sfx.coin(); bumpCoins();
    };
  }
}
function bumpCoins() {
  const s = $("coin-stat");
  s.classList.remove("bump"); void s.offsetWidth; s.classList.add("bump");
}
// After serving (UI brief v6 14.14; the user, 12/11: no boxes of different sizes above the customer's head, "结算界面
// 参考图2"): one paper card on the counter in front of the customer, below their face (which shows how they liked it):
// the title (a first sale: "New dish, first sale!"), the dish, what the customer paid and each system reward on its own
// line (only when there is a reward; the recipe book glows once on a first sale), then the total, which counts up; its
// coins fly to the coin counter, which counts up too, and the card goes. About 2.5 s; a click anywhere skips it. Every
// number is what serve() added; nothing new is paid here.
let coinShown = null; // what the coin counter shows while coins are on their way (null: state.coins)
function sceneXY(node) { // a node's centre in the counter scene
  const r = node.getBoundingClientRect(), s = $("scene").getBoundingClientRect();
  return { x: (r.left + r.width / 2 - s.left) / stageScale, y: (r.top + r.height / 2 - s.top) / stageScale };
}
function countCoins() { // the counter runs up to the coins the player has (stops if the show is skipped)
  const num = $("coin-num"), from = coinShown ?? state.coins, to = state.coins, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 360);
    if (coinShown === null || k >= 1) { coinShown = null; num.textContent = state.coins; return; }
    num.textContent = Math.round(from + (to - from) * k);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function showPayment(at, head, recipe, dish, p, cust, done) {
  const stage = $("stage"), scene = $("scene");
  const sr = scene.getBoundingClientRect(), st = stage.getBoundingClientRect();
  const sx = (sr.left - st.left) / stageScale, sy = (sr.top - st.top) / stageScale;
  const card = el("div", "pay-card" + (p.discovery || p.tasting ? " first" : "") + (p.tasting ? " tasting" : ""));
  const title = el("div", "pay-title", t(p.tasting ? "payTitleTasting" : p.discovery ? "payTitleFirst" : "payTitle"));
  if (p.tasting) title.prepend(uiImg(D.ui.tastingIcon, "pay-tasting-icon")); // (a tasting request done: 12/13 evening)
  card.appendChild(title);
  const pic = el("div", "pay-dish");
  pic.appendChild(dishArt(recipe, dish.q));
  card.append(pic, el("div", "pay-name", dishName(recipe)), el("div", "pay-rule"));
  let delay = 260;
  const later = n => { n.style.animationDelay = delay + "ms"; delay += 170; return n; };
  const row = (cls, label, n) => {
    const r = el("div", "pay-line " + cls), amt = el("span", "pay-amt");
    amt.append(el("b", "", "+" + n), uiImg(D.ui.coin));
    r.append(el("span", "pay-label", label), amt);
    card.appendChild(later(r));
  };
  // Every serve goes through the serve picker, whose 价格明细 lists the bill line by line just before (the user's spec of
  // 12/13), so the card does not list it again (the user, 12/13: "这个新菜首卖的窗口会和价格明细太重复吗"): what the
  // customer paid as one line (the picker's 菜钱小计), the system rewards on their own lines (完美匹配, 首次出售), then
  // the total; with no reward, the total alone (the customer's line would only repeat it).
  if (p.reward || p.discovery || p.tasting) {
    row("p-price", t("payCustomer"), p.pay);
    if (p.reward) row("p-tip", t("payReward"), p.reward);
    if (p.discovery) row("p-first", t("payFirst"), p.discovery);
    if (p.tasting) card.appendChild(later(el("div", "pay-line p-tasting", t("payTastingReward")))); // (no coins: a lucky bag)
    card.appendChild(later(el("div", "pay-rule")));
    delay -= 120;
  }
  if (p.discovery) {
    const book = $("recipe-btn");
    book.classList.remove("glow-once"); void book.offsetWidth; book.classList.add("glow-once");
  }
  const total = el("div", "pay-total"), amt = el("span", "pay-amt"), num = el("b", "", "0"), coin = uiImg(D.ui.coin);
  amt.append(num, coin);
  total.append(el("span", "pay-label", t("payTotal")), amt);
  const countAt = delay + 120;
  card.appendChild(later(total));
  if (p.discovery) card.appendChild(later(el("div", "pay-banner", t("payFirstNote"))));
  stage.appendChild(card);
  // centred on the customer, inside the scene; its top just below the countertop (so even the shortest classmate's
  // face shows above it), and all of it on the stage
  // Over the order just served, from the top of the scene, all of it inside the scene (drawn smaller only if the scene
  // is too short for it). It used to stand on the counter in front of the customer, and the countertop is low in the
  // scene, so the card hung over the stove and the dish tray for two seconds, on a phone and on a computer alike (12/13
  // playtest: "成交卡盖住灶台操作区", "成交反馈缩到刚完成的订单旁"); the customer's happy face shows below it.
  // A new dish's first sale is a moment of its own: its card stands in the middle of the screen instead (the user, 12/13:
  // "挪到屏幕正中间会不会好一点"), like the 发现新菜 window; taps still go through it (pointer-events: none).
  const W = card.offsetWidth, H = card.offsetHeight;
  if (p.discovery || p.tasting) {
    const s = Math.min(1, (stage.clientHeight - 32) / H, (stage.clientWidth - 24) / W);
    if (s < 1) { card.style.transformOrigin = "50% 50%"; card.style.scale = s.toFixed(3); }
    card.style.left = Math.round((stage.clientWidth - W) / 2) + "px";
    card.style.top = Math.round((stage.clientHeight - H) / 2) + "px";
  } else {
    const s = Math.min(1, (scene.clientHeight - 16) / H), w = W * s;
    if (s < 1) { card.style.transformOrigin = "50% 0"; card.style.scale = s.toFixed(3); }
    card.style.left = Math.round(Math.max(sx + 8 - (W - w) / 2, Math.min(sx + scene.clientWidth - 8 - (W + w) / 2, sx + at.x - W / 2))) + "px";
    card.style.top = Math.round(sy + 8) + "px";
  }
  const n = Math.max(1, Math.min(8, Math.ceil(p.total / 3))), fly = countAt + 520;
  const timers = [];
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    timers.forEach(clearTimeout);
    document.removeEventListener("pointerdown", finish, true);
    num.textContent = p.total;
    card.classList.add("out");
    setTimeout(() => card.remove(), 300);
    if (coinShown !== null) { coinShown = null; renderTopBar(); }
    bumpCoins();
    done();
  };
  // the total counts up from 0
  timers.push(setTimeout(() => {
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 380);
      num.textContent = Math.round(p.total * k);
      if (k < 1 && !over) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, countAt));
  // then its coins fly to the counter, which counts up as they land
  timers.push(setTimeout(() => {
    const from = stageXY(coin), target = stageXY($("coin-icon"));
    for (let i = 0; i < n; i++) {
      const c = uiImg(D.ui.coin, "fly-coin");
      c.style.left = from.x + "px"; c.style.top = from.y + "px";
      $("fx").appendChild(c);
      c.animate([{ transform: "translate(0,0) scale(.9)", opacity: 1 },
                 { transform: `translate(${target.x - from.x}px, ${target.y - from.y}px) scale(.6)`, opacity: 1 }],
                { duration: 420, delay: i * 30, easing: "cubic-bezier(.5,0,.6,1)", fill: "backwards" }).onfinish = () => {
        c.remove(); sfx.coin();
        if (i === n - 1 && !over) { bumpCoins(); countCoins(); }
      };
    }
  }, fly));
  timers.push(setTimeout(finish, fly + 420 + 30 * (n - 1) + 650));
  setTimeout(() => { if (!over) document.addEventListener("pointerdown", finish, true); }, 0);
}

// ---------- game state ----------
let state;

function newGame() {
  figPending.length = 0; // (手办互动: no event of another game waits)
  // This game's ingredient pool: the starting ingredients + a random draw from the rest.
  const extra = shuffle(Object.keys(D.ingredients).filter(k => !D.ingredients[k].start))
    .slice(0, Math.max(0, POOL_SIZE - START.length));
  const pool = [...START, ...extra];
  resetTable();
  state = freshState(pool);
  upcomingUnlocks();
  for (const type of START) {
    for (let i = 0; i < econ("INITIAL_INGREDIENT_UNITS", 2); i++) addIngredient(type, 0);
  }
  makeMarket();
  logAction("game_start", { pool: pool.join("|"), poolRecipes: state.poolRecipes.length });
  setBottomTab("market");
  render();
}

// A new game's state for an ingredient pool (also the defaults under a loaded save).
function freshState(pool) {
  return {
    gameId: newGameId(),        // tells this game from another one (one clear record per game)
    day: 1,
    coins: econ("STARTING_COINS", 4),
    earnedTotal: 0,             // Total Sales Earned: drives unlocks, never reduced by purchases
    inventory: [],              // { id, type, q }
    pot: [null, null],          // ingredient objects
    dishes: [],                 // { id, recipeId, q, cost, qualityBonus, price, seasonUsed, seasonBonus }
    counter: new Array(COUNTER_SLOTS).fill(null), // see makeCustomer
    shopOpen: false,            // false = morning market (regular prices) until the first bell of the day
    dayEnded: false,            // true once the day is closed up (its summary); before that, after the last customer,
                                // it is closing time: shopping for tomorrow (the user, 12/12)
    spawnedToday: 0,
    servedToday: 0,
    coinsToday: 0,
    pool,
    poolRecipes: D.recipes.filter(r => r.ingredients.every(i => pool.includes(i))).map(r => r.id),
    unlocked: [...START],
    unlockOrder: [],            // new ingredients in the order they unlocked
    // recipes known at the last unlock (at first: the ones known at the start); the next unlock counts new ones from it
    unlockBaseline: D.recipes.filter(r => r.knownAtStart && r.ingredients.every(i => pool.includes(i))).length,
    nextUnlock: null,           // drawn ahead of time so the road can show it (= upcoming[0])
    upcoming: [],               // the next few unlocks in order, drawn ahead for the road's silhouettes
    market: [],                 // today's offer: { type, stock, anchor, fresh }
    marketAnchor: null,         // the known recipe whose two ingredients today's market guarantees
    everOffered: [],            // ingredients that have been in the market at least once
    refreshesToday: 0,          // customers swapped today (each swap costs more)
    stuckHinted: false,         // the "swap a customer" hint was shown today
    rescuesToday: 0,            // emergency rescues given today (FREE_FALLBACK_*, see emergencyRescue)
    openCustomers: Object.keys(D.customerTypes).filter(k => D.customerTypes[k].openAtStart),
    knownRecipes: D.recipes.filter(r => r.knownAtStart).map(r => r.id),
    soldRecipes: [],            // recipes sold at least once (their first-sale reward paid)
    failedPairs: [],            // pairs already cooked with no recipe, e.g. "coffee+garlic"
    // tasting requests (the user's spec "Tasting Request V1", 12/13 evening; the 12/14 sheet; see the tasting section):
    // the day the last food unlocked and the requests offered today ({ day, n }: TASTING_DAILY_OFFER_LIMIT)
    allUnlockedDay: null,
    tastingOffers: { day: 0, n: 0 },
    // the God of Food's shrine (the team's sheet of 12/15; see the shrine section): the coins offered, today's uses of the
    // tools ({ day, <tool>: n }), the lucky bags not opened yet ({ id, options }: the rewards drawn when first shown),
    // the rewards kept, the pairs ruled out by the juice / the juicer, the dishes seen through the recipe lens
    // ({ dish, food }), and the Temple Fair (the morning check, the misses in a row, today's shelf, the figurines seen and
    // owned, in the order bought, and the class photo)
    shrine: { given: 0, toolsSeen: 0 }, // (toolsSeen: the tools the 魔法厨具 page last showed, for its red dot: 12/16)
    toolUses: { day: 1 },
    bags: [],
    items: freshItems(),
    itemsKnown: [],             // the rewards ever had: only theirs show what they do (the user, 12/16)
    excludedPairs: [],
    lensSeen: [],
    fair: freshFair(),
    over: false,
    log: []                     // playtest log
  };
}

// Clear the table for a new or loaded game: popups, customers, Jay's trips, dice.
function resetTable() {
  modalQueue.length = 0;
  hideFigBubble();
  pantryTaste = "all";
  roadHold = 0; // an unlock celebration that was open is gone with its popup
  roadSnap = null;
  roadKey = ""; // the top bar's blocks are drawn afresh for this game (the food row, no hop of the recipe number)
  bookShown = -1;
  selectedDish = null;
  hideDishTip();
  if (cookAnim) { clearTimeout(cookAnim.timer); cookAnim = null; }
  $("wok").classList.remove("cooking");
  $("wok-food").innerHTML = "";
  $("modal").classList.add("hidden");
  guestNodes.clear();
  slipNodes.clear();
  $("order-rail").querySelectorAll(".slip").forEach(n => n.remove());
  leaveText.clear();
  $("guests").innerHTML = "";
  $("order-rail").classList.remove("swap-nudge");
  resetDelivery();
  nextArrivalAt = 0;
  customerRolling = false;
  seasoning = false;
  cookPending = 0;
  payingNow = 0;
  $("season-overlay").classList.add("hidden");
  setRollCaption(null);
  drawDie($("season-die"), 6);
}

// ---------- saving (playtest 12/9: "can progress be saved?") ----------
// The game saves itself after every move, and the title screen offers to continue. One saved game; a
// game that has ended is not kept. It is kept in this browser only (localStorage), on every copy of the
// game, the claude.ai link included: nothing goes to a Claude account (the user, 12/13: "存档改成
// localStorage 不要claude"; the account save of 12/9 is gone). Where the browser keeps no storage, nothing
// is saved (the title screen then says nothing about saving).
const SAVE_KEY = "wk_save", SAVE_VERSION = 1;
let saveOn = false;      // off until the player leaves the title screen, so the game behind it never overwrites a save
let lastSave = null;     // the state last saved (its JSON), or "over" once the game has ended
const saveReplacer = (k, v) => v === Infinity ? "Infinity" : v; // market stock can be Infinity (no market limit)
const saveReviver = (k, v) => v === "Infinity" ? Infinity : v;
function storageWorks() {
  try { localStorage.setItem("wk_probe", "1"); localStorage.removeItem("wk_probe"); return true; } catch (e) { return false; }
}
function newGameId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
// (12/17 night, the team's note on lag: every move wrote the whole save at once, some 20% of a move's refresh and growing with
// the game. A move now asks for it (saveSoon) and it is written once the moves have paused for SAVE_DELAY ms; leaving or
// hiding the page writes it at once. saveGame itself still saves at once.)
const SAVE_DELAY = 400;
let saveTimer = 0;
function saveSoon() {
  if (!saveOn || !state || saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = 0; saveGame(); }, SAVE_DELAY);
}
window.addEventListener("pagehide", () => saveGame());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveGame(); });
function saveGame() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
  if (!saveOn || !state) return;
  if (state.over) {
    if (lastSave === "over") return;
    lastSave = "over";
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    return;
  }
  const stateJson = JSON.stringify(state, saveReplacer);
  if (lastSave === stateJson) return; // nothing changed
  lastSave = stateJson;
  const json = `{"v":${SAVE_VERSION},"savedAt":${Date.now()},"nextId":${nextId},"state":${stateJson}}`;
  try { localStorage.setItem(SAVE_KEY, json); } catch (e) {}
}
function parseSave(raw) {
  try {
    const save = raw && JSON.parse(raw, saveReviver);
    return save && typeof save === "object" && saveFits(save) ? save : null;
  } catch (e) { return null; }
}
function readSave() {
  try { return parseSave(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; }
}
// A save from an older menu or game version may name foods, dishes or customer types that are gone:
// such a save is not offered.
function saveFits(save) {
  const st = save.state, obj = x => !!x && typeof x === "object";
  if (save.v !== SAVE_VERSION || !obj(st) || st.over || !Number.isFinite(save.savedAt)) return false;
  const ing = k => !!D.ingredients[k], rec = id => !!recipeById(id), cust = k => !!D.customerTypes[k];
  const taste = id => D.tastes.some(x => x.id === id);
  const list = (a, ok) => Array.isArray(a) && a.every(ok);
  return Number.isFinite(st.day) && Number.isFinite(st.coins) && Number.isFinite(st.earnedTotal) && Array.isArray(st.log)
    && list(st.inventory, i => obj(i) && ing(i.type)) && list(st.pot, i => i === null || (obj(i) && ing(i.type)))
    && list(st.dishes, d => obj(d) && rec(d.recipeId)) && list(st.market, m => obj(m) && ing(m.type))
    && list(st.counter, c => c === null || (obj(c) && cust(c.type) && taste(c.taste) && (!c.want || ing(c.want)) && (!c.dislike || ing(c.dislike))
      && (!c.tasting || (obj(c.tasting) && ing(c.tasting.theme) && list(c.tasting.qualifyingRecipeIds || [], rec)))))
    && [st.pool, st.unlocked, st.unlockOrder, st.everOffered].every(a => list(a, ing))
    && [st.poolRecipes, st.knownRecipes, st.soldRecipes].every(a => list(a, rec))
    && list(st.openCustomers, cust) && (st.nextUnlock === null || ing(st.nextUnlock))
    && (st.upcoming === undefined || list(st.upcoming, ing))
    && (!st.marketAnchor || rec(st.marketAnchor)) && (!st.marketPick || ing(st.marketPick))
    && (st.marketPicks === undefined || list(st.marketPicks, ing))
    // (the shrine's fields, 12/15: their shapes; unknown figurines or rewards are dropped when it is continued)
    && list(st.dishes, d => d.extraTastes === undefined || list(d.extraTastes, taste))
    && (st.shrine === undefined || obj(st.shrine)) && (st.items === undefined || obj(st.items))
    && (st.bags === undefined || list(st.bags, obj)) && (st.fair === undefined || obj(st.fair))
    && (st.excludedPairs === undefined || list(st.excludedPairs, x => typeof x === "string"))
    && (st.itemsKnown === undefined || list(st.itemsKnown, x => typeof x === "string"))
    && (st.lensSeen === undefined || list(st.lensSeen, x => obj(x) && rec(x.dish) && ing(x.food)));
}
// Continue a saved game where it was left. Food Jay was still bringing is in the pantry; a customer
// roll or seasoning roll that was under way had not counted yet.
function loadGame(save) {
  resetTable();
  figPending.length = 0; // (手办互动: no event of another game waits)
  state = Object.assign(freshState(save.state.pool), save.state);
  if (!state.gameId) state.gameId = newGameId();
  // Food Critics come from CUSTOMER_GROWTH_TRANSITION_SALES (53) on, whatever the unlocks (12/13 sheet): a save past it
  // gets them now, quietly (the popup is for the moment it happens)
  checkCritics(false);
  // A save from before the 12/13 unlock rule keeps no baseline: the recipes found since its last unlock come from its log
  if (!Number.isFinite(save.state.unlockBaseline)) {
    const last = state.log.map(l => l.action).lastIndexOf("unlock");
    const since = state.log.slice(last + 1).filter(l => l.action === "cook" && l.newRecipe).length;
    state.unlockBaseline = Math.max(0, knownInPool() - since);
  }
  // a save from before tasting requests (12/13 evening) with every food unlocked: the day of its last unlock, from its log
  if (!Number.isFinite(state.allUnlockedDay) && state.pool.every(k => state.unlocked.includes(k))) {
    const last = state.log.filter(l => l.action === "unlock").pop();
    state.allUnlockedDay = last ? last.day : state.day - 1;
  }
  // a save from before the 12/14 sheet (one request a day): its fields in the newer shape
  const old = save.state;
  if (!old.tastingOffers) state.tastingOffers = { day: old.tastingDay || 0, n: old.tastingDay ? 1 : 0 };
  // a save from before the shrine (12/15): a tasting reward not picked yet, or a food picked for a morning market that has
  // not come, is a lucky bag now (the reward the sheet gives a request completed instead); the fair's first check is
  // tomorrow morning. The shrine's fields of any save, made safe (unknown figurines and rewards dropped).
  const pending = (typeof old.tastingPicks === "number" ? old.tastingPicks : old.tastingPick ? 1 : 0)
    + (Array.isArray(old.marketPicks) ? old.marketPicks.length : old.marketPick ? 1 : 0);
  for (const k of ["tastingDay", "tastingPick", "marketPick", "tastingPicks", "marketPicks"]) delete state[k];
  state.shrine = { given: Math.max(0, Math.floor(Number(old.shrine && old.shrine.given) || 0)) };
  // (the tools the 魔法厨具 page last showed, 12/16: a save from before has seen those it has)
  state.shrine.toolsSeen = old.shrine && Number.isFinite(old.shrine.toolsSeen) ? Math.max(0, Math.min(TOOLS.length, old.shrine.toolsSeen))
    : TOOLS.filter(x => toolOwned(x.id)).length;
  if (!state.toolUses || typeof state.toolUses !== "object") state.toolUses = { day: state.day };
  state.items = Object.fromEntries(ITEM_IDS.map(id => [id, Math.max(0, Math.floor(Number(old.items && old.items[id]) || 0))]));
  // the rewards ever had (12/16): a save from before knows those it holds and those its log shows taken from a bag
  state.itemsKnown = ITEM_IDS.filter(id => (Array.isArray(old.itemsKnown) && old.itemsKnown.includes(id)) || state.items[id] > 0
    || (state.log || []).some(l => l && l.action === "lucky_bag" && l.chose === id));
  state.excludedPairs = Array.isArray(old.excludedPairs) ? old.excludedPairs : [];
  state.lensSeen = Array.isArray(old.lensSeen) ? old.lensSeen : [];
  const f0 = old.fair && typeof old.fair === "object" ? old.fair : null, figKeys = a => (Array.isArray(a) ? a : []).filter(k => figBy(k));
  state.fair = { ...freshFair(), checked: f0 ? Number(f0.checked) || 0 : state.day, misses: f0 ? Math.max(0, Number(f0.misses) || 0) : 0,
    seen: figKeys(f0 && f0.seen), owned: [...new Set(figKeys(f0 && f0.owned))], photo: !!(f0 && f0.photo),
    today: f0 && f0.today && Number.isFinite(f0.today.day) && Array.isArray(f0.today.slots)
      ? { ...f0.today, slots: f0.today.slots.filter(x => x && figBy(x.key) && ["fig", "box", "jay"].includes(x.kind)) } : null };
  // the counter's figurines in their order (12/16, the player's choice; a save from before shows its newest), and what the
  // red dots last saw: the collection's size (a save from before has seen it) and the fair
  const own = state.fair.owned, cap = counterCap();
  state.fair.display = Array.isArray(f0 && f0.display) ? [...new Set(f0.display.filter(k => own.includes(k)))].slice(0, cap) : cap ? own.slice(-cap) : [];
  state.fair.figsSeen = f0 && Number.isFinite(f0.figsSeen) ? Math.max(0, Math.min(own.length, f0.figsSeen)) : own.length;
  state.fair.fairSeen = f0 && typeof f0.fairSeen === "string" ? f0.fairSeen : null;
  // what the figurines have said (手办互动): the talks of two or three heard (柜台趣事), the milestone lines and the recipe
  // count's marks (80, 87) already used. (12/17 evening, the testers: these were dropped here, so 柜台趣事 lost its talks on
  // a reload and a milestone line could come again.)
  const ft = FT(), talkIds = new Set([ft.pairs, ft.trios, ft.eventPairs, ft.eventTrios].flatMap(m => Object.keys(m || {})));
  const strs = a => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === "string"))] : [];
  if (f0 && Array.isArray(f0.talks)) state.fair.talks = strs(f0.talks).filter(id => talkIds.has(id));
  if (f0 && Array.isArray(f0.talkMilestones)) state.fair.talkMilestones = strs(f0.talkMilestones);
  if (f0 && Array.isArray(f0.recipeMarks)) state.fair.recipeMarks = [...new Set(f0.recipeMarks.filter(x => x === 80 || x === 87))];
  const waiting = state.counter.filter(Boolean).slice(0, COUNTER_SLOTS); // fit the counter to this version's spots
  state.counter = Array.from({ length: COUNTER_SLOTS }, (_, i) => waiting[i] || null);
  // today's arrivals = served + waiting (saves made before 12/9 also counted swaps; a roll under way had not come)
  state.spawnedToday = Math.min(MAX_ARRIVALS, state.servedToday + waiting.length);
  const ids = [...state.inventory, ...state.pot.filter(Boolean), ...state.dishes, ...waiting].map(x => x.id || 0);
  nextId = Math.max(save.nextId || 1, ...ids.map(id => id + 1), ...(Array.isArray(old.bags) ? old.bags : []).map(b => (Number(b && b.id) || 0) + 1));
  state.bags = (Array.isArray(old.bags) ? old.bags : []).map(b => ({ id: Number.isFinite(b.id) ? b.id : newId(),
    options: Array.isArray(b.options) && b.options.length && b.options.every(id => ITEM_IDS.includes(id)) ? b.options : null, seen: !!b.seen }));
  for (let i = 0; i < pending; i++) state.bags.push({ id: newId(), options: null });
  logAction("game_resume", { savedAt: new Date(save.savedAt || Date.now()).toISOString() });
  setSwapNudge(false);
  setBottomTab(!state.shopOpen || closingTime() ? "market" : "pantry");
  dropDeadTastings(true); // (an older save's request that can no longer be completed)
  render();
  // a seasoning that failed with the lucky jar, the player not having decided yet: asked again (the dish still waits)
  const jarDish = state.dishes.find(d => d.jarRetry > 0);
  if (jarDish) askJar(jarDish);
  if (state.servedToday < CUSTOMERS_PER_DAY) { if (!devHoldCheck) checkStuck(); } // (devHoldCheck: a lost game loaded back in the developer mode)
  else if (state.dayEnded) showDaySummary(); // it was left on the day's summary
  // else it was left at closing time (render shows the closing slip); saves from before 12/12 that were left on the
  // summary come back there too, so their player can still shop before closing up

}

// one step of the game's log (state.log, saved with the game; the developer mode exports it): its day, time, action, the coins
// after it (12/17 night) and what happened
function logAction(action, details = {}) {
  state.log.push({ day: state.day, time: new Date().toISOString(), action, coins: state.coins, ...details });
}

function addIngredient(type, q) {
  const item = { id: newId(), type, q };
  state.inventory.push(item);
  // a food of another taste than the pantry shows (bought, a gift) brings back All, so it never lands out of sight
  if (pantryTaste !== "all" && D.ingredients[type].taste !== pantryTaste) pantryTaste = "all";
  return item;
}

// ---------- market ----------
// Each day: up to MARKET_SLOTS_PER_DAY distinct unlocked types, MARKET_STOCK_PER_DAY
// one-star units each. Unsold stock does not carry over.
function marketLimited() { return econ("MARKET_LIMIT_ENABLED", 0) === 1; }
function stockPerType() { return marketLimited() ? econ("MARKET_STOCK_PER_DAY", 3) : Infinity; }

// The day's offer (Economy sheet): first both ingredients of one dish already in the recipe book
// (MARKET_KNOWN_RECIPE_GUARANTEE; not yesterday's dish when 2+ are known, MARKET_AVOID_PREVIOUS_ANCHOR),
// then the oldest unlocked ingredient never offered yet (MARKET_NEW_INGREDIENT_PRIORITY_SLOTS),
// then random unlocked ingredients, up to MARKET_SLOTS_PER_DAY types.
function makeMarket() {
  const slots = marketLimited() ? econ("MARKET_SLOTS_PER_DAY", 6) : state.unlocked.length;
  const picks = [];
  const add = type => { if (type && !picks.includes(type) && picks.length < slots) picks.push(type); };
  let anchor = null;
  if (econ("MARKET_KNOWN_RECIPE_GUARANTEE", 0) === 1) {
    let known = D.recipes.filter(r => state.knownRecipes.includes(r.id) && r.ingredients.every(i => state.unlocked.includes(i)));
    if (econ("MARKET_AVOID_PREVIOUS_ANCHOR", 0) === 1 && known.length >= 2) known = known.filter(r => r.id !== state.marketAnchor);
    anchor = known.length ? pick(known) : null;
    if (anchor) anchor.ingredients.forEach(add);
  }
  state.unlocked.filter(k => !state.everOffered.includes(k))
    .slice(0, econ("MARKET_NEW_INGREDIENT_PRIORITY_SLOTS", 0)).forEach(add);
  shuffle(state.unlocked).forEach(add);
  // (from 12/13 evening to 12/15 a tasting request's reward put a food the player picked on this market: the team's sheet
  // of 12/15 gives a lucky bag instead, see the shrine section)
  state.marketAnchor = anchor ? anchor.id : null;
  state.market = picks.map(type => ({ type, stock: stockPerType(),
    anchor: !!anchor && anchor.ingredients.includes(type), fresh: !state.everOffered.includes(type) }));
  picks.forEach(k => { if (!state.everOffered.includes(k)) state.everOffered.push(k); });
  logAction("market", { offer: picks.join("|"), anchor: state.marketAnchor || "" });
}

// Playtest rule: buy in the morning at the regular price. Once the shop opens (the first bell of the
// day), the same crates cost DAYTIME_MARKUP more, rounded up (2 -> 3, 3 -> 5, 4 -> 6 at +50%).
function marketPrice(type) {
  const base = D.ingredients[type].price;
  return state.shopOpen ? Math.ceil(base * (1 + DAYTIME_MARKUP) - 1e-9) : base;
}
// 价目表 (the user, 12/13: "加一个价目表的按钮 就是告诉大家这些食材原价多少 然后早市多少 方便我们计算价格"), laid out after the
// user's reference picture of 12/13 evening ("价目表按钮位置需要调整，然后里面显示也需要参考参考图来摆放"): the red title, one
// line on the markup ("开门后贵 50%，向上取整。"), then a light table 食材 | 早市价 | 开门后 whose column that applies now is
// marked "现在" and lit by a pale band from its head to its foot (its prices dark, the other column's faded); the unlocked
// foods by taste under the taste's name in its colour, cheapest first, a dashed line under each; only the rows scroll; 好的！.
// The picture has no notes under the table, so the earlier ones (how a dish's star bonus comes from its foods' prices, how
// many foods are still locked) are gone. The card sits beside the market, which stays in sight (placeBeside); a click
// outside the card closes it too.
function showPriceList() {
  const markup = DAYTIME_MARKUP > 0, open = state.shopOpen && markup;
  const dayPrice = base => Math.ceil(base * (1 + DAYTIME_MARKUP) - 1e-9);
  const body = el("div", "price-list");
  if (markup) body.appendChild(el("p", "price-sub", t("priceListSub", { pct: MARKUP_PCT })));
  const table = el("div", "price-table" + (open ? " day-now" : "") + (markup ? "" : " one-col"));
  const coin = (n, now) => { const s = el("span", "price-num" + (now ? " now" : "")); s.append(uiImg(D.ui.coin), el("b", "", n)); return s; };
  const col = (key, now) => { const h = el("span", "price-col", t(key));
    if (now) h.appendChild(el("i", "price-now", t("priceListNow"))); return h; };
  const head = el("div", "price-row price-head");
  head.append(el("span", "price-food", t("priceListFood")), col("priceListMorning", !open));
  if (markup) head.appendChild(col("priceListDay", open));
  const rows = el("div", "price-scroll");
  for (const taste of D.tastes.map(x => x.id)) {
    const foods = state.unlocked.filter(k => D.ingredients[k].taste === taste)
      .sort((a, b) => D.ingredients[a].price - D.ingredients[b].price || ingName(a).localeCompare(ingName(b)));
    if (!foods.length) continue;
    const tag = el("div", "price-taste", tasteName(taste));
    tag.style.color = (D.tasteColors && D.tasteColors[taste]) || "";
    rows.appendChild(tag);
    for (const k of foods) {
      const base = D.ingredients[k].price, row = el("div", "price-row");
      const name = el("span", "price-food");
      name.append(fitArt(ingredientArt(k)), el("span", "", ingName(k)));
      row.append(name, coin(base, !open));
      if (markup) row.appendChild(coin(dayPrice(base), open));
      rows.appendChild(row);
    }
  }
  table.append(el("i", "price-band"), head, rows);
  body.appendChild(table);
  // (the head and the band keep in line with the rows over a scroll bar that takes room: a mouse's does, a phone's not)
  const fit = () => { placeBeside(); table.style.setProperty("--sb", Math.max(0, rows.offsetWidth - rows.clientWidth) + "px"); };
  showModal({ title: t("priceListTitle"), body, cardClass: "price-card", beside: true, dismiss: true, fit });
}
// A pop-up beside the market (the price list, after the user's picture of 12/13 evening): the card is centred in the rest
// of the stage and only that rest is dimmed, so the market stays in sight (on the computer the whole left column, market
// and pantry). The rest is right of it on the computer, above it on an upright phone, left of it on one held sideways.
// #modal still takes every click (the market can't be used behind the card).
function placeBeside() {
  const m = $("modal"), st = $("stage"), s = st.getBoundingClientRect(), k = s.width / st.offsetWidth || 1;
  const box = id => { const b = $(id).getBoundingClientRect();
    return { l: (b.left - s.left) / k, t: (b.top - s.top) / k, r: (b.right - s.left) / k, b: (b.bottom - s.top) / k }; };
  const h = box("market-panel");
  if (!portrait) { const p = box("pantry-panel");
    Object.assign(h, { l: Math.min(h.l, p.l), t: Math.min(h.t, p.t), r: Math.max(h.r, p.r), b: Math.max(h.b, p.b) }); }
  const W = st.offsetWidth, H = st.offsetHeight, g = 24;
  const pad = !portrait ? [g, g, g, h.r + g] : land ? [g, W - h.l + g, g, g] : [g, g, H - h.t + g, g]; // (top right bottom left)
  m.style.padding = pad.map(v => Math.round(v) + "px").join(" ");
  for (const [n, v] of [["--hl", h.l], ["--ht", h.t], ["--hr", h.r], ["--hb", h.b]]) m.style.setProperty(n, Math.round(v) + "px");
}
function openShop() {
  state.shopOpen = true;
  setBottomTab("pantry"); // the morning's shopping is done: now the cooking
  logAction("open_shop", { coins: state.coins });
  figEvent("firstBell");
  if (DAYTIME_MARKUP > 0) toast(t("shopOpened", { pct: MARKUP_PCT }));
  setRollCaption(null);
  render();
}

function buy(type) {
  const offer = state.market.find(m => m.type === type);
  const price = marketPrice(type);
  if (!offer || offer.stock <= 0) return;
  if (state.coins < price) { // (a greyed crate tried: nothing bought; the figurines' noCoins line may come, 手办互动)
    toast(t("buyPoor", { name: ingName(type), n: price }));
    bumpCoins();
    figEvent("noCoins");
    return;
  }
  state.coins -= price;
  offer.stock--;
  const item = addIngredient(type, 0);
  logAction("buy", { ingredient: type, price, daytime: state.shopOpen, stockLeft: offer.stock });
  const late = state.shopOpen && DAYTIME_MARKUP > 0 && state.lateBuyDay !== state.day;
  if (late) state.lateBuyDay = state.day;
  figEvent([...(state.market.every(m => m.stock <= 0) ? ["marketEmpty"] : []), ...(late ? ["lateBuy"] : [])]); // (手办互动)
  sfx.pop();
  // UI brief 12/10: the food visibly drops from its market crate into the pantry right under the market;
  // Jay still rides by on his scooter with the order.
  if (fxOn()) {
    inTransit.add(item.id);
    render();
    // from the food on the shelf (looked up after render(), which redraws the market)
    const crate = document.querySelector(`.crate[data-type="${type}"] .crate-pic`) || document.querySelector(`.crate[data-type="${type}"]`);
    dropIntoPantry(type, crate, () => {
      inTransit.delete(item.id);
      render(stackKey(item.type, item.q));
      checkStuck();
    });
    if (jayDelivers() && !trip) startTrip();
  } else {
    toast(t("bought", { name: ingName(type) }));
    render(stackKey(item.type, item.q));
  }
  if (state.log.filter(l => l.action === "buy").length === 1) showTip("merge", MERGE_TIP_AT);
  else mergeTipWhenUseful();
  checkStuck();
}

// The 合成升星 tip (double-click a pile of the same food and stars to merge two into one; the user's copy, 12/13) came only
// with the first food bought, and the game starts with 3 of each food, so a player could go a long while without it (the
// user, 12/17: "Is there ever a popup that explains double clicking ingredients to merge them? 加一个这个教程提醒吧"). Now
// also after a cook and when a customer wants 2★ or more, whichever comes first, once a pile on hand holds two of the same
// food and stars (or always, for a customer wanting more stars: it says how to make them).
function mergeTipWhenUseful(anyway = false) {
  if (tipsSeen.has("merge")) return;
  const piles = new Map();
  for (const i of onHand()) { const k = i.type + "@" + i.q; piles.set(k, (piles.get(k) || 0) + 1); }
  if (anyway || [...piles.values()].some(n => n >= 2)) showTip("merge", MERGE_TIP_AT);
}
// it points at the pantry (on a phone showing the market, at the pantry's tab)
const MERGE_TIP_AT = [["#pantry-panel", "right"], ['#bottom-tabs .bottom-tab[data-tab="pantry"]', "above"]];

// ---------- delivery: Jay brings every order on his scooter ----------
// Bought food belongs to the player at once (state.inventory, so the game's checks count it). Since the
// UI brief of 12/10 it drops from its crate into the pantry right away (dropIntoPantry), and Jay rides by
// with the order: in from the right, a wave by the door, off to the left (one trip at a time).
// The parcel code below (deliver / parcels) is kept for a version where he carries the food again.
const RIDE_IN_MS = 1100, DROP_MS = 650, RIDE_OUT_MS = 900;
const JAY_STOP_X = 21;       // % across the counter scene where Jay stops
function jayWidth() { return portrait ? 200 : 290; } // style.css .jay
const inTransit = new Set(); // ids of bought food not dropped off yet
const parcels = [];          // bought food waiting for Jay's next trip
let trip = null;             // { items, node, dropped, game }
let tripGame = 0;            // a new game cancels trips under way
function jayDelivers() { return fxOn() && !!D.ui.delivery; }
function onHand() { return state.inventory.filter(i => !inTransit.has(i.id)); }
function deliver(item) {
  inTransit.add(item.id);
  if (trip && !trip.dropped) trip.items.push(item);
  else parcels.push(item);
  if (!trip) startTrip();
}
// Behind the counter (UI brief 12/10) Jay rides along the back, behind the customers, with his scooter
// hidden by the counter, and stops by the door to wave; the dishes on the countertop stay clear.
const JAY_HIDDEN = 0.36; // share of Jay's picture (the scooter) below the countertop
function startTrip() {
  const node = el("div", "jay");
  const img = uiImg(D.ui.delivery, "jay-img");
  node.append(img); // (UI brief v7, 15.3: no speech bubbles, so no "Delivery!" either: the honk says it)
  node.style.left = "108%";
  const behind = behindCounter();
  if (behind) {
    const h = $("scene").clientHeight, line = h * (sceneUi("counterTopY") ?? 66) / 100;
    const tall = jayWidth() * (img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.914);
    node.style.bottom = Math.round(h - line - tall * JAY_HIDDEN) + "px";
  }
  $("scene").appendChild(node);
  trip = { items: parcels.splice(0), node, dropped: false, game: tripGame };
  const mine = trip;
  sfx.honk();
  void node.offsetWidth; // start the ride from off-screen
  node.classList.add("riding");
  node.style.left = (behind ? doorX() + 6 : JAY_STOP_X) + "%";
  setTimeout(() => dropOff(mine), RIDE_IN_MS);
}
function dropOff(mine) {
  if (mine !== trip || mine.game !== tripGame) return;
  mine.dropped = true;
  mine.node.classList.remove("riding");
  mine.node.classList.add("stopped");
  const from = stageXY(mine.node.querySelector(".jay-img"));
  const items = mine.items;
  // the food flies from his delivery box to the pantry, then shows up there
  if (fxOn()) items.forEach((item, i) => {
    const f = uiImg(D.ingredients[item.type].art, "fly-food");
    f.style.left = from.x + 60 + "px"; f.style.top = from.y - 30 + "px";
    $("fx").appendChild(f);
    const to = stageXY($("pantry"));
    f.animate([{ transform: "translate(0,0) scale(.5)", opacity: 0 },
               { transform: `translate(${(to.x - from.x) / 2}px, -180px) scale(1)`, opacity: 1, offset: .45 },
               { transform: `translate(${to.x - from.x - 60}px, ${to.y - from.y}px) scale(.8)`, opacity: .2 }],
              { duration: 600, delay: i * 90, easing: "cubic-bezier(.4,0,.6,1)", fill: "backwards" }).onfinish = () => f.remove();
  });
  setTimeout(() => {
    if (mine.game !== tripGame) return;
    items.forEach(item => inTransit.delete(item.id));
    const last = items[items.length - 1];
    if (last) {
      const counts = new Map();
      items.forEach(item => counts.set(item.type, (counts.get(item.type) || 0) + 1));
      toast(t("delivered", { list: listJoin([...counts].map(([type, n]) => ingName(type) + (n > 1 ? " ×" + n : ""))) }));
      sfx.pop();
      render(stackKey(last.type, last.q));
      checkStuck();
    }
  }, 600 + items.length * 90);
  setTimeout(() => {
    if (mine.game !== tripGame) return;
    mine.node.classList.remove("stopped");
    mine.node.classList.add("riding", "leaving");
    mine.node.style.left = "-30%";
    setTimeout(() => {
      mine.node.remove();
      if (trip === mine) trip = null;
      if (parcels.length && mine.game === tripGame) startTrip();
    }, RIDE_OUT_MS);
  }, DROP_MS + items.length * 90);
}
// The bought food falls from its crate into the pantry (to its pile if there is one already).
function dropIntoPantry(type, crate, done) {
  const pantry = $("pantry");
  const from = crate ? stageXY(crate) : stageXY($("shop"));
  const pile = pantry.querySelector(`.stack[data-key="${stackKey(type, 0)}"]`);
  const tab = !pantryShown() && document.querySelector('.bottom-tab[data-tab="pantry"]');
  const to = tab ? stageXY(tab) : pile ? stageXY(pile) : (() => { const p = stageXY(pantry); return { x: p.x - 150, y: p.y - 150 }; })();
  const f = uiImg(D.ingredients[type].art, "fly-food");
  f.style.left = from.x + "px"; f.style.top = from.y + "px";
  $("fx").appendChild(f);
  f.animate([{ transform: "translate(0,0) scale(.8)", opacity: 1 },
             { transform: `translate(${(to.x - from.x) * .5}px, ${Math.min(0, to.y - from.y) - 40}px) scale(1.05)`, opacity: 1, offset: .35 },
             { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(.85)`, opacity: .9 }],
            { duration: 520, easing: "cubic-bezier(.45,0,.75,1)" }).onfinish = () => {
    f.remove();
    done();
    if (tab) bumpEl($("tab-pantry-count"));
  };
}
// A new game: Jay's trips under way are dropped (their food belonged to the old game).
function resetDelivery() {
  tripGame++;
  if (trip) trip.node.remove();
  trip = null;
  parcels.length = 0;
  inTransit.clear();
  document.querySelectorAll("#scene .jay").forEach(n => n.remove());
}

// Drag ingredient A onto ingredient B.
function merge(aId, bId) {
  if (aId === bId) return;
  const a = state.inventory.find(i => i.id === aId);
  const b = state.inventory.find(i => i.id === bId);
  if (!a || !b) return;
  if (a.type !== b.type) return toast(t("mergeDiffType"), true);
  if (a.q !== b.q) return toast(t("mergeNeedTwo"), true);
  if (a.q >= QUALITY_COUNT - 1) return toast(t("mergeTop"), true);
  // Remove both, add one of the next tier.
  state.inventory = state.inventory.filter(i => i !== a && i !== b);
  const merged = { id: newId(), type: a.type, q: a.q + 1 };
  state.inventory.push(merged);
  logAction("merge", { ingredient: a.type, toQuality: qName(merged.q) });
  figEvent([merged.q >= 2 ? "merge3" : "merge2", "merge"]);
  toast(t("mergeOk", { q: qName(merged.q), name: ingName(a.type) }));
  sfx.merge();
  render(stackKey(merged.type, merged.q));
  const node = document.querySelector(`.stack[data-key="${stackKey(merged.type, merged.q)}"]`);
  if (node) { const p = stageXY(node); sparkle(p.x, p.y); }
  checkStuck();
}

// Merge two units from one pantry pile (same food, same stars).
function mergeStack(type, q) {
  const two = onHand().filter(i => i.type === type && i.q === q);
  if (two.length < 2) return toast(t("mergeNeedTwo"), true);
  merge(two[0].id, two[1].id);
}

// Drag a ready dish onto an identical one (same dish, same stars): the two become one dish with an
// extra star, priced like a dish cooked from higher-star ingredients. Seasoning bonuses carry over; since 12/14 the
// seasoning count starts again (the user, 12/14: "改成重置"; the team's Commission sheet the same day agrees:
// DISH_MERGE_USES_MAX_ATTEMPTS = 0, "Each merge resets seasoning to 0/2"; 1 would keep the higher count of the two).
function isTwin(a, b) { return a !== b && a.recipeId === b.recipeId && a.q === b.q && a.q < QUALITY_COUNT - 1; }
function mergeDishes(aId, bId) {
  const a = state.dishes.find(d => d.id === aId), b = state.dishes.find(d => d.id === bId);
  if (!a || !b || state.over) return;
  if (!isTwin(a, b)) return toast(t(a.q >= QUALITY_COUNT - 1 && a.recipeId === b.recipeId && a.q === b.q ? "mergeTop" : "dishMergeNeedTwin"), true);
  const r = recipeById(a.recipeId);
  const q = a.q + 1;
  const bonus = qualityBonus(q, a.cost);
  const seasonBonus = a.seasonBonus + b.seasonBonus;
  const seasonUsed = econ("DISH_MERGE_USES_MAX_ATTEMPTS", 0) === 1 ? Math.max(a.seasonUsed, b.seasonUsed) : 0;
  const merged = { id: newId(), recipeId: a.recipeId, q, cost: a.cost, qualityBonus: bonus,
    price: r.basePrice + bonus + seasonBonus, seasonUsed, seasonBonus };
  // a taste the Flavor Infuser added (12/15) stays with the merged dish (the sheet says nothing of merging: kept, so the
  // coins paid are not lost), but only one, as a dish takes only one (the user, 12/16): the one of the dish dropped on
  // (b), else the dragged one's
  const extra = ((b.extraTastes || []).length ? b.extraTastes : a.extraTastes || []).slice(0, 1);
  if (extra.length) merged.extraTastes = extra;
  state.dishes.splice(state.dishes.indexOf(b), 1, merged);
  state.dishes = state.dishes.filter(d => d !== a);
  logAction("merge_dish", { dish: r.id, toQuality: qName(q), price: merged.price });
  figEvent([q >= 2 ? "merge3" : "merge2", "merge"]);
  toast(t("mergeOk", { q: qName(q), name: dishName(r) }));
  sfx.merge();
  render(null, merged.id);
  const node = document.querySelector(`.tray-dish[data-id="${merged.id}"]`);
  if (node) { const p = stageXY(node); sparkle(p.x, p.y); }
  checkStuck();
}

// Move an ingredient from the pantry into a pot slot (first empty if slot is null).
function putInPot(itemId, slot = null) {
  const item = state.inventory.find(i => i.id === itemId);
  if (!item || cookAnim) return;
  if (slot === null) slot = state.pot.indexOf(null);
  if (slot < 0) return;
  if (state.pot[slot]) state.inventory.push(state.pot[slot]); // swap old one back
  state.inventory = state.inventory.filter(i => i !== item);
  state.pot[slot] = item;
  sfx.pop();
  render();
}

function removeFromPot(slot) {
  const item = state.pot[slot];
  if (!item || cookAnim) return;
  state.pot[slot] = null;
  state.inventory.push(item);
  render(stackKey(item.type, item.q));
}

// 再次放入相同食材 (the testers' fifth round, 12/18: making a 3★ dish took 12 taps and 3 drags; the user: "加上"). Free, no
// unlock: one tap on the button on the stove puts the two foods of the last dish made back into the wok. Cooking stays by
// hand (开炒！), and merging and seasoning are as before. It is there while the wok is empty and a dish has been made (a
// pair that made nothing is not remembered: cooking it again would make nothing again); the button shows the two foods.
// Stars: the same as last time, else the nearest below, else the nearest above (a toast says so). A food not on hand:
// nothing goes in, a toast names what's missing (its picture on the button is faded), and once it is bought one more tap
// does it. A food on Jay's cart is not on hand yet.
function recookPick(type, q) {
  const have = onHand().filter(i => i.type === type);
  return have.find(i => i.q === q) || have.filter(i => i.q < q).sort((x, y) => y.q - x.q)[0] ||
    have.sort((x, y) => x.q - y.q)[0] || null;
}
function recook() {
  const p = state && state.lastPair;
  if (!p || cookAnim || state.over || state.pot.some(Boolean)) return;
  clearTimeout(pileTap.timer); // (a tap on a pile still waiting to go in: the button's two foods go in instead)
  pileTap.key = ""; pileTap.pending = null;
  const ia = recookPick(p.a, p.aq), ib = recookPick(p.b, p.bq);
  const missing = [[p.a, ia], [p.b, ib]].filter(([, i]) => !i).map(([k]) => k);
  logAction("recook", { a: p.a, b: p.b, aQuality: ia ? qName(ia.q) : "", bQuality: ib ? qName(ib.q) : "", missing: missing.join("|") });
  if (missing.length) {
    sfx.miss();
    return toast(missing.length > 1 ? t("recookMissing2", { a: ingName(missing[0]), b: ingName(missing[1]) })
      : t("recookMissing", { name: ingName(missing[0]) }), true);
  }
  state.inventory = state.inventory.filter(i => i !== ia && i !== ib);
  state.pot = [ia, ib];
  const off = [[ia, p.aq], [ib, p.bq]].filter(([i, q]) => i.q !== q);
  if (off.length) toast(off.map(([i, q]) => t("recookStars", { name: ingName(i.type), want: qName(q), got: qName(i.q) })).join(" "));
  sfx.pop();
  render();
}

// Order-independent key for a pair of ingredient types.
function pairKey(typeA, typeB) { return [typeA, typeB].sort().join("+"); }
function stackKey(type, q) { return type + "|" + q; }

function findRecipe(typeA, typeB) {
  return D.recipes.find(r =>
    (r.ingredients[0] === typeA && r.ingredients[1] === typeB) ||
    (r.ingredients[0] === typeB && r.ingredients[1] === typeA));
}

// ---------- pricing ----------
// C = the sum of both ingredients' 1-star prices (replacement cost).
// Star bonus for an n-star dish = C x QUALITY_COST_MULTIPLIER_n_STAR + QUALITY_FLAT_PREMIUM_n_STAR.
function costOf(recipe) { return recipe.ingredients.reduce((s, i) => s + D.ingredients[i].price, 0); }
function qualityBonus(q, cost) {
  const star = q + 1;
  return cost * econ(`QUALITY_COST_MULTIPLIER_${star}_STAR`, 0) + econ(`QUALITY_FLAT_PREMIUM_${star}_STAR`, 0);
}

// ---------- the stir-fry (UI brief v5) ----------
// Cook: the two foods fly from their spots into the wok, the wok rocks and tosses them 2-3 times over flames
// with steam rising (about 1.2 s), then the dish pops out (or grey smoke: "too normal"). A click on the wok
// skips it; it is skipped with effects off or when the player prefers reduced motion. Only the animation is
// new: the cooking rules, the messages and the log are as before, and the result is applied to the game
// once, at the end of the animation (or on skip).
let cookAnim = null; // the stir-fry under way: { timer, finish }
let cookPending = 0; // a new recipe's popup (and the unlock it may complete) still to come after a stir-fry
let payingNow = 0;   // sales whose payment card is still counting (what follows it, an unlock say, has not run yet)
const COOK_MS = 1200;
function reducedMotion() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
function cook() {
  if (cookAnim) return cookAnim.finish(); // pressing Cook again skips the animation
  const [a, b] = state.pot;
  if (!a || !b) return;
  if (a.type === b.type) return toast(t("potSameType"), true);
  const recipe = findRecipe(a.type, b.type);
  sfx.cook();
  if (!fxOn() || reducedMotion()) return finishCook(a, b, recipe, false);
  const wok = $("wok"), food = $("wok-food");
  food.innerHTML = "";
  [a, b].forEach((item, i) => { // the foods fly from their spots into the wok
    const from = stageXY(document.querySelector(`.pot-slot[data-slot="${i}"]`));
    const pic = ingredientArt(item.type); // (no star badge in the wok: the user, 12/14, "炒菜的时候不要把星级显示在锅里")
    pic.classList.add("tossed", "t" + i);
    food.appendChild(pic);
    const to = stageXY(pic);
    pic.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(1.1)` }, { transform: "none" }],
      { duration: 260, easing: "cubic-bezier(.3, .7, .4, 1)" });
  });
  const anim = cookAnim = {};
  anim.finish = () => {
    if (cookAnim !== anim) return;
    clearTimeout(anim.timer);
    cookAnim = null;
    wok.classList.remove("cooking");
    food.innerHTML = "";
    finishCook(a, b, recipe, true);
  };
  anim.timer = setTimeout(anim.finish, COOK_MS);
  wok.classList.remove("cooking"); void wok.offsetWidth; wok.classList.add("cooking");
  renderPot(); // their spots look empty while the foods are in the wok
}
function finishCook(a, b, recipe, animated) {
  if (state.pot[0] !== a || state.pot[1] !== b) return; // the game changed meanwhile (a new or loaded game)
  state.pot = [null, null]; // both ingredients are consumed (but see the Magic Tasting Spoon below)
  const wok = $("wok-pan");
  if (!recipe) {
    const key = pairKey(a.type, b.type);
    const repeat = state.failedPairs.includes(key);
    if (!repeat) state.failedPairs.push(key);
    // the Magic Tasting Spoon (the shrine, 12/15): the day's first failure of a pair never tried gives both foods back, stars
    // and all; the failure is still recorded. A pair cooked before, or ruled out by a juice, is a known failure: no refund.
    const spoon = !repeat && !ruledOut(a.type, b.type) && toolOwned("spoon") && toolLeft("spoon") > 0;
    if (spoon) {
      spendTool("spoon");
      state.inventory.push(a, b);
      if (pantryTaste !== "all" && [a, b].some(i => D.ingredients[i.type].taste !== pantryTaste)) pantryTaste = "all";
    }
    logAction("cook", { a: a.type, b: b.type, result: "miss", repeatMiss: repeat, spoon });
    state.failStreak = (state.failStreak || 0) + 1; // (手办互动: three failures in a row, a pair failed before)
    figEvent([...(state.failStreak >= 3 ? ["cookFail3"] : []), ...(repeat ? ["repeatFail"] : []), "cookFail"]);
    if (state.failStreak >= 3) state.failStreak = 0;
    toast(t(spoon ? "spoonBack" : repeat ? "noRecipeAgain" : "noRecipe", { a: ingName(a.type), b: ingName(b.type) }), !spoon);
    const p = stageXY(wok);
    if (animated) smokePuff(p.x - 40, p.y - 20); else puff(p.x - 40, p.y);
    setTimeout(() => sfx.miss(), animated ? 60 : 350);
    render(spoon ? stackKey(a.type, a.q) : null);
    if (spoon && fxOn()) setTimeout(() => { sparkle(p.x - 40, p.y - 30, 12, 90); sfx.pop(); }, 300);
    mergeTipWhenUseful();
    return checkStuck();
  }
  const q = Math.min(a.q, b.q); // a dish has the lower star tier of its two ingredients
  const cost = costOf(recipe);
  const bonus = qualityBonus(q, cost);
  const dish = { id: newId(), recipeId: recipe.id, q, cost, qualityBonus: bonus,
    price: recipe.basePrice + bonus, seasonUsed: 0, seasonBonus: 0 };
  state.dishes.push(dish);
  const isNew = !state.knownRecipes.includes(recipe.id);
  if (isNew) { state.knownRecipes.push(recipe.id); noteTastingFind(recipe); dropDeadTastings(); }
  logAction("cook", { a: a.type, b: b.type, aQuality: qName(a.q), bQuality: qName(b.q),
    result: "hit", dish: recipe.id, quality: qName(q), price: dish.price, newRecipe: isNew });
  state.lastPair = { a: a.type, b: b.type, aq: a.q, bq: b.q, dish: recipe.id }; // (for 再次放入相同食材: the last dish made)
  state.failStreak = 0;
  figEvent([...(isNew ? [...recipeMilestones(), "newDish"] : []), ...recipe.ingredients.map(k => FIG_DISH_EVENTS[k])]); // (手办互动)
  if (isNew) {
    setTimeout(() => sfx.fanfare(), 300);
    // the new recipe pops up once the dish has popped out of the wok
    const st = state;
    cookPending++;
    setTimeout(() => {
      cookPending = Math.max(0, cookPending - 1);
      showModal({ titleNode: () => hangTitle(t("newRecipeTitle")), body: newDishBody(recipe, q), cardClass: "newdish-card",
        button: t("takeRecipe") }); // ("收下菜谱" only closes it: nothing more to do to keep it)
      // a discovery can complete an unlock (12/13 sheet): its celebration comes after the new recipe
      if (state === st && !state.over && checkUnlocks()) render();
    }, animated ? 650 : 0);
    glowRecipeBtn(); // the Recipes button next to the wok glows for a moment: that's where the new dish went
  } else {
    toast(t("cooked", { name: dishName(recipe) }));
  }
  selectedDish = dish.id; // the dish just made is picked for you (red ring), its Season button over the tray
  dishPicked = true;
  render(null, dish.id);
  if (animated) dishPopsOut(recipe, q, dish.id);
  setTimeout(() => flashOrdersFor(dish), animated ? 900 : 0); // (once it is on the tray)
  if (!isNew) setTimeout(() => { if (selectedDish === dish.id) nudgeSeason(dish); }, animated ? 1000 : 0); // (a new recipe's card would hide it)
  // too few stars for someone who'd take it otherwise: say how to get there, once, as it lands (the user, 12/12 night)
  setTimeout(() => {
    for (const c of state.counter) { const h = mergeHint(c); if (h && h.recipe.id === recipe.id) { toast(mergeHintText(c, h)); break; } }
  }, animated ? 1200 : 0);
  if (state.log.filter(l => l.action === "cook" && l.result === "hit").length === 1) showTip("discover", "#wok-area", "right");
  mergeTipWhenUseful();
  serveTipWhenReady();
  if (isNew && hasWon()) return endGame("win");
  checkStuck();
}
function glowRecipeBtn() {
  const book = $("recipe-btn");
  book.classList.remove("fresh"); void book.offsetWidth; book.classList.add("fresh");
  clearTimeout(glowRecipeBtn.timer);
  glowRecipeBtn.timer = setTimeout(() => book.classList.remove("fresh"), 6000);
}
// The new dish pops out of the wok with a sparkle and drops onto its plate in the tray. No star badge on its way out of the
// wok either (12/14, with the foods tossed in it): the dish on the tray shows its stars.
function dishPopsOut(recipe, q, dishId) {
  const from = stageXY($("wok-pan")), plate = document.querySelector(`.tray-dish[data-id="${dishId}"]`);
  const to = plate ? stageXY(plate) : from;
  sparkle(from.x - 40, from.y - 40, 14, 110);
  const pic = dishArt(recipe);
  pic.classList.add("fly-dish");
  pic.style.left = (from.x - 40) + "px";
  pic.style.top = (from.y - 30) + "px";
  $("fx").appendChild(pic);
  const dx = to.x - (from.x - 40), dy = to.y - (from.y - 30);
  pic.animate([
    { transform: "translate(0, 0) scale(.5)", opacity: 0 },
    { transform: "translate(0, -90px) scale(1.25)", opacity: 1, offset: .4 },
    { transform: `translate(${dx * .5}px, ${Math.min(dy, 0) - 110}px) scale(1.05)`, offset: .7 },
    { transform: `translate(${dx}px, ${dy}px) scale(.8)`, opacity: .9 }
  ], { duration: 900, easing: "ease-in-out" }).onfinish = () => pic.remove();
}
// "Too normal": a grey puff of smoke over the wok.
function smokePuff(x, y) {
  const img = uiImg(D.ui.smoke, "smoke-puff");
  img.style.left = x + "px";
  img.style.top = y + "px";
  $("fx").appendChild(img);
  img.animate([
    { transform: "translate(-50%, -50%) scale(.35)", opacity: 0 },
    { transform: "translate(-50%, -70%) scale(1)", opacity: .95, offset: .35 },
    { transform: "translate(-50%, -120%) scale(1.35)", opacity: 0 }
  ], { duration: 950, easing: "ease-out" }).onfinish = () => img.remove();
}
// Win (the user, 12/10: "胜利条件是解锁全部食材和菜谱"): every ingredient of this game's pool unlocked AND
// every dish the pool can make discovered (Economy sheet: RECIPE_COMPLETION_REQUIRED = 1; unlocking alone,
// SCORE_ON_ALL_INGREDIENTS_UNLOCKED = 0, is not enough). Every ingredient is in some dish (all 21 in the
// 12/10 menu), so the last discovery always comes after the last unlock and checking after a new dish is enough.
function hasWon() {
  return state.pool.every(i => state.unlocked.includes(i)) && state.poolRecipes.every(id => state.knownRecipes.includes(id));
}

// The new recipe (the user's reference picture 2, 12/12 night): in the cream popup itself, no inner card and no "新菜！"
// tag: the dish (about 170px), its name and its tastes once; what it is made of (both foods' pictures and names) and its
// base price on two lines; the first sale's reward, said as a reward for SELLING it (no coins come with the discovery);
// "已收录至菜谱" small; then "收下菜谱". Short gaps: what was found, from what, for how much, and what its first sale gives.
// A title ending in a full-width "！"/"？": that mark's empty right half is left out of the centring (.hang), so the words
// sit in the middle of the popup like the rest of its column.
function hangTitle(text) {
  const f = document.createDocumentFragment(), m = /^([\s\S]*?)([！？])$/.exec(text);
  if (!m) { f.append(text); return f; }
  f.append(m[1], el("span", "hang", m[2]));
  return f;
}

function newDishBody(recipe, q) {
  const box = el("div", "nd-body");
  const art = dishArt(recipe, q);
  art.classList.add("nd-art");
  const chips = el("div", "chips nd-chips");
  recipeTastes(recipe).forEach(x => chips.appendChild(tasteChip(x)));
  const foods = el("div", "nd-foods");
  const food = type => { const f = el("div", "nd-food"); f.append(ingredientArt(type, 0), el("span", "", ingName(type))); return f; };
  recipe.ingredients.forEach((type, i) => { if (i) foods.appendChild(el("span", "nd-plus", "+")); foods.appendChild(food(type)); });
  const price = el("div", "nd-price");
  price.append(el("span", "", t("basePriceLabel")), uiImg(D.ui.coin), el("b", "", recipe.basePrice));
  box.append(art, el("div", "nd-name", dishName(recipe)), chips, foods, price);
  const bonus = econ("DISCOVERY_BONUS", 0);
  if (bonus > 0) box.appendChild(el("div", "nd-first", t("firstSaleHint", { n: bonus })));
  box.appendChild(el("div", "nd-saved", t("newRecipeSaved")));
  return box;
}

// ---------- customers ----------

// CUSTOMERS_SERVED_PER_DAY customers come each day, no more (playtest 12/9: more kept coming and the day
// ended at the 5th sale, sending the rest home; the user kept this on 12/10, although the new Economy
// sheet allows 7). The player rings the bell (rolls a die) for each one while a counter spot is free; a
// customer swapped in (↻) takes the place of the one who left, so a swap doesn't add a customer. The
// day ends when all of today's customers have been served.
let customerRolling = false;
function arrivalsLeft() { return Math.max(0, MAX_ARRIVALS - state.spawnedToday); }
function canArrive() { return arrivalsLeft() > 0 && state.servedToday < CUSTOMERS_PER_DAY && state.counter.includes(null); }
function canRollCustomer() { return !state.over && !customerRolling && canArrive(); }

// A classmate look not already standing at the counter (falls back to the type picture).
function pickLook(type) {
  const looks = D.customerLooks || [];
  if (!looks.length) return D.customerTypes[type].art;
  const inUse = state.counter.filter(Boolean).map(c => c.look);
  return pick(looks.filter(l => !inUse.includes(l)).length ? looks.filter(l => !inUse.includes(l)) : looks);
}
// "customer_sicheng.png" -> "Sicheng"; a name set in data/game_data.js classmateNames wins ("customer_fonda.png" ->
// "Fangda", "customer_yuchen_wang.png" -> "Yuchen")
function lookName(file) {
  const base = file.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/^customer_/i, "");
  if (Object.values(D.customerTypes).some(ct => ct.art === file)) return null;
  const set = (D.classmateNames || {})[base.toLowerCase()];
  return set || base.split(/[_\s-]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
// UI brief v7 (15.1, 15.2): the newer art per classmate, named by their short name: the three faces in the game and
// the reaction pose on the cover. A file that is missing falls back to art/customer_<name>.png.
function classmateKey(look) { return look.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/^customer_/i, "").toLowerCase(); }
function artShortName(key) { return (D.classmateArtNames || {})[key] || key; }
function faceFile(look, mood) {
  if (!lookName(look) || !D.ui.faceArt) return look; // the plain type pictures have no faces
  return D.ui.faceArt.replace("{name}", artShortName(classmateKey(look))).replace("{mood}", mood);
}
function setFace(node, c, mood) { // swap the customer's picture for one of their faces
  const img = node && node.querySelector(".body .art img");
  if (!img || !c) return;
  // the counter's shadow on them is masked by their picture (style.css --pic), so it follows the face
  const use = file => { setArt(img, file); artCss(node.style, "--pic", file); };
  img.onerror = () => { if (artRetry(img)) return; img.onerror = null; use(c.look); };
  use(faceFile(c.look, mood));
}
// How big a classmate's picture is drawn (data/game_data.js classmateSizes), so heights differ.
function lookSize(file) {
  if (!lookName(file)) return 1;
  const key = file.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/^customer_/i, "").toLowerCase();
  const sizes = D.classmateSizes || {};
  return sizes[key] ?? D.classmateSizeDefault ?? 1;
}
// The customer's name for messages: the classmate, or the customer type for the generic pictures.
function guestName(c) { return lookName(c.look) || typeName(c.type); }

// Tastes a customer can ask for: only those of the ingredients unlocked so far, so every request can
// be met (each ingredient pairs with a starter in some dish). A taste opens when its first ingredient
// unlocks; at the start that is the starters' tastes.
function openTastes() {
  const open = D.tastes.map(x => x.id).filter(id => state.unlocked.some(k => D.ingredients[k].taste === id));
  return open.length ? open : D.tastes.map(x => x.id);
}

// A dish of this taste the player can make TODAY (the user, 12/10: "人们如果不想要某个食材 那拿到菜必须是可以
// 做出来的"), at the stars the customer needs (the user, 12/12 night: "新解锁一个原材料的时候只会给你免费的一份 市场里是不会能
// 买到的，所以 来的客人不能是想要两星菜的人"): a dish of N★ takes 2^(N-1) portions of each of its foods (merged foods or
// merged dishes alike), counted from the pantry, the wok and what today's market still has; or that much of the dish
// on the tray already. Discovered or not. A customer's order is built around one, so it can be met in full the day
// they come (at the time they come: the market can still sell out; coins are not counted). Only if no such dish exists
// does an order naming a food fall back to any dish of unlocked ingredients (the sheet's rule: "a valid unlocked recipe
// supports the order, but may be undiscovered or unavailable today").
function portionsNow() { // how much of each food can be had today, in 1★ portions (a 2★ one counts as two)
  const units = new Map(), add = (k, n) => units.set(k, (units.get(k) || 0) + n);
  for (const x of state.inventory) add(x.type, 2 ** (x.q || 0));
  for (const x of state.pot) if (x) add(x.type, 2 ** (x.q || 0));
  for (const m of state.market) if (m.stock > 0) add(m.type, m.stock);
  return units;
}
function dishesToday(taste, minQ = 0) {
  const units = portionsNow(), need = 2 ** minQ;
  return unlockedRecipes().filter(r => recipeTastes(r).includes(taste) &&
    (r.ingredients.every(i => (units.get(i) || 0) >= need)
      || state.dishes.filter(d => d.recipeId === r.id).reduce((n, d) => n + 2 ** d.q, 0) >= need));
}
function pickOrderDish(taste, minQ = 0) {
  const today = dishesToday(taste, minQ);
  const fits = today.length ? today : unlockedRecipes().filter(r => recipeTastes(r).includes(taste));
  return fits.length ? pick(fits) : null;
}

// A new customer of this type (Economy sheet, see starOdds / demandOdds / rollBudget): their own minimum
// stars and budget, and 1-3 demands: 1 = a taste; 2 = + an ingredient they'd like (bonus); 3 = + an
// ingredient they won't eat (a dish with it gets half price). The liked and the disliked ones come from
// one dish of that taste the player can make today (pickOrderDish), so that dish meets the whole order.
// `replaced`: the customer just swapped away (↻). The new one never repeats their order (Economy sheet
// of 12/10, "Double Exclusion"): another taste (CUSTOMER_REFRESH_EXCLUDE_TASTE) and, if they wanted an
// ingredient, not that one (CUSTOMER_REFRESH_EXCLUDE_WANTED_INGREDIENT). Only that customer counts, not
// earlier swaps; type and minimum stars are rolled as usual (the sheet's EXCLUDE_TYPE / _STAR_LEVEL = 0).
function makeCustomer(type, roll, replaced = null) {
  const demands = pickWeighted(demandOdds(type));
  const notTaste = replaced && econ("CUSTOMER_REFRESH_EXCLUDE_TASTE", 0) === 1 ? replaced.taste : null;
  const notWant = replaced && econ("CUSTOMER_REFRESH_EXCLUDE_WANTED_INGREDIENT", 0) === 1 ? replaced.want : null;
  const tastes = openTastes().filter(x => x !== notTaste);
  let choices = tastes.length ? tastes : openTastes();
  // their stars first: the order takes a taste with a dish the player can make today at those stars (see dishesToday;
  // since 12/12 night for every order, a taste alone too). If no taste has one at the stars rolled, they ask for fewer
  // stars, never fewer than the fewest their type asks for now (a Food Critic stays at 2★ or more).
  let minQ = pickWeighted(starOdds(type)) - 1;
  const floor = Math.max(0, lowestStarIdx(type));
  while (minQ > floor && !choices.some(x => dishesToday(x, minQ).length)) minQ--;
  if (choices.some(x => dishesToday(x, minQ).length)) choices = choices.filter(x => dishesToday(x, minQ).length);
  const taste = pick(choices);
  const order = demands >= 2 ? pickOrderDish(taste, minQ) : null;
  const wants = order ? order.ingredients.filter(i => i !== notWant) : []; // a dish has two different foods
  const want = wants.length ? pick(wants) : null;
  let dislike = null;
  if (demands >= 3 && order) {
    const others = state.unlocked.filter(k => !order.ingredients.includes(k));
    if (others.length) dislike = pick(others);
  }
  return { id: newId(), type, roll, minQ, budget: rollBudget(type, minQ + 1, { taste, want, dislike }),
    demands, taste, want, dislike, look: pickLook(type) };
}

// ---------- swapping a customer (Economy sheet CUSTOMER_REFRESH_*) ----------
// Send one waiting customer away and ring in a replacement at the same spot. The first swap each
// day is free, then each costs CUSTOMER_REFRESH_COST_INCREMENT more (0, 2, 4, ...). Fees come out of
// coins only (never Total Sales), and a swap is not a sale.
function refreshEnabled() { return econ("CUSTOMER_REFRESH_ENABLED", 0) === 1; }
function refreshCost() { return econ("CUSTOMER_REFRESH_INITIAL_COST", 0) + state.refreshesToday * econ("CUSTOMER_REFRESH_COST_INCREMENT", 2); }
function refreshAffordable() {
  const limit = econ("CUSTOMER_REFRESH_DAILY_LIMIT", 0); // 0 = no limit
  return refreshEnabled() && state.coins >= refreshCost() && (limit === 0 || state.refreshesToday < limit);
}
function canRefresh() { return refreshAffordable() && !state.over && !customerRolling && !seasoning; }
function refreshCustomer(id) {
  const slot = state.counter.findIndex(c => c && c.id === id);
  if (slot < 0 || !canRefresh()) return;
  const c = state.counter[slot], cost = refreshCost();
  state.coins -= cost;
  state.refreshesToday++;
  if (state.refreshesToday === 3) figEvent("swap3"); // (手办互动)
  // a tasting request goes with its customer, and no new one comes today (the user's spec, 12/13 evening)
  if (liveTasting(c)) { endTasting(c, "cancelled", "swap"); toast(t("tastingSwapped")); }
  logAction("refresh_customer", { customer: c.type, minStars: qName(c.minQ), taste: c.taste, want: c.want || "",
    dislike: c.dislike || "", cost });
  leaveText.set(c.id, { mood: "", kind: "swap" });
  state.counter[slot] = null;
  sfx.pop();
  render();
  rollForCustomer(slot, c);
}
// The ↻ button on each waiting customer shows the next swap's price.
function updateRefreshButtons() {
  const cost = refreshCost(), ok = canRefresh();
  const price = cost === 0 ? t("refreshFree") : t("refreshCost", { n: cost });
  for (const c of state.counter) {
    const b = c && slipNodes.has(c.id) && slipNodes.get(c.id).querySelector(".swap-corner");
    if (!b) continue;
    b.innerHTML = "";
    const curl = el("span", "curl");
    curl.append(el("span", "curl-art"), el("span", "curl-icon", "↻"));
    // UI brief v7 (14.15): what a swap costs, small, next to the curl and saying what it is for
    // (on a phone's narrow slip only the price: "Free" / "2" and a coin; the curl's ↻ says it is a swap)
    const costTag = el("span", "swap-cost", cost === 0 ? t(portrait ? "refreshFree" : "swapFree")
      : portrait ? String(cost) : t("swapCostN", { n: cost }));
    if (cost > 0) costTag.appendChild(uiImg(D.ui.coin));
    b.append(curl, costTag);
    b.disabled = !ok;
    // (the price in words: the tag above was named price too and its element ended up here, so a screen reader said
    // "[object HTMLSpanElement]": 12/13 playtest)
    b.title = t("refreshTitle", { name: guestName(c), cost: price });
    b.setAttribute("aria-label", b.title);
  }
}

// (No closing early: the user took it out after the 2026-12-04 playtest; the Economy sheet has
// EARLY_CLOSE_ALLOWED = 0 since 12/10. A day ends after CUSTOMERS_SERVED_PER_DAY sales.)

// The line under the bell, kept as data so it can be redrawn in the other language. Before the shop opens it
// says that the market still has its regular prices. (It showed the customer die's roll until 12/10.)
let rollCaption = null;
function setRollCaption(key, n, type) { rollCaption = key ? { key, n, type } : null; drawRollCaption(); }
function drawRollCaption() {
  $("roll-caption").textContent = rollCaption ? t(rollCaption.key, { n: rollCaption.n, name: typeName(rollCaption.type) })
    : state && !state.shopOpen && !state.over && DAYTIME_MARKUP > 0 ? t("morningCaption", { pct: MARKUP_PCT }) : "";
}

// Ring in one of today's customers, or (targetSlot) a replacement for `replaced`, who was swapped away.
// One press of the bell, one customer right away (the user, 12/10: "删除摇骰子等人进来这个操作，要等待的时间
// 太长了" / "就点一下铃铛进一个人"): no die to watch. The type is still drawn with the die's odds
// (D.customerRollTable: 1-3 Student, 4-5 Regular, 6 Food Critic), a locked type drawn again on the spot.
function rollForCustomer(targetSlot = null, replaced = null) {
  const swap = targetSlot !== null;
  if (swap ? state.over || state.counter[targetSlot] !== null : !canRollCustomer()) return;
  // A player's very first ring while the 早市 tip ("记得开门前囤货") is still unread (waiting behind the welcome, say):
  // that tip comes now and the shop stays shut; the next ring opens it (12/13 playtest: the tip only came after the
  // first ring, when the market was already 50% dearer, and it covered the first customer's order)
  if (!swap && !state.shopOpen && DAYTIME_MARKUP > 0 && !tipsSeen.has("buy") && !(tipActive && tipActive.key === "buy")) {
    showTip("buy", BUY_TIP_AT);
    if (promoteTip("buy")) return;
  }
  if (!state.shopOpen) openShop(); // the first bell of the day opens the shop
  const rerolls = [];
  let roll, type;
  for (let tries = 0; tries < 100; tries++) {
    roll = rollD6();
    type = D.customerRollTable.find(r => roll >= r.min && roll <= r.max).type;
    if (state.openCustomers.includes(type)) break;
    rerolls.push(roll);
  }
  const c = makeCustomer(type, roll, swap ? replaced : null);
  if (!swap) offerTasting(c); // (a swapped-in customer never brings a tasting request: the user's spec, 12/13 evening)
  const at = swap ? targetSlot : state.counter.indexOf(null);
  state.counter[at] = c;
  if (!swap) state.spawnedToday++; // a swapped-in customer takes the place of the one who left
  logAction("customer_arrives", { roll, customer: type, minStars: qName(c.minQ), budget: c.budget, demands: c.demands,
    taste: c.taste, want: c.want || "", dislike: c.dislike || "", look: c.look, rerolled: rerolls.join("|"), swap,
    tasting: c.tasting ? c.tasting.theme : "" });
  if (type === "critic") figEvent("critic"); // (手办互动)
  render();
  if (type === D.stageCustomer && !state.log.some(l => l.action === "customer_arrives" && l.customer === type && l !== state.log[state.log.length - 1])) {
    showTip("critic", "#scene-panel", "center");
  }
  if (c.minQ > 0) mergeTipWhenUseful(true); // (a customer who wants 2★ or more: merging is how to get there)
  checkStuck(); // a full counter of picky customers can end the game
}

// ---------- dice ----------
// A six-sided die drawn as a 3x3 grid of pips.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const ROLL_TICKS = 12, TICK_MS = 70;

function drawDie(node, n) {
  node.innerHTML = "";
  node.className = node.className.replace(/\bv\d\b|\btumbling\b|\blanded\b/g, "").trim() + " v" + n;
  for (let i = 0; i < 9; i++) node.appendChild(el("div", PIPS[n].includes(i) ? "pip on" : "pip"));
}

// Tumble through random faces, land on the real roll, then call onDone(roll). `fixed`: the face it lands on (a lucky
// seasoning ticket's sure success, 12/15), else a fair roll.
function animateRoll(node, onDone, fixed = 0) {
  const roll = fixed || rollD6();
  let tick = 0;
  const timer = setInterval(() => {
    drawDie(node, tick < ROLL_TICKS ? rollD6() : roll);
    node.classList.add(tick < ROLL_TICKS ? "tumbling" : "landed");
    if (tick < ROLL_TICKS && tick % 2 === 0) sfx.tick();
    if (tick++ >= ROLL_TICKS) {
      clearInterval(timer);
      setTimeout(() => onDone(roll), 350);
    }
  }, TICK_MS);
}

// ---------- Push-Your-Luck Seasoning ----------
// Roll for a ready dish: SEASON_MIN_ROLL or higher adds that attempt's bonus to its price,
// anything lower destroys the whole dish (customers are not affected).
const SEASON_RESULT_MS = 1300; // how long the result stays on screen
let seasoning = false;

// opts.ticket: a lucky seasoning ticket (a bag reward, 12/15) is used for this attempt: it succeeds for sure
// (SEASON_TICKET_SUCCESS), still using one of the dish's attempts.
function season(dishId, opts = {}) {
  const dish = state.dishes.find(d => d.id === dishId);
  if (seasoning || !dish || dish.seasonUsed >= SEASON_MAX || dish.jarRetry || state.over) return;
  if (opts.ticket && !itemCount("seasonTicket")) return;
  seasoning = true;
  if (opts.ticket) { addItem("seasonTicket", -econ("ITEM_USE_COST", 1)); logAction("season_ticket", { dish: dish.recipeId }); }
  rollSeason(dish, opts.ticket ? "ticket" : "roll");
}
// One roll for a dish: "roll" (a seasoning attempt), "ticket" (an attempt with a lucky ticket: sure to succeed), or "jar"
// (a retry paid with the Lucky Seasoning Jar after a failed roll: the same attempt, none used). A failure with the jar
// unlocked waits for the player (askJar) instead of ruining the dish at once.
function rollSeason(dish, how, fee = 0) {
  const r = recipeById(dish.recipeId);
  const overlay = $("season-overlay");
  $("season-dish").innerHTML = "";
  $("season-dish").appendChild(dishArt(r, dish.q));
  $("season-caption").textContent = t(how === "jar" ? "jarRolling" : how === "ticket" ? "ticketRolling" : "seasonRolling", { name: dishName(r) });
  $("season-caption").className = "";
  overlay.classList.remove("hidden");
  const game = state;
  const sure = how === "ticket" && Math.random() < econ("SEASON_TICKET_SUCCESS", 1);
  animateRoll($("season-die"), roll => {
    if (state !== game) return; // another game was loaded meanwhile
    if (how !== "jar") dish.seasonUsed++;
    const ok = roll >= SEASON_MIN_ROLL;
    const bonus = seasonBonusFor(dish.seasonUsed, dish.price), before = dish.price;
    const capped = !ok && toolOwned("jar") && jarLeft(dish) <= 0; // (a 3★ dish's jar retries all used: 12/18)
    const jarNext = !ok && toolOwned("jar") && !capped ? (how === "jar" ? (dish.jarRetry || 1) + 1 : 1) : 0;
    if (ok) {
      dish.seasonBonus += bonus;
      dish.price += bonus;
      delete dish.jarRetry;
    } else if (jarNext) dish.jarRetry = jarNext; // (waits on the tray: pay to roll again, or let it go)
    else state.dishes = state.dishes.filter(d => d !== dish);
    logAction(how === "jar" ? "jar_retry" : "season", { dish: r.id, stars: dish.q + 1, attempt: dish.seasonUsed, roll, ticket: how === "ticket", fee,
      jarUsed: dish.jarUsed || 0,
      result: ok ? "success" : jarNext ? "failed" : "ruined", priceAfter: ok ? dish.price : 0, lostPrice: ok || jarNext ? 0 : dish.price });
    dish.okRun = ok ? (dish.okRun || 0) + 1 : 0; // (手办互动; a failure counts when it is final: no jar, or the jar let go)
    dish.lastRoll = roll;
    figEvent([...(ok ? [...(dish.okRun === 2 ? ["seasonOk2"] : []), "seasonOk"]
      : jarNext ? [] : [...(dish.q >= 2 ? ["season3Fail"] : []), ...(roll === 1 ? ["seasonOneFail"] : []), "seasonFail"]),
      ...(how === "jar" ? ["jarRetry"] : []), ...(how === "ticket" ? ["seasonTicket"] : [])]);
    saveGame(); // the roll counts now, before the result is shown (closing the page can't undo it)
    $("season-caption").textContent = ok
      ? t("seasonOk", { n: roll, bonus, price: dish.price })
      : t(jarNext ? "seasonFailJar" : capped ? "seasonFailJarCap" : "seasonFail", { n: roll, max: jarCap(dish) });
    $("season-caption").className = ok ? "ok" : "bad";
    const p = stageXY($("season-dish"));
    if (ok) { sfx.success(); sparkle(p.x, p.y, 16, 130); } else { sfx.fail(); puff(p.x, p.y, 9); if (!jarNext) faceAll("disgust", FACE_MS); }
    setTimeout(() => {
      overlay.classList.add("hidden");
      if (state !== game) return;
      if (jarNext && state.dishes.includes(dish)) return askJar(dish); // (seasoning stays on until the jar is settled)
      seasoning = false;
      render(null, ok ? dish.id : null);
      if (ok) { showSeasoned(dish, before, bonus); setTimeout(() => nudgeSeason(selectedDishObj()), 1900); }
      if (!ok) checkStuck();
    }, SEASON_RESULT_MS);
  }, sure ? SEASON_MIN_ROLL + Math.floor(Math.random() * (7 - SEASON_MIN_ROLL)) : 0);
}

// UI brief v7 (15.2): the customers at the counter see a dish ruined: their disgusted face for a moment
function faceAll(mood, ms) {
  for (const c of state.counter) if (c) faceFor(c, mood, ms);
}
// one customer's face for a moment (also when they refuse a dish), then their waiting face again
function faceFor(c, mood, ms) {
  const node = guestNodes.get(c.id);
  if (!node) return;
  setFace(node, c, mood);
  setTimeout(() => { if (guestNodes.get(c.id) === node && !node.classList.contains("leaving")) setFace(node, c, "wait"); }, ms);
}
// The most any customer who would accept this dish could pay: customers at the
// counter if any accept it, otherwise the best a customer of an open type could have.
function topBudgetFor(dish) {
  const here = state.counter.filter(c => c && takesDish(dish, c)).map(c => c.budget);
  if (here.length) return { n: Math.max(...here), atCounter: true };
  const open = state.openCustomers.map(type => maxBudgetOf(type, dish.q)).filter(n => n !== null);
  return open.length ? { n: Math.max(...open), atCounter: false } : null;
}

// Economy sheet of 12/11 ("Confirmed game and settlement rules"): some numbers depend on the order's tier, the
// customer type and the minimum stars they ordered (never the stars of the dish offered): the sheet's
// <PREFIX>_<TYPE>_<n>_STAR if it has one, else <PREFIX>_<TYPE>, e.g. INGREDIENT_MATCH_MARKUP_REGULAR_2_STAR,
// FULL_MATCH_REWARD_REGULAR, MISSING_INGREDIENT_MULTIPLIER_FOOD_CRITIC.
function econFor(prefix, cust, fallback) {
  const k = typeKey(cust.type);
  return econ(`${prefix}_${k}_${cust.minQ + 1}_STAR`, econ(`${prefix}_${k}`, fallback));
}
// Why this customer would refuse the dish, or "" if they'd take it. Everyone refuses too few stars; per the 12/11
// sheet Food Critics also refuse a dish with the food they won't eat (<TYPE>_REJECT_DISLIKED_INGREDIENT) and one
// with neither their taste nor the food they'd like (<TYPE>_REJECT_NEITHER_MATCH). A refused dish stays on the tray:
// no sale, no coins, and the customer keeps waiting.
function refusalOf(dish, cust) {
  if (dish.q < cust.minQ) return "stars";
  const r = recipeById(dish.recipeId), k = typeKey(cust.type);
  if (cust.dislike && r.ingredients.includes(cust.dislike) && econ(k + "_REJECT_DISLIKED_INGREDIENT", 0) === 1) return "dislike";
  if (econ(k + "_REJECT_NEITHER_MATCH", 0) === 1 && !dishTastes(dish).includes(cust.taste)
    && !(cust.want && r.ingredients.includes(cust.want))) return "neither";
  return "";
}
function takesDish(dish, cust) { return !refusalOf(dish, cust); }

// What a customer would pay for a dish, split into its parts, in the order of the Economy sheet ("Settlement order"):
//  1. refused (refusalOf): nothing;
//  2. the food they'd like is in the dish: this customer's quote is the dish's price + INGREDIENT_MATCH_MARKUP_<tier>
//     (Student 1, Regular 1★ 2 / 2★ 3, Critic 2★ 4 / 3★ 6), even with the wrong taste; the dish keeps its price;
//  3. times a multiplier, rounded down: wrong taste, or a food they won't eat, MISMATCH_MULTIPLIER (½); their taste
//     without the food they'd like MISSING_INGREDIENT_MULTIPLIER_<type> (Student 1, Regular 0.8, Critic 0.7); else 1;
//  4. what is left is cut to their budget;
//  5. outside the budget: FULL_MATCH_REWARD_<tier> (Student 2, Regular 6, Critic 2★ 10 / 3★ 16) when the dish has their
//     taste AND the food they'd like and nothing they won't eat (an order with no liked food gets none);
//  6. outside the budget: the one-time first-sale (discovery) reward.
// Steps 3 and 4 in that order since the team's "smooth unlock" sheet of 12/13 (MISMATCH_BEFORE_BUDGET_CAP = 1: "先折扣后
// 封顶", applied on the user's "别的你看这个表格", 12/14): a half-price dish of 25 for a budget of 23 pays 12, where the
// sheets before it (MISMATCH_BEFORE_BUDGET_CAP = 0) cut 25 to 23 first and paid 11. 0 still gives the older order.
// The old taste tip and liked-food bonus are retired (TASTE_TIP, INGREDIENT_MATCH_BONUS = 0) and not paid.
// `level`: "full" (multiplier 1: the slip's red ✓, a happy face), "part" (0.8 / 0.7) or "half".
// `quote`: the price with the markup; `offer`: what is set against the budget (the quote, discounted first when the
// discount comes first); `steps`: the discount and the budget's cut in the order they apply ({ kind: "part" | "half" |
// "cap", from, to }), for the serve picker's bill.
function paymentFor(dish, cust) {
  const r = recipeById(dish.recipeId);
  const budget = cust.budget ?? budgetOf(cust.type, cust.minQ + 1);
  const tasteOk = dishTastes(dish).includes(cust.taste); // (with a taste the Flavor Infuser added, 12/15)
  const wantOk = !!cust.want && r.ingredients.includes(cust.want);
  const disliked = !!cust.dislike && r.ingredients.includes(cust.dislike);
  const refused = refusalOf(dish, cust);
  const half = econ("MISMATCH_MULTIPLIER", 0.5);
  const mult = !tasteOk || disliked ? half : cust.want && !wantOk ? econFor("MISSING_INGREDIENT_MULTIPLIER", cust, 1) : 1;
  const down = v => econ("MISMATCH_ROUND_DOWN", 1) === 1 ? Math.floor(v + 1e-9) : v;
  const discountFirst = econ("MISMATCH_BEFORE_BUDGET_CAP", 0) === 1;
  const settle = quote => discountFirst ? Math.min(down(quote * mult), budget) : down(Math.min(quote, budget) * mult);
  const payWith = markup => settle(dish.price + markup);
  const markup = wantOk ? econFor("INGREDIENT_MATCH_MARKUP", cust, 0) : 0;
  const pay = refused ? 0 : payWith(markup);
  const markupGain = refused ? 0 : pay - payWith(0); // what the liked food added (the budget may take some or all)
  // what the seasoning added to the dish's price, as paid (the budget may take some or all): the payment card's
  // "调味加价" line (the user, 12/12); the three parts always add up to pay
  const seasonGain = refused ? 0 : payWith(0) - settle(dish.price - (dish.seasonBonus || 0));
  const level = mult >= 1 ? "full" : mult > half ? "part" : "half";
  const quote = dish.price + markup, offer = discountFirst ? down(quote * mult) : quote, steps = [];
  if (!refused) {
    const cut = from => { if (from > budget) steps.push({ kind: "cap", from, to: budget }); return Math.min(from, budget); };
    if (discountFirst) { if (mult < 1) steps.push({ kind: level, from: quote, to: offer }); cut(offer); }
    else { const left = cut(quote); if (mult < 1) steps.push({ kind: level, from: left, to: pay }); }
  }
  const fullMatch = !refused && tasteOk && wantOk && !disliked;
  const reward = fullMatch ? econFor("FULL_MATCH_REWARD", cust, 0) : 0;
  const firstSale = !refused && !state.soldRecipes.includes(r.id) && (econ("DISCOVERY_INCLUDE_STARTERS", 1) === 1 || !r.knownAtStart);
  const discovery = firstSale ? econ("DISCOVERY_BONUS", 0) : 0;
  const extras = reward + discovery;
  const total = refused ? 0 : econ("REWARDS_OUTSIDE_BUDGET", 1) === 1 ? pay + extras : Math.min(pay + extras, budget);
  return { refused, match: !refused && level === "full", level, mult, tasteOk, wantOk, disliked, markup, markupGain, seasonGain,
    pay, reward, fullMatch, discovery, total, budget, quote, offer, steps };
}
function pctOf(p) { return Math.round(p.mult * 100); }
// 80% -> "八折", 70% -> "七折", 75% -> "七五折": the Chinese strings say a part price the way a shop does (the user, 12/12
// night: "折扣上菜不要叫上菜80% 要叫 八折卖出"); English keeps the percent
function zheOf(pct) { const d = "〇一二三四五六七八九"; return (pct % 10 ? d[Math.floor(pct / 10)] + d[pct % 10] : d[pct / 10]) + "折"; }
function partVars(p) { const pct = typeof p === "number" ? p : pctOf(p); return { pct, zhe: zheOf(pct) }; }

// mode "tasting": settled as the customer's tasting request (the user's spec, 12/13 evening), only with a dish that
// completes it (tastingQualifies); else the usual order, which ends a tasting request the customer had
function serve(dishId, slot, mode = "order") {
  const dish = state.dishes.find(d => d.id === dishId);
  const cust = state.counter[slot];
  if (state.over || !dish || !cust) return;
  const tasting = mode === "tasting";
  if (tasting && !tastingQualifies(dish, cust)) return;
  const recipe = recipeById(dish.recipeId);
  const node = guestNodes.get(cust.id);
  const why = tasting ? "" : refusalOf(dish, cust); // (the order's taste and foods don't apply to the request)
  if (why) {
    logAction("refusal", { customer: cust.type, dish: recipe.id, quality: qName(dish.q), needs: qName(cust.minQ), reason: why });
    toast(why === "dislike" ? t("refusedDislike", { customer: guestName(cust), name: ingName(cust.dislike) })
      : why === "neither" ? t("refusedNeither", { customer: guestName(cust), taste: tasteName(cust.taste), name: ingName(cust.want) })
      : t("refused", { customer: guestName(cust), q: qName(cust.minQ) }), true);
    sfx.refuse();
    for (const n of [node, slipNodes.get(cust.id)]) {
      if (n) { n.classList.remove("refuse"); void n.offsetWidth; n.classList.add("refuse"); }
    }
    faceFor(cust, "disgust", FACE_MS); // (my addition: the faces of v7 15.2 show a refusal too)
    return;
  }
  const p = tasting ? tastingPaymentFor(dish, cust) : paymentFor(dish, cust);
  const show = !!node && fxOn() && !reducedMotion();
  if (show && coinShown === null) coinShown = state.coins; // the counter counts up when the coins arrive (14.14)
  state.coins += p.total;
  if (econ("REWARDS_COUNT_AS_SALES", 1) === 1) state.earnedTotal += p.total;
  else state.earnedTotal += p.pay;
  state.coinsToday += p.total;
  // every sale marks its recipe sold (the first-sale reward is paid once; since 12/14 a sold recipe no longer completes a
  // tasting request either)
  if (!state.soldRecipes.includes(recipe.id)) state.soldRecipes.push(recipe.id);
  state.servedToday++;
  state.dishes = state.dishes.filter(d => d !== dish);
  state.counter[slot] = null;
  // a tasting request ends with the serve either way: done (its reward: a lucky bag, the team's sheet of 12/15; until then a
  // food for tomorrow's market), or over with the usual order
  if (tasting) { endTasting(cust, "done", "served"); grantBags(econ("TASTING_LUCKY_BAGS_PER_COMPLETION", econ("LUCKY_BAGS_PER_COMMISSION", 1))); }
  else if (liveTasting(cust) && endTasting(cust, "cancelled", "order") === "accepted") toast(t("tastingEnded", { name: guestName(cust) }));
  dropDeadTastings(); // (a dish that would have completed someone else's request, just sold)
  if (!tasting && p.level === "half") { state.halfToday = state.halfDay === state.day ? (state.halfToday || 0) + 1 : 1; state.halfDay = state.day; }
  figEvent([...(tasting ? ["tastingDone", "bagGot"] : []), ...(p.fullMatch ? ["perfect"] : []), // (手办互动)
    ...(!tasting && p.level === "half" ? [...(state.halfToday === 2 ? ["halfPrice2"] : []), "halfPrice"] : []),
    ...((p.steps || []).some(s => s.kind === "cap") ? ["overBudget"] : []), ...(state.servedToday >= CUSTOMERS_PER_DAY ? ["fifthGone"] : [])]);
  logAction("serve", { settled: tasting ? "tasting" : "order", customer: cust.type, look: cust.look || "", minStars: qName(cust.minQ), budget: cust.budget, taste: cust.taste,
    want: cust.want || "", dislike: cust.dislike || "", dish: recipe.id, quality: qName(dish.q),
    price: dish.price, match: p.match, mult: p.mult, wantOk: p.wantOk, disliked: p.disliked, paid: p.pay,
    markup: p.markupGain, seasonGain: p.seasonGain, reward: p.reward, discovery: p.discovery, total: p.total });
  // UI brief v6 (14.14): no message or window; what they paid shows above them (showPayment). UI brief v7 (15.2,
  // 15.3): no speech bubble either: the customer's face is the reaction. Every successful serve gets the happy face
  // and a little hop, whatever the price (the user, 12/12 night: "上菜成功应该是开心的表情哦 有些角色并不是"; until then
  // only full price smiled, 八折 / 七折 kept the waiting face and half price looked disgusted). The slip's stamp and the
  // payment card still say what they paid.
  leaveText.set(cust.id, { mood: "happy", kind: "served", n: p.total, face: "happy", cust });
  const first = state.log.filter(l => l.action === "serve").length === 1, dayDone = state.servedToday >= CUSTOMERS_PER_DAY;
  const after = () => { // what used to follow at once: an unlock, the first-sale tip, the end of the day
    checkUnlocks();
    checkCritics();
    render();
    if (first) showTip("sales", "#road", "below");
    if (tasting) openBag(); // (the reward: a lucky bag, pick one of three; it may wait: 稍后再开)
    if (dayDone) startClosing();
    else checkStuck();
  };
  if (show) {
    const at = sceneXY(node);
    render();
    payingNow++;
    showPayment(at, +node.dataset.head || at.y, recipe, dish, p, cust, () => { payingNow = Math.max(0, payingNow - 1); after(); });
  } else {
    bumpCoins();
    after();
  }
}

// ---------- popups ----------
// Popups are queued so several things that happen at once (an unlock and the
// end of the day, say) are shown one after another.
// opts: { title, art (DOM node), lines: [text], list: [text], sub, body, button, onClick, cancel, onCancel, celebrate }
const modalQueue = [];

function showModal(opts) {
  modalQueue.push(opts);
  if (modalQueue.length === 1) openNextModal();
}

function openNextModal() {
  const opts = modalQueue[0], m = $("modal");
  // (beside: the card leaves the market in sight, placeBeside; dismiss: a click outside the card closes it, like its button)
  m.classList.toggle("beside", !!(opts && opts.beside));
  if (!(opts && opts.beside)) m.style.padding = "";
  m.onclick = opts && opts.dismiss ? e => { if (e.target === m && modalQueue[0] === opts) closeModal(); } : null;
  if (!opts) return m.classList.add("hidden");
  const card = $("modal-card");
  card.innerHTML = "";
  if (opts.custom) { // a pop-up that lays itself out (the day's summary); its own button calls done()
    card.className = "modal-card " + (opts.cardClass || "");
    card.appendChild(opts.custom(() => { modalQueue.shift(); if (opts.onClick) opts.onClick(); openNextModal(); }));
    $("modal").classList.remove("hidden");
    if (opts.fit) opts.fit();
    return;
  }
  card.className = "modal-card" + (opts.celebrate ? " celebrate" : "") + (opts.compact ? " compact" : "") + (opts.picker ? " picker" : "")
    + (opts.cardClass ? " " + opts.cardClass : "");
  const h1 = el("h1", "", opts.titleNode ? "" : opts.title);
  if (opts.titleNode) h1.appendChild(opts.titleNode()); // (a title with more than words: the picker's type stamp)
  card.appendChild(h1);
  if (opts.art) {
    const wrap = el("div", "big-art");
    wrap.appendChild(opts.art);
    card.appendChild(wrap);
  }
  if (opts.sub) card.appendChild(starred(el("p", "sub"), opts.sub));
  if (opts.body) card.appendChild(opts.body);
  for (const line of opts.lines || []) card.appendChild(starred(el("p"), line)); // (a "★" is the game's star)
  if (opts.list) {
    const ul = el("ul", "lines");
    for (const line of opts.list) ul.appendChild(starred(el("li"), line));
    card.appendChild(ul);
  }
  card.appendChild(el("br"));
  const btn = el("button", "btn big " + (opts.buttonClass || "red"), opts.button || t("ok"));
  btn.onclick = () => {
    modalQueue.shift();
    if (opts.onClick) opts.onClick();
    openNextModal();
  };
  card.appendChild(btn);
  if (opts.cancel) { // e.g. "Keep cooking" next to "Close now"
    const no = el("button", "btn gold big", opts.cancel);
    no.onclick = () => { modalQueue.shift(); if (opts.onCancel) opts.onCancel(); openNextModal(); };
    card.insertBefore(no, btn);
  }
  if (opts.picker) { // UI brief v7 (14.16): everything on the menu paper, inside the wooden frame
    const paper = el("div", "picker-paper");
    paper.append(...card.childNodes);
    card.appendChild(paper);
  }
  $("modal").classList.remove("hidden");
  if (opts.fit) opts.fit(); // (fitStage calls it again when the window changes)
}

// ---------- unlocks, days, end of game ----------

// The next ingredient to unlock, drawn at random from this game's pool among those with a
// partner the player already has (every pool ingredient pairs with a starter, so this is the
// same draw the unlock would make; drawing it early lets the road show it).
function drawNextUnlock() { return drawUnlockAfter([]); }
// The same draw for the unlock after the ones already queued (as if they had unlocked).
function drawUnlockAfter(queued) {
  const have = [...state.unlocked, ...queued];
  const remaining = state.pool.filter(k => !have.includes(k));
  if (!remaining.length) return null;
  const eligible = remaining.filter(k => D.recipes.some(r => r.ingredients.includes(k) &&
    r.ingredients.every(i => i === k || have.includes(i))));
  return pick(eligible.length ? eligible : remaining);
}
// The road shows the next ROAD_SHOW unlocks (UI brief 12/10), so they are drawn ahead, in order, each by the
// same rule. upcoming[0] is nextUnlock. A save from before 12/10 has only nextUnlock: the rest are drawn now.
const ROAD_SHOW = 4; // the next ingredient + 3 dark silhouettes; the rest are a "+N"
function upcomingUnlocks() {
  let q = (state.upcoming || []).filter(k => state.pool.includes(k) && !state.unlocked.includes(k));
  const next = state.nextUnlock;
  if (next && state.pool.includes(next) && !state.unlocked.includes(next)) q = [next, ...q.filter(k => k !== next)];
  q = q.filter((k, i) => q.indexOf(k) === i);
  while (q.length < ROAD_SHOW) {
    const k = drawUnlockAfter(q);
    if (!k) break;
    q.push(k);
  }
  state.upcoming = q;
  state.nextUnlock = q[0] || null;
  return q;
}

// Unlocks (the Economy sheet's unlock candidate of 12/13, "解锁方式有修改"; the numbers since 12/14 from the team's
// "smooth unlock" sheet: sales 23, 85, 175 … 1230, 1350, recipes 2 for stages 1-6, 3 for 7-12, 4 for 13-15, 5 for 16-17):
// stage k needs both Total Sales of
// UNLOCK_THRESHOLD_k and UNLOCK_NEW_RECIPES_k recipes discovered since the last unlock (state.unlockBaseline: the
// recipes counted so far, the ones known at the start plus each unlocked stage's need). With UNLOCK_ALLOW_FEWER_RECIPES the recipe target is never more than the
// recipes still to find with the foods unlocked so far, and none left asks for none: so stage 1 needs sales only (the
// four starters make just the two recipes known at the start). Recipes found beyond a target, while the sales are still
// short, count towards the next stage (the user, 12/13: "新菜做完了 但是销售额没到，在这期间新做出来的菜 得计入下一阶段吧？";
// they were lost until then): an unlock moves the baseline on by the recipes that stage needed, not to all known.
function knownInPool() { return state.knownRecipes.filter(id => state.poolRecipes.includes(id)).length; }
function possibleNow() { return state.poolRecipes.filter(id => recipeById(id).ingredients.every(i => state.unlocked.includes(i))).length; }
function stageNeeds() {
  const stage = state.unlockOrder.length;
  if (stage >= THRESHOLDS.length) return null;
  const base = Number.isFinite(state.unlockBaseline) ? state.unlockBaseline : knownInPool();
  let recipes = RECIPE_TARGETS[stage] || 0;
  if (econ("UNLOCK_ALLOW_FEWER_RECIPES", 1) === 1) recipes = Math.min(recipes, Math.max(0, possibleNow() - base));
  return { stage, from: stage > 0 ? THRESHOLDS[stage - 1] : 0, sales: THRESHOLDS[stage], recipes, base,
    found: Math.max(0, knownInPool() - base) };
}
function stageReady(n) { return !!n && state.earnedTotal >= n.sales && n.found >= n.recipes; }
// The final clue (12/13 sheet, SECOND_INGREDIENT_TASTE_HINT): once every food of the game is unlocked, the recipe book's
// To explore view gives the taste of the unknown food of each recipe still to find (never its name).
function tasteClueOn(data = state) {
  return econ("SECOND_INGREDIENT_TASTE_HINT", 0) === 1 && !!data.pool && data.pool.every(k => data.unlocked.includes(k));
}

// Called after every sale and every discovery; after an unlock the loop checks the next stage at once. Returns how many
// ingredients it unlocked.
function checkUnlocks() {
  let n, count = 0;
  while (stageReady(n = stageNeeds())) {
    const type = state.nextUnlock && !state.unlocked.includes(state.nextUnlock) ? state.nextUnlock : drawNextUnlock();
    if (!type) break;
    const taste = D.ingredients[type].taste;
    const newTaste = !openTastes().includes(taste); // customers may now ask for it
    if (!roadHold) roadSnap = roadView(); // the road waits until the celebration is closed, then moves on
    roadSnap.progress = 1;
    roadHold++;
    state.unlocked.push(type);
    state.unlockOrder.push(type);
    // the last of this game's foods: tasting requests start tomorrow (the user's spec, 12/13 evening)
    if (state.pool.every(k => state.unlocked.includes(k))) state.allUnlockedDay = state.day;
    // (the recipes found beyond this stage's need count for the next one: UNLOCK_RECIPE_CARRYOVER = 1, which the 12/13
    // smooth-unlock sheet made a key of what the game already did; 0 would drop them)
    state.unlockBaseline = econ("UNLOCK_RECIPE_CARRYOVER", 1) === 1 ? n.base + n.recipes : n.base + n.found;
    state.upcoming = (state.upcoming || []).filter(k => k !== type);
    state.nextUnlock = null;
    upcomingUnlocks();
    for (let i = 0; i < econ("UNLOCK_GIFT_UNITS", 1); i++) addIngredient(type, 0);
    // A newly unlocked type fills an unused market slot (never replaces one).
    const slots = marketLimited() ? econ("MARKET_SLOTS_PER_DAY", 6) : Infinity;
    const fillOn = econ("MARKET_FILL_EMPTY_ON_UNLOCK", 1) === 1;
    const filled = fillOn && state.market.length < slots;
    if (filled) { state.market.push({ type, stock: stockPerType(), anchor: false, fresh: true }); state.everOffered.push(type); }
    const lines = [t("unlockBody", { name: ingName(type), n: econ("UNLOCK_GIFT_UNITS", 1), taste: tasteName(taste) }),
      t(filled ? "unlockInMarket" : fillOn ? "unlockMarketFull" : "unlockMarketTomorrow")];
    if (newTaste) lines.push(t("unlockTaste", { taste: tasteName(taste) }));
    if (tasteClueOn()) lines.push(t("unlockAllClue")); // the last food: the recipe book's final clue turns on
    logAction("unlock", { ingredient: type, stage: state.unlockOrder.length, earnedTotal: state.earnedTotal,
      newRecipes: n.found, recipesNeeded: n.recipes, inMarket: filled, opensTaste: newTaste ? taste : "" });
    setTimeout(() => sfx.fanfare(), 200);
    showModal({ title: t("unlockTitle"), art: ingredientArt(type), sub: ingName(type), lines, celebrate: true,
      onClick: releaseRoad });
    if (state.unlockOrder.length === 1) showTip("season", [["#tray-detail .season-btn", "above"], ["#tray-area", "above"]]);
    count++;
  }
  return count;
}
// Food Critics (D.stageCustomer) come once Total Sales reach CUSTOMER_GROWTH_TRANSITION_SALES (53). Since the 12/13 sheet
// that no longer waits for an unlock (they came with the 2nd one, at 53 too, before). A popup says so when it happens.
function checkCritics(announce = true) {
  const type = D.stageCustomer;
  if (!type || state.openCustomers.includes(type) || state.earnedTotal < econ("CUSTOMER_GROWTH_TRANSITION_SALES", Infinity)) return;
  state.openCustomers.push(type);
  logAction("customers_open", { customer: type, earnedTotal: state.earnedTotal });
  if (!announce) return;
  const info = D.customerTypes[type];
  setTimeout(() => sfx.fanfare(), 200);
  // (the type pictures are old art on white: "white-bg" blends the white into the card)
  showModal({ title: t("criticOpenTitle"), art: artEl(info.art, typeName(type), info.color, 0, true), sub: typeName(type),
    lines: [t("unlockCustomer", { name: typeName(type) })], celebrate: true });
}

// Totals from the log for a filter (today, or the whole game).
function tally(entries) {
  const serves = entries.filter(l => l.action === "serve");
  const seasons = entries.filter(l => l.action === "season");
  return {
    served: serves.length,
    // full-match rewards (12/11 sheet; a game saved before it may also have the old taste tips and liked-food bonuses)
    rewards: serves.reduce((s, l) => s + (l.reward || 0) + (l.tip || 0) + (l.wantBonus || 0), 0),
    discovery: serves.reduce((s, l) => s + l.discovery, 0),
    discounted: serves.filter(l => (l.mult ?? (l.match ? 1 : 0.5)) < 1).length,
    seasonOk: seasons.filter(l => l.result === "success").length + entries.filter(l => l.action === "jar_retry" && l.result === "success").length,
    seasonBad: seasons.filter(l => l.result === "ruined").length + entries.filter(l => l.action === "jar_give_up").length,
    merges: entries.filter(l => l.action === "merge" || l.action === "merge_dish").length,
    misses: entries.filter(l => l.action === "cook" && l.result === "miss").length
  };
}

// Closing time (the user, 12/12: "第五位客人服务完不要直接进入下一天 得有时间采购囤货的物资"): after the day's last
// customer no one else comes, but the kitchen stays open: buy from today's market to stock up for tomorrow (food keeps
// overnight; still at the daytime price, as the sheet's markup holds from the first bell to the end of the day), cook,
// merge, season. A slip of its own in the middle of the order string says so; its button closes up for the day
// (endDay: the day's summary, then the next day). A save made now comes back to closing time; one made on the summary
// (state.dayEnded) comes back to the summary.
function closingTime() { return !!state && !state.over && !state.dayEnded && state.servedToday >= CUSTOMERS_PER_DAY; }
function startClosing() {
  if (state.dishes.length >= 2) figEvent("leftovers"); // (手办互动: dishes left at closing time)
  // Customers still waiting go home (none, normally: today's arrivals are all served by now).
  state.counter.forEach((c, i) => { if (c) { leaveText.set(c.id, { mood: "", kind: "closed" }); state.counter[i] = null; } });
  setSwapNudge(false);
  setBottomTab("market"); // time to stock up
  logAction("closing_time", { coins: state.coins, coinsToday: state.coinsToday });
  render();
  showTip("closing", "#market-panel", "right");
}
function renderClosing() {
  const on = closingTime();
  let sign = $("closing-slip");
  if (!on) { if (sign) sign.hidden = true; return; }
  if (!sign) { // made once, in the order string (resetTable takes away only the customers' .slip nodes)
    sign = el("div", "closing-slip");
    sign.id = "closing-slip";
    sign.hidden = true;
    const rows = el("div", "closing-rows");
    const btn = el("button", "btn red");
    btn.id = "close-day-btn";
    btn.type = "button";
    btn.addEventListener("click", closeUp);
    const words = el("div", "closing-words"); // (centred above the button, which keeps its place near the paper's foot)
    words.append(el("div", "closing-title"), el("div", "closing-text"), el("div", "closing-text"));
    rows.append(words, btn);
    sign.append(el("div", "closing-art"), rows, uiImg(D.ui.clothespin, "pin"));
    $("order-rail").appendChild(sign);
  }
  const [title, served, shop] = sign.querySelectorAll(".closing-title, .closing-text");
  title.textContent = t("closingTitle");
  served.textContent = t("closingServed", { n: CUSTOMERS_PER_DAY });
  // the stock-up line only while the market still has food (the user, 12/12: "市场里面没食材的时候不要提醒这一句")
  shop.textContent = state.market.some(m => m.stock > 0) ? t("closingShop") : "";
  $("close-day-btn").textContent = t("closeDay");
  sign.style.left = slotX((COUNTER_SLOTS - 1) / 2) + "%";
  if (sign.hidden) { // slides down onto the string, like a new order
    sign.hidden = false;
    sign.classList.remove("arriving");
    void sign.offsetWidth;
    sign.classList.add("arriving");
  }
}
function closeUp() { if (closingTime()) endDay(); }

function endDay() {
  state.dayEnded = true; // closing time is over: the summary, then the next day
  // Customers still waiting go home; the counter is empty for tomorrow.
  state.counter.forEach((c, i) => { if (c) { leaveText.set(c.id, { mood: "", kind: "closed" }); state.counter[i] = null; } });
  render();
  logAction("day_end", { coinsToday: state.coinsToday, served: state.servedToday });
  saveGame();
  showDaySummary();
}

// The day's summary ("第 X 天打烊"; the user's brief of 12/12, replacing section 16 of the UI brief); "Next day" starts
// tomorrow. Also shown again when a save left here is continued. Only the day's real numbers, from its log as before:
// the income is what the customers paid today (coinsToday: rewards included, swap fees not taken off: not a profit);
// the rewards in the grid are parts of it, shown once and never added to it again.
function showDaySummary() {
  const today = state.log.filter(l => l.day === state.day);
  const d = {
    day: state.day, income: state.coinsToday, x: tally(today), leftovers: state.dishes.length,
    newRecipes: logFinds(today).map(x => recipeById(x.dish)), // (cooked, or found in the mystery stew)
    unlocks: today.filter(l => l.action === "unlock").map(l => l.ingredient).filter(k => D.ingredients[k]),
    swaps: today.filter(l => l.action === "refresh_customer"),
    last: TEST_DAYS > 0 && state.day >= TEST_DAYS
  };
  // (until 12/15 a tasting request's reward, a food for the next morning's market, had to be picked before the next day
  // started; a lucky bag may wait)
  showModal({ cardClass: "day-sum", custom: done => buildDaySummary(d, done), fit: fitDaySummary,
    onClick: d.last ? () => endGame("days") : startNextDay });
}
// Like the reference picture, the whole card shows at once, with no scroll bar (the user, 12/12 night): on a short
// screen it is drawn smaller (every size in it is a multiple of --u), down to 60%; only below that would its middle scroll.
function fitDaySummary() {
  const card = $("modal-card");
  if (!card.classList.contains("day-sum")) return;
  card.style.removeProperty("--u");
  const px = parseFloat(getComputedStyle($("stage")).getPropertyValue("--px")) || 1;
  const body = card.querySelector(".sum-body");
  const natural = card.offsetHeight - body.clientHeight + body.scrollHeight + 76 * px; // (76: the sign above it + the margins)
  const room = $("modal").clientHeight;
  if (natural > room) card.style.setProperty("--u", (px * Math.max(0.6, room / natural)).toFixed(4) + "px");
}
// A stat icon (data/game_data.js ui.sumIcons); a missing picture leaves just the words, never a broken image.
function sumIcon(key, cls = "sum-icon") {
  const file = (D.ui.sumIcons || {})[key];
  if (!file) return null;
  const img = uiImg(file, cls);
  img.onerror = () => img.remove();
  return img;
}
// Laid out like the user's reference picture 2 (12/12: "这个界面不对 应该是参考图2"): a red "打烊啦" sign hanging over the
// card, "第 X 天" between gold flourishes, a gold band with a pile of coins and today's income in big red numbers; then a
// 2 x 3 table of the day's stats (an icon, the label, the number in red with its unit), a strip with the swaps, a gold
// panel with a digest of the dishes found today (and today's unlocks, if any), the dishes Jay takes in one quiet line,
// the restock note in a pill and a red "下一天 →", always in sight at the foot. No scroll bar: a short screen draws the
// card smaller (fitDaySummary).
function buildDaySummary(d, done) {
  const withIcon = (node, key, cls) => { const ic = sumIcon(key, cls); if (ic) node.prepend(ic); return node; };
  const html = (cls, key, vars) => { const n = el("span", cls); n.innerHTML = t(key, vars); return n; }; // numbers only
  const head = el("div", "sum-head");
  const sign = el("div", "sum-sign");
  sign.append(el("i", "sum-rope left"), el("i", "sum-rope right"), el("span", "sum-sign-board", t("sumSign")));
  const band = el("div", "sum-band");
  const pile = el("div", "sum-pile");
  for (let i = 0; i < 4; i++) pile.appendChild(uiImg(D.ui.coin, "sum-pile-coin c" + i));
  for (let i = 0; i < 3; i++) pile.appendChild(el("i", "sum-spark s" + i));
  const income = el("div", "sum-income");
  income.append(el("span", "sum-pill", t("sumIncome")), el("b", "sum-income-n", d.income), el("span", "sum-pill", t("sumCoins")));
  band.append(pile, el("i", "sum-band-rule"), income);
  head.append(sign, el("h1", "sum-title", t("sumDay", { n: d.day })), band);

  const body = el("div", "sum-body");
  // the day's business: always all six (0 too), so the table keeps its shape
  const table = el("div", "sum-table");
  const cell = (key, label, value, unit) => {
    const c = el("div", "sum-cell"), words = el("div", "sum-words"), v = el("div", "sum-value");
    v.append(el("b", "", value));
    if (unit) v.append(el("span", "sum-unit", unit));
    words.append(el("span", "sum-label", label), v);
    c.appendChild(words);
    return withIcon(c, key);
  };
  table.append(cell("served", t("sumServedShort"), d.x.served, t("unitDishes")), cell("perfect", t("sumPerfect"), d.x.rewards),
    cell("newDish", t("sumNewBonus"), d.x.discovery), cell("halfPaid", t("sumNotFullShort"), d.x.discounted, t("unitOrders")),
    cell("seasonOk", t("sumSeasonOk"), d.x.seasonOk, t("unitTimes")), cell("seasonBad", t("sumSeasonBad"), d.x.seasonBad, t("unitTimes")));
  body.appendChild(table);
  if (d.swaps.length) { // (no strip on a day without swaps)
    const strip = el("div", "sum-swaps");
    strip.append(withIcon(html("sum-swap-n", "sumSwapCount", { n: d.swaps.length }), "swap"), el("i", "sum-swap-rule"),
      html("sum-swap-cost", "sumSwapCost", { fees: d.swaps.reduce((s, l) => s + (l.cost || 0), 0) }));
    body.appendChild(strip);
  }
  // The dishes found today, as a digest (the user, 12/12 night: "固定弹窗＋新菜摘要"; the card never grows with the day's
  // finds): one dish, its picture and full name; two or three, a small picture and the name each in one compact row;
  // four or more, the first three and "另有 N 道 · 查看全部", which opens the whole list over the middle of the card
  // (not there by default). Today's unlocks under them, only when there are some (no more "今日解锁：无").
  const n = d.newRecipes.length;
  let unlockLine = null;
  if (d.unlocks.length) {
    unlockLine = el("div", "sum-unlocks");
    unlockLine.appendChild(el("span", "", t("sumUnlocked") + t("colon")));
    for (const k of d.unlocks) { const chip = el("span", "sum-chip"); chip.append(ingredientArt(k), el("span", "", ingName(k))); unlockLine.appendChild(chip); }
  }
  const dishItem = r => { const it = el("div", "sum-dish"); it.title = dishName(r); it.append(dishArt(r), el("span", "sum-dish-name", dishName(r))); return it; };
  let sheet = null, moreBtn = null;
  const openList = () => { // the whole list, over the stats and the digest; the card keeps its size and 下一天 its place
    if (!sheet) {
      sheet = el("div", "sum-sheet");
      sheet.setAttribute("role", "region");
      sheet.setAttribute("aria-label", t("sumNewDishesN", { n }));
      const top = el("div", "sum-panel-top"), back = el("button", "sum-more-btn back", t("sumLess"));
      back.type = "button";
      back.onclick = () => { sheet.hidden = true; moreBtn.focus(); };
      top.append(el("span", "sum-tag", t("sumNewDishesN", { n })), back);
      const list = el("div", "sum-dishes all");
      d.newRecipes.forEach(r => list.appendChild(dishItem(r)));
      sheet.append(top, list);
      body.appendChild(sheet);
    }
    body.scrollTop = 0;
    sheet.hidden = false;
    sheet.querySelector("button").focus();
  };
  if (n || unlockLine) {
    const panel = el("section", "sum-panel " + (n === 1 ? "one" : n ? "few" : "no-dish"));
    if (n === 1) {
      const r = d.newRecipes[0], words = el("div", "sum-panel-words");
      words.append(el("span", "sum-tag", t("sumNewDishes")), el("div", "sum-dish-name", dishName(r)));
      if (unlockLine) words.appendChild(unlockLine);
      panel.append(dishArt(r), words);
    } else if (n) {
      const top = el("div", "sum-panel-top");
      top.appendChild(el("span", "sum-tag", t("sumNewDishesN", { n })));
      if (n > 3) {
        moreBtn = el("button", "sum-more-btn", t("sumMoreDishes", { n: n - 3 }));
        moreBtn.type = "button";
        moreBtn.onclick = openList;
        top.appendChild(moreBtn);
      }
      const row = el("div", "sum-dishes n" + Math.min(n, 3));
      d.newRecipes.slice(0, 3).forEach(r => row.appendChild(dishItem(r)));
      panel.append(top, row);
      if (unlockLine) panel.appendChild(unlockLine);
    } else panel.appendChild(withIcon(unlockLine, "unlock", "sum-unlock-icon"));
    body.appendChild(panel);
  }
  // Jay takes the dishes nobody bought before the shop opens (leftoversCollected): one quiet line,
  // only when there are some
  if (leftoversCollected() && !d.last && d.leftovers) body.appendChild(withIcon(el("p", "sum-discard", t("sumDiscard", { n: d.leftovers })), "discard"));

  const foot = el("div", "sum-foot");
  if (!d.last) { // (in Chinese the note breaks only at its " · ": night of 12/13, a phone left "价" alone on a second line)
    const note = el("span", "sum-hint-text");
    t("sumRestock").split(" · ").forEach((piece, i) => { if (i) note.append(" · "); note.appendChild(el("span", "seg", piece)); });
    const hint = el("p", "sum-hint");
    hint.appendChild(note);
    foot.appendChild(withIcon(hint, "restock"));
  }
  const next = el("button", "btn red sum-next");
  next.type = "button";
  next.append(el("span", "", d.last ? t("seeResults") : t("nextDay")), el("span", "sum-arrow", "→"));
  next.onclick = done;
  foot.appendChild(next);
  const all = document.createDocumentFragment();
  all.append(head, body, foot);
  return all;
}

// Everything carries over except the market (new offer, new stock), today's customers and (data/game_data.js
// collectLeftoverDishes) the dishes nobody bought, which Jay takes away before the shop opens.
// Dishes nobody bought go overnight (the user, 12/11 night: "到了第二天没卖出去的菜会在开业前回收"); the team's sheet agrees
// since 12/14 (READY_DISH_CARRYOVER = 0, "Jay clears all unsold dishes"), which the game now reads, data/game_data.js
// collectLeftoverDishes only when the sheet has no such key.
function leftoversCollected() { return econ("READY_DISH_CARRYOVER", D.collectLeftoverDishes ? 0 : 1) === 0; }
function startNextDay() {
  // where the leftover dishes sit on the tray, for Jay's pickup (before render() redraws it without them)
  const leftovers = leftoversCollected() ? state.dishes.slice() : [];
  const spots = leftovers.map(d => { const n = document.querySelector(`#tray .tray-dish[data-id="${d.id}"]`); return n && stageXY(n); });
  if (leftovers.length) {
    state.dishes = [];
    selectedDish = null;
    dishPicked = false;
    logAction("leftovers_taken", { n: leftovers.length, dishes: leftovers.map(d => d.recipeId).join("|") });
  }
  state.day++;
  state.dayEnded = false;
  state.spawnedToday = 0;
  state.servedToday = 0;
  state.coinsToday = 0;
  if (econ("CUSTOMER_REFRESH_RESETS_DAILY", 1) === 1) state.refreshesToday = 0;
  state.stuckHinted = false;
  state.rescuesToday = 0; // (FREE_FALLBACK_MAX_PER_DAY: a new day, a new emergency rescue)
  state.shopOpen = false; // morning market: regular prices until the first bell
  setSwapNudge(false);
  logAction("day_start");
  makeMarket();
  const fair = fairMorning(); // the Temple Fair's morning roll (the shrine, 12/15)
  setBottomTab("market"); // the morning market
  setRollCaption(null);
  render();
  // (12/16: the shrine's tip on the second morning, after the first day's; the fair's the first morning one opens)
  if (state.day >= 2) showTip("shrine", SHRINE_TIP_AT);
  if (fair) { toast(t("fairOpenToast")); for (const id of ["shrine-btn", "shrine-spot"]) if ($(id)) bumpEl($(id)); showTip("fair", SHRINE_TIP_AT); }
  // Show that the market restocked: the new foods pop onto the shelf. (No message listing them and today's known
  // recipe any more: the shelf shows both. The user, 12/11: "每日新开业的时候 不要弹窗显示会做的菜和食材了 因为市场里都看得到")
  if (fxOn()) document.querySelectorAll("#shop .crate").forEach((c, i) => c.animate(
    [{ transform: "translateY(-24px) scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 420, delay: 200 + i * 90, easing: "cubic-bezier(.3,1.5,.5,1)", fill: "backwards" }));
  if (leftovers.length) collectLeftovers(leftovers, spots);
  checkStuck();
}

// The morning pickup (the user, 12/11 night: "到了第二天没卖出去的菜会在开业前回收，让jay骑车来收走"): the dishes are
// already gone from the game (and the save); this shows it: Jay rides in along the back to the door, yesterday's
// dishes fly from the tray onto his scooter, and he rides off; a message says how many. Bought food meanwhile waits
// for his next trip (trip is taken). With effects off, only the message.
function collectLeftovers(dishes, spots) {
  toast(t("leftoversTaken", { n: dishes.length }));
  if (!jayDelivers() || trip) return;
  const node = el("div", "jay");
  const img = uiImg(D.ui.delivery, "jay-img");
  node.append(img);
  node.style.left = "108%";
  const behind = behindCounter();
  if (behind) {
    const h = $("scene").clientHeight, line = h * (sceneUi("counterTopY") ?? 66) / 100;
    const tall = jayWidth() * (img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.914);
    node.style.bottom = Math.round(h - line - tall * JAY_HIDDEN) + "px";
  }
  $("scene").appendChild(node);
  const mine = trip = { items: [], node, dropped: true, game: tripGame, pickup: true };
  sfx.honk();
  void node.offsetWidth;
  node.classList.add("riding");
  node.style.left = (behind ? doorX() + 6 : JAY_STOP_X) + "%";
  setTimeout(() => {
    if (mine.game !== tripGame) return;
    node.classList.remove("riding");
    node.classList.add("stopped");
    const box = stageXY(img), fallback = stageXY($("tray"));
    dishes.forEach((d, i) => {
      const from = spots[i] || fallback, to = { x: box.x + 40, y: box.y - 10 };
      const f = uiImg(recipeById(d.recipeId).art, "fly-food");
      f.style.left = from.x + "px"; f.style.top = from.y + "px";
      $("fx").appendChild(f);
      f.animate([{ transform: "translate(0,0) scale(.9)", opacity: 1 },
                 { transform: `translate(${(to.x - from.x) / 2}px, ${Math.min(0, to.y - from.y) - 120}px) scale(1)`, opacity: 1, offset: .45 },
                 { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(.45)`, opacity: .3 }],
                { duration: 650, delay: i * 110, easing: "cubic-bezier(.4,0,.6,1)", fill: "backwards" }).onfinish = () => { f.remove(); sfx.pop(); };
    });
    setTimeout(() => {
      if (mine.game !== tripGame) return;
      node.classList.remove("stopped");
      node.classList.add("riding", "leaving");
      node.style.left = "-30%";
      setTimeout(() => {
        node.remove();
        if (trip === mine) trip = null;
        if (parcels.length && mine.game === tripGame) startTrip();
      }, RIDE_OUT_MS);
    }, 700 + dishes.length * 110);
  }, RIDE_IN_MS);
}

// ----- the loss check's search -----
// (12/17 night, the testers' fourth round: the search of 12/17 evening listed the converter's trades one by one and stopped
// at 3000 ways, at 4 trades when 5 kinds of food were missing and at 8 otherwise, and kept foods back by their count alone,
// so it missed ways: the first one at the 7331st, with 5 or 9 trades, two 1★ Avocados traded while a 2★ one cooks the last
// dish. It now counts every way by what it takes of each food, so nothing is cut off:)
//  - one kind of food at a time (coverUnits): which foods on hand go to which use, merged up where a use needs more stars,
//    the rest bought at 1★; every way is tried;
//  - the Ingredient Converter by how many trades go into and out of each kind of food, any number of them (one for each use
//    left and each Recharge Ticket), never trade by trade;
//  - a dish to merge: which ready dishes go in (only those: the tastes of the others don't count), which new ones are cooked
//    for the rest, and with the Flavor Infuser the customer's taste added to a plain one before the merge;
//  - the Mystery Stews by which recipes they find. Only this part can grow large: a search not finished at once goes on in
//    the background, a slice at a time, and the game ends only when it has finished with no way (followUpStuck).
const TOP_Q = QUALITY_COUNT - 1;
const NO_NEED = Array(2 * QUALITY_COUNT).fill(0);
// The fewest 1★ foods of one kind to buy so that each use gets one food. have[q]: the foods of that kind on hand of tier q
// (q + 1 stars); need[q]: uses that take one of tier q or more, need[QUALITY_COUNT + q]: uses that take one of exactly tier q
// (a new dish that must come out at exactly that tier for a merge, a stew's food, a trade's). A food goes to a use of its tier
// or, if more stars are fine, a lower one; or smaller ones merge up to the tier a use takes (two of a tier make one of the
// next), with bought 1★ foods making up the rest.
function coverUnits(have, need) {
  const memo = new Map();
  const go = (h, d) => {
    let t = -1, exact = false;
    for (let q = TOP_Q; q >= 0; q--) {
      if (d[QUALITY_COUNT + q]) { t = q; exact = true; break; }
      if (d[q]) { t = q; break; }
    }
    if (t < 0) return 0;
    const key = h.join(",") + "/" + d.join(",");
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const rest = d.slice();
    rest[exact ? QUALITY_COUNT + t : t]--;
    let best = Infinity;
    for (let q = t; q <= (exact ? t : TOP_Q); q++) if (h[q] > 0) { const h2 = h.slice(); h2[q]--; best = Math.min(best, go(h2, rest)); }
    const build = (q, h2, gap) => { // one of tier t from smaller foods (tier q and below); the gap bought as 1★ foods
      if (q < 0 || gap === 0) { best = Math.min(best, gap + go(h2, rest)); return; }
      for (let c = 0; c <= h2[q] && c * 2 ** q <= gap; c++) { const h3 = h2.slice(); h3[q] -= c; build(q - 1, h3, gap - c * 2 ** q); }
    };
    build(t - 1, h, 2 ** t);
    memo.set(key, best);
    return best;
  };
  return go(have, need);
}
// what a search knows: the foods on hand by kind and tier, the converter's numbers, and the coins worked out so far (kept for
// the next search while the foods, the market and its prices stay the same: they don't depend on the coins or the trades)
let lossCache = null;
function lossCtx(owned = foodsOnHand()) {
  const sig = owned.map(i => i.type + i.q).sort().join() + "|" + JSON.stringify(state.market) + "|" + state.shopOpen + "|" + state.unlocked.length;
  if (lossCache && lossCache.sig === sig && lossCache.st === state) return lossCache.ctx;
  const have = {};
  for (const i of owned) (have[i.type] || (have[i.type] = Array(QUALITY_COUNT).fill(0)))[Math.min(TOP_Q, i.q)]++;
  const ctx = { have, memo: new Map(), n: TOOL_BY.converter.units || 2, inQ: Math.min(TOP_Q, convQ()),
    outQ: Math.max(0, Math.min(TOP_Q, econ("CONVERTER_OUTPUT_STARS", 1) - 1)), outN: Math.max(1, econ("CONVERTER_OUTPUT_UNITS", 1)) };
  lossCache = { sig, st: state, ctx };
  return ctx;
}
// The coins one kind of food takes today: its uses (`need`, as coverUnits takes them), with m trades into it (each bringing
// outN foods of tier outQ) and s trades out of it (each taking n foods of tier inQ). Infinity: not enough in the market.
// kindTable(ctx, k, need)(m, s), worked out once each (m, s up to LOSS_W - 1 trades). (Only the cells asked for are kept:
// 12/17 night, a full 61 x 61 table for each kind and use made garbage enough for the browser's clean-up pauses to show.)
const LOSS_W = 61;
function kindTable(ctx, k, need) {
  const key = k + "|" + need.join(",");
  let t = ctx.memo.get(key);
  if (t) return t;
  const vals = new Map(), offer = state.market.find(x => x.type === k), price = marketPrice(k);
  t = (m, s) => {
    const i = m * LOSS_W + s, hit = vals.get(i);
    if (hit !== undefined) return hit;
    const h = (ctx.have[k] || Array(QUALITY_COUNT).fill(0)).slice(), d = need.slice();
    h[ctx.outQ] += m * ctx.outN;
    d[QUALITY_COUNT + ctx.inQ] += s * ctx.n;
    const u = coverUnits(h, d), v = !u ? 0 : offer && offer.stock >= u ? u * price : Infinity;
    vals.set(i, v);
    return v;
  };
  ctx.memo.set(key, t);
  return t;
}
// the coins for the foods of j trades taken from the kinds not in `skip` (best[j], j = 0..U; Infinity: not possible)
function tradeFeed(ctx, skip, U) {
  let best = Array(U + 1).fill(Infinity);
  best[0] = 0;
  for (const k of state.unlocked) {
    if (skip.includes(k)) continue;
    const next = best.slice(), tk = kindTable(ctx, k, NO_NEED);
    for (let s = 1; s <= U; s++) {
      const c = tk(0, s);
      if (c === Infinity) break;
      for (let j = 0; j + s <= U; j++) if (best[j] + c < next[j + s]) next[j + s] = best[j] + c;
    }
    best = next;
  }
  return best;
}
// The coins for recipe r's two foods, `nx` and `ny` (as coverUnits takes them), with up to U trades: into either food, from
// the other one or from any other kind (never both into and out of one kind: a trade straight from the one to the other
// does better). Stops at the first way within `limit`.
function pairCost(ctx, r, nx, ny, U, feed, limit) {
  const units = d => d.reduce((s, c, i) => s + c * 2 ** (i % QUALITY_COUNT), 0);
  const tx = kindTable(ctx, r.ingredients[0], nx), ty = kindTable(ctx, r.ingredients[1], ny);
  let best = tx(0, 0) + ty(0, 0);
  if (best <= limit || U <= 0) return best;
  const capX = Math.min(U, units(nx)), capY = Math.min(U, units(ny));
  for (let mx = 0; mx <= capX; mx++) for (let my = 0; my <= capY && mx + my <= U; my++) {
    const T = mx + my;
    if (!T) continue;
    for (let sx = 0; sx <= (mx ? 0 : my); sx++) for (let sy = 0; sy <= (my ? 0 : mx); sy++) {
      const o = feed[T - sx - sy];
      if (o === Infinity) continue;
      const c = o + tx(mx, sx) + ty(my, sy);
      if (c < best) { best = c; if (best <= limit) return best; }
    }
  }
  return best;
}
// the ways to split `units` one-star units into new dishes of tiers below `below` (counts by tier)
function tierSplits(units, below) {
  const out = [];
  const go = (t, left, cnt) => {
    if (t === 0) { out.push([left, ...cnt.slice(1)]); return; }
    for (let c = 0; c * 2 ** t <= left; c++) { const c2 = cnt.slice(); c2[t] = c; go(t - 1, left - c * 2 ** t, c2); }
  };
  if (below > 0) go(below - 1, units, Array(QUALITY_COUNT).fill(0));
  return out;
}
// The coins for new dishes of recipe r: `cnt[t]` dishes of exactly tier t each (to be merged), or with cnt null one dish of
// tier minQ or more. A dish has the lower tier of its two foods, so a dish of exactly tier t needs one of its foods at exactly
// tier t (either one: every split is tried) and the other at tier t or more.
function newDishCost(ctx, r, cnt, minQ, U, feed, limit) {
  const base = () => NO_NEED.slice();
  if (!cnt) { const n = base(); n[minQ] = 1; return pairCost(ctx, r, n, n.slice(), U, feed, limit); }
  let best = Infinity;
  const go = (t, nx, ny) => {
    if (best <= limit) return;
    if (t < 0) { best = Math.min(best, pairCost(ctx, r, nx, ny, U, feed, limit)); return; }
    for (let j = 0; j <= cnt[t]; j++) { // j of them with Food 1 at exactly tier t, the rest with Food 2
      const ax = nx.slice(), ay = ny.slice();
      ax[QUALITY_COUNT + t] += j; ax[t] += cnt[t] - j;
      ay[QUALITY_COUNT + t] += cnt[t] - j; ay[t] += j;
      go(t - 1, ax, ay);
    }
  };
  go(TOP_Q, base(), base());
  return best;
}
// Can the player still get a dish of at least `minQ` stars from what they own, the dishes on the tray and today's market, with
// the coins they have, at today's price? `takes(dish)`: only dishes that pass it (a dish is { recipeId, q, extraTastes }; an
// added taste never makes it refused); `coins`: what may be spent (less than all of it when a swap's fee or an offering comes
// first, see checkStuck); `owned`: the foods on hand (pantry + wok). `convUses`: Ingredient Converter trades (12/17 evening, the
// testers). `inf` ({ taste, fee } or null, 12/17 night): the Flavor Infuser may add that taste to one plain dish for the fee,
// before a merge too (the testers' fourth round). Every way counts: a ready dish; ready dishes merged (only those in the merge
// count for its added taste: the testers' fourth round); ready dishes and new ones merged; new ones alone.
function canMakeDish(minQ, takes = () => true, coins = state.coins, owned = foodsOnHand(), convUses = 0, inf = null) {
  const ctx = lossCtx(owned), U = Math.max(0, Math.min(convUses, 60));
  const taste = inf && unlockedTastes().includes(inf.taste) ? inf.taste : null;
  for (const r of D.recipes) {
    if (!state.poolRecipes.includes(r.id) || !r.ingredients.every(i => state.unlocked.includes(i))) continue;
    const plainOk = takes({ recipeId: r.id, q: minQ });
    const okWith = x => plainOk || takes({ recipeId: r.id, q: minQ, extraTastes: [x] });
    const fee = !plainOk && taste && !recipeTastes(r).includes(taste) && okWith(taste) ? inf.fee : null;
    const mine = state.dishes.filter(d => d.recipeId === r.id);
    for (const d of mine) if (d.q >= minQ && (takes(d) || (fee !== null && fee <= coins && !(d.extraTastes || []).length))) return true;
    const below = mine.filter(d => d.q < minQ);
    if (!plainOk && fee === null && !below.some(d => (d.extraTastes || []).some(okWith))) continue;
    if (dishWays(ctx, r, minQ, below, plainOk, okWith, fee, coins, U)) return true;
  }
  return false;
}
// Recipe r at minQ: some of the ready dishes below minQ (`below`, by groups of the same tier and added taste) merged with new
// ones cooked for the rest (their tiers adding up), or one new dish. The merged dish keeps one added taste, any one of those
// merged in (each merge keeps the taste of the dish dropped onto, else the other's); none only if none had one. With the
// infuser (`fee` not null), a new dish or a plain ready one in the merge can get the customer's taste first.
function dishWays(ctx, r, minQ, below, plainOk, okWith, fee, coins, U) {
  const full = 2 ** minQ, groups = [];
  for (const d of below) {
    const x = (d.extraTastes || [])[0] || null, g = groups.find(g => g.q === d.q && g.taste === x);
    if (g) g.n++; else groups.push({ q: d.q, taste: x, n: 1 });
  }
  let feed = null, found = false;
  const pick = (i, units, tastes, plainIn) => {
    if (found) return;
    if (i < groups.length) {
      const g = groups[i];
      for (let c = 0; c <= g.n && units + c * 2 ** g.q <= full && !found; c++)
        pick(i + 1, units + c * 2 ** g.q, c && g.taste ? [...tastes, g.taste] : tastes, plainIn || (c > 0 && !g.taste));
      return;
    }
    const missing = full - units, keep = plainOk || tastes.some(okWith);
    if (!keep && (fee === null || !(plainIn || missing > 0))) return;
    const limit = coins - (keep ? 0 : fee);
    if (limit < 0) return;
    if (!missing) { found = units > 0; return; }
    if (!feed) feed = U > 0 ? tradeFeed(ctx, r.ingredients, U) : [0];
    const ways = tierSplits(missing, minQ).map(c => [c]);
    if (!units) ways.unshift([null]);
    for (const [cnt] of ways) if (newDishCost(ctx, r, cnt, minQ, U, feed, limit) <= limit) { found = true; return; }
  };
  pick(0, 0, [], false);
  return found;
}
function foodsOnHand() { return [...state.inventory, ...state.pot.filter(Boolean)]; }
// The dishes on the tray as the counter could get them: each one, and each dish some of a recipe's dishes merge up into
// (their stars add up: 2^q one-star units each, to one dish of 2^Q), with the added taste it could keep: none only if none
// of them had one, else any one of theirs (a merged dish keeps one, the one of the dish dropped onto: mergeDishes). (12/17:
// the merged ones lost their added taste here; 12/17 evening, the testers' third round: two infused dishes merged seemed to
// have none.) The dishes are taken by groups of the same stars and added taste, so no tray is too full to try.
function readyCandidates() {
  const out = [...state.dishes], seen = new Set(), byRecipe = new Map();
  for (const d of state.dishes) {
    const x = (d.extraTastes || [])[0] || null, gs = byRecipe.get(d.recipeId) || [];
    const g = gs.find(g => g.q === d.q && g.taste === x);
    if (g) g.n++; else gs.push({ q: d.q, taste: x, n: 1 });
    byRecipe.set(d.recipeId, gs);
  }
  for (const [recipeId, gs] of byRecipe) {
    const go = (i, units, count, kept) => {
      if (i === gs.length) {
        const q = Math.log2(units);
        if (count < 2 || !Number.isInteger(q) || q > TOP_Q) return;
        for (const x of kept.length ? kept : [null]) {
          const key = recipeId + "|" + q + "|" + x;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(x ? { recipeId, q, extraTastes: [x] } : { recipeId, q });
        }
        return;
      }
      const g = gs[i];
      for (let c = 0; c <= g.n && units + c * 2 ** g.q <= 2 ** TOP_Q; c++)
        go(i + 1, units + c * 2 ** g.q, count + c, c && g.taste && !kept.includes(g.taste) ? [...kept, g.taste] : kept);
    };
    go(0, 0, 0, []);
  }
  return out;
}
// Can this shrine tool still be used today? (12/17 evening, the testers: the loss check only knew a tool owned with a use
// left, so a Recharge Ticket or an offering still to finish was missed.) null: no; else { pay, uses }: the coins to offer
// first (what is still missing to the tool; 0 once owned) and the uses today: those left (all of them for a tool not owned
// yet) and one more for each Recharge Ticket (a tool used up today can be recharged).
function toolReach(id, coins = state.coins) {
  const x = TOOL_BY[id];
  if (!x || !state) return null;
  const pay = toolOwned(id) ? 0 : state.day >= econ("SHRINE_OPEN_DAY", 1) ? Math.max(0, x.cost - shrineGiven()) : Infinity;
  if (!(pay <= coins)) return null;
  const uses = Math.min(toolLeft(id), 9) + (x.uses > 0 ? rechargeTickets() : 0);
  return uses > 0 ? { pay, uses, left: Math.min(toolLeft(id), 9) } : null;
}
function rechargeTickets() { return Math.floor(itemCount("recharge") / Math.max(1, econ("ITEM_USE_COST", 1))); }
// Finding every recipe still missing wins (hasWon) once every food is unlocked: can the player still find each of them today,
// from the foods on hand and today's market, with the coins they have? (12/17: at 87/88 the game could end although the last
// dish was in reach; 12/17 evening, the testers: Mystery Stews and the converter; 12/17 night, their fourth round: any number
// of trades.) `convUses`: converter trades. Runs to the end (true / false; null: a stew rule the search does not know, so
// maybe); `steps` (stuckWayOut) stops it after that many plans: undefined then, and the search (`.gen`) goes on later.
function canFinishMenu(owned = foodsOnHand(), coins = state.coins, convUses = 0) { return stepSearch(menuSearch(owned, coins, convUses), Infinity); }
function stepSearch(gen, steps) {
  for (let i = 0; i < steps; i++) { const r = gen.next(); if (r.done) return r.value; }
  return undefined;
}
// The plans: some Mystery Stews (each one three kinds of 1★ food testing their three pairs at once, doStew), the other
// recipes cooked once each (one food of each of its two kinds, any stars). A plan's stews are taken in the order of
// stewSets, each finding two or more recipes not found by the ones before (a stew finding one does no better than cooking
// it). For each plan the coins: each kind of food by what its uses take, with the converter's trades shared out among the
// kinds (menuCoins). Yields after each plan.
function* menuSearch(owned, coins, convUses) {
  if (!state.pool.every(i => state.unlocked.includes(i))) return false;
  const left = state.poolRecipes.filter(id => !state.knownRecipes.includes(id)).map(recipeById);
  if (!left.length) return false;
  const ctx = lossCtx(owned), U = Math.max(0, Math.min(convUses, 60));
  const tickets = Math.floor(itemCount("stew") / Math.max(1, econ("STEW_TICKETS", 1)));
  const per = econ("STEW_UNITS_PER_TYPE", 1), sq = Math.min(TOP_Q, stewQ()), fee = econ("STEW_COIN_COST", 0);
  const kinds = stewTypes(), modeled = kinds <= 2 || (kinds === 3 && econ("STEW_MAX_PAIRS", 3) >= 3 && econ("STEW_MAX_NEW_RECIPES", 3) >= 3);
  // the coins for a plan's foods within what is left after the stews' fees; `bound`: instead, a lower bound for every plan
  // that adds more stews to it (up to `more` of them): a stew's food of a kind serves at most two of its recipes, so each kind
  // needs at least max(⌈c/2⌉, c - more) foods, of any stars, for the c recipes left with it (and the stews' own as they are)
  const plan = (stews, found, bound = false, more = 0) => {
    const need = {}, count = {}, limit = coins - fee * stews.length;
    const add = (k, i, n) => { (need[k] || (need[k] = NO_NEED.slice()))[i] += n; };
    for (const r of left) if (!found.has(r)) for (const k of r.ingredients) count[k] = (count[k] || 0) + 1;
    for (const k in count) add(k, 0, bound ? Math.max(Math.ceil(count[k] / 2), count[k] - more) : count[k]);
    for (const s of stews) for (const k of s.set) add(k, QUALITY_COUNT + sq, per);
    return limit >= 0 && menuCoins(ctx, need, U, limit) <= limit;
  };
  if (plan([], new Set())) return true;
  yield;
  if (!tickets || kinds <= 2) return false;
  if (!modeled) return null;
  const sets = stewSets(left), minNew = econ("STEW_MIN_UNKNOWN_PAIRS", 1);
  // (a plan and those that add stews to it are skipped together when even the bound is out of reach)
  function* more(from, stews, found) {
    if (stews.length >= tickets) return false;
    for (let i = from; i < sets.length; i++) {
      const s = sets[i], fresh = s.finds.filter(r => !found.has(r));
      if (fresh.length < 2 || fresh.length + s.untried < minNew || coins < fee * (stews.length + 1)) continue;
      const found2 = new Set([...found, ...fresh]), stews2 = [...stews, s];
      const reach = plan(stews2, found2, true, tickets - stews2.length);
      yield;
      if (!reach) continue;
      if (plan(stews2, found2)) return true;
      yield;
      if (yield* more(i + 1, stews2, found2)) return true;
    }
    return false;
  }
  if (!plan([], new Set(), true, tickets)) return false;
  return yield* more(0, [], new Set());
}
// the coins for the foods of a plan: `need` by kind (as coverUnits takes it), with up to U converter trades shared out among
// the kinds (a kind takes trades in or gives them out, never both; how many each, every split counted), or Infinity
function menuCoins(ctx, need, U, limit) {
  const kinds = state.unlocked, tabs = kinds.map(k => kindTable(ctx, k, need[k] || NO_NEED)), base = tabs.map(t => t(0, 0));
  const sum = base.reduce((s, c) => s + c, 0);
  if (sum <= limit || U <= 0) return sum;
  const units = d => d.reduce((s, c, i) => s + c * 2 ** (i % QUALITY_COUNT), 0);
  const cap = Math.min(U, kinds.reduce((s, k) => s + units(need[k] || NO_NEED), 0)), W = cap + 1;
  let f = new Float64Array(W * W).fill(Infinity);
  f[0] = 0;
  kinds.forEach((k, ki) => {
    const d = need[k] || NO_NEED, opts = [[0, 0, base[ki]]];
    for (let m = 1; m <= Math.min(cap, units(d)); m++) opts.push([m, 0, tabs[ki](m, 0)]);
    for (let s = 1; s <= cap; s++) { const c = tabs[ki](0, s); if (c === Infinity) break; opts.push([0, s, c]); }
    const g = new Float64Array(W * W).fill(Infinity);
    for (let M = 0; M < W; M++) for (let S = 0; S < W; S++) {
      const v = f[M * W + S];
      if (v === Infinity) continue;
      for (const [m, s, c] of opts) if (M + m < W && S + s < W && v + c < g[(M + m) * W + S + s]) g[(M + m) * W + S + s] = v + c;
    }
    f = g;
  });
  let best = Infinity;
  for (let T = 0; T < W; T++) best = Math.min(best, f[T * W + T]);
  return best;
}
// the sets of three foods a stew could take that hold two or more of these recipes, with the recipes each could find and
// how many of its pairs are no recipe and not tried yet (they count for STEW_MIN_UNKNOWN_PAIRS too)
function stewSets(left) {
  const seen = new Set(), out = [];
  for (let a = 0; a < left.length; a++) for (let b = a + 1; b < left.length; b++) {
    const set = [...new Set([...left[a].ingredients, ...left[b].ingredients])].sort();
    if (set.length !== 3 || seen.has(set.join("+"))) continue;
    seen.add(set.join("+"));
    const pairs = [[set[0], set[1]], [set[0], set[2]], [set[1], set[2]]];
    out.push({ set, finds: left.filter(r => r.ingredients.every(k => set.includes(k))),
      untried: pairs.filter(([p, q]) => !findRecipe(p, q) && !triedPair(p, q)).length });
  }
  return out;
}

// Nothing to sell right now, but swapping a customer (↻) may help: once a day a toast and a tip say
// so, and the ↻ buttons pulse until something changes.
function setSwapNudge(on) {
  state.swapNudge = on;
  $("order-rail").classList.toggle("swap-nudge", on);
}
function hintSwap() {
  setSwapNudge(true);
  if (state.stuckHinted) return;
  state.stuckHinted = true;
  logAction("hint", { kind: "swap" });
  toast(t("swapHint"), true);
  showTip("swap", "#order-rail .slip.arrived .swap-corner", "right");
}

// The once-a-day emergency rescue (the Economy sheet's FREE_FALLBACK_ENABLED, _MAX_PER_DAY, _STRAWBERRY_UNITS,
// _GARLIC_UNITS, _STARS). The sheets had it since 12/11; the user kept it out on 12/10 and 12/11 ("免费兜底机制不要保留",
// "不加，保持现在") and brought it in on 12/14, when a tester's report listed it among the rules the game was missing
// ("别的你看这个表格"). Just before a loss (nothing anyone at the counter takes, nothing that can still be made for them,
// no swap that could help), a free 1★ Strawberry and a free 1★ Garlic land in the pantry, not taken from the market's
// stock (FREE_FALLBACK_CONSUMES_MARKET_STOCK = 0) and earning no sales; a card says so, and when it is closed the day is
// checked again (FREE_FALLBACK_RECHECK_FAILURE): still nothing to do, and the game ends as before. Once a day: the next
// day resets it (startNextDay). The two are starters, so their recipe (Garlic Strawberry Jam) is always known.
// (12/17: switched off ("取消免费兜底"); the testers' 384 runs then cleared 53.9% instead of 89.1%, and that evening the user
// wanted it back: "不要取消免费兜底". D.emergencyRescue = true again.)
function rescueFoods() {
  return [["strawberry", econ("FREE_FALLBACK_STRAWBERRY_UNITS", 1)], ["garlic", econ("FREE_FALLBACK_GARLIC_UNITS", 1)]]
    .filter(([type, n]) => n > 0 && D.ingredients[type] && state.unlocked.includes(type));
}
function rescueLeft() {
  return D.emergencyRescue !== false && econ("FREE_FALLBACK_ENABLED", 0) === 1 && (state.rescuesToday || 0) < econ("FREE_FALLBACK_MAX_PER_DAY", 1)
    && rescueFoods().length > 0;
}
function emergencyRescue() {
  const foods = rescueFoods(), q = Math.max(0, Math.min(QUALITY_COUNT, econ("FREE_FALLBACK_STARS", 1)) - 1);
  state.rescuesToday = (state.rescuesToday || 0) + 1;
  for (const [type, n] of foods) for (let i = 0; i < n; i++) addIngredient(type, q);
  logAction("rescue", { foods: foods.map(([type, n]) => type + " x" + n).join(", "), stars: q + 1, coins: state.coins });
  render(); // (saves)
  const art = el("div", "rescue-art");
  for (const [type] of foods) art.appendChild(ingredientArt(type, q));
  const list = foods.map(([type, n]) => t("rescueItem", { n, q: qName(q), name: ingName(type) })).join(t("rescueAnd"));
  sfx.pop();
  showModal({ title: t("rescueTitle"), art, lines: [t("rescueBody"), t("rescueGift", { list }), t("rescueNote")], button: t("rescueOk"),
    cardClass: "rescue-card", onClick: () => checkStuck() });
}

// Stuck = no dish anyone at the counter will take (too few stars, or since the 12/11 sheet a Food Critic's refusal),
// no free spot for a customer who might take one, and no dish that could still be made for the customers who can
// come. If swapping a customer could still help, the player is told to; so they are if a shrine tool could still help,
// or if the last recipes are in reach (finding them wins); then comes the day's emergency rescue if it is on
// (D.emergencyRescue: off for a day on 12/17, on again since the evening of 12/17); otherwise the game ends (there is no
// closing early, so the day cannot end without its sales). Every check here tries every way (see "the loss check's search");
// the last recipes' search may finish in the background, and the game ends only once it has.
function checkStuck() {
  stuckFollow = null; // (a search still going on in the background from an earlier check: this one starts afresh)
  if (state.over || seasoning || customerRolling) return; // a customer on the way is checked when they arrive
  setSwapNudge(false);
  const waiting = state.counter.filter(Boolean);
  if (waiting.some(c => readyCandidates().some(d => takesDish(d, c)))) return; // (ready dishes, merged where possible)
  const canRollMore = canArrive(); // one of today's customers can still come
  if (!canRollMore && !waiting.length) return; // nobody left to sell to today (the day ends with the last sale)
  if (state.dishes.length && canRollMore) return; // the next customer may accept a ready dish
  // a dish that can still be made: any 1★ dish if another customer can still come, or one a waiting customer takes
  if (canRollMore && canMakeDish(0)) return;
  if (waiting.some(c => canMakeDish(c.minQ, d => takesDish(d, c)))) return;
  // A swapped-in customer may take a dish you have or can make (students take 1★): with the coins left after the swap's
  // fee (the 12/14 sheet: "then a swap including food costs"; until then the fee and the food were each checked alone).
  // (12/17 evening, the testers' third round: or the converter after the swap, e.g. a 3★ Food Critic waiting, three Coffees on
  // hand: a student swapped in takes the 1★ dish that two of them traded for its other food make)
  if (swapHelps(waiting)) return hintSwap();
  // a shrine tool, or the last recipes (12/17, the testers' cases); a search of the last recipes not finished at once goes on
  // in the background, and only its end can end the game (the testers' fourth round, 12/17 night)
  const way = stuckWayOut(waiting, canRollMore);
  if (way && way.pending) return followUpStuck(way.pending);
  if (way) return hintWayOut(way);
  stuckEnd();
}
function swapHelps(waiting) {
  if (!waiting.length || !refreshAffordable()) return false;
  const left = state.coins - refreshCost(), conv = toolReach("converter", left);
  return !!(state.dishes.length || canMakeDish(0, undefined, left) || (conv && canMakeDish(0, undefined, left - conv.pay, undefined, conv.uses)));
}
// No way out: the lucky bags still to open (bagWayOut), then the day's emergency rescue, if it is on and still to come (see
// emergencyRescue: the check runs again when its card closes), else the loss. `bagsDone`: the bags were checked already.
function stuckEnd(bagsDone = false) {
  if (state.over || seasoning || customerRolling) return;
  if (!bagsDone) {
    const way = bagWayOut();
    if (way && way.pending) return followUpStuck(way.pending, true);
    if (way) return hintWayOut(way);
  }
  if (rescueLeft()) return emergencyRescue();
  const waiting = state.counter.filter(Boolean), canRollMore = canArrive();
  const need = canRollMore ? 0 : Math.min(...waiting.map(c => c.minQ));
  const broke = state.market.some(m => m.stock > 0 && state.coins < marketPrice(m.type));
  endGame("stuck", state.dishes.length || need > 0 || canMakeDish(0) ? "stuckPicky" : broke ? "stuckBroke" : "stuckSoldOut");
}
// The search of the last recipes, finished in the background (12/17 night: a search cut short must never end the game): about
// 12 ms at a time; it stops when the game changes (that change is checked afresh), hints the way it finds, or, having found
// none, goes on to stuckEnd. Each search in `pending`: { gen, needs, way } (way: the hint if it finds one; else the menu's).
let stuckFollow = null;
const MENU_STEPS = 200; // (the plans a check tries at once: some 30 ms at most)
function stuckSig() {
  return JSON.stringify([state.day, state.coins, state.inventory, state.pot, state.dishes, state.counter.map(c => c && c.id), state.market,
    state.items, state.knownRecipes.length, state.refreshesToday, state.rescuesToday, state.shrine, state.toolUses]);
}
function followUpStuck(pending, bagsDone = false) {
  const job = stuckFollow = { st: state, sig: stuckSig() };
  const step = () => {
    if (stuckFollow !== job) return;
    if (state !== job.st || state.over || seasoning || customerRolling || stuckSig() !== job.sig) { stuckFollow = null; return; }
    const until = performance.now() + 12;
    while (pending.length && performance.now() < until) {
      const r = pending[0].gen.next();
      if (!r.done) continue;
      if (r.value !== false) { stuckFollow = null; return hintWayOut(pending[0].way || { kind: "menu", needs: pending[0].needs }); }
      pending.shift();
    }
    if (pending.length) { setTimeout(step, 0); return; }
    stuckFollow = null;
    stuckEnd(bagsDone);
  };
  setTimeout(step, 0);
}

// The lucky bags still to open (12/17 night, the user: "算进去"): one may give the Recharge Ticket or the Mystery Stew Ticket
// that saves the day (each bag gives one of its rewards; the others don't change what can be cooked or found). A bag's rewards
// are drawn now if they weren't yet, and kept, as when it is first shown; then the swap, the tools and the last recipes are
// checked again with each mix of tickets the bags could give (only those no other mix beats: more tickets never hurt).
// { kind: "bag", recharge, stew } (the hint), or { kind: "bag", pending } for searches still to finish, or null.
function bagWayOut() {
  if (!state.bags || !state.bags.length) return null;
  let drew = false;
  for (const b of state.bags) if (!Array.isArray(b.options) || !b.options.length) { b.options = drawBagOptions(); drew = true; }
  if (drew) saveGame();
  let mixes = [[0, 0]];
  for (const b of state.bags) {
    const next = [];
    for (const [r, st] of mixes) for (const id of b.options) next.push([r + (id === "recharge" ? 1 : 0), st + (id === "stew" ? 1 : 0)]);
    mixes = next.filter(([r, st], i) => !next.some(([r2, s2], j) => r2 >= r && s2 >= st && (r2 > r || s2 > st || j < i)));
  }
  const waiting = state.counter.filter(Boolean), canRollMore = canArrive(), pending = [];
  for (const [recharge, stew] of mixes) {
    if (!recharge && !stew) continue;
    const saved = state.items, way = { kind: "bag", recharge, stew, picks: bagPicks(recharge, stew) };
    let found = null;
    state.items = { ...freshItems(), ...(saved || {}), recharge: itemCount("recharge") + recharge, stew: itemCount("stew") + stew };
    try { found = swapHelps(waiting) || stuckWayOut(waiting, canRollMore); } finally { state.items = saved; }
    if (found && found.pending) pending.push(...found.pending.map(p => ({ ...p, way })));
    else if (found) return way;
  }
  return pending.length ? { kind: "bag", pending } : null;
}
// Which reward to take from each bag, in the order they open, for `recharge` Recharge Tickets and `stew` Mystery Stew Tickets
// (the testers' report of 12/18 (R4): with two or more bags the hint said neither how many nor which bag gives which): a
// bag offering only one of the two serves that one first, then the bags offering both; the earliest bags first. null: a
// bag whose reward doesn't matter (only bags before the last one needed are named in the hint).
function bagPicks(recharge, stew) {
  const picks = state.bags.map(() => null), has = (b, id) => Array.isArray(b.options) && b.options.includes(id);
  let r = recharge, s = stew;
  state.bags.forEach((b, i) => {
    if (has(b, "recharge") && !has(b, "stew") && r > 0) { picks[i] = "recharge"; r--; }
    else if (has(b, "stew") && !has(b, "recharge") && s > 0) { picks[i] = "stew"; s--; }
  });
  state.bags.forEach((b, i) => {
    if (picks[i]) return;
    if (has(b, "recharge") && r > 0) { picks[i] = "recharge"; r--; }
    else if (has(b, "stew") && s > 0) { picks[i] = "stew"; s--; }
  });
  let last = picks.length - 1;
  while (last >= 0 && !picks[last]) last--;
  return picks.slice(0, last + 1);
}
// What can still save a day nothing else can (12/17, the testers' edge cases; 12/17 evening, their second round: with a
// Recharge Ticket, an offering still to finish, foods in the wok or still to buy): the Flavor Infuser adding a customer's
// taste to a dish ready or to be made ("infuser"), the Ingredient Converter making a food that is missing ("converter"; both
// tools together count too), or the recipes still to find, when finding them wins ("menu"); null: nothing. Each way also
// says what it needs first: an offering ("offer") or a Recharge Ticket ("recharge"), for the hint.
function stuckWayOut(waiting, canRollMore) {
  const fee = TOOL_BY.infuser.fee, inf = toolReach("infuser"), conv = toolReach("converter");
  const takes = c => d => takesDish(d, c), infFor = c => ({ taste: c.taste, fee });
  const first = r => r.pay > 0 ? "offer" : r.left > 0 ? "" : "recharge";
  // (the infuser on a ready dish, on a merged one, on one of those merged before the merge (the testers' fourth round), or on
  // a new one; canMakeDish counts the fee only where the taste is added)
  if (inf && state.coins - inf.pay >= fee) {
    const way = { kind: "infuser", needs: first(inf) };
    if (waiting.some(c => canMakeDish(c.minQ, takes(c), state.coins - inf.pay, undefined, 0, infFor(c)))) return way;
  }
  if (conv) {
    const coins = state.coins - conv.pay, way = { kind: "converter", needs: first(conv) };
    if ((canRollMore && canMakeDish(0, undefined, coins, undefined, conv.uses))
      || waiting.some(c => canMakeDish(c.minQ, d => takesDish(d, c), coins, undefined, conv.uses))) return way;
    // both: the converter's food, then the infuser's taste (one offering reaches both; a Recharge Ticket serves one of them)
    if (inf) {
      const tickets = rechargeTickets(), uses = conv.left + tickets - (inf.left > 0 ? 0 : 1);
      const left = state.coins - Math.max(conv.pay, inf.pay);
      if (uses > 0 && (inf.left > 0 || tickets > 0) && left >= fee
        && waiting.some(c => canMakeDish(c.minQ, takes(c), left, undefined, uses, infFor(c)))) return way;
    }
  }
  // the last recipes: without the converter, then with it; a search not finished at once comes back as `pending`
  const pending = [];
  for (const [coins, uses, needs] of [[state.coins, 0, ""], ...(conv ? [[state.coins - conv.pay, conv.uses, first(conv)]] : [])]) {
    const gen = menuSearch(foodsOnHand(), coins, uses), r = stepSearch(gen, MENU_STEPS);
    if (r === undefined) pending.push({ gen, needs });
    else if (r !== false) return { kind: "menu", needs };
  }
  return pending.length ? { kind: "menu", pending } : null;
}
// says so once a day (a toast), as the swap's hint does. A tool not owned yet is not named (a tool's name shows only once it
// is owned): the hint says an offering to the God of Food can still help.
// (Each way once a day: 12/18, a way taken one step at a time is told its next step, e.g. the bags' tickets taken, which tool the
// Recharge Ticket is for; until then a day's second hint never showed.)
function hintWayOut(way) {
  const sig = [way.kind, way.needs || "", ...(way.picks || []).map(x => x || "-")].join("|");
  const seen = state.wayHinted === state.day && Array.isArray(state.waysHinted) ? state.waysHinted : [];
  if (seen.includes(sig)) return;
  state.wayHinted = state.day;
  state.waysHinted = [...seen, sig];
  logAction("hint", { kind: way.kind, needs: way.needs || "", ...(way.kind === "bag" ? { recharge: way.recharge, stew: way.stew,
    picks: (way.picks || []).map(x => x || "any").join("|") } : {}) });
  const left = state.poolRecipes.filter(id => !state.knownRecipes.includes(id)).length;
  if (way.kind === "bag" && way.picks && (way.picks.length > 1 || !way.picks[0])) {
    // (two or more bags to open, or a later one: each bag in order, the reward to take or 随便选)
    const list = way.picks.map((id, i) => id ? t("stuckBagPick", { i: i + 1, name: itemWords(id).name }) : t("stuckBagAny", { i: i + 1 }));
    toast(t("stuckBagsOrderHint", { n: way.picks.length, list: list.join(t("stuckBagSep")) }), true, 7000); // (long: 7 s to read it)
  } else if (way.kind === "bag" && way.picks) toast(t("stuckBagHint", { name: itemWords(way.picks[0]).name }), true);
  else if (way.kind === "bag") {
    const names = [...(way.recharge ? ["recharge"] : []), ...(way.stew ? ["stew"] : [])].map(id => itemWords(id).name);
    toast(names.length > 1 ? t("stuckBagsHint", { a: names[0], b: names[1] }) : t("stuckBagHint", { name: names[0] }), true);
  } else if (way.kind === "menu") toast(t(itemCount("stew") ? "stuckMenuStewHint" : "stuckMenuHint", { n: left, name: itemWords("stew").name }), true);
  else if (way.needs === "offer") toast(t("stuckOfferHint"), true);
  else if (way.needs === "recharge") toast(t("stuckRechargeHint", { name: toolWords(way.kind).name, ticket: itemWords("recharge").name }), true);
  else toast(t("stuckToolHint", { name: toolWords(way.kind).name }), true);
}

function endGame(kind, reasonKey) {
  if (state.over) return;
  state.over = true;
  const x = tally(state.log);
  logAction("game_end", { kind, reason: reasonKey || "", days: state.day, discovered: state.knownRecipes.length,
    poolRecipes: state.poolRecipes.length, earned: state.earnedTotal });
  if (kind === "win") {
    // the clear is recorded at once (before anything could start a new game); its summary opens after the card of the
    // dish that completed the menu (that card opens a moment after cooking)
    const rec = recordClear();
    setTimeout(() => sfx.fanfare(), 300);
    render();
    setTimeout(() => showModal(clearSummaryOpts(rec, "now")), 750);
    return;
  }
  const title = kind === "win" ? t("winTitle", { n: state.day })
    : kind === "days" ? t("daysTitle", { n: state.day }) : t("stuckTitle", { n: state.day });
  const sub = kind === "win" ? t("winSub") : kind === "days" ? t("daysSub") : t(reasonKey);
  const found = state.knownRecipes.filter(id => state.poolRecipes.includes(id)).length;
  if (kind === "win") setTimeout(() => sfx.fanfare(), 300);
  showModal({
    title, sub,
    list: [
      t("winRecipes", { n: found, total: state.poolRecipes.length }),
      t("winEarned", { n: state.earnedTotal }),
      t("winServed", { n: x.served }),
      t("sumRewards", { rewards: x.rewards, discovery: x.discovery, discounted: x.discounted }),
      t("winSeason", { ok: x.seasonOk, bad: x.seasonBad }),
      t("winMerges", { n: x.merges }),
      t("winMisses", { n: x.misses }),
      t("winPool", { list: listJoin(state.unlockOrder.map(ingName)) || t("none") })
    ],
    button: t("playAgain"),
    onClick: newGame,
    celebrate: kind === "win"
  });
  render();
}

// ---------- clears: every game won, kept in this browser (the user, 12/12 night) ----------
// Each win is recorded on its own (localStorage "wk_clears"), apart from the game in progress, so a new game never
// touches them: the day it was won (the player's own clock), the final numbers, its 厨房回忆 and its recipe book,
// worked out from that game's own log when it is won, never later from another game. One record per game (its gameId),
// however often its summary opens. Records hold ids only (recipes, foods, classmates); the pictures come from the art.
const CLEARS_KEY = "wk_clears";
function readClears() { // null: something is stored there but can't be read, and then it is never written over
  try {
    const raw = localStorage.getItem(CLEARS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(r => r && typeof r === "object" && r.gameId) : null;
  } catch (e) { return null; }
}
function writeClears(list) {
  try { localStorage.setItem(CLEARS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}
// every recipe found in a log, in order: cooked, or (since 12/15) found in the mystery stew
function logFinds(log) {
  const out = [];
  for (const l of log) {
    if (l.action === "cook" && l.newRecipe && recipeById(l.dish)) out.push({ dish: l.dish, day: l.day });
    else if (l.action === "stew" && Array.isArray(l.newRecipes)) for (const id of l.newRecipes) if (recipeById(id)) out.push({ dish: id, day: l.day });
  }
  return out;
}
// What the summary, the 厨房回忆 and the read-only recipe book of a won game need, from its state and its log. Since 12/15
// also its figurine collection (the sheet: kept in Kitchen Memories at victory, even if incomplete).
function clearRecord(st) {
  const log = st.log || [];
  const found = st.knownRecipes.filter(id => st.poolRecipes.includes(id)).length;
  return { v: 1, gameId: st.gameId, at: Date.now(), days: st.day, found, total: st.poolRecipes.length,
    allUnlocked: st.pool.every(k => st.unlocked.includes(k)), earned: st.earnedTotal, ...tally(log), memo: kitchenMemories(st),
    figs: { owned: figsOwned(st.fair), photo: !!(st.fair && st.fair.photo) },
    book: { pool: st.pool.slice(), poolRecipes: st.poolRecipes.slice(), knownRecipes: st.knownRecipes.slice(),
      unlocked: st.unlocked.slice(), unlockOrder: st.unlockOrder.slice(), failedPairs: st.failedPairs.slice(),
      excludedPairs: (st.excludedPairs || []).slice(), finds: logFinds(log) } };
}
// 厨房回忆, from the log alone. Only successful serves count as sales and meals (a swapped, waiting or refusing customer
// is no serve); merges, seasoning and dishes thrown away are no sales; a pair with no dish is no discovery; the dishes
// known at the start were never discovered. A log without its start (an older save) is not complete: nothing is
// guessed. Classmates (who they looked like) are logged with each serve since 12/12 night: a game that has serves
// without them has no friends' record.
function kitchenMemories(st) {
  const log = st.log || [];
  if (!log.some(l => l.action === "game_start")) return { complete: false };
  const finds = logFinds(log);
  const found = st.knownRecipes.filter(id => st.poolRecipes.includes(id)).length;
  const serves = log.filter(l => l.action === "serve" && recipeById(l.dish));
  const sold = new Map();
  for (const l of serves) sold.set(l.dish, (sold.get(l.dish) || 0) + 1);
  const most = Math.max(0, ...sold.values());
  const totalOf = l => l.total ?? ((l.paid || 0) + (l.reward || 0) + (l.discovery || 0));
  const best = Math.max(0, ...serves.map(totalOf));
  const meals = new Map(), types = {};
  for (const l of serves) {
    if (l.look && lookName(l.look)) meals.set(l.look, (meals.get(l.look) || 0) + 1); // (a classmate, not a type's own picture)
    types[l.customer] = (types[l.customer] || 0) + 1;
  }
  return {
    complete: true, served: serves.length,
    first: finds.length ? { dish: finds[0].dish, day: finds[0].day } : null,
    last: found >= st.poolRecipes.length && finds.length ? { dish: finds[finds.length - 1].dish, day: finds[finds.length - 1].day } : null,
    popular: most ? { n: most, dishes: [...sold].filter(([, n]) => n === most).map(([id]) => id) } : null,
    best: best ? serves.filter(l => totalOf(l) === best).map(l => ({ dish: l.dish, look: l.look || "", type: l.customer, day: l.day,
      total: best, paid: l.paid || 0, reward: (l.reward || 0) + (l.tip || 0) + (l.wantBonus || 0), discovery: l.discovery || 0 })) : [],
    friends: serves.length && serves.every(l => l.look) ? [...meals].map(([look, n]) => ({ look, n })).sort((a, b) => b.n - a.n) : null,
    types
  };
}
// The game just won, recorded once; the summary shows the record (and says so if it could not be stored).
function recordClear() {
  const rec = clearRecord(state), list = readClears();
  keepClearSave(state);
  if (list === null) return Object.assign(rec, { unsaved: true });
  const had = list.find(r => r.gameId === rec.gameId);
  if (had) return had;
  list.push(rec);
  return writeClears(list) ? rec : Object.assign(rec, { unsaved: true });
}
// The whole game of every clear (its save with every step), apart from the records, for 导出 in 通关记录 (the user, 12/17
// night: "上一次的通关记录可以导出存档吗", "两项都加", then "不是只留最近三次 一直留着"). The game's own save is removed once it
// is won (saveGame), so this is the only copy: one key a clear ("wk_clear_save:<gameId>"), never removed. Packed with gzip
// where the browser can (CompressionStream), so the few MB a browser gives a site hold many. A clear is not kept only if
// keeping it would leave too little room for the game being played (CLEAR_SAVE_ROOM characters must still fit afterwards,
// a long game's own save being some 250-500 KB): its record then says so (full: "nospace"); kept, full: true.
// Stored as "z|<steps>|<base64 of the gzipped JSON>" or, without gzip, "j|<steps>|<JSON>".
const CLEAR_SAVE_PREFIX = "wk_clear_save:", CLEAR_SAVE_ROOM = 1000000;
const OLD_CLEAR_SAVES_KEY = "wk_clear_saves"; // (for an hour on 12/17 night: the last 3 clears in one key; still read, never removed)
async function packText(text) {
  if (typeof CompressionStream !== "function") return null;
  try {
    const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch (e) { return null; }
}
async function unpackText(b64) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
async function keepClearSave(st) {
  const key = CLEAR_SAVE_PREFIX + st.gameId;
  try { if (localStorage.getItem(key)) return; } catch (e) { return; }
  // (written out now, before anything can change it; packed after)
  const json = JSON.stringify({ savedAt: Date.now(), nextId, state: st }, saveReplacer), steps = (st.log || []).length;
  const packed = await packText(json);
  let kept = false;
  try {
    localStorage.setItem(key, packed ? `z|${steps}|${packed}` : `j|${steps}|${json}`);
    kept = true;
    try { localStorage.setItem("wk_room_probe", "x".repeat(CLEAR_SAVE_ROOM)); } catch (e) { kept = false; }
    try { localStorage.removeItem("wk_room_probe"); } catch (e) { /* (not written) */ }
    if (!kept) localStorage.removeItem(key);
  } catch (e) { kept = false; }
  const list = readClears(), rec = list && list.find(r => r.gameId === st.gameId);
  if (rec) { rec.full = kept || "nospace"; writeClears(list); }
}
function oldClearSave(rec) {
  try {
    const list = JSON.parse(localStorage.getItem(OLD_CLEAR_SAVES_KEY) || "[]", saveReviver);
    const x = Array.isArray(list) && list.find(y => y && y.gameId === rec.gameId && y.state);
    return x ? { savedAt: x.savedAt, nextId: x.nextId, state: x.state } : null;
  } catch (e) { return null; }
}
function clearSaveSteps(rec) { // this clear's whole game kept: its number of steps; else null (no unpacking)
  let v = null;
  try { v = localStorage.getItem(CLEAR_SAVE_PREFIX + rec.gameId); } catch (e) { v = null; }
  if (v) { const m = /^[zj]\|(\d+)\|/.exec(v); return m ? +m[1] : null; }
  const old = oldClearSave(rec);
  return old ? (old.state.log || []).length : null;
}
async function loadClearSave(rec) { // this clear's whole game { savedAt, nextId, state }, or null
  let v = null;
  try { v = localStorage.getItem(CLEAR_SAVE_PREFIX + rec.gameId); } catch (e) { v = null; }
  if (!v) return oldClearSave(rec);
  try {
    const i1 = v.indexOf("|"), i2 = v.indexOf("|", i1 + 1), kind = v.slice(0, i1), body = v.slice(i2 + 1);
    const full = JSON.parse(kind === "z" ? await unpackText(body) : body, saveReviver);
    return full && full.state ? full : null;
  } catch (e) { return null; }
}
function clearNumber(rec) { // "第 N 次通关": its place among the clears, oldest first
  const list = readClears() || [];
  const i = [...list].sort((a, b) => a.at - b.at).findIndex(r => r.gameId === rec.gameId);
  return i < 0 ? list.length + 1 : i + 1;
}
function clearDate(rec) {
  return new Date(rec.at).toLocaleDateString(isZh() ? "zh-CN" : "en-US", { year: "numeric", month: "long", day: "numeric" });
}
// the popups of these screens replace one another, never the queue behind them
function goModal(opts) { if (modalQueue.length) modalQueue[0] = opts; else modalQueue.push(opts); openNextModal(); }
// A card sized in screen pixels (--u, like the day's summary) drawn smaller on a short screen, down to 60%.
function fitCardU(cls, extra = 70) {
  const card = $("modal-card");
  if (!card.classList.contains(cls)) return;
  card.style.removeProperty("--u");
  const px = parseFloat(getComputedStyle($("stage")).getPropertyValue("--px")) || 1;
  const natural = card.scrollHeight + extra * px, room = $("modal").clientHeight;
  if (natural > room) card.style.setProperty("--u", (px * Math.max(0.6, room / natural)).toFixed(4) + "px");
}
function inlineIcon(path) {
  const s = el("span", "cs-svg");
  s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  return s;
}

// The summary of a won game, like the user's reference picture (12/12 night): a gold medal over the card,
// "怪味菜单集齐！", "88 / 88 道菜谱" on a gold band, "全部食材已解锁", the three main numbers, then six smaller ones with
// icons, and the buttons. Just won: 厨房回忆 | 再玩一次 | 回顾菜单 (再玩一次 asks first); from the clear records:
// 厨房回忆 | 返回通关记录 | 回顾菜单. It shows the record only, never the game being played.
function clearSummaryOpts(rec, from) {
  return { cardClass: "clear-sum", custom: () => buildClearSummary(rec, from), fit: () => fitCardU("clear-sum") };
}
function buildClearSummary(rec, from) {
  const shown = v => (v === undefined || v === null || Number.isNaN(v) ? t("noRecord") : v);
  const all = document.createDocumentFragment();
  const head = el("div", "cs-head");
  const medal = el("div", "cs-medal");
  medal.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true">
    <path d="M38 78 L28 116 L44 107 L53 119 L60 84Z" fill="#C8102E"/><path d="M82 78 L92 116 L76 107 L67 119 L60 84Z" fill="#A50D24"/>
    <circle cx="60" cy="50" r="42" fill="#E2B04A" stroke="#B8801E" stroke-width="4"/>
    <circle cx="60" cy="50" r="32" fill="#F6CF6A" stroke="#D49A2A" stroke-width="2.5"/>
    <path d="M45 60 h30 v9 h-30z M43 46 a8 8 0 0 1 8 -12 a11 11 0 0 1 18 0 a8 8 0 0 1 8 12 q0 8 -4 14 h-26 q-4 -6 -4 -14z"
      fill="#FFFDF5" stroke="#B8801E" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
  if (from === "history") head.appendChild(el("p", "cs-when", t("clearWhen", { n: clearNumber(rec), date: clearDate(rec) })));
  head.append(medal, el("h1", "cs-title", t("clearTitle")), el("p", "cs-sub", t("clearSub")));
  const band = el("div", "cs-band");
  band.append(el("b", "", `${shown(rec.found)} / ${shown(rec.total)}`), el("span", "", t("clearRecipes")));
  head.appendChild(band);
  if (rec.allUnlocked) head.appendChild(el("div", "cs-unlocked", t("clearAllUnlocked")));
  const big = el("div", "cs-big");
  for (const [label, v, unit] of [[t("clearDays"), rec.days, t("unitDays")], [t("clearEarned"), rec.earned, t("sumCoins")],
    [t("clearServed"), rec.served, t("unitGuests")]]) {
    const c = el("div", "cs-stat"), n = el("div", "cs-num");
    n.append(el("b", "", shown(v)), el("span", "", v === undefined ? "" : unit));
    c.append(el("div", "cs-label", label), n);
    big.appendChild(c);
  }
  const small = el("div", "cs-small");
  const item = (icon, text) => { const r = el("div", "cs-item"); if (icon) r.appendChild(icon); r.appendChild(el("span", "", text)); return r; };
  small.append(
    item(sumIcon("perfect", "cs-icon"), t("csRewards", { n: shown(rec.rewards) })),
    item(sumIcon("newDish", "cs-icon"), t("csDiscovery", { n: shown(rec.discovery) })),
    item(sumIcon("halfPaid", "cs-icon"), t("csDiscounted", { n: shown(rec.discounted) })),
    item(inlineIcon('<rect x="3" y="12" width="8" height="8" rx="1.5"/><rect x="13" y="12" width="8" height="8" rx="1.5"/><rect x="8" y="3" width="8" height="8" rx="1.5"/>'),
      t("csMerges", { n: shown(rec.merges) })),
    item(inlineIcon('<path d="M6 6 L18 18 M18 6 L6 18"/>'), t("csMisses", { n: shown(rec.misses) })),
    item(sumIcon("seasonOk", "cs-icon"), t("csSeason", { ok: shown(rec.seasonOk), bad: shown(rec.seasonBad) })));
  const body = el("div", "cs-body");
  body.append(big, el("i", "cs-rule"), small);
  if (rec.unsaved && from === "now") body.appendChild(el("p", "cs-unsaved", t("clearUnsaved")));
  const foot = el("div", "cs-foot");
  const memo = el("button", "btn cream cs-side", t("memoBtn")), menu = el("button", "btn cream cs-side", t("menuReview"));
  const main = el("button", "btn red cs-main", from === "now" ? t("playAgain") : t("backToClears"));
  for (const b of [memo, main, menu]) b.type = "button";
  memo.onclick = () => showMemories(rec, from);
  menu.onclick = () => reviewBook(rec, from);
  main.onclick = from === "now" ? () => confirmAgain(rec) : () => showClears();
  foot.append(memo, main, menu);
  all.append(head, body, foot);
  return all;
}
// "再玩一次" asks first: the game just won is kept in the clear records, the new game starts from day 1
function confirmAgain(rec) {
  goModal({ cardClass: "ask-card", custom: () => {
    const f = document.createDocumentFragment(), row = el("div", "ask-row");
    const no = el("button", "btn cream", t("againNo")), yes = el("button", "btn red", t("playAgain"));
    no.type = yes.type = "button";
    no.onclick = () => goModal(clearSummaryOpts(rec, "now"));
    yes.onclick = () => newGame(); // (it closes every popup)
    row.append(no, yes);
    f.append(el("h1", "", t("againTitle")), el("p", "ask-line", t(rec.unsaved ? "againLineUnsaved" : "againLine")), row);
    return f;
  } });
}

// 厨房回忆 (the user, 12/12 night): two tabs, 招牌记忆 (the default) and 店里的朋友, from the record of that game only;
// "返回总结" goes back to the summary it was opened from.
let memoTab = "dishes", memoBoardOpen = false;
function showMemories(rec, from) {
  memoTab = "dishes";
  memoBoardOpen = false;
  goModal({ cardClass: "memo-card", custom: () => buildMemories(rec, from) });
}
function buildMemories(rec, from) {
  const all = document.createDocumentFragment(), tabs = el("div", "memo-tabs"), page = el("div", "memo-page");
  const m = rec.memo || { complete: false };
  const draw = () => {
    tabs.innerHTML = "";
    for (const [id, label] of [["dishes", t("memoDishes")], ["friends", t("memoFriends")], ["figs", t("memoFigs")]]) {
      const b = el("button", "memo-tab" + (memoTab === id ? " on" : ""), label);
      b.type = "button";
      b.setAttribute("aria-pressed", memoTab === id ? "true" : "false");
      b.onclick = () => { memoTab = id; draw(); };
      tabs.appendChild(b);
    }
    page.innerHTML = "";
    page.scrollTop = 0;
    if (memoTab === "figs") drawMemoFigs(page, rec); // (12/15: kept with the record, not from the log)
    else if (!m.complete) page.appendChild(el("p", "memo-none", t("memoIncomplete")));
    else if (memoTab === "dishes") drawMemoDishes(page, m);
    else drawMemoFriends(page, m, draw);
  };
  draw();
  const back = el("button", "btn cream memo-back", t("backToSummary"));
  back.type = "button";
  back.onclick = () => goModal(clearSummaryOpts(rec, from));
  all.append(el("h1", "memo-title", t("memoTitle")), tabs, page, back);
  return all;
}
function memoDishArt(id) {
  const r = recipeById(id);
  if (!r) return el("div", "art");
  const a = dishArt(r, 0);
  a.title = dishName(r);
  return a;
}
function memoCard(label, cls) {
  const c = el("section", "memo-cell " + (cls || ""));
  c.appendChild(el("h3", "memo-label", label));
  return c;
}
// a classmate's happy face, cut to a round portrait around the face alone (data/game_data.js classmateFaces; the user,
// 12/14: "只保留人脸", Ty's light bulb showed in the tasting request's card, then "Yes, use it there" for 厨房回忆 too);
// their plain picture if the face is missing, and anyone not listed there, keep the usual crop (style.css)
function memoAvatar(look, cls = "memo-ava") {
  const a = el("span", cls), file = faceFile(look, "happy");
  artCss(a.style, "background-image", file);
  const crop = file !== look && (D.classmateFaces || {})[classmateKey(look)];
  if (crop) cropToFace(a, crop);
  const probe = new Image();
  probe.onerror = () => {
    if (artRetry(probe)) return; // (its smaller copy failed: artCss shows the original face)
    artCss(a.style, "background-image", look); a.style.backgroundSize = a.style.backgroundPosition = "";
  };
  probe.src = artPath(file);
  return a;
}
// The background of a round picture set so that the face's middle (crop.x, crop.y: parts of the picture's width and
// height) sits in its middle, crop.d of the picture's width across it. A background's percent position p puts the
// picture's p point on the box's p point, so p = (x - d/2) / (1 - d) across and (y·r - d/2) / (r - d) down, where r is
// the picture's height over its width; the size, 100/d % of the box's width, keeps it right at any size of the box.
function cropToFace(a, crop) {
  const { x, y, d } = crop, r = D.classmateFaceAspect || 1.2;
  a.style.backgroundSize = `${(100 / d).toFixed(2)}% auto`;
  a.style.backgroundPosition = `${((x - d / 2) / (1 - d) * 100).toFixed(2)}% ${((y * r - d / 2) / (r - d) * 100).toFixed(2)}%`;
}
function memoWho(look, type) { return (look && lookName(look)) || (D.customerTypes[type] ? typeName(type) : t("noRecord")); }
function drawMemoDishes(page, m) {
  const grid = el("div", "memo-grid");
  const dishRow = (ids, lines, tie) => {
    const row = el("div", "memo-dish");
    row.appendChild(memoDishArt(ids[0]));
    const words = el("div", "memo-words"), name = el("div", "memo-name");
    name.textContent = ids.map(id => recipeById(id) ? dishName(recipeById(id)) : t("noRecord")).join(t("listSep"));
    name.title = name.textContent;
    if (tie) words.appendChild(el("span", "memo-tie", t("memoTie")));
    words.appendChild(name);
    for (const l of lines) words.appendChild(el("div", "memo-line", l));
    row.appendChild(words);
    return row;
  };
  // 1 第一份灵感
  const first = memoCard(t("memoFirst"));
  first.appendChild(m.first ? dishRow([m.first.dish], [t("memoFoundDay", { n: m.first.day })]) : el("p", "memo-empty", t("noRecord")));
  // 2 店里的人气王
  const pop = memoCard(t("memoPopular"));
  pop.appendChild(m.popular ? dishRow(m.popular.dishes, [t("memoSold", { n: m.popular.n })], m.popular.dishes.length > 1)
    : el("p", "memo-empty", t("memoNoSales")));
  // 3 最值钱的一单: what came in for it, then the dish's money and the order's rewards apart
  const best = memoCard(t("memoBest"), "best");
  if (m.best && m.best.length) {
    const o = m.best[0], row = dishRow([o.dish], [], m.best.length > 1);
    const who = el("div", "memo-who");
    if (o.look) who.appendChild(memoAvatar(o.look, "memo-ava small"));
    who.appendChild(el("span", "", `${memoWho(o.look, o.type)} · ${t("memoDay", { n: o.day })}`));
    const words = row.querySelector(".memo-words");
    words.appendChild(who);
    words.appendChild(el("div", "memo-big", t("memoEarned", { n: o.total })));
    const parts = [t("memoPaid", { n: o.paid })];
    if (o.reward) parts.push(t("memoReward", { n: o.reward }));
    if (o.discovery) parts.push(t("memoFirstSale", { n: o.discovery }));
    words.appendChild(el("div", "memo-small", parts.join(" · ")));
    if (m.best.length > 1) words.appendChild(el("div", "memo-small", t("memoTiedOrders", { n: m.best.length })));
    best.appendChild(row);
  } else best.appendChild(el("p", "memo-empty", t("memoNoSales")));
  // 4 菜单的最后一块拼图
  const last = memoCard(t("memoLast"));
  last.appendChild(m.last ? dishRow([m.last.dish], [t("memoLastDay", { n: m.last.day })]) : el("p", "memo-empty", t("memoNotYet")));
  grid.append(first, pop, best, last);
  page.appendChild(grid);
}
function drawMemoFriends(page, m, redraw) {
  const wrap = el("div", "memo-friends");
  const f = m.friends;
  // 1 头号熟客
  const top = memoCard(t("memoTop"), "top");
  if (f && f.length) {
    const most = f[0].n, tied = f.filter(x => x.n === most), who = el("div", "memo-topwho");
    who.appendChild(memoAvatar(tied[0].look, "memo-ava big"));
    const words = el("div", "memo-words");
    if (tied.length > 1) words.appendChild(el("span", "memo-tie", t("memoTie")));
    words.append(el("div", "memo-name", tied.map(x => memoWho(x.look)).join(t("listSep"))), el("div", "memo-line", t("memoAte", { n: most })));
    who.appendChild(words);
    top.appendChild(who);
  } else top.appendChild(el("p", "memo-empty", t("memoIncomplete")));
  // 2 招待过哪些顾客: successful serves by the type they came as each time
  const types = memoCard(t("memoTypes"), "types"), row = el("div", "memo-types");
  for (const type of Object.keys(D.customerTypes)) {
    const cell = el("div", "memo-type"), stampEl = el("span", "type-stamp", typeStampName(type));
    stampEl.style.color = typeStampColor(type);
    cell.append(stampEl, el("b", "", (m.types && m.types[type]) || 0), el("span", "", t("memoGuests")));
    row.appendChild(cell);
  }
  types.appendChild(row);
  // 3 熟客榜: places 1-3 (equal meals share a place); a tie at the edge can be opened
  const board = memoCard(t("memoBoard"), "board");
  if (f && f.length) {
    const ranked = f.map(x => ({ ...x, rank: 1 + f.filter(y => y.n > x.n).length })).filter(x => x.rank <= 3);
    const shown = memoBoardOpen ? ranked : ranked.slice(0, 3), list = el("ol", "memo-board");
    for (const x of shown) {
      const li = el("li", "memo-rank"), name = el("span", "memo-rname", memoWho(x.look));
      if (f.filter(y => y.n === x.n).length > 1) name.appendChild(el("span", "memo-tie", t("memoTie"))); // (a shared place says so)
      li.append(el("b", "memo-place", t("memoPlace", { n: x.rank })), memoAvatar(x.look, "memo-ava small"),
        name, el("span", "memo-meals", t("memoMeals", { n: x.n })));
      list.appendChild(li);
    }
    board.appendChild(list);
    if (ranked.length > 3) {
      const more = el("button", "memo-more", memoBoardOpen ? t("memoLess") : t("memoMoreTied", { n: ranked.length - 3 }));
      more.type = "button";
      more.onclick = () => { memoBoardOpen = !memoBoardOpen; redraw(); };
      board.appendChild(more);
    }
  } else board.appendChild(el("p", "memo-empty", t("memoIncomplete")));
  wrap.append(top, types, board);
  page.appendChild(wrap);
}

// 手办收藏 in 厨房回忆 (12/15): that game's figurines, the missing ones as silhouettes, and its class photo if it had one
function drawMemoFigs(page, rec) {
  if (!rec.figs) { page.appendChild(el("p", "memo-none", t("memoFigsOld"))); return; }
  const owned = rec.figs.owned || [];
  if (!owned.length) page.appendChild(el("p", "memo-none", t("memoFigsNone")));
  page.appendChild(figGrid(owned));
  if (rec.figs.photo) page.append(el("h3", "memo-label", t("photoTitle")), classPhoto());
}
// 通关记录 (from the cover): every clear, the latest first; "查看总结" opens that game's own summary.
function showClears() { goModal({ cardClass: "clears-card", custom: () => buildClears() }); }
function buildClears() {
  const all = document.createDocumentFragment(), list = readClears(), box = el("div", "clears-list");
  if (list === null) box.appendChild(el("p", "clears-empty", t("clearsUnreadable")));
  else if (!list.length) box.appendChild(el("p", "clears-empty", t("clearsEmpty")));
  else {
    const order = [...list].sort((a, b) => a.at - b.at);
    for (const rec of [...order].reverse()) {
      const row = el("div", "clears-row"), words = el("div", "clears-words");
      const nth = el("b", "", t("clearsNth", { n: order.indexOf(rec) + 1 }) + " · "), day = el("time", "", clearDate(rec));
      nth.appendChild(day); // (the date never breaks)
      words.append(nth,
        el("span", "", t("clearsLine", { days: rec.days, found: rec.found, total: rec.total, earned: rec.earned, served: rec.served })));
      const view = el("button", "btn cream clears-view", t("clearsView"));
      view.type = "button";
      view.onclick = () => goModal(clearSummaryOpts(rec, "history"));
      const out = el("button", "btn cream clears-view clears-export", t("clearsExport"));
      out.type = "button";
      out.onclick = () => showClearExport(rec, order.indexOf(rec) + 1);
      const btns = el("div", "clears-btns");
      btns.append(out, view);
      row.append(words, btns);
      box.appendChild(row);
    }
  }
  const back = el("button", "btn cream clears-back", t("backToCover"));
  back.type = "button";
  back.onclick = () => closeModal();
  all.append(el("h1", "clears-title", t("clearsTitle")), box, el("p", "clears-note", t("clearsNote")), back);
  return all;
}
// 导出 (12/17 night, the user: "两项都加"): one clear as a JSON file (its record; its whole save and every step when
// keepClearSave kept it), the steps as a table, or the JSON copied (where the page can't download, as in developer mode).
// A won game is for looking back only: developer mode's 导入存档 says it can't be played on.
function clearExportJson(rec, n, full) {
  const st = full ? { ...full.state } : null, steps = st ? st.log || [] : null;
  if (st) delete st.log;
  return JSON.stringify({ game: "Weirdo Kitchen", kind: "clear", exportedAt: new Date().toISOString(), lang: isZh() ? "zh" : "en",
    clear: { number: n, date: clearDate(rec), ...rec }, day: rec.days, recipes: rec.found + "/" + rec.total, earned: rec.earned,
    steps, save: st ? { v: SAVE_VERSION, savedAt: full.savedAt || rec.at, nextId: full.nextId, state: st } : null }, saveReplacer, 1);
}
function clearFileName(rec, n, ext) {
  const d = new Date(rec.at), p = x => String(x).padStart(2, "0");
  return `weirdo-kitchen-clear${n}-day${rec.days}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.${ext}`;
}
async function showClearExport(rec, n) {
  const full = await loadClearSave(rec); // (unpacked first, a few ms: the buttons then act at once)
  goModal({ cardClass: "tool-card dev-card clear-export", custom: () => {
    const f = document.createDocumentFragment(), steps = full && full.state.log ? full.state.log.length : 0;
    f.appendChild(el("h1", "tc-title", t("clearExportTitle")));
    f.appendChild(el("p", "tc-line", t("clearExportLine", { nth: t("clearsNth", { n }), date: clearDate(rec), days: rec.days, found: rec.found, total: rec.total })));
    f.appendChild(el("p", "tc-note", full ? t("clearExportFull", { n: steps }) : t(rec.full === "nospace" ? "clearExportNoRoom" : "clearExportNoFull")));
    const box = el("textarea", "dev-box");
    box.readOnly = true;
    box.hidden = true;
    const row = cardButtons([[t("devJson"), "red", () => devDownload(clearFileName(rec, n, "json"), clearExportJson(rec, n, full), "application/json")],
      ...(full ? [[t("devCsv"), "gold", () => devDownload(clearFileName(rec, n, "csv"), devCsv(full.state.log || []), "text/csv;charset=utf-8")]] : []),
      [t("devCopy"), "cream", () => devCopy(clearExportJson(rec, n, full), box)]]);
    row.classList.add("dev-btns");
    const back = cardButtons([[t("backToClears"), "cream", () => showClears()]]);
    f.append(row, box, el("p", "tc-note", t("clearExportNote")), back);
    return f;
  } });
}
// 回顾菜单: the recipe book of that game, read only; closing it goes back to its summary
function reviewBook(rec, from) {
  if (!rec.book) { // (a record kept without its menu says so, never an empty book)
    goModal({ cardClass: "ask-card", custom: () => {
      const f = document.createDocumentFragment(), row = el("div", "ask-row"), back = el("button", "btn red", t("backToSummary"));
      back.type = "button";
      back.onclick = () => goModal(clearSummaryOpts(rec, from));
      row.appendChild(back);
      f.append(el("h1", "", t("menuReview")), el("p", "ask-line", t("memoIncomplete")), row);
      return f;
    } });
    return;
  }
  bookSrc = rec.book;
  showRecipeBook({ back: clearSummaryOpts(rec, from) });
}

// 0 for starting ingredients, otherwise its position in the unlock order (later = higher).
function unlockRank(type) {
  if (D.ingredients[type].start) return 0;
  const i = bookData().unlockOrder.indexOf(type); // (the book of a clear ranks by that game's unlocks)
  return i < 0 ? 99 : i + 1;
}

// The recipe book (the user, 12/12, keeping its look): under the title ("菜谱 68/88") three views, one at a time:
// 已发现 (the dishes found, the default: look up a recipe at once), 待探索 (the dishes still to find) and 失败记录 (pairs
// cooked with no dish, on demand). One row of taste tabs (customers order a taste) for the first two; an ingredient
// filter folded into one entry ("按食材：全部 ▾": open it for the foods, pick one and it folds again: "按食材：草莓 ▾")
// that all three views follow. The open view, taste and food are remembered while the page is open.
let bookTab = "all", bookFood = null, bookView = "known", bookFoodsOpen = false, bookFailedAll = false, bookClue = null;
// the game the book shows: this one, or a clear's record while 回顾菜单 is open (then nothing in it changes a game)
let bookSrc = null;
function bookData() { return bookSrc || state; }
function showRecipeBook(opts = {}) {
  noteBookOpen(); // (手办互动: opened three times in a short while)
  bookFoodsOpen = false; // (the foods show only while one is being chosen: the user, 12/12 "食材筛选默认折叠")
  const pool = D.recipes.filter(r => bookData().poolRecipes.includes(r.id));
  const known = pool.filter(r => bookData().knownRecipes.includes(r.id));
  const views = el("div", "book-views"), tabs = el("div", "book-tabs"), filter = el("div", "book-filter"), page = el("div", "book");
  const order = Object.keys(D.ingredients);
  const draw = () => {
    // the three views
    views.innerHTML = "";
    for (const [id, label] of [["known", t("bookViewKnown", { n: known.length })], ["explore", t("bookViewExplore", { n: pool.length - known.length })],
      ["failed", t("bookViewFailed")]]) {
      const b = el("button", "book-view" + (id === bookView ? " on" : ""), label);
      b.type = "button";
      b.setAttribute("aria-pressed", id === bookView ? "true" : "false");
      b.onclick = () => { bookView = id; bookFoodsOpen = false; draw(); };
      views.appendChild(b);
    }
    // the taste tabs (not for failed pairs, which have no taste)
    tabs.innerHTML = "";
    tabs.hidden = bookView === "failed";
    for (const id of ["all", ...D.tastes.map(x => x.id)]) {
      const of = r => id === "all" || recipeTastes(r).includes(id);
      const n = known.filter(of).length, total = pool.filter(of).length;
      const tab = el("button", "book-tab" + (id === bookTab ? " on" : ""));
      tab.type = "button";
      tab.style.setProperty("--c", id === "all" ? "#8A5632" : (D.tasteColors && D.tasteColors[id]) || "#8A5632");
      tab.append(el("span", "", id === "all" ? t("bookAll") : tasteName(id)), el("small", "", n + "/" + total));
      tab.title = id === "all" ? t("bookAllTitle", { n, total }) : t("bookTabTitle", { taste: tasteName(id), n, total });
      tab.setAttribute("aria-pressed", id === bookTab ? "true" : "false");
      tab.onclick = () => { bookTab = id; draw(); };
      tabs.appendChild(tab);
    }
    // the ingredient filter, folded: the foods of the open taste (all of them for failed pairs)
    const ofTab = bookData().unlocked.filter(k => bookView === "failed" || bookTab === "all" || D.ingredients[k].taste === bookTab)
      .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    if (bookFood && !ofTab.includes(bookFood)) bookFood = null;
    filter.innerHTML = "";
    const pickBtn = el("button", "book-filter-btn" + (bookFoodsOpen ? " open" : "") + (bookFood ? " on" : ""));
    pickBtn.type = "button";
    if (bookFood) pickBtn.appendChild(ingredientArt(bookFood));
    pickBtn.append(el("span", "", t("bookFoodPick", { name: bookFood ? ingName(bookFood) : t("bookFoodAll") })), el("b", "book-caret", "▾"));
    pickBtn.setAttribute("aria-expanded", bookFoodsOpen ? "true" : "false");
    pickBtn.onclick = () => { bookFoodsOpen = !bookFoodsOpen; draw(); };
    filter.appendChild(pickBtn);
    if (bookFoodsOpen) {
      const foods = el("div", "book-foods");
      for (const k of [null, ...ofTab]) {
        const chip = el("button", "food-chip" + (k ? "" : " all") + (k && k === bookFood ? " on" : ""));
        chip.type = "button";
        if (k) { chip.append(ingredientArt(k), el("span", "", ingName(k))); chip.title = t("bookFoodTip", { name: ingName(k) }); }
        else chip.append(el("span", "", t("bookFoodReset"))); // (not a second "全部" next to the taste row's)
        chip.setAttribute("aria-pressed", k === bookFood ? "true" : "false");
        chip.onclick = () => { bookFood = k; bookFoodsOpen = false; bookClue = null; draw(); };
        foods.appendChild(chip);
      }
      filter.appendChild(foods);
    }
    page.innerHTML = "";
    page.scrollTop = 0;
    if (bookView === "known") drawKnownView(page, pool);
    else if (bookView === "explore") drawExploreView(page, pool, draw);
    else drawFailedView(page, draw);
  };
  draw();
  const body = el("div", "book-wrap");
  body.append(views, tabs, filter, page);
  const modal = {
    title: t("recipeBookTitle", { n: known.length, total: pool.length }),
    body,
    cardClass: "book-card",
    lines: known.length === pool.length ? [t("allDiscovered")] : [],
    // (from a clear's summary: its button says 返回总结 and goes back to it)
    button: opts.back ? t("backToSummary") : undefined,
    onClick: opts.back ? () => { bookSrc = null; modalQueue.unshift(opts.back); } : undefined
  };
  if (opts.back) goModal(modal); else showModal(modal);
}
const ofBookTaste = r => bookTab === "all" || recipeTastes(r).includes(bookTab);
// 已发现: the dishes found, two to a row as before (the picture and the name first, the recipe and base price quieter)
function drawKnownView(page, pool) {
  const known = pool.filter(r => bookData().knownRecipes.includes(r.id) && ofBookTaste(r) && (!bookFood || r.ingredients.includes(bookFood)));
  if (!known.length) {
    page.appendChild(el("p", "book-empty", bookFood ? t("bookFoodNone", { name: ingName(bookFood) })
      : bookTab !== "all" ? t("bookNoneYet", { taste: tasteName(bookTab) }) : t("bookNoneAtAll")));
    return;
  }
  const list = el("div", "recipe-list");
  for (const r of known) list.appendChild(knownDishRow(r));
  page.appendChild(list);
}
// 待探索: the dishes not found yet whose two foods are both unlocked (not that they are in the pantry), counted by food
// instead of one "??? + food" line each: "果冻 · 还有 4 道". A food opened says its clue once ("果冻 + 未知食材 · 还有 4 道")
// and which unlocked foods were never tried with it. Without a filter each dish counts under its newer food (the other
// one is older, so always unlocked); with a food picked, its dishes. One sentence explains; the rules are behind "?".
// With every food unlocked (12/13 sheet), an opened food also shows the taste of the unknown food of each of its
// recipes still to find, one taste tag per recipe, never the food's name (tasteClueOn).
function drawExploreView(page, pool, redraw) {
  const left = pool.filter(r => !bookData().knownRecipes.includes(r.id) && ofBookTaste(r));
  const open = left.filter(r => r.ingredients.every(i => bookData().unlocked.includes(i)));
  const locked = left.length - open.length;
  const head = el("div", "explore-head");
  head.appendChild(el("h3", "", t("exploreTitle")));
  const clueOn = tasteClueOn(bookData());
  const note = el("p", "explore-note", t(clueOn ? "exploreNoteAll" : "exploreNote"));
  const more = el("button", "explore-help", "?");
  more.type = "button";
  more.title = t("exploreRules");
  const rules = el("p", "explore-rules", t("exploreRules"));
  rules.hidden = true;
  more.onclick = () => { rules.hidden = !rules.hidden; };
  note.appendChild(more);
  head.append(note, rules);
  page.appendChild(head);
  const keyOf = r => bookFood ? (r.ingredients.includes(bookFood) ? bookFood : null)
    : [...r.ingredients].sort((x, y) => unlockRank(y) - unlockRank(x))[0];
  // (accepted tasting requests' foods: their rows and slots stand out, 12/13 evening; several at once since 12/14)
  const themes = bookSrc ? [] : tastingThemesOn(), isTheme = food => themes.includes(food);
  const counts = new Map();
  for (const r of open) {
    const key = keyOf(r);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (!counts.size) page.appendChild(el("p", "book-empty", t("exploreNone")));
  else {
    const table = el("div", "explore-table");
    const th = el("div", "explore-row head");
    th.append(el("span", "", t("exploreHeadFood")), el("span", "", t("exploreHeadClue")));
    table.appendChild(th);
    for (const [food, n] of [...counts].sort((a, b) => b[1] - a[1] || unlockRank(b[0]) - unlockRank(a[0]))) {
      const row = el("button", "explore-row" + (bookClue === food ? " open" : "") + (isTheme(food) ? " tasting" : ""));
      row.type = "button";
      const name = el("span", "explore-food");
      name.append(ingredientArt(food), el("span", "", ingName(food)));
      if (isTheme(food)) name.appendChild(uiImg(D.ui.tastingIcon, "explore-tasting-icon"));
      row.append(name, el("span", "explore-left", t("exploreLeft", { n })), el("b", "book-caret", bookClue === food ? "▴" : "▾"));
      row.onclick = () => { bookClue = bookClue === food ? null : food; redraw(); };
      table.appendChild(row);
      if (bookClue === food) {
        const clue = el("div", "explore-clue" + (isTheme(food) ? " tasting" : ""));
        clue.appendChild(el("p", "explore-clue-line", t("exploreClue", { name: ingName(food), n })));
        if (clueOn) { // the final clue: the unknown food's taste, one tag per recipe still to find
          const order = id => D.tastes.findIndex(x => x.id === id);
          const tastes = open.filter(r => keyOf(r) === food).map(r => D.ingredients[r.ingredients.find(i => i !== food)].taste)
            .sort((a, b) => order(a) - order(b));
          const row = el("div", "explore-tastes");
          row.appendChild(el("span", "explore-partners-label", t("exploreTasteClue")));
          for (const id of tastes) row.appendChild(tasteChip(id));
          clue.appendChild(row);
        }
        // (a pair ruled out by the juice or the juicer, 12/15, is no longer "untried": it has a row of its own)
        const outs = bookData().excludedPairs || [];
        const untried = bookData().unlocked.filter(p => p !== food && !bookData().failedPairs.includes(pairKey(food, p))
          && !outs.includes(pairKey(food, p))
          && !pool.some(r => r.ingredients.includes(food) && r.ingredients.includes(p) && bookData().knownRecipes.includes(r.id)));
        if (untried.length) {
          const chips = el("div", "explore-partners");
          chips.appendChild(el("span", "explore-partners-label", t("exploreUntried")));
          for (const p of untried) { const c = el("span", "pair-chip new"); c.append(ingredientArt(p), el("span", "pair-name", ingName(p))); chips.appendChild(c); }
          clue.appendChild(chips);
        }
        const ruled = bookData().unlocked.filter(p => p !== food && outs.includes(pairKey(food, p)) && !bookData().failedPairs.includes(pairKey(food, p)));
        if (ruled.length) {
          const chips = el("div", "explore-partners");
          chips.appendChild(el("span", "explore-partners-label", t("exploreRuledOut")));
          for (const p of ruled) { const c = el("span", "pair-chip out"); c.append(ingredientArt(p), el("span", "pair-name", ingName(p))); chips.appendChild(c); }
          clue.appendChild(chips);
        }
        // what the recipe lens showed of this food's dishes still to find (12/15): their pictures, never their names
        const lens = bookSrc ? [] : [...new Set((state.lensSeen || []).filter(x => x.food === food && !state.knownRecipes.includes(x.dish)).map(x => x.dish))];
        if (lens.length) {
          const row = el("div", "explore-partners explore-lens");
          row.appendChild(el("span", "explore-partners-label", t("exploreLens")));
          for (const id of lens) row.appendChild(lensArt(recipeById(id)));
          clue.appendChild(row);
        }
        table.appendChild(clue);
      }
    }
    page.appendChild(table);
  }
  if (locked > 0) page.appendChild(el("p", "locked-note", t("lockedMore", { n: locked })));
}
// 失败记录: on demand. With a food picked, the pairs with it that gave no dish; else a line asking for a food (the foods
// that have failed pairs to pick from) and "查看全部" for the whole list.
// Since 12/15 the pairs the juice or the juicer ruled out are listed apart, after the failed ones ("灵感排除": never cooked).
function drawFailedView(page, redraw) {
  const split = list => list.map(k => k.split("+")).filter(([a, b]) => D.ingredients[a] && D.ingredients[b]);
  const pairs = split(bookData().failedPairs);
  const outs = split((bookData().excludedPairs || []).filter(k => !bookData().failedPairs.includes(k)));
  const chipsOf = (list, cls = "") => {
    const box = el("div", "tried-chips");
    for (const [a, b] of list) box.appendChild(el("span", "tried-chip" + cls, ingName(a) + " + " + ingName(b)));
    return box;
  };
  if (!pairs.length && !outs.length) { page.appendChild(el("p", "book-empty", t("failedNone"))); return; }
  if (bookFood) {
    const mine = pairs.filter(pr => pr.includes(bookFood)), mineOut = outs.filter(pr => pr.includes(bookFood));
    page.appendChild(el("h3", "book-sub", t("failedTitleFor", { name: ingName(bookFood) })));
    page.appendChild(mine.length ? chipsOf(mine) : el("p", "book-empty", t("failedNoneFor", { name: ingName(bookFood) })));
    if (mineOut.length) page.append(el("h3", "book-sub", t("ruledOutTitleFor", { name: ingName(bookFood) })), chipsOf(mineOut, " out"));
    return;
  }
  if (bookFailedAll) {
    if (pairs.length) page.append(el("h3", "book-sub", t("triedTitle")), chipsOf(pairs));
    if (outs.length) page.append(el("h3", "book-sub", t("ruledOutTitle")), chipsOf(outs, " out"));
    return;
  }
  page.appendChild(el("p", "failed-prompt", t("failedPrompt")));
  const both = [...pairs, ...outs];
  const foods = [...new Set(both.flat())].sort((a, b) => Object.keys(D.ingredients).indexOf(a) - Object.keys(D.ingredients).indexOf(b));
  const pick = el("div", "failed-foods");
  for (const k of foods) {
    const n = both.filter(pr => pr.includes(k)).length;
    const chip = el("button", "food-chip");
    chip.type = "button";
    chip.append(ingredientArt(k), el("span", "", `${ingName(k)} ${n}`));
    chip.onclick = () => { bookFood = k; redraw(); };
    pick.appendChild(chip);
  }
  page.appendChild(pick);
  const all = el("button", "btn gold failed-all", t("failedAll", { n: both.length }));
  all.type = "button";
  all.onclick = () => { bookFailedAll = true; redraw(); };
  page.appendChild(all);
}
// One found dish: its picture and name, then its two foods and base price (quieter), its tastes
function knownDishRow(r) {
  const row = el("div", "recipe-row");
  const [a, b] = r.ingredients.map(ingName);
  const text = el("div");
  const chips = el("div", "chips");
  recipeTastes(r).forEach(x => chips.appendChild(tasteChip(x)));
  text.append(el("div", "rname", dishName(r)), el("div", "rline", t("bookLine", { a, b, n: r.basePrice })), chips);
  row.append(dishArt(r), text);
  return row;
}

// ---------- first-time tips ----------
// Each tip appears once, next to the thing it explains, when its moment comes (the order of
// the onboarding script). "Got it" closes it and shows the next one; "?" lists them all.
const TIP_ORDER = ["welcome", "buy", "bell", "cook", "discover", "serve", "sales", "closing", "merge", "dishMerge", "season", "critic", "swap",
  "shrine", "fair", "tasting", "bag", "counterFigs"]; // (the last five: the shrine's parts, 12/16)
// the shrine's tips point at it: its picture in the kitchen (the computer), the top bar's button (a phone)
const SHRINE_TIP_AT = [["#shrine-spot", "left"], ["#shrine-btn", "below"]];
let tipsSeen = new Set();
try { tipsSeen = new Set(JSON.parse(localStorage.getItem("wk_tips_seen") || "[]")); } catch (e) {}
const tipQueue = [];
let tipActive = null;

// A tip in the current language (English where the Chinese file has none), as { title, icon, paras } with its numbers
// filled in ({pct}: the daytime markup, {n}: customers a day, {s2} / {s3}: the total sales from which customers want 2★ /
// 3★); a tip written as one text is one paragraph.
function tipFor(key) {
  const tip = (S.tips && S.tips[key]) || LANGS.en.tips[key];
  const fill = s => String(s).replaceAll("{pct}", MARKUP_PCT).replaceAll("{n}", CUSTOMERS_PER_DAY)
    .replaceAll("{s2}", econ("CUSTOMER_GROWTH_TRANSITION_SALES", 53)).replaceAll("{s3}", econ("CUSTOMER_GROWTH_LATE_SALES", 120));
  const para = p => typeof p === "string" ? fill(p)
    : { ...p, text: p.text && fill(p.text), lines: p.lines && p.lines.map(l => ({ ...l, text: fill(l.text) })) };
  return { title: fill(tip.title), icon: tip.icon || "", paras: (tip.paras || [tip.text]).map(para) };
}
// targetSel: a selector, or a list of [selector, side] tried in order (the first one on screen gets the tip's point)
function showTip(key, targetSel, side) {
  if (tipsSeen.has(key) || tipQueue.some(q => q.key === key) || (tipActive && tipActive.key === key)) return;
  tipQueue.push({ key, targetSel, side });
  if (!tipActive) nextTip();
}
function nextTip() {
  tipActive = tipQueue.shift() || null;
  drawTip();
}
// A waiting tip shows now; the one on screen waits right behind it. True when that tip is (now) on screen.
function promoteTip(key) {
  if (tipActive && tipActive.key === key) return true;
  const i = tipQueue.findIndex(q => q.key === key);
  if (i < 0) return false;
  const [entry] = tipQueue.splice(i, 1);
  if (tipActive) tipQueue.unshift(tipActive);
  tipActive = entry;
  drawTip();
  return true;
}
// the 早市 tip points at the market (on a phone showing the pantry, at the market's tab)
const BUY_TIP_AT = [["#market-panel", "right"], ['#bottom-tabs .bottom-tab[data-tab="market"]', "above"]];
function tipTarget(entry) {
  const list = Array.isArray(entry.targetSel) ? entry.targetSel : [[entry.targetSel, entry.side]];
  for (const [sel, side] of list) {
    const n = sel && document.querySelector(sel);
    if (n && n.getClientRects().length) return [n, side];
  }
  return [null, "center"];
}
// The tips' look (the user's picture and copy, 12/13): a cream bubble as wide as its lines need (up to a limit), the small
// picture and the red title on top over a thin line, the lines in dark brown (a new line for each sentence; a long one
// breaks only where the copy marks it, so "指定食材" or "5 位客人" stay whole), "知道了" in gold at the bottom right.
const BELL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="ring" d="M17.5 3.6l1.4-1.4M19.3 6.3l1.9-.4M15.2 2.5l.4-1.9"/>'
  + '<path class="bell" d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path class="bell" d="M10 20a2 2 0 0 0 4 0"/></svg>';
function tipIcon(kind) {
  const box = el("span", "tip-icon icon-" + kind); // ("icon-": a bare "book" or "die" class has styles of its own)
  const pic = file => { const i = uiImg(file); i.onerror = () => i.remove(); return i; };
  const sum = k => (D.ui.sumIcons || {})[k] || "";
  if (kind === "basket") box.appendChild(pic(sum("restock")));
  else if (kind === "book") box.appendChild(pic(sum("newDish"))); // (the recipe book's own picture, as the user asked)
  else if (kind === "served") box.appendChild(pic(sum("served")));
  else if (kind === "swap") box.appendChild(pic(sum("swap")));
  else if (kind === "coin") box.appendChild(pic(D.ui.coin));
  else if (kind === "wok") box.appendChild(pic(D.ui.wok));
  else if (kind === "star") box.appendChild(sprite("penStar", "tip-star"));
  else if (kind === "bell") box.innerHTML = BELL_SVG;
  else if (kind === "die") { const d = el("span", "die tip-die"); drawDie(d, 5); box.appendChild(d); }
  // (12/16: the shrine, the fair's steamer, the lucky bag, the tasting request's icon, a figurine on the counter)
  else if (kind === "shrine") box.appendChild(pic(D.ui.shrine));
  else if (kind === "fair") box.appendChild(pic((D.ui.blindBox || {}).closed || ""));
  else if (kind === "bag") box.appendChild(pic(D.ui.luckyBag));
  else if (kind === "tasting") box.appendChild(pic(D.ui.tastingIcon));
  else if (kind === "figure") { const k = state && state.fair ? counterFigs()[0] : null; if (k && figBy(k).art) box.appendChild(pic(figBy(k).art)); }
  return box;
}
// One line: its pieces between "|" never break inside (Chinese), "**…**" stressed, "↻" drawn like the slips' swap mark
function tipLine(text, cls = "") {
  const line = el("p", "tip-line" + (cls ? " " + cls : ""));
  for (const piece of text.split("|")) {
    const seg = el("span", "seg");
    piece.split("**").forEach((part, i) => {
      if (!part) return;
      const holder = i % 2 ? seg.appendChild(el("b", "em")) : seg;
      part.split("↻").forEach((w, k) => {
        if (k) holder.appendChild(el("span", "tip-swap", "↻"));
        if (w) starred(holder, w); // (a "★" is the game's star)
      });
    });
    line.appendChild(seg);
  }
  return line;
}
// A paragraph: its lines ("\n"), with its own small picture in front when it has one (解锁食材, 调味)
function tipPara(p) {
  const spec = typeof p === "string" ? { text: p } : p;
  const para = el("div", "tip-para" + (spec.icon ? " with-icon" : ""));
  if (spec.icon) para.appendChild(tipIcon(spec.icon));
  const lines = el("div", "tip-lines");
  for (const l of spec.lines || spec.text.split("\n").map(text => ({ text }))) lines.appendChild(tipLine(l.text, l.cls));
  para.appendChild(lines);
  return para;
}
// Draws the current tip (again after a language switch).
function drawTip() {
  $("tips").innerHTML = "";
  document.querySelectorAll(".tip-focus").forEach(n => n.classList.remove("tip-focus"));
  if (!tipActive) return;
  const { key } = tipActive;
  const [target, side] = tipTarget(tipActive);
  const data = tipFor(key);
  const tip = el("div", "tip tip-" + key);
  const head = el("div", "tip-head");
  if (data.icon) head.appendChild(tipIcon(data.icon));
  head.appendChild(starred(el("div", "tip-title"), data.title));
  const body = el("div", "tip-body");
  for (const p of data.paras) body.appendChild(tipPara(p));
  const ok = el("button", "btn gold tip-ok", t("gotIt"));
  ok.type = "button";
  ok.onclick = () => {
    tipsSeen.add(key);
    try { localStorage.setItem("wk_tips_seen", JSON.stringify([...tipsSeen])); } catch (e) {}
    nextTip();
  };
  const foot = el("div", "tip-foot");
  foot.appendChild(ok);
  tip.append(head, body, foot);
  $("tips").appendChild(tip);
  if (target) target.classList.add("tip-focus");
  placeTip(tip, target, side);
}
// Beside its target, its point aimed at it (the middle of a small target, the upper / left part of a big one); where the
// asked side has no room it goes to the other side, then above or below, so it never covers what it points at.
function placeTip(tip, target, side) {
  const W = tip.offsetWidth, H = tip.offsetHeight, pad = 16, gap = 18;
  let x = STAGE_W / 2 - W / 2, y = portrait ? 520 : 400, arrow = "", ax = 0, ay = 0;
  tip.classList.remove("arrow-up", "arrow-down", "arrow-left", "arrow-right");
  if (target && side !== "center") {
    const r = target.getBoundingClientRect(), s = $("stage").getBoundingClientRect();
    const tl = { x: (r.left - s.left) / stageScale, y: (r.top - s.top) / stageScale, w: r.width / stageScale, h: r.height / stageScale };
    ax = tl.x + Math.min(tl.w / 2, 300);
    ay = tl.y + Math.min(tl.h / 2, 120);
    const room = { right: STAGE_W - pad - (tl.x + tl.w + gap) >= W, left: tl.x - gap - pad >= W,
      below: STAGE_H - pad - (tl.y + tl.h + gap) >= H, above: tl.y - gap - pad >= H };
    const flip = { right: "left", left: "right", below: "above", above: "below" };
    const sideways = side === "right" || side === "left";
    const order = portrait && sideways ? ["above", "below"] : [side, flip[side], ...(sideways ? ["below", "above"] : ["right", "left"])];
    side = order.find(sd => room[sd]) || order[0];
    if (side === "right") { x = tl.x + tl.w + gap; y = ay - 34; arrow = "arrow-left"; }
    else if (side === "left") { x = tl.x - W - gap; y = ay - 34; arrow = "arrow-right"; }
    else if (side === "below") { x = ax - 44; y = tl.y + tl.h + gap; arrow = "arrow-up"; }
    else { x = ax - 44; y = tl.y - H - gap; arrow = "arrow-down"; }
  }
  const cx = Math.max(pad, Math.min(STAGE_W - W - pad, x)), cy = Math.max(pad, Math.min(STAGE_H - H - pad, y));
  tip.style.left = cx + "px"; tip.style.top = cy + "px";
  if (!arrow) return;
  tip.classList.add(arrow);
  if (arrow === "arrow-up" || arrow === "arrow-down") tip.style.setProperty("--ax", Math.max(18, Math.min(W - 36, ax - cx - 9)) + "px");
  else tip.style.setProperty("--ay", Math.max(18, Math.min(H - 36, ay - cy - 9)) + "px");
}

// ---------- drag and drop ----------
// Payloads: { kind: "stack", type, q } from the pantry, { kind: "dish", id } from the tray.
let dragging = null; // kept here because dataTransfer is unreadable during dragover

// With a mouse: the browser's drag and drop. With a finger or a pen (phones and tablets have no drag and drop for this),
// hold a food or a dish a moment and move it (the finger drag below); a quick swipe still scrolls, a tap is still a tap.
const NO_HOVER = window.matchMedia && matchMedia("(hover: none)").matches; // a touch screen with no mouse
function makeDraggable(node, payload, artNode) {
  node.draggable = !NO_HOVER; // (a phone's own drag of a draggable picture would fight the finger drag)
  // each press says which: a mouse gets the browser's drag (draggable), a finger or a pen the finger drag, with the
  // browser's own switched off for it (an iPad lifts a draggable thing by itself after a long press, which would take the
  // finger away from the game; an iPad with a trackpad, or a touch laptop, has both)
  node.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") { node.draggable = true; return; }
    node.draggable = false;
    fingerHold(e, node, payload, artNode);
  });
  node.addEventListener("dragstart", e => {
    dragging = payload;
    if (e.dataTransfer) { // (none on the finger drag's stand-in event: it has its own picture)
      e.dataTransfer.setData("text/plain", payload.kind);
      e.dataTransfer.effectAllowed = "move";
    }
    // A slightly bigger copy of the picture follows the pointer, with a soft shadow.
    if (artNode && e.dataTransfer && e.dataTransfer.setDragImage) {
      const size = Math.round(artNode.offsetWidth * 1.2 * stageScale);
      const ghost = el("div", "drag-ghost");
      ghost.style.width = ghost.style.height = size + "px";
      const img = artNode.querySelector("img");
      if (img) { const copy = img.cloneNode(); copy.removeAttribute("style"); ghost.appendChild(copy); } // not fitArt's placing
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, size / 2, size / 2);
      setTimeout(() => ghost.remove(), 0);
    }
    requestAnimationFrame(() => node.classList.add("lifting"));
  });
  node.addEventListener("dragend", () => { dragging = null; node.classList.remove("lifting"); clearDropHighlights(); });
}

// accepts(drag) decides whether to highlight; onDrop(drag) performs the action. (Kept on the node for the finger drag.)
function makeDropTarget(node, accepts, onDrop, onOver) {
  node._drop = { accepts, onDrop, onOver };
  node.addEventListener("dragover", e => {
    if (dragging && accepts(dragging)) { e.preventDefault(); node.classList.add("drop-ok"); if (onOver) onOver(dragging); }
  });
  node.addEventListener("dragleave", () => node.classList.remove("drop-ok"));
  node.addEventListener("drop", e => {
    e.preventDefault();
    node.classList.remove("drop-ok");
    const d = dragging;
    dragging = null;
    if (d && accepts(d)) onDrop(d);
  });
}

function clearDropHighlights() {
  document.querySelectorAll(".drop-ok").forEach(n => n.classList.remove("drop-ok"));
  clearHaggleBubbles();
}
// A dish dragged over a customer it costs too much for (its price plus the markup for the food they'd like, over their
// budget): they haggle in a speech bubble by their head, one of the serve picker's haggling lines, the same one for this
// dish and customer while it is held there (the user, 12/12 night: "做好的菜拖动到人身上的时候如果超过预算 得弹出一个气泡说
// 风味文字吧？"; the game's only speech bubble). It goes when the dish leaves them, is dropped or the drag ends.
function haggleBubble(c, dish) {
  const node = guestNodes.get(c.id);
  let text = "";
  if (node && dish && !refusalOf(dish, c)) {
    // (over the budget = what they'd be asked after any discount, p.offer: since the 12/13 smooth-unlock sheet the
    // discount comes before the budget's cut, so a half-price dish only haggles if its half is over the budget)
    const p = paymentFor(dish, c), budget = p.budget;
    if (p.offer > budget) text = tPick("haggleLines", pairHash(c.id, dish.id), { price: dish.price, budget, gap: p.offer - budget, pay: p.pay, ...partVars(p) });
  }
  document.querySelectorAll(".haggle-bubble").forEach(b => { if (!text || b.parentNode !== node) b.remove(); });
  if (!text) return;
  let b = node.querySelector(".haggle-bubble");
  if (!b) { b = el("div", "haggle-bubble"); b.setAttribute("role", "status"); node.appendChild(b); }
  const flip = state.counter.indexOf(c) === COUNTER_SLOTS - 1; // (the right-hand customer says it on their left)
  b.classList.toggle("on-left", flip); // (not "flip": that class is the new-dish card's turn)
  if (b.textContent !== text) b.textContent = text;
  placeBubble(b, node, c, flip);
  if (!touchDrag) { // (a mouse drag sends dragover all the time it is held there; a finger drag clears it as it moves on)
    clearTimeout(haggleBubble.timer);
    haggleBubble.timer = setTimeout(clearHaggleBubbles, 600);
  }
}
function clearHaggleBubbles() { document.querySelectorAll(".haggle-bubble").forEach(b => b.remove()); }
// The bubble by the customer's head, never by the dish (the user's notes, 12/12 night): 14px to the right of the head's
// outline (to the left for the right-hand customer), from the top of the hair down, its point towards the face; the
// order slip hangs above the hair, so it stays clear of it.
function placeBubble(b, node, c, flip) {
  const img = node.querySelector(".body .art img");
  if (!img) return;
  const k = stageScale || 1, nr = node.getBoundingClientRect(), ir = img.getBoundingClientRect();
  const x = (ir.left - nr.left) / k, y = (ir.top - nr.top) / k, w = ir.width / k, h = ir.height / k;
  const f = figureOf(c), head = headSpan(img, f), slip = slipNodes.get(c.id);
  let top = y + f.top * h; // (the top of the hair, and at least 8px under their slip, so it never covers the order)
  if (slip) top = Math.max(top, (slip.getBoundingClientRect().bottom - nr.top) / k + 8);
  b.style.top = Math.round(top) + "px";
  if (flip) { b.style.left = "auto"; b.style.right = Math.round(nr.width / k - (x + head.left * w) + 14) + "px"; }
  else { b.style.right = "auto"; b.style.left = Math.round(x + head.right * w + 14) + "px"; }
}
// Three customers can react at once, and bubbles beside their heads covered the one in the middle on a phone and met
// between two of them on a computer (12/13): a reaction bubble sits on the countertop in front of its customer instead,
// centred on them, its point up at them, in a layer of its own over the counter (the counter is drawn over the
// customers, so it would hide a bubble of theirs).
function sayLayer() {
  let layer = $("say-layer");
  if (!layer) { layer = el("div", ""); layer.id = "say-layer"; $("scene").insertBefore(layer, $("order-rail")); }
  return layer;
}
function placeSayOnCounter(b, c) {
  const scene = $("scene"), slot = state.counter.indexOf(c);
  if (slot < 0) return;
  // the customer's own spot (where they stand once they have walked in), not where they are this instant
  const line = scene.clientHeight * (sceneUi("counterTopY") ?? 66) / 100, half = b.offsetWidth / 2;
  const x = scene.clientWidth * slotX(slot) / 100;
  b.style.left = Math.round(Math.max(half + 4, Math.min(scene.clientWidth - half - 4, x))) + "px"; // (its middle: translate -50%)
  b.style.top = Math.round(line - 2) + "px"; // (on the countertop's edge, its point up at them)
}
// how far a classmate's head reaches left and right, as fractions of the picture's width: the outline (hair included)
// from the top of the hair to 30% further down, read once from the picture's see-through pixels
const headSpans = new Map();
function headSpan(img, f) {
  const key = img.currentSrc || img.src, usual = { left: 0.24, right: 0.76 }; // (about where the chibi heads end)
  if (headSpans.has(key)) return headSpans.get(key);
  if (!img.complete || !img.naturalWidth) return usual;
  let span = usual;
  try {
    const w = 64, h = Math.max(1, Math.round(64 * img.naturalHeight / img.naturalWidth));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let lo = w, hi = -1;
    for (let yy = Math.floor(f.top * h), end = Math.min(h - 1, Math.floor((f.top + 0.3) * h)); yy <= end; yy++)
      for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 60) { if (xx < lo) lo = xx; if (xx > hi) hi = xx; }
    if (hi >= 0) span = { left: lo / w, right: (hi + 1) / w };
  } catch (e) { /* a picture the page can't read back: the usual span */ }
  headSpans.set(key, span);
  return span;
}

// The finger drag (the user, 12/12, the phone layout). A finger (or a pen) held still on a food or a dish for
// TOUCH_HOLD_MS lifts it: a copy follows the finger, whatever would take it lights up as with a mouse (the same
// makeDropTarget handlers), and letting go there drops it. It listens to POINTER events since 12/13 evening (the user:
// "pad玩怎么不能拖拽菜给客人"): it used to start from touchstart, and Safari on an iPad, which shows sites in its desktop
// mode, may send no touch events at all. style.css gives every draggable thing touch-action: none, so no browser takes a
// lifted food away to scroll (that ends a pointer's gesture); a finger that moves before the lift is a swipe, and the
// game scrolls the pantry or the tray it is in by hand. The tap the browser may send after a drag or a swipe is swallowed.
// A pen (an Apple Pencil) is aimed like a mouse (the user, 12/13 evening: "移动端我用apple pencil就很不灵敏"): it lifts as
// soon as it moves PEN_SLOP px, with no hold and no swipe, and the picture sits right under its tip, where it drops.
const TOUCH_HOLD_MS = 170, TOUCH_SLOP = 10, PEN_SLOP = 4;
let touchDrag = null, fingerWait = false, swallowClickUntil = 0;
function fingerHold(e, node, payload, artNode) {
  if (!e.isPrimary || touchDrag || fingerWait || state.over) return;
  const id = e.pointerId, x = e.clientX, y = e.clientY, pen = e.pointerType === "pen";
  const box = node.closest("#tray, #pantry"), across = !!box && box.id === "tray"; // (the tray scrolls sideways)
  let timer = 0, swipe = null;
  fingerWait = true;
  const off = () => {
    clearTimeout(timer);
    fingerWait = false;
    document.removeEventListener("pointermove", move, true);
    document.removeEventListener("pointerup", off, true);
    document.removeEventListener("pointercancel", off, true);
    if (swipe) { box.style.scrollBehavior = ""; swallowClickUntil = Date.now() + 400; }
  };
  const move = ev => {
    if (ev.pointerId !== id) return;
    if (pen) { // (a pen that moves lifts at once and the picture follows it from there)
      if (Math.hypot(ev.clientX - x, ev.clientY - y) <= PEN_SLOP) return;
      off();
      startTouchDrag(node, payload, artNode, x, y, id, true);
      return touchDragMove(ev);
    }
    if (!swipe) {
      if (Math.hypot(ev.clientX - x, ev.clientY - y) <= TOUCH_SLOP) return;
      clearTimeout(timer); // moved before the lift: a swipe
      if (!box) return off();
      swipe = { left: box.scrollLeft, top: box.scrollTop };
      box.style.scrollBehavior = "auto"; // (the tray scrolls smoothly for its "+N" button; a finger wants it at once)
    }
    const k = stageScale || 1; // (a screen pixel is 1 / stageScale of the stage's)
    if (across) box.scrollLeft = swipe.left - (ev.clientX - x) / k;
    else box.scrollTop = swipe.top - (ev.clientY - y) / k;
  };
  document.addEventListener("pointermove", move, true);
  document.addEventListener("pointerup", off, true);
  document.addEventListener("pointercancel", off, true);
  timer = setTimeout(() => { off(); startTouchDrag(node, payload, artNode, x, y, id, pen); }, TOUCH_HOLD_MS);
}
function startTouchDrag(node, payload, artNode, x, y, id, pen = false) {
  if (!node.isConnected) return;
  const art = artNode || node;
  const size = Math.round((art.offsetWidth || 80) * 1.25 * stageScale);
  const ghost = el("div", "drag-ghost touch");
  ghost.style.width = ghost.style.height = size + "px";
  const img = art.querySelector("img");
  if (img) { const copy = img.cloneNode(); copy.removeAttribute("style"); ghost.appendChild(copy); }
  document.body.appendChild(ghost);
  // (up: how far above the pointer the picture is drawn, in its own size: a finger hides what is under it, a pen does not)
  touchDrag = { node, payload, ghost, size, x, y, id, moved: false, target: null, up: pen ? 0 : .35, slop: pen ? PEN_SLOP : TOUCH_SLOP };
  node.dispatchEvent(new Event("dragstart")); // the same side effects as a mouse drag (dragging, the glow, ...)
  dragging = payload;
  moveTouchGhost(x, y);
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(8); // a tiny buzz
  // (on the document, as the events go down: they still come if the pantry or the tray is drawn anew during the drag and
  // the lifted node leaves the page; night of 12/13, a phone that "can't merge by dragging")
  document.addEventListener("pointermove", touchDragMove, true);
  document.addEventListener("pointerup", touchDragEnd, true);
  document.addEventListener("pointercancel", touchDragEnd, true);
}
function moveTouchGhost(x, y) {
  const g = touchDrag.ghost, half = touchDrag.size / 2;
  g.style.left = (x - half) + "px";
  g.style.top = (y - half - touchDrag.size * touchDrag.up) + "px"; // a little above a finger, so it can be seen
}
function touchDragMove(e) {
  if (!touchDrag || e.pointerId !== touchDrag.id) return;
  if (Math.hypot(e.clientX - touchDrag.x, e.clientY - touchDrag.y) > touchDrag.slop) touchDrag.moved = true;
  moveTouchGhost(e.clientX, e.clientY);
  // what lies under the lifted picture (drawn a little above the finger) is where it goes: the player aims with the
  // picture, not with the finger under it (night of 12/13)
  let n = document.elementFromPoint(e.clientX, Math.max(1, e.clientY - touchDrag.size * touchDrag.up));
  while (n && !(n._drop && dragging && n._drop.accepts(dragging))) n = n.parentElement;
  if (n !== touchDrag.target) {
    if (touchDrag.target) touchDrag.target.classList.remove("drop-ok");
    clearHaggleBubbles(); // (the next customer's, if any, comes with onOver below)
    touchDrag.target = n;
    if (n) n.classList.add("drop-ok");
  }
  if (n && n._drop.onOver) n._drop.onOver(dragging);
}
function touchDragEnd(e) {
  if (!touchDrag || e.pointerId !== touchDrag.id) return;
  const { node, ghost, target, moved } = touchDrag;
  document.removeEventListener("pointermove", touchDragMove, true);
  document.removeEventListener("pointerup", touchDragEnd, true);
  document.removeEventListener("pointercancel", touchDragEnd, true);
  touchDrag = null;
  ghost.remove();
  if (target) target.classList.remove("drop-ok");
  const d = dragging;
  dragging = null;
  swallowClickUntil = Date.now() + 400;
  // dropped when the finger lets go after a real move (a lifted pile let go where it was is not "dropped on itself": no
  // merge); a gesture the browser or the system took away (pointercancel) drops nothing
  if (e.type === "pointerup" && moved && target && d && target._drop.accepts(d)) target._drop.onDrop(d);
  node.dispatchEvent(new Event("dragend"));
}

// ---------- tasting requests (试吃委托: the user's spec "Tasting Request V1", 12/13 evening) ----------
// Since 12/14 by the team's "Commission Updated" Economy sheet (the user: "加载进去"), its TASTING_* keys and Rules rows
// 50-61. The late game: from TASTING_FIRST_DAY_OFFSET days after the last of this game's foods unlocks
// (state.allUnlockedDay; 1 = the day after). Each customer rung in (never a swapped-in one, never a Food Critic) may bring
// one: a Student with TASTING_STUDENT_PROBABILITY (0.8), a Regular of either star tier with TASTING_REGULAR_PROBABILITY
// (0.5), one roll each, only while TASTING_DAILY_OFFER_LIMIT offers (2; 0 = no cap) have not been made today
// (state.tastingOffers: offers count, declined, swapped away or served as the usual order alike), at least
// TASTING_MIN_UNDISCOVERED recipes (2) are still to find, and a theme can be served. (Until then: one a day, Students only,
// the first one for whom a request could be made.) A request names a theme food, never the recipe: a food in a recipe not
// found yet that could be made now at the customer's stars (each food owned or on today's market, the missing ones
// affordable at today's price); it need not match the customer's order. (From 12/14 to 12/15 night: a food in any recipe
// never sold, a dish on the tray included, see below.)
// The customer's order slip gets a pill under it and a lightbulb by their head; the pill opens the request card (the user's
// pictures of 12/13 night: renderTastingMarks, showTastingCard). The usual order or the request, never both: the serve
// picker opened from the slip says so (二选一); opened from the request's own controls it lists the request's dishes alone
// (12/15). Several customers may have one at once, each decided and settled on its own. Accepted, the recipe
// book opens on the theme food's page; a dish with the theme food whose recipe was found only after the request was
// accepted, and has not been sold since, completes it (the user, 12/15 night: "已经做过但是没卖出去的菜 不要算作新菜了 必须是
// 接了委托之后新的菜才行"; from 12/14 to then, as the team's Commission sheet says, any recipe never sold counted, found
// before the request or after), served to this customer at their stars, checked again when it is handed over. It is paid the
// dish's price capped by their budget, with no liked-food markup and no full-match reward, the first-sale reward kept
// (tastingPaymentFor); each completed request gives a lucky bag (the team's sheet of 12/15, see the shrine section; from
// 12/13 evening to then, the pick of a food for tomorrow's morning market). Serving the usual order or a swap ends it.
function tastingOpen() {
  return Number.isFinite(state.allUnlockedDay) && state.day - state.allUnlockedDay >= econ("TASTING_FIRST_DAY_OFFSET", 1);
}
function recipesLeft() { return state.poolRecipes.filter(id => !state.knownRecipes.includes(id)).length; }
function liveTasting(c) { return !!c && !!c.tasting && (c.tasting.state === "offered" || c.tasting.state === "accepted"); }
function acceptedTasting(c) { return !!c && !!c.tasting && c.tasting.state === "accepted"; }
// an accepted request with a dish on the tray that completes it (the green pill "可以完成委托了！ | 交委托菜 ›")
function tastingReady(c) { return acceptedTasting(c) && state.dishes.some(d => tastingQualifies(d, c)); }
// the customers at the counter with an accepted request, and their theme foods
function tastingCusts() { return state.counter.filter(acceptedTasting); }
function tastingThemesOn() { return [...new Set(tastingCusts().map(c => c.tasting.theme))]; }
function tastingOffersToday() { const o = state.tastingOffers; return o && o.day === state.day ? o.n : 0; }
// the chance that a customer rung in brings a request (0: never)
function tastingChance(c) {
  return c.type === "student" ? econ("TASTING_STUDENT_PROBABILITY", 1) : c.type === "regular" ? econ("TASTING_REGULAR_PROBABILITY", 0) : 0;
}
// What making a recipe at q stars costs now: the foods owned (pantry and wok, counted in 1★ portions) cost nothing, the
// rest come from today's market at today's price (Infinity: not enough of it on sale).
function costToMake(r, q = 0) {
  const owned = [...state.inventory, ...state.pot.filter(Boolean)];
  return r.ingredients.reduce((sum, type) => {
    const missing = 2 ** q - owned.filter(i => i.type === type).reduce((n, i) => n + 2 ** i.q, 0);
    if (missing <= 0) return sum;
    const offer = state.market.find(m => m.type === type);
    return sum + (offer && offer.stock >= missing ? missing * marketPrice(type) : Infinity);
  }, 0);
}
// a recipe in this game with its foods unlocked, never sold (state.soldRecipes); a request needs one found after it was
// accepted, too (tastingQualifies)
function unsoldRecipe(r) {
  return state.poolRecipes.includes(r.id) && !state.soldRecipes.includes(r.id) && r.ingredients.every(i => state.unlocked.includes(i));
}
// the theme foods a request could name for a customer who wants q stars: the foods of the recipes not found yet that can be
// made now at those stars, from what is owned and today's market with today's coins (since 12/15 night only a recipe found
// after accepting completes a request, so a dish already on the tray gives no theme)
function tastingThemes(q) {
  const ok = state.poolRecipes.map(recipeById).filter(r => !state.knownRecipes.includes(r.id)
    && r.ingredients.every(i => state.unlocked.includes(i)) && costToMake(r, q) <= state.coins);
  return [...new Set(ok.flatMap(r => r.ingredients))];
}
// a customer just rung in (never a swapped-in one): a request, if today may still have one and one can be served; one roll
function offerTasting(c) {
  if (!tastingOpen() || recipesLeft() < econ("TASTING_MIN_UNDISCOVERED", 2)) return;
  const limit = econ("TASTING_DAILY_OFFER_LIMIT", 1), chance = tastingChance(c);
  if ((limit > 0 && tastingOffersToday() >= limit) || !(chance > 0)) return;
  const themes = tastingThemes(c.minQ);
  if (!themes.length || Math.random() >= chance) return; // (no theme to serve: no roll; the next customer may bring one)
  c.tasting = { theme: pick(themes), state: "offered", acceptedAt: null, qualifyingRecipeIds: [] };
  state.tastingOffers = { day: state.day, n: tastingOffersToday() + 1 };
  logAction("tasting_offer", { theme: c.tasting.theme, look: c.look || "", customer: c.type, offersToday: state.tastingOffers.n });
}
// the recipes a request's food can still be found in: not found yet, both foods unlocked (the recipe book's 待探索 for it)
function themeLeft(theme) {
  return state.poolRecipes.map(recipeById).filter(r => r && r.ingredients.includes(theme) && !state.knownRecipes.includes(r.id)
    && r.ingredients.every(i => state.unlocked.includes(i)));
}
// a request that can still be completed (the user, 12/16 night: "如果是没有待探索的菜是不可以上委托的"): its food has a dish
// still to find, or, accepted, a dish found since accepting that was never sold (tastingQualifies)
function tastingPossible(c) {
  const tt = c && c.tasting;
  if (!tt) return false;
  if (themeLeft(tt.theme).length) return true;
  return tt.state === "accepted" && (tt.qualifyingRecipeIds || []).some(id => { const r = recipeById(id); return !!r && unsoldRecipe(r); });
}
// requests that can no longer be completed end at once (offered or accepted): the last dish of their food found before
// accepting, or the one found since sold to someone else; the customer orders as usual. Returns how many ended.
function dropDeadTastings(quiet = false) {
  const gone = state.counter.filter(c => liveTasting(c) && !tastingPossible(c));
  for (const c of gone) endTasting(c, "cancelled", "nothing_left");
  if (gone.length && !quiet) toast(t("tastingGone", { food: ingName(gone[0].tasting.theme) }));
  return gone.length;
}
// 放弃委托 (the user, 12/16 night): an accepted request given up from its card; no lucky bag, the usual order stays
function giveUpTasting(id) {
  const c = state.counter.find(x => x && x.id === id);
  if (!acceptedTasting(c) || state.over) return;
  endTasting(c, "cancelled", "given_up");
  toast(t("tastingGaveUp", { name: guestName(c) }));
  render();
}
function acceptTasting(id) {
  const c = state.counter.find(x => x && x.id === id);
  if (!c || !c.tasting || c.tasting.state !== "offered" || state.over) return;
  if (!tastingPossible(c)) { dropDeadTastings(); render(); return; } // (its last dish found meanwhile: nothing to accept)
  c.tasting.state = "accepted";
  c.tasting.acceptedAt = { day: state.day, known: state.knownRecipes.length }; // (what counts: recipes found after this)
  logAction("tasting_accept", { theme: c.tasting.theme });
  render();
  openBookOn(c.tasting.theme);
}
function declineTasting(id) {
  const c = state.counter.find(x => x && x.id === id);
  if (!c || !c.tasting || c.tasting.state !== "offered") return;
  c.tasting.state = "declined";
  logAction("tasting_decline", { theme: c.tasting.theme });
  render();
}
// The request ends: "done" (served as the request) or "cancelled" (the usual order served, or the customer swapped).
// Returns the state it had.
function endTasting(c, how, why = "") {
  if (!liveTasting(c)) return null;
  const tt = c.tasting, was = tt.state;
  tt.state = how;
  logAction("tasting_end", { theme: tt.theme, result: how, was, why });
  return was;
}
// a recipe found for the first time with an accepted request's theme food (cooked, or in the mystery stew): noted in the
// log and qualifyingRecipeIds, the recipes that can complete that request (tastingQualifies)
function noteTastingFind(recipe) {
  for (const c of state.counter) {
    const tt = c && c.tasting;
    if (!tt || tt.state !== "accepted" || !recipe.ingredients.includes(tt.theme)) continue;
    if (!tt.qualifyingRecipeIds.includes(recipe.id)) tt.qualifyingRecipeIds.push(recipe.id);
    logAction("tasting_find", { theme: tt.theme, dish: recipe.id });
  }
}
// a dish that completes this customer's accepted request: the theme food in it, its recipe found only after the request was
// accepted (qualifyingRecipeIds) and never sold since (at any stars, a tasting sale included: checked again when it is
// handed over), at least the stars they want
function tastingQualifies(dish, c) {
  const tt = c && c.tasting, r = dish && recipeById(dish.recipeId);
  return !!r && !!tt && tt.state === "accepted" && r.ingredients.includes(tt.theme) && (tt.qualifyingRecipeIds || []).includes(r.id)
    && unsoldRecipe(r) && dish.q >= c.minQ;
}
// The request's settlement (paymentFor's shape): the dish's price as it stands (seasoning in it) capped by the customer's
// budget; no liked-food markup, no discount, no full-match reward; the first-sale reward outside the budget as ever.
function tastingPaymentFor(dish, cust) {
  const r = recipeById(dish.recipeId);
  const budget = cust.budget ?? budgetOf(cust.type, cust.minQ + 1);
  const pay = Math.min(dish.price, budget);
  const seasonGain = pay - Math.min(dish.price - (dish.seasonBonus || 0), budget);
  const firstSale = !state.soldRecipes.includes(r.id) && (econ("DISCOVERY_INCLUDE_STARTERS", 1) === 1 || !r.knownAtStart);
  const discovery = firstSale ? econ("DISCOVERY_BONUS", 0) : 0;
  const total = econ("REWARDS_OUTSIDE_BUDGET", 1) === 1 ? pay + discovery : Math.min(pay + discovery, budget);
  // (the bill's lines, as paymentFor's steps: only the budget's cap, when the price is over it)
  const steps = dish.price > budget ? [{ kind: "cap", from: dish.price, to: budget }] : [];
  return { refused: "", match: true, level: "full", mult: 1, tasteOk: true, wantOk: false, disliked: false, markup: 0,
    markupGain: 0, seasonGain, pay, reward: 0, fullMatch: false, discovery, total, tasting: true,
    budget, quote: dish.price, offer: dish.price, steps };
}
// the dishes that complete this customer's request, identical ones as one: the serve picker's first section
function tastingGroups(c) {
  const groups = [];
  for (const dish of state.dishes) {
    if (!tastingQualifies(dish, c)) continue;
    const g = groups.find(x => sameDish(x.dish, dish));
    if (g) { g.ids.push(dish.id); continue; }
    groups.push({ dish, p: tastingPaymentFor(dish, c), why: "", rank: 1, ids: [dish.id], tasting: true });
  }
  return groups.sort((a, b) => b.p.total - a.p.total || a.dish.id - b.dish.id);
}
function pickSection(title, note = "", tasting = false) {
  const h = el("div", "pick-section" + (tasting ? " tasting" : ""));
  if (tasting) h.appendChild(uiImg(D.ui.tastingIcon, "pick-section-icon"));
  h.appendChild(el("span", "pick-section-title", title));
  if (note) h.appendChild(el("span", "pick-section-note", note));
  return h;
}
// A dish dropped on a customer or their order slip: one that would complete their request opens the serve picker, where
// the player chooses how it is settled (二选一); any other is served as their order (which ends a request they had).
function dropServe(custId, dishId) {
  const slot = state.counter.findIndex(x => x && x.id === custId), dish = state.dishes.find(d => d.id === dishId);
  if (slot < 0 || !dish) return;
  if (tastingQualifies(dish, state.counter[slot])) { selectedDish = dish.id; dishPicked = true; return serveClicked(custId); }
  serve(dishId, slot);
}
// the recipe book on the theme food's page of 待探索, its row open (the final clue, no new hint), the food standing out
function openBookOn(theme) {
  bookView = "explore"; bookTab = "all"; bookFood = theme; bookClue = theme;
  showRecipeBook();
}
// the top bar's words for requests, and what a click on them does (null: nothing to say): lucky bags still to open first
// (12/15; until then the market food still to pick), then a request a dish on the tray would complete, then one still
// waiting for its dish (several requests a day since 12/14: the first that applies)
function tastingStatus() {
  const bags = state.bags.length;
  if (bags > 0) return { text: t("tastingBarBags", { n: bags }), act: () => openBag(), pick: true };
  const on = tastingCusts(), ready = on.find(c => state.dishes.some(d => tastingQualifies(d, c)));
  if (ready) return { text: t("tastingBarReady"), act: () => serveClicked(ready.id, { tasting: true }) };
  if (on.length) return { text: t("tastingBarOn", { name: ingName(on[0].tasting.theme) }), act: () => openBookOn(on[0].tasting.theme) };
  return null;
}
// The request's marks (the user's two pictures, 12/13 night: "改成这样的委托形式"; until then a gold card hung fanned with
// the order slip): the order slip stays as it is and a pill hangs under it while the request is open: "你接到了新委托！ |
// 查看委托 ›" (an envelope) on offer, "试吃委托进行中 | 查看委托 ›" once accepted, "可以完成委托了！ | 去上菜 ›" with a dish ready
// (the request's icon); and a lightbulb shines by the Student's head. The pill opens the request card (showTastingCard), or,
// a dish ready, the serve picker. (The envelope and the bulb are drawn here: there is no picture of either.)
const ENVELOPE_SVG = '<svg viewBox="0 0 40 30" aria-hidden="true"><rect x="2" y="3" width="36" height="24" rx="3" fill="#F7C25E" stroke="#6E421D" stroke-width="2.5"/><path d="M3.5 5 20 18 36.5 5" fill="#FBD98A" stroke="#6E421D" stroke-width="2.5" stroke-linejoin="round"/><circle cx="20" cy="17.5" r="4.3" fill="#D6342B" stroke="#7A1610" stroke-width="1.5"/></svg>';
const BULB_SVG = '<svg viewBox="0 0 48 58" aria-hidden="true"><g stroke="#F2A81E" stroke-width="3.6" stroke-linecap="round"><path d="M24 3v6"/><path d="M8.5 10.5l4 4"/><path d="M39.5 10.5l-4 4"/><path d="M3 26h6"/><path d="M39 26h6"/></g><path d="M24 14a12.5 12.5 0 0 0-7.2 22.7c1.5 1.1 2.1 2.7 2.1 4.3v2h10.2v-2c0-1.6.6-3.2 2.1-4.3A12.5 12.5 0 0 0 24 14z" fill="#FFD84A" stroke="#6E421D" stroke-width="2.6" stroke-linejoin="round"/><path d="M19 46.5h10M20.5 51h7" stroke="#6E421D" stroke-width="2.6" stroke-linecap="round"/><path d="M19 24.5a5.5 5.5 0 0 1 4.5-4.5" stroke="#FFF6C8" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>';
function renderTastingMarks() {
  for (const c of state.counter) {
    if (!c) continue;
    const slip = slipNodes.get(c.id), guest = guestNodes.get(c.id);
    let pill = slip && slip.querySelector(".tasting-pill"), bulb = guest && guest.querySelector(".tasting-bulb");
    if (!liveTasting(c)) { if (pill) pill.remove(); if (bulb) bulb.remove(); continue; }
    if (slip && !pill) { pill = el("button", "tasting-pill"); pill.type = "button"; slip.appendChild(pill); }
    if (pill) fillTastingPill(pill, c);
    if (guest && !bulb) { bulb = el("span", "tasting-bulb"); bulb.innerHTML = BULB_SVG; guest.appendChild(bulb); }
    if (bulb) placeTastingBulb(bulb, guest, c);
  }
}
function fillTastingPill(pill, c) {
  const tt = c.tasting, ready = tastingReady(c);
  const kind = tt.state === "offered" ? "new" : ready ? "ready" : "on", key = kind + "|" + lang;
  if (pill.dataset.key === key) return; // (drawn again only when it changes)
  pill.dataset.key = key;
  pill.className = "tasting-pill " + kind;
  pill.innerHTML = "";
  const icon = kind === "new" ? el("span", "tp-mail") : uiImg(D.ui.tastingIcon, "tp-icon");
  if (kind === "new") icon.innerHTML = ENVELOPE_SVG;
  pill.append(icon, el("b", "tp-words", t(kind === "new" ? "tastingPillNew" : kind === "ready" ? "tastingPillReady" : "tastingPillOn")),
    el("i", "tp-sep"), el("span", "tp-go", t(kind === "ready" ? "tastingPillServe" : "tastingPillView")));
  pill.title = t("tastingCardTitle", { name: guestName(c), food: ingName(tt.theme) });
  pill.onclick = e => { e.stopPropagation(); if (kind === "ready") serveClicked(c.id, { tasting: true }); else showTastingCard(c.id); };
  if (kind === "new") showTip("tasting", [[".tasting-pill.new", "below"], ["#order-rail", "below"]]); // (the first request: 12/16)
}
// the bulb at the top right of the head (their picture's own figure data, as for the haggling bubble)
function placeTastingBulb(bulb, node, c) {
  const img = node.querySelector(".body .art img");
  if (!img) return;
  if (!img.naturalWidth) return img.addEventListener("load", () => placeTastingBulb(bulb, node, c), { once: true });
  const k = stageScale || 1, nr = node.getBoundingClientRect(), ir = img.getBoundingClientRect();
  if (!ir.width) return;
  const x = (ir.left - nr.left) / k, y = (ir.top - nr.top) / k, w = ir.width / k, h = ir.height / k;
  const f = figureOf(c), head = headSpan(img, f);
  bulb.style.left = Math.round(x + head.right * w - 12) + "px";
  bulb.style.top = Math.round(y + f.top * h - 4) + "px";
}
// The request card (the user's picture, 12/13 night): "试吃委托" in red; the Student's face in a ring, a thin line, then
// their name, "我想吃一道你还没做过的含有薄荷的新菜！" (the food in a green pill, its picture after) and "至少 1 星"; under a
// dashed line the reward, beside its picture: "完成奖励 / 一个福袋：三样奖励里选一样。" (the lucky bag since 12/15; until
// then the market basket and "指定一种食材，明天早市上架。");
// 拒绝委托 | 接受委托. Opened again once accepted, it says how the request stands and offers the recipe book (and 完成委托
// with a dish ready).
function showTastingCard(id) {
  const c = state.counter.find(x => x && x.id === id);
  if (!liveTasting(c) || state.over || modalQueue.some(m => m.cardClass === "tasting-offer")) return;
  showModal({ cardClass: "tasting-offer", custom: done => buildTastingCard(c, done) });
}
function buildTastingCard(c, done) {
  const tt = c.tasting, ready = tastingReady(c);
  const box = document.createDocumentFragment();
  const top = el("div", "toffer-top"), words = el("div", "toffer-words"), ask = el("p", "toffer-ask");
  for (const line of t("tastingAsk", { food: "\u0000" }).split("|")) { // (a line each, the food in its pill where it is)
    const row = el("span", "toffer-line"), [pre, post] = line.split("\u0000");
    row.append(pre);
    if (post !== undefined) row.append(el("span", "toffer-food", ingName(tt.theme)), post);
    ask.appendChild(row);
  }
  ask.lastChild.appendChild(fitArt(ingredientArt(tt.theme))); // (its picture after the words)
  words.append(el("div", "toffer-name", guestName(c)), ask, starred(el("div", "toffer-stars"), t("tastingMinStars", { n: c.minQ + 1 })));
  top.append(memoAvatar(c.look, "toffer-ava"), el("i", "toffer-sep"), words);
  const reward = el("div", "toffer-reward"), rw = el("div", "toffer-rw");
  rw.append(el("b", "", t("tastingRewardHead")), el("span", "", t("tastingRewardText")));
  reward.append(gameIcon("bag", "toffer-basket"), el("i", "toffer-sep"), rw);
  // the face row and the reward row as one block, centred in the card, both starting at the same place (the user, 12/14,
  // with a picture of Sicheng's card: "不够居中"; both rows sat at the left with the right third of the card empty); the
  // dashed line between them still runs the card's width
  const body = el("div", "toffer-body");
  body.append(top, el("div", "toffer-rule"), reward);
  box.append(el("h1", "toffer-title", t("tastingCardHead")), body);
  if (tt.state === "accepted") box.appendChild(el("p", "toffer-state" + (ready ? " ready" : ""), t(ready ? "tastingStateReady" : "tastingStateOn")));
  const btns = el("div", "toffer-btns");
  const btn = (cls, text, fn) => { const b = el("button", "btn big toffer-btn " + cls, text); b.type = "button"; b.onclick = fn; btns.appendChild(b); };
  if (tt.state === "offered") {
    btn("no", t("tastingDecline"), () => { done(); declineTasting(c.id); });
    btn("go red", t("tastingAccept"), () => { done(); acceptTasting(c.id); });
  } else {
    btn("no", t("tastingBook"), () => { done(); openBookOn(tt.theme); });
    btn("go red", t(ready ? "tastingServe" : "ok"), () => { done(); if (ready) serveClicked(c.id, { tasting: true }); });
  }
  box.appendChild(btns);
  if (tt.state === "accepted") {
    // (放弃委托: the user, 12/16 night; a second tap confirms, so a slip of the finger never loses a request)
    const quit = el("button", "toffer-quit", t("tastingGiveUp"));
    quit.type = "button";
    quit.onclick = () => {
      if (!quit.classList.contains("sure")) { quit.classList.add("sure"); quit.textContent = t("tastingGiveUpSure"); return; }
      done();
      giveUpTasting(c.id);
    };
    box.appendChild(quit);
  }
  return box;
}
// ---------- the God of Food's shrine: offerings, magic tools, lucky bags, mystery stew, the Temple Fair (12/15) ----------
// The team's Economy sheet of 12/15 (the user: "加新功能"; that night its second version, "Quick Update – Figurine
// Collection", turned Jay's Mystery Shop into the Temple Fair inside the shrine), its numbered tabs, which
// tools/build_data.py reads into data/economy.js. The shrine (食神神龛, its button in the top bar) has five pages:
//  供奉 Shrine Offerings (01_Magic_Kitchenware): coins offered of the player's own free will add up for the rest of the game
//     (Total Sales Earned untouched); at 12 / 35 / 75 / 125 / 185 the five magic tools unlock in order, kept for the game.
//     (Once all five are unlocked the shrine takes no more: there is nothing left to give.)
//  厨具 the tools: Flavor Infuser (风味注入器: one more unlocked taste on a ready dish, 1 a day, 3 coins: dishTastes),
//     Magic Tasting Spoon (魔法试味勺: the day's first failed new pairing in the wok gives both foods back: finishCook),
//     Lucky Seasoning Jar (幸运调味罐: after a failed seasoning roll, pay 3, 6, 9... to roll again: rollSeason, askJar),
//     Ingredient Converter (食材转换器: two identical 1★ foods for one 1★ unlocked food of your choice, 1 a day),
//     Inspiration Juicer (灵感榨汁机: two 1★ foods rule out up to 3 wrong pairs with a food you pick, 1 a day). Daily uses
//     come back each morning.
//  道具 lucky bags (02_Lucky_Bags, "Option B"): each tasting request completed gives one bag (instead of the 12/14 sheet's
//     pick of a food for tomorrow's market): up to three different rewards drawn by weight (all 1) from six, keep one. The
//     rewards wait here until used: Inspiration Juice, Recipe Lens, Tool Recharge Ticket, Temple Fair Summon Ticket,
//     Mystery Stew Ticket (03_Mystery_Stew: three different 1★ foods test their up to 3 unknown pairs, no dish comes out)
//     and the Lucky Seasoning Ticket (used from the seasoning popup).
//  庙会 the Temple Fair (04_Temple_Fair): from day 5 a roll each morning (20%; 50% once every food is unlocked; for sure on
//     the 4th morning after 3 misses in a row) opens a fair for the day: up to 2 classmate figurines face up (20 coins) and,
//     with 3 or more classmates still missing, a mystery box (16) with another one inside; once all 10 classmates are owned,
//     every later fair offers only Jay, the hidden figurine (44). A summon ticket opens a fair or changes its unsold stock.
//  手办 Figurine Collection: owned figurines in colour, the missing ones as black silhouettes (Jay a "?" until every
//     classmate is owned); buying Jay unlocks the class photo. The 3 newest stand on the restaurant counter; a won game
//     keeps its collection in 厨房回忆. All eleven figurines are the team's pictures (figure_<name>.png).
// Figurines and tools change no order, sale or unlock. Coins given to the shrine or spent at the fair are never sales.
// The figurine rules may still change (the user, 12/15: "手办机制待定").
const TOOLS = [
  { id: "infuser", key: "INFUSER", cost: 12, uses: 1, fee: 3, units: 0 },
  { id: "spoon", key: "SPOON", cost: 35, uses: 1, fee: 0, units: 0 },
  { id: "jar", key: "JAR", cost: 75, uses: 0, fee: 3, units: 0 },
  { id: "converter", key: "CONVERTER", cost: 125, uses: 1, fee: 0, units: 2 },
  { id: "juicer", key: "JUICER", cost: 185, uses: 1, fee: 0, units: 2 }
].map(x => ({ ...x, cost: econ(`SHRINE_${x.key}_COST`, x.cost), uses: econ(`SHRINE_${x.key}_USES`, x.uses),
  fee: econ(`SHRINE_${x.key}_FEE`, x.fee), units: econ(`SHRINE_${x.key}_UNITS`, x.units) })).sort((a, b) => a.cost - b.cost);
const TOOL_BY = Object.fromEntries(TOOLS.map(x => [x.id, x]));
const BAG_REWARDS = [{ id: "juice", key: "JUICE" }, { id: "lens", key: "LENS" }, { id: "recharge", key: "RECHARGE" },
  { id: "summon", key: "SUMMON" }, { id: "stew", key: "STEW" }, { id: "seasonTicket", key: "SEASON_TICKET" }];
const ITEM_IDS = BAG_REWARDS.map(r => r.id);
function freshItems() { return Object.fromEntries(ITEM_IDS.map(id => [id, 0])); }
// (12/16: the counter's figurines in their order, and what the shrine's red dots last saw: the collection's size, the fair)
function freshFair() { return { checked: 0, misses: 0, today: null, seen: [], owned: [], photo: false, display: [], figsSeen: 0, fairSeen: null }; }

// The tools, the bag rewards, the stew, the bag and the shrine have the team's pictures (data/game_data.js ui.toolArt,
// ui.itemArt, ui.mysteryStew, ui.luckyBag, ui.shrine, 12/15). These small icons, drawn here, stand in for a picture that
// does not load, and draw the fair's mystery box (which has no picture).
const ICON_LINE = 'stroke="#6E421D" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const TICKET = fill => `<path d="M5 13h38v7a4 4 0 0 0 0 8v7H5v-7a4 4 0 0 0 0-8z" fill="${fill}" ${ICON_LINE}/>`;
const GAME_ICONS = {
  infuser: `<path d="M20 4h8v8h-8z" fill="#D6342B" ${ICON_LINE}/><path d="M17 12h14v4H17z" fill="#F1C459" ${ICON_LINE}/><path d="M20 16h8v15l-4 6-4-6z" fill="#BFE3F5" ${ICON_LINE}/><path d="M20.5 24h7" stroke="#F06FA0" stroke-width="5"/><path d="M24 39c-3 3.4-3 7 0 7s3-3.6 0-7z" fill="#F06FA0" ${ICON_LINE}/>`,
  spoon: `<ellipse cx="17" cy="16" rx="10" ry="12.5" transform="rotate(-38 17 16)" fill="#F7C25E" ${ICON_LINE}/><path d="M24 25 40 41" stroke="#6E421D" stroke-width="8" stroke-linecap="round"/><path d="M24 25 40 41" stroke="#F1C459" stroke-width="3.5" stroke-linecap="round"/><path d="M13 12a6 6 0 0 1 5-3" fill="none" stroke="#FFF6C8" stroke-width="2.5" stroke-linecap="round"/><path d="M38 5l1.6 3.6L43 10l-3.4 1.6L38 15l-1.6-3.4L33 10l3.4-1.4z" fill="#FFF3B0" stroke="#D99A1E" stroke-width="1.5" stroke-linejoin="round"/>`,
  jar: `<rect x="13" y="5" width="22" height="8" rx="3" fill="#D6342B" ${ICON_LINE}/><path d="M12 15h24l2 6v17a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V21z" fill="#FFF6E6" ${ICON_LINE}/><circle cx="24" cy="30" r="7.5" fill="#F1C459" stroke="#6E421D" stroke-width="2"/><path d="M24 24.6l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#D6342B"/>`,
  converter: `<circle cx="24" cy="24" r="19" fill="#BFE3F5" ${ICON_LINE}/><path d="M14 21a10 10 0 0 1 18-6" fill="none" stroke="#6E421D" stroke-width="3" stroke-linecap="round"/><path d="M33.5 9v7h-7" fill="none" stroke="#6E421D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 27a10 10 0 0 1-18 6" fill="none" stroke="#6E421D" stroke-width="3" stroke-linecap="round"/><path d="M14.5 39v-7h7" fill="none" stroke="#6E421D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  juicer: `<path d="M14 5h20l-3 24H17z" fill="#E9F8DF" ${ICON_LINE}/><path d="M16.2 17h15.6l-1.6 11H17.8z" fill="#8FD07F"/><path d="M34 9h4v11h-5" fill="none" ${ICON_LINE}/><rect x="11" y="29" width="26" height="13" rx="3" fill="#F1C459" ${ICON_LINE}/><circle cx="24" cy="35.5" r="2.8" fill="#D6342B"/>`,
  juice: `<path d="M13 14h22l-3 29H16z" fill="#FFF3C4" ${ICON_LINE}/><path d="M14.4 23h19.2l-2.4 18.5H16.8z" fill="#F7A93C"/><path d="M27 14l6-10h5" fill="none" stroke="#D6342B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="32" r="2.2" fill="#FFF6C8"/><circle cx="26" cy="27" r="1.6" fill="#FFF6C8"/>`,
  lens: `<circle cx="20" cy="20" r="13.5" fill="#DFF1FB" stroke="#6E421D" stroke-width="3"/><path d="M30 30 42 42" stroke="#6E421D" stroke-width="8" stroke-linecap="round"/><path d="M30 30 42 42" stroke="#D99A1E" stroke-width="3.5" stroke-linecap="round"/><path d="M13.5 16.5a7.5 7.5 0 0 1 6-5.5" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`,
  recharge: TICKET("#F7C25E") + `<path d="M27 15l-9 11h6.5l-3 8 10-12h-6.5z" fill="#D6342B" stroke="#6E421D" stroke-width="1.6" stroke-linejoin="round"/>`,
  summon: TICKET("#F4B6B0") + `<path d="M14 18h20l-2.5 4.5h-15z" fill="#D6342B" stroke="#6E421D" stroke-width="1.8" stroke-linejoin="round"/><rect x="16.5" y="22.5" width="15" height="9" fill="#FFF6E6" stroke="#6E421D" stroke-width="1.8"/><circle cx="24" cy="27" r="2.4" fill="#F1C459"/>`,
  seasonTicket: TICKET("#BFE7C2") + `<rect x="16" y="16" width="16" height="16" rx="3.5" fill="#fff" stroke="#6E421D" stroke-width="2"/><g fill="#D6342B"><circle cx="20.5" cy="20.3" r="1.7"/><circle cx="27.5" cy="20.3" r="1.7"/><circle cx="20.5" cy="24" r="1.7"/><circle cx="27.5" cy="24" r="1.7"/><circle cx="20.5" cy="27.7" r="1.7"/><circle cx="27.5" cy="27.7" r="1.7"/></g>`,
  box: `<path d="M7 18h34v24a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z" fill="#D6342B" ${ICON_LINE}/><path d="M4 11h40v8H4z" fill="#E8473B" ${ICON_LINE}/><path d="M21 11h6v34h-6z" fill="#F7C25E" stroke="#6E421D" stroke-width="2"/><path d="M24 11c-3-6-11-7-11-2s7 3 11 2zM24 11c3-6 11-7 11-2s-7 3-11 2z" fill="#F7C25E" ${ICON_LINE}/><text x="34" y="37" font-family="Baloo 2, sans-serif" font-weight="800" font-size="14" fill="#FFF6C8" text-anchor="middle">?</text>`
};
function gameIcon(id, cls = "") {
  const drawn = () => { const s = el("span", ("game-icon " + cls).trim());
    s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${GAME_ICONS[id] || ""}</svg>`; return s; };
  const pic = ({ bag: D.ui.luckyBag, shrine: D.ui.shrine })[id] || (D.ui.toolArt || {})[id] || (D.ui.itemArt || {})[id]
    || (id === "stew" ? D.ui.mysteryStew : null);
  if (!pic) return drawn();
  const img = uiImg(pic, ("game-icon pic " + cls).trim());
  if (GAME_ICONS[id]) img.onerror = () => { if (img.isConnected) img.replaceWith(drawn()); };
  return img;
}
// a tool's or a bag reward's words in the strings files (toolTexts / itemTexts), the sheet's numbers filled in
function wordsOf(group, id, vars) {
  const w = (S[group] && S[group][id]) || (LANGS.en[group] && LANGS.en[group][id]) || { name: id };
  const fill = s => { s = s || ""; for (const k in vars) s = s.replaceAll("{" + k + "}", vars[k]); return s; };
  return { name: fill(w.name), effect: fill(w.effect), rule: fill(w.rule) };
}
function toolWords(id) {
  const x = TOOL_BY[id];
  return wordsOf("toolTexts", id, { fee: x.fee, uses: x.uses, units: x.units, step: econ("JAR_FEE_STEP", 3), max3: econ("JAR_MAX_RETRIES_3_STAR", 2),
    n: econ("JUICER_EXCLUSION_LIMIT", 3), q: qName(Math.max(0, econ("CONVERTER_INPUT_STARS", 1) - 1)) });
}
function itemWords(id) {
  const r = BAG_REWARDS.find(x => x.id === id);
  const w = wordsOf("itemTexts", id, { n: econ(`LUCKY_BAG_${r ? r.key : ""}_QUANTITY`, 3), types: stewTypes(), q: qName(stewQ()) });
  // (the Recharge Ticket's words never name the jar; its note "调味罐除外" shows only once the jar is owned: a tool's name and
  // what it does show only once it is owned, the user 12/15 night and 12/16; see itemNote)
  return w;
}

// ----- offerings and tools -----
function shrineGiven() { return (state.shrine && state.shrine.given) || 0; }
function toolOwned(id) { const x = TOOL_BY[id]; return !!x && !!state && shrineGiven() >= x.cost; }
function nextTool() { return TOOLS.find(x => shrineGiven() < x.cost) || null; }
// today's uses of the tools with a daily limit ({ day, <tool>: n }), started afresh each morning
function toolDay() {
  if (!state.toolUses || state.toolUses.day !== state.day) state.toolUses = { day: state.day };
  return state.toolUses;
}
function toolUsed(id) { return toolDay()[id] || 0; }
function toolLeft(id) { const cap = TOOL_BY[id].uses; return cap > 0 ? Math.max(0, cap - toolUsed(id)) : Infinity; }
function spendTool(id) { const d = toolDay(); d[id] = (d[id] || 0) + 1; }
function itemCount(id) { return (state.items && state.items[id]) || 0; }
function addItem(id, n = 1) {
  state.items = { ...freshItems(), ...(state.items || {}), [id]: Math.max(0, itemCount(id) + n) };
  if (n > 0 && !(state.itemsKnown || []).includes(id)) state.itemsKnown = [...(state.itemsKnown || []), id];
}
// A reward shows what it does only once it has been had (the user, 12/16: "福袋里的道具只在你拥有以后才显示功效"): until
// then the bag and the 福袋道具 page give its name and picture, and "拥有以后才会显示它的功效". Used up, it stays known.
function itemKnown(id) { return itemCount(id) > 0 || (state.itemsKnown || []).includes(id); }

let shrineTab = "offer";
const SHRINE_TABS = ["offer", "tools", "items", "fair", "figs"];
function shrineOpts() { return { cardClass: "shrine-card", custom: done => buildShrine(done), fit: fitShrine }; }
// the fair's stall as large as the card allows (the brief: 90-94% of its width, the card within 85% of the screen's height,
// no scroll bar): 93% of the page's width, or narrower when the height runs out (a short screen: up to the card's own limit)
function fitShrine() {
  const card = $("modal-card"), stall = card.querySelector(".stall"), m = $("modal");
  if (!stall) return;
  stall.style.setProperty("--stall-w", "100px"); // (measured small: the rest of the card)
  const other = card.offsetHeight - stall.offsetHeight, full = stall.parentElement.clientWidth * .93, mh = m.clientHeight;
  const room = (other + full * STALL.h / STALL.w <= mh * .85 ? mh * .85 : mh - 40) - other;
  stall.style.setProperty("--stall-w", Math.max(260, Math.min(full, room * STALL.w / STALL.h)).toFixed(1) + "px");
}
// The red dots (the user, 12/16: "红点代表新内容未查看，查看后消失"): lucky bags not seen yet, a tool unlocked since the tools
// page was last open, today's fair not looked at yet (a new fair or new figurines), figurines got since the collection was
// last open. Seeing the page clears its dot, whatever is still unopened or unused; with no page asked for, the shrine opens
// on the first of these (that order), else where it was last left.
function toolsOwnedN() { return TOOLS.filter(x => toolOwned(x.id)).length; }
function fairStamp(today) { return today ? `${today.id || today.day + today.kind}:${today.ver || 0}` : ""; }
function shrineNews() {
  if (!state || !state.fair || !state.shrine) return { bags: 0, tools: false, fair: false, figs: false };
  const today = fairToday();
  return { bags: state.bags.filter(b => !b.seen).length, tools: toolsOwnedN() > (state.shrine.toolsSeen || 0),
    fair: !!today && fairUnsold().length > 0 && state.fair.fairSeen !== fairStamp(today), figs: figsOwned().length > (state.fair.figsSeen || 0) };
}
function shrineNewsTab(n = shrineNews()) { return n.bags ? "items" : n.tools ? "tools" : n.fair ? "fair" : n.figs ? "figs" : null; }
function markShrineSeen(tab) {
  const n = shrineNews();
  if (tab === "items" && n.bags) state.bags.forEach(b => { b.seen = true; });
  else if (tab === "tools" && n.tools) state.shrine.toolsSeen = toolsOwnedN();
  else if (tab === "fair" && n.fair) state.fair.fairSeen = fairStamp(fairToday());
  else if (tab === "figs" && n.figs) state.fair.figsSeen = figsOwned().length;
  else return;
  saveGame();
}
function showShrine(tab) {
  if (!state || state.over) return;
  shrineTab = tab || shrineNewsTab() || shrineTab;
  hideDishTip();
  if (modalQueue[0] && modalQueue[0].cardClass === "shrine-card") return openNextModal();
  if (modalQueue.some(m => m.cardClass === "shrine-card")) return;
  showModal(shrineOpts());
}
function redrawShrine() { if (modalQueue[0] && modalQueue[0].cardClass === "shrine-card") openNextModal(); }
// A card opened from the shrine (a tool, an item, a bag, the fair's box) takes its place; closing it goes back to the
// shrine, unless the game ended or other popups are waiting (an unlock after a stew's discovery, say).
function fromShrine(opts, run = null) {
  goModal({ ...opts, onClick: () => { if (!state.over && !modalQueue.length && !(run && run.leave)) modalQueue.unshift(shrineOpts()); } });
}
function buildShrine(done) {
  const f = document.createDocumentFragment();
  markShrineSeen(shrineTab);
  const news = shrineNews();
  const head = el("div", "shrine-head"), coins = el("span", "shrine-coins");
  coins.append(uiImg(D.ui.coin), el("b", "", state.coins));
  coins.title = t("statCoins");
  head.append(gameIcon("shrine", "shrine-head-pic"), el("h1", "shrine-title", t("shrineTitle")), coins);
  if (shrineTab === "fair") head.appendChild(fairHelp()); // (the fair's rules: 12/16)
  const tabs = el("div", "shrine-tabs");
  for (const id of SHRINE_TABS) {
    const b = el("button", "shrine-tab" + (id === shrineTab ? " on" : ""), t("shrineTab_" + id));
    b.type = "button";
    b.setAttribute("aria-pressed", id === shrineTab ? "true" : "false");
    const mark = id === "items" ? news.bags || null : id === "fair" ? (news.fair ? "!" : null) : news[id] ? "" : null; // ("": a dot)
    if (mark !== null) b.appendChild(el("i", "shrine-tab-n" + (mark === "" ? " dot" : ""), mark));
    b.onclick = () => { shrineTab = id; redrawShrine(); };
    tabs.appendChild(b);
  }
  const page = el("div", "shrine-page " + shrineTab);
  ({ offer: drawOfferPage, tools: drawToolsPage, items: drawItemsPage, fair: drawFairPage, figs: drawFigsPage })[shrineTab](page);
  let close = el("button", "btn red big shrine-close", t("shrineClose"));
  close.type = "button";
  close.onclick = done;
  if (shrineTab === "fair") close = fairFoot(done); // (关闭 and 换一批 / 下次再逛 / 查看收藏: 12/16)
  f.append(head, tabs, page, close);
  renderShrineBtn();
  // (back from a card opened on this page, a figurine's say: the page scrolled where it was)
  const keep = shrineScrollKeep && shrineScrollKeep.tab === shrineTab ? shrineScrollKeep.top : 0;
  shrineScrollKeep = null;
  if (keep) setTimeout(() => { const pageEl = document.querySelector("#modal-card .shrine-page"); if (pageEl) pageEl.scrollTop = keep; }, 0);
  return f;
}
// a card's head (an icon and a title) and its row of buttons ([label, class, onClick, disabled])
function cardHead(icon, title) { const h = el("div", "tc-head"); h.append(gameIcon(icon, "tc-icon"), el("h1", "tc-title", title)); return h; }
function cardButtons(list) {
  const row = el("div", "tc-btns");
  for (const [label, cls, fn, off] of list) {
    const b = el("button", "btn big " + cls, label);
    b.type = "button";
    b.disabled = !!off;
    b.onclick = fn;
    row.appendChild(b);
  }
  return row;
}
// a food to pick in a tool's card: its picture and name (and how many there are)
function foodPickBtn(k, on, onClick, count) {
  const b = el("button", "tc-food" + (on ? " on" : ""));
  b.type = "button";
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.append(fitArt(ingredientArt(k)), el("span", "tc-food-name", ingName(k)));
  if (count !== undefined) b.appendChild(el("i", "tc-food-n", "×" + count));
  b.title = `${ingName(k)} · ${tasteName(D.ingredients[k].taste)}`;
  b.onclick = onClick;
  return b;
}

// 供奉: what is offered, the next tool and how far to it; 1, 5, or all that is missing to the next tool at a time
function offerCoins(n) {
  const before = shrineGiven(), give = Math.min(Math.floor(n), state.coins, TOOLS[TOOLS.length - 1].cost - before);
  if (!(give > 0) || state.over || state.day < econ("SHRINE_OPEN_DAY", 1)) return;
  state.coins -= give;
  state.shrine = { ...(state.shrine || {}), given: before + give };
  const got = TOOLS.filter(x => x.cost > before && x.cost <= before + give);
  logAction("offering", { offered: give, given: before + give, tools: got.map(x => x.id).join("|") });
  figEvent(got.length && before + give >= TOOLS[TOOLS.length - 1].cost ? "allTools" : got.length ? "toolGot" : "offering"); // (手办互动)
  sfx.pop();
  bumpCoins();
  render();
  if (got.length) { setTimeout(() => sfx.fanfare(), 150); fromShrine(toolGotOpts(got)); } else redrawShrine();
  checkStuck(); // (coins spent: a day that can no longer be served goes as before)
}
function toolGotOpts(tools) {
  return { cardClass: "tool-card tool-got", custom: done => {
    const f = document.createDocumentFragment();
    f.appendChild(el("h1", "tc-title tool-got-title", t("toolGotTitle")));
    for (const x of tools) {
      const w = toolWords(x.id), box = el("div", "tool-got-box"), words = el("div", "tool-got-words");
      words.append(el("b", "", w.name), el("span", "", w.effect), el("span", "tool-got-rule", w.rule));
      box.append(gameIcon(x.id, "tool-got-icon"), words);
      f.appendChild(box);
    }
    f.appendChild(cardButtons([[t("ok"), "red", done]]));
    return f;
  } };
}
// how many times each magic tool has been used this game, counted from its log (the 供奉 page once every tool is owned): an
// infusion, a failure the spoon gave back, a retry by the jar, a conversion, a juicer's rule-out
function toolUseCounts() {
  const n = Object.fromEntries(TOOLS.map(x => [x.id, 0]));
  for (const l of state.log || []) {
    if (!l) continue;
    if (l.action === "infuse") n.infuser++;
    else if (l.action === "cook" && l.spoon) n.spoon++;
    else if (l.action === "jar_retry") n.jar++;
    else if (l.action === "convert") n.converter++;
    else if (l.action === "rule_out" && l.by === "juicer") n.juicer++;
  }
  return n;
}
// 供奉 with every tool owned (the user's picture of 12/16 evening): the God of Food (the bun from the shrine's picture) in the
// middle with rays behind him, a gold ring through the five tools (the first one unlocked on top, then clockwise; their places
// in style.css), each with how many times it has been used, 五件厨具已集齐 and what was offered in all
const OFFER_CLOUD_SVG = '<svg viewBox="0 0 200 60" aria-hidden="true"><path d="M14 52c-10 0-12-14-2-17 0-11 13-15 20-8 4-12 20-15 28-6 6-12 25-14 34-3'
  + ' 8-10 26-9 31 2 8-7 24-4 25 7 10-2 18 6 14 14 8 2 9 11 2 11z" fill="#FFF9EE" stroke="#F0C76A" stroke-width="3" stroke-linejoin="round"/>'
  + '<path d="M38 44c6-4 14-4 18 1M92 42c7-5 17-5 21 1M140 44c5-4 12-3 15 1" fill="none" stroke="#F3D493" stroke-width="2.5" stroke-linecap="round"/></svg>';
function drawOfferDone(page) {
  const ring = el("div", "offer-ring"), uses = toolUseCounts(), g = D.ui.shrineGod, god = el("div", "offer-god");
  ring.append(el("i", "offer-oval"), el("i", "offer-rays"), el("i", "offer-cloud c1"), el("i", "offer-cloud c2"), el("i", "offer-cloud c3"));
  for (let k = 0; k < 7; k++) ring.appendChild(fsStar("offer-spark s" + k));
  const pic = uiImg(g || D.ui.shrine, "offer-god-pic"), cloud = el("i", "offer-god-cloud");
  pic.setAttribute("aria-label", t("shrineTitle")); // (alt stays "": see artEl)
  cloud.innerHTML = OFFER_CLOUD_SVG; // (he sits on a cloud, as in the user's picture)
  god.append(pic, cloud);
  const given = el("span", "offer-done-given"), [a, b] = t("offerDoneGiven", { n: "\u0001" }).split("\u0001");
  given.append(a, el("b", "", shrineGiven()), b || "");
  ring.append(god, el("b", "offer-done-title", t("offerDoneTitle")), given);
  TOOLS.forEach((x, i) => {
    const w = toolWords(x.id), m = el("div", "offer-medal m" + i);
    m.title = w.effect;
    m.append(gameIcon(x.id, "offer-medal-pic"), el("b", "offer-medal-name", w.name), el("span", "offer-medal-n", t("offerDoneUses", { n: uses[x.id] || 0 })));
    ring.appendChild(m);
  });
  page.appendChild(ring);
}
function drawOfferPage(page) {
  const given = shrineGiven(), next = nextTool();
  if (!next) return drawOfferDone(page);
  const top = el("div", "offer-top"), side = el("div", "offer-side");
  side.appendChild(el("div", "offer-given", t("shrineGiven", { n: given })));
  if (next) {
    const prev = [...TOOLS].reverse().find(x => x.cost <= given), from = prev ? prev.cost : 0;
    const bar = el("div", "offer-bar"), fill = el("i", "offer-fill");
    fill.style.width = (Math.max(0, Math.min(1, (given - from) / (next.cost - from))) * 100).toFixed(1) + "%";
    bar.append(fill, el("span", "offer-bar-text", `${given} / ${next.cost}`));
    // (a tool not unlocked yet keeps its name and what it does hidden: the user, 12/15 night, "功效不显示，解锁之后再显示，
    // 名字也隐藏"; the card that comes with it tells both. Its line reads as a bag reward's never had, 12/16 "改成一样")
    const nx = el("div", "offer-next"), nw = el("div", "offer-next-words");
    nw.append(el("b", "", t("shrineNext", { name: t("toolHiddenName") })), el("span", "", t("toolHiddenEffect")));
    nx.append(gameIcon(next.id, "offer-next-icon"), nw);
    const need = next.cost - given, btns = el("div", "offer-btns");
    const give = (n, label, cls) => {
      const b = el("button", "btn " + cls, label);
      b.type = "button";
      b.disabled = state.over || state.coins < n;
      b.onclick = () => offerCoins(n);
      btns.appendChild(b);
    };
    if (need > 1) give(1, t("shrineGive", { n: 1 }), "cream");
    if (need > 5) give(5, t("shrineGive", { n: 5 }), "cream");
    give(need, t("shrineFill", { n: need }), "red");
    side.append(bar, el("div", "offer-need", t("shrineNeed", { n: need })), nx, btns);
  } else side.appendChild(el("div", "offer-all", t("shrineAll")));
  top.append(gameIcon("shrine", "offer-pic"), side);
  const track = el("div", "offer-track");
  for (const x of TOOLS) {
    const got = given >= x.cost, step = el("div", "offer-step" + (got ? " got" : x === next ? " next" : ""));
    if (got) step.title = toolWords(x.id).effect;
    step.append(gameIcon(x.id, "offer-step-icon"), el("span", "offer-step-name", got ? toolWords(x.id).name : t("toolHiddenName")),
      el("b", "offer-step-cost", x.cost));
    track.appendChild(step);
  }
  page.append(top, track, el("p", "shrine-note", t("shrineNote")));
}
// 魔法厨具 (the user's reference picture, 12/16): a list; a tool: its picture, its name and one line of what it does, on
// the right today's uses (green, "1/1") over how it is used (托盘使用 / 自动生效 / 失败时触发), or the uses and 使用, and ▼
// that opens its whole rule under it. A tool not unlocked: ？？？, 拥有以后才会显示它的功效 and the offering that unlocks it.
let toolOpen = null; // the tool whose whole rule is open
const CARET_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-7 9z"/></svg>';
function toolLine(x) {
  return t("toolLine_" + x.id, { units: x.units || 2, n: econ("JUICER_EXCLUSION_LIMIT", 3) });
}
function drawToolsPage(page) {
  const list = el("div", "tool-list");
  for (const x of TOOLS) {
    const owned = toolOwned(x.id), w = toolWords(x.id), open = owned && toolOpen === x.id;
    const row = el("div", "tool-row2" + (owned ? "" : " locked") + (open ? " open" : "")), main = el("div", "tool-main");
    const words = el("div", "tool-words2");
    words.append(el("b", "tool-name2", owned ? w.name : t("toolHiddenName")), el("span", "tool-line", owned ? toolLine(x) : t("toolHiddenEffect")));
    const side = el("div", "tool-side2" + (owned && (x.id === "converter" || x.id === "juicer") ? " with-btn" : ""));
    if (!owned) side.appendChild(el("span", "tool-lock2", t("toolLocked", { n: x.cost })));
    else {
      if (x.uses > 0) side.appendChild(el("b", "tool-left" + (toolLeft(x.id) ? "" : " out"), `${toolLeft(x.id)}/${x.uses}`));
      if (x.id === "converter" || x.id === "juicer") {
        const b = el("button", "btn red tool-use2", t("toolUse"));
        b.type = "button";
        b.disabled = state.over || !toolLeft(x.id);
        b.onclick = () => x.id === "converter" ? showConverter() : showResearch("juicer");
        side.appendChild(b);
      } else side.appendChild(el("span", "tool-mode", t("toolMode_" + x.id)));
    }
    main.append(gameIcon(x.id, "tool-pic"), words, side);
    if (owned) {
      const more = el("button", "tool-more");
      more.type = "button";
      more.innerHTML = CARET_SVG;
      more.title = t(open ? "toolLess" : "toolMore");
      more.setAttribute("aria-expanded", String(open));
      more.onclick = () => { toolOpen = open ? null : x.id; keepShrineScroll(); redrawShrine(); };
      main.appendChild(more);
    } else main.appendChild(el("i", "tool-more-gap"));
    row.appendChild(main);
    if (open) row.appendChild(el("p", "tool-detail", `${w.effect} ${w.rule}`));
    list.appendChild(row);
  }
  page.appendChild(list);
}
// 福袋道具 (the user's reference picture, 12/16): on the left the lucky bags (×N, 打开福袋 or how to get one) over a grid of
// the six rewards (picture, name, ×N; the chosen one outlined in gold); on the right the chosen one large, what it does
// (拥有以后才会显示它的功效 until had), a note, and its button (使用, or why not, short).
let itemSel = null;
function drawItemsPage(page) {
  const n = state.bags.length, wrap = el("div", "items2"), left = el("div", "items2-left"), right = el("div", "items2-detail");
  const bag = el("div", "bag-card2");
  bag.append(gameIcon("bag", "bag-card2-pic"), el("b", "bag-card2-n", t("itemsBags", { n })), el("i", "bag-card2-sep"));
  if (n) {
    const b = el("button", "btn red bag-card2-open", t("itemsOpen"));
    b.type = "button";
    b.onclick = () => openBag(true);
    bag.appendChild(b);
  } else bag.appendChild(el("span", "bag-card2-how", t("itemsBagsNone")));
  left.appendChild(bag);
  if (!ITEM_IDS.includes(itemSel)) itemSel = ITEM_IDS.find(id => itemCount(id) > 0) || ITEM_IDS[0];
  const grid = el("div", "items2-grid");
  for (const id of ITEM_IDS) {
    const k = itemCount(id), cell = el("button", "item-cell" + (id === itemSel ? " on" : "") + (k ? "" : " none"));
    cell.type = "button";
    cell.setAttribute("aria-pressed", String(id === itemSel));
    cell.append(gameIcon(id, "item-cell-pic"), el("b", "item-cell-name", itemWords(id).name), el("i", "item-cell-n", "×" + k));
    cell.onclick = () => { itemSel = id; redrawShrine(); };
    grid.appendChild(cell);
  }
  left.appendChild(grid);
  const id = itemSel, k = itemCount(id), known = itemKnown(id), w = itemWords(id), pic = el("div", "item-big");
  pic.appendChild(gameIcon(id, "item-big-pic"));
  right.append(pic, el("h3", "item-big-name", w.name), el("p", "item-big-effect", known ? w.effect : t("itemHiddenEffect")));
  const note = known ? itemNote(id) : "";
  if (note) right.appendChild(el("p", "item-big-note", note));
  if (known) {
    if (id === "seasonTicket") right.appendChild(el("span", "item-big-how", t("itemHowSeason")));
    else {
      const why = k ? itemBlocked(id) : "";
      const b = el("button", "btn red item-big-use", !k ? t("itemNoneYet") : why ? itemWhyShort(id) : t("toolUse"));
      b.type = "button";
      b.disabled = state.over || !k || !!why;
      if (why) b.title = why;
      b.onclick = () => useItem(id);
      right.appendChild(b);
    }
  }
  wrap.append(left, right);
  page.appendChild(wrap);
}
// a reward's small note under what it does (the Recharge Ticket's "调味罐除外", only once the jar is owned: 12/16)
function itemNote(id) { return id === "recharge" && toolOwned("jar") ? t("itemNote_recharge") : ""; }
// why a reward can't be used now, short enough for its button
function itemWhyShort(id) {
  if (id === "recharge") return t("itemWhy_recharge");
  if (id === "juice" || id === "lens") return t("itemWhy_research");
  if (id === "stew") return t("itemWhy_stew");
  if (id === "summon") return figsComplete() ? t("itemWhy_figsDone") : t("itemWhy_summon");
  return itemBlocked(id);
}
// why a reward can't be used now ("" if it can; the sheet: "canceling or having no valid target consumes nothing")
function itemBlocked(id) {
  if (id === "summon") return figsComplete() ? t("figsAllDone") : fairSummonPlan() ? "" : t("summonNoChange");
  if (id === "lens") return researchFoods().length ? "" : t("researchNone");
  if (id === "juice") return juiceTargets().length ? "" : t("researchNone");
  if (id === "recharge") return rechargeTargets().length ? "" : rechargeNoneText();
  if (id === "stew") return stewFoods().length >= stewTypes() ? "" : t("stewNoFoods", { n: stewTypes(), q: qName(stewQ()) });
  return "";
}
function useItem(id) {
  if (!itemCount(id) || itemBlocked(id) || state.over) return;
  if (id === "juice") showResearch("juice");
  else if (id === "lens") showLens();
  else if (id === "recharge") showRecharge();
  else if (id === "summon") useSummon();
  else if (id === "stew") showStew();
}

// ----- the Flavor Infuser: one more taste on a ready dish -----
// A dish's tastes: its foods' tastes, and any the infuser added to it (that dish only: its foods, stars and price stay;
// a food a customer would like still has to be really in it). Orders, refusals and the payment read these.
function dishTastes(dish) { return [...new Set([...recipeTastes(recipeById(dish.recipeId)), ...(dish.extraTastes || [])])]; }
function unlockedTastes() { return D.tastes.map(x => x.id).filter(id => state.unlocked.some(k => D.ingredients[k].taste === id)); }
function infuseBlock(dish) { // why the infuser can't be used on this dish now ("" if it can)
  if (!dish || !toolOwned("infuser")) return "locked";
  // one added taste a dish (the user, 12/16: "风味注入器只能加一个口味")
  if ((dish.extraTastes || []).length) return t("infuseOnce");
  if (!toolLeft("infuser")) return t("infuseUsed");
  if (!unlockedTastes().some(x => !dishTastes(dish).includes(x))) return t("infuseNone");
  if (state.coins < TOOL_BY.infuser.fee) return t("infusePoor", { fee: TOOL_BY.infuser.fee });
  return "";
}
function askInfuse(dishId) {
  const dish = state.dishes.find(d => d.id === dishId);
  if (!dish || seasoning || state.over || dish.jarRetry || infuseBlock(dish)) return;
  hideDishTip();
  const run = { taste: null };
  showModal({ cardClass: "tool-card infuse-card", custom: done => buildInfuse(done, dish, run) });
}
function buildInfuse(done, dish, run) {
  const f = document.createDocumentFragment(), r = recipeById(dish.recipeId), fee = TOOL_BY.infuser.fee;
  f.appendChild(cardHead("infuser", toolWords("infuser").name));
  const top = el("div", "infuse-top"), words = el("div", "infuse-words"), now = el("div", "chips");
  dishTastes(dish).forEach(x => now.appendChild(tasteChip(x)));
  words.append(el("b", "infuse-name", dishName(r)), el("span", "infuse-label", t("infuseNow")), now);
  top.append(dishArt(r, dish.q), words);
  f.append(top, el("p", "tc-step", t("infusePick")));
  const row = el("div", "infuse-tastes");
  for (const id of unlockedTastes()) {
    if (dishTastes(dish).includes(id)) continue;
    const b = el("button", "infuse-taste" + (run.taste === id ? " on" : ""), tasteName(id));
    b.type = "button";
    b.style.setProperty("--c", (D.tasteColors && D.tasteColors[id]) || "#8A5632");
    b.setAttribute("aria-pressed", run.taste === id ? "true" : "false");
    b.onclick = () => { run.taste = id; openNextModal(); };
    row.appendChild(b);
  }
  f.append(row, el("p", "tc-note", t("infuseNote", { n: toolLeft("infuser"), max: TOOL_BY.infuser.uses })));
  f.appendChild(cardButtons([[t("cancel"), "cream", done], [t("infuseGo", { fee }), "red", () => { if (doInfuse(dish, run.taste)) done(); }, !run.taste]]));
  return f;
}
function doInfuse(dish, taste) {
  if (!taste || !state.dishes.includes(dish) || infuseBlock(dish) || dishTastes(dish).includes(taste) || !unlockedTastes().includes(taste)) return false;
  const fee = TOOL_BY.infuser.fee;
  state.coins -= fee;
  dish.extraTastes = [taste];
  spendTool("infuser");
  logAction("infuse", { dish: dish.recipeId, taste, fee });
  sfx.success();
  bumpCoins();
  toast(t("infuseDone", { name: dishName(recipeById(dish.recipeId)), taste: tasteName(taste) }));
  render(null, dish.id);
  const node = document.querySelector(`#tray .tray-dish[data-id="${dish.id}"]`);
  if (node && fxOn()) { const p = stageXY(node); sparkle(p.x, p.y, 10, 70); }
  setTimeout(() => flashOrdersFor(dish), 300);
  checkStuck();
  return true;
}

// ----- the Lucky Seasoning Jar: pay to roll a failed seasoning again -----
// The n-th retry of one attempt costs SHRINE_JAR_FEE + (n - 1) x JAR_FEE_STEP (3, 6, 9, 12...); a new attempt starts at the
// first fee again. While the player decides, the dish waits on the tray (dish.jarRetry = the next retry's number); a game
// closed meanwhile asks again when it is continued. Letting it go (or too few coins) ruins the dish as before.
function jarFee(n) { return TOOL_BY.jar.fee + Math.max(0, n - 1) * econ("JAR_FEE_STEP", 3); }
// (12/18, the user: "三星菜品调味罐最多2次": a 3★ dish gets at most JAR_MAX_RETRIES_3_STAR (2) jar retries in all, over both
// its seasoning attempts (dish.jarUsed counts them; a merge makes a new dish); then a failure ruins it as without the jar.
// 1★ and 2★ dishes as before, no limit. Not in the team's sheet yet: the key can be added there.)
function jarCap(dish) { return dish.q + 1 >= 3 ? Math.max(0, econ("JAR_MAX_RETRIES_3_STAR", 2)) : Infinity; }
function jarLeft(dish) { return jarCap(dish) - (dish.jarUsed || 0); }
function askJar(dish) {
  if (!state.dishes.includes(dish) || state.over) { seasoning = false; return; }
  seasoning = true;
  render();
  showModal({ cardClass: "tool-card jar-card", custom: done => buildJar(done, dish) });
}
function buildJar(done, dish) {
  const f = document.createDocumentFragment(), n = dish.jarRetry || 1, fee = jarFee(n), r = recipeById(dish.recipeId), can = state.coins >= fee;
  f.appendChild(cardHead("jar", t("jarTitle")));
  const top = el("div", "jar-top"), words = el("div", "jar-words"), art = dishArt(r, dish.q);
  art.classList.add("jar-dish");
  words.append(el("b", "", t("jarAsk")), el("span", "", t("jarFee", { n, fee })));
  if (Number.isFinite(jarCap(dish))) words.appendChild(el("span", "jar-cap", t("jarCapLine", { max: jarCap(dish), left: jarLeft(dish) })));
  if (!can) words.appendChild(el("span", "tc-warn", t("jarPoor", { fee })));
  top.append(art, words);
  f.appendChild(top);
  f.appendChild(cardButtons([[t("jarGiveUp"), "cream", () => { done(); jarGiveUp(dish); }],
    [t("jarRetry", { fee }), "red", () => { done(); jarRetry(dish); }, !can]]));
  return f;
}
function jarRetry(dish) {
  const fee = jarFee(dish.jarRetry || 1);
  if (!state.dishes.includes(dish) || state.over || state.coins < fee || jarLeft(dish) <= 0) return jarGiveUp(dish);
  state.coins -= fee;
  dish.jarUsed = (dish.jarUsed || 0) + 1;
  bumpCoins();
  rollSeason(dish, "jar", fee);
}
function jarGiveUp(dish) {
  if (state.dishes.includes(dish)) {
    const r = recipeById(dish.recipeId);
    state.dishes = state.dishes.filter(d => d !== dish);
    logAction("jar_give_up", { dish: r.id, retries: Math.max(0, (dish.jarRetry || 1) - 1), lostPrice: dish.price });
    figEvent([...(dish.q >= 2 ? ["season3Fail"] : []), ...(dish.lastRoll === 1 ? ["seasonOneFail"] : []), "seasonFail"]);
    toast(t("jarLost", { name: dishName(r) }), true);
    faceAll("disgust", FACE_MS);
  }
  seasoning = false;
  render();
  checkStuck();
}

// ----- the Ingredient Converter: two identical 1★ foods for one 1★ food of your choice -----
function convQ() { return Math.max(0, econ("CONVERTER_INPUT_STARS", 1) - 1); }
function convFoods() {
  const n = TOOL_BY.converter.units || 2, units = onHand().filter(i => i.q === convQ());
  return [...new Set(units.map(i => i.type))].filter(k => units.filter(i => i.type === k).length >= n);
}
function showConverter() {
  const run = { from: null, to: null };
  fromShrine({ cardClass: "tool-card conv-card", custom: done => buildConverter(done, run) });
}
function buildConverter(done, run) {
  const f = document.createDocumentFragment(), n = TOOL_BY.converter.units || 2, outQ = Math.max(0, econ("CONVERTER_OUTPUT_STARS", 1) - 1);
  f.appendChild(cardHead("converter", toolWords("converter").name));
  const from = convFoods();
  f.appendChild(el("p", "tc-step", t("convFrom", { n, q: qName(convQ()) })));
  if (!from.length) f.appendChild(el("p", "tc-warn", t("convNone", { n, q: qName(convQ()) })));
  const g1 = el("div", "tc-foods");
  for (const k of from) g1.appendChild(foodPickBtn(k, run.from === k, () => { run.from = k; if (run.to === k) run.to = null; openNextModal(); },
    onHand().filter(i => i.type === k && i.q === convQ()).length));
  f.appendChild(g1);
  f.appendChild(el("p", "tc-step", t("convTo", { q: qName(outQ) })));
  const g2 = el("div", "tc-foods all");
  // (a food you have none of, in the pantry or the wok, is marked 没有: the user, 12/16 night)
  const have = k => onHand().some(i => i.type === k) || state.pot.some(i => i && i.type === k);
  for (const k of state.unlocked) {
    if (k === run.from) continue;
    const b = foodPickBtn(k, run.to === k, () => { run.to = k; openNextModal(); });
    if (!have(k)) { b.classList.add("missing"); b.appendChild(el("i", "tc-food-miss", t("convMissing"))); b.title += " · " + t("convMissing"); }
    g2.appendChild(b);
  }
  f.appendChild(g2);
  f.appendChild(cardButtons([[t("cancel"), "cream", done], [t("convGo"), "red", () => { if (doConvert(run)) done(); }, !(run.from && run.to)]]));
  return f;
}
function doConvert(run) {
  const n = TOOL_BY.converter.units || 2, outQ = Math.max(0, econ("CONVERTER_OUTPUT_STARS", 1) - 1);
  if (state.over || !toolOwned("converter") || !toolLeft("converter") || !run.from || !run.to || run.from === run.to
    || !state.unlocked.includes(run.to)) return false;
  const units = onHand().filter(i => i.type === run.from && i.q === convQ()).slice(0, n);
  if (units.length < n) return false;
  state.inventory = state.inventory.filter(i => !units.includes(i));
  for (let i = 0; i < econ("CONVERTER_OUTPUT_UNITS", 1); i++) addIngredient(run.to, outQ);
  spendTool("converter");
  logAction("convert", { from: run.from, to: run.to, units: n });
  figEvent("converter");
  sfx.merge();
  toast(t("convDone", { n, a: ingName(run.from), b: ingName(run.to) }));
  render(stackKey(run.to, outQ));
  checkStuck();
  return true;
}

// ----- the Inspiration Juicer and Inspiration Juice: rule out wrong pairs with a food -----
// A food to research: one with a recipe still to find whose foods are both unlocked (the book's 待探索). A pair ruled out
// is a wrong one never cooked nor ruled out before, its other food unlocked; it never counts as a cooking failure and
// never gives a recipe away (state.excludedPairs, shown in the recipe book). With every food unlocked the book shows the
// taste of each recipe's unknown food (the final clue): wrong partners of those tastes go first.
function researchFoods() {
  const left = state.poolRecipes.map(recipeById).filter(r => !state.knownRecipes.includes(r.id) && r.ingredients.every(i => state.unlocked.includes(i)));
  return state.unlocked.filter(k => left.some(r => r.ingredients.includes(k)));
}
// the foods the Inspiration Juice (or the Juicer) can work on: a recipe still to find with it, and a wrong pair left to rule out
function juiceTargets() { return researchFoods().filter(k => wrongUntested(k).length > 0); }
function ruledOut(a, b) { return (state.excludedPairs || []).includes(pairKey(a, b)); }
function triedPair(a, b) { return state.failedPairs.includes(pairKey(a, b)) || ruledOut(a, b); }
function wrongUntested(food) { return state.unlocked.filter(p => p !== food && !findRecipe(food, p) && !triedPair(food, p)); }
function ruleOutPick(food, n) {
  const all = shuffle(wrongUntested(food));
  if (!tasteClueOn()) return all.slice(0, n);
  const clue = new Set(state.poolRecipes.map(recipeById).filter(r => !state.knownRecipes.includes(r.id) && r.ingredients.includes(food)
    && r.ingredients.every(i => state.unlocked.includes(i))).map(r => D.ingredients[r.ingredients.find(i => i !== food)].taste));
  return [...all.filter(p => clue.has(D.ingredients[p].taste)), ...all.filter(p => !clue.has(D.ingredients[p].taste))].slice(0, n);
}
function researchLimit(kind) { return kind === "juicer" ? econ("JUICER_EXCLUSION_LIMIT", 3) : econ("LUCKY_BAG_JUICE_QUANTITY", 3); }
function feedQ() { return Math.max(0, econ("JUICER_INPUT_STARS", 1) - 1); }
function showResearch(kind) { // "juicer" (the tool: two 1★ foods) or "juice" (a bag reward: free)
  const run = { kind, food: null, feed: [], result: null };
  fromShrine({ cardClass: "tool-card research-card", custom: done => buildResearch(done, run) }, run);
}
function buildResearch(done, run) {
  const f = document.createDocumentFragment(), juicer = run.kind === "juicer";
  f.appendChild(cardHead(run.kind, juicer ? toolWords("juicer").name : itemWords("juice").name));
  if (run.result) { // what was ruled out
    f.appendChild(el("p", "tc-line", t("researchDone", { n: run.result.length, name: ingName(run.food) })));
    const chips = el("div", "tc-pairs");
    for (const p of run.result) {
      const c = el("span", "tc-pair");
      c.append(ingredientArt(run.food), el("span", "tc-plus", "+"), ingredientArt(p), el("span", "tc-pair-name", ingName(p)), el("b", "tc-x", "✗"));
      chips.appendChild(c);
    }
    f.append(chips, el("p", "tc-note", t("researchSaved")));
    f.appendChild(cardButtons([[t("researchBook"), "gold", () => { run.leave = true; done(); openBookOn(run.food); }], [t("ok"), "red", done]]));
    return f;
  }
  f.appendChild(el("p", "tc-step", t("researchPick")));
  const grid = el("div", "tc-foods");
  for (const k of researchFoods()) grid.appendChild(foodPickBtn(k, run.food === k, () => { run.food = k; openNextModal(); }));
  f.appendChild(grid);
  const units = TOOL_BY.juicer.units || 2;
  if (juicer) { // the two 1★ foods that go in (any foods: tap a pile to put one in, tap it in its spot to take it out)
    f.appendChild(el("p", "tc-step", t("juicerFeed", { n: units, q: qName(feedQ()) })));
    const slots = el("div", "tc-feed");
    run.feed = run.feed.filter(id => onHand().some(i => i.id === id));
    for (let i = 0; i < units; i++) {
      const item = onHand().find(x => x.id === run.feed[i]), s = el("button", "tc-slot" + (item ? " full" : ""));
      s.type = "button";
      if (item) { s.appendChild(ingredientArt(item.type, item.q)); s.title = ingName(item.type); s.onclick = () => { run.feed.splice(i, 1); openNextModal(); }; }
      else s.disabled = true;
      slots.appendChild(s);
    }
    f.appendChild(slots);
    const piles = el("div", "tc-foods small"), have = onHand().filter(i => i.q === feedQ());
    for (const k of [...new Set(have.map(i => i.type))]) {
      const free = have.filter(i => i.type === k && !run.feed.includes(i.id));
      const b = foodPickBtn(k, false, () => { if (free.length && run.feed.length < units) { run.feed.push(free[0].id); openNextModal(); } }, free.length);
      b.disabled = !free.length || run.feed.length >= units;
      piles.appendChild(b);
    }
    f.appendChild(piles);
  }
  const cands = run.food ? wrongUntested(run.food).length : 0;
  if (run.food && !cands) f.appendChild(el("p", "tc-warn", t("researchNoPair", { name: ingName(run.food) })));
  const ready = !!run.food && cands > 0 && (!juicer || run.feed.length === units);
  f.appendChild(cardButtons([[t("cancel"), "cream", done],
    [t(juicer ? "juicerGo" : "juiceGo", { n: Math.min(researchLimit(run.kind), cands || researchLimit(run.kind)) }), "red", () => doResearch(run), !ready]]));
  return f;
}
function doResearch(run) {
  const juicer = run.kind === "juicer";
  if (state.over || !run.food || !researchFoods().includes(run.food)) return;
  if (juicer ? !toolOwned("juicer") || !toolLeft("juicer") : !itemCount("juice")) return;
  let feed = [];
  if (juicer) {
    feed = run.feed.map(id => onHand().find(i => i.id === id)).filter(i => i && i.q === feedQ());
    if (feed.length !== (TOOL_BY.juicer.units || 2)) return;
  }
  const picked = ruleOutPick(run.food, researchLimit(run.kind));
  if (!picked.length) return openNextModal(); // (nothing to rule out: nothing is used)
  state.excludedPairs = [...(state.excludedPairs || []), ...picked.map(p => pairKey(run.food, p))];
  if (juicer) { state.inventory = state.inventory.filter(i => !feed.includes(i)); spendTool("juicer"); }
  else addItem("juice", -econ("ITEM_USE_COST", 1));
  logAction("rule_out", { by: run.kind, food: run.food, pairs: picked.join("|"), feed: feed.map(i => i.type).join("|") });
  if (juicer) figEvent("juicer"); // (手办互动)
  run.result = picked;
  sfx.success();
  render();
  openNextModal();
  if (juicer) checkStuck();
}

// ----- the Recipe Lens: the picture of a dish still to find with a food (no name, price or other food) -----
function lensDish(food) {
  const left = state.poolRecipes.map(recipeById).filter(r => !state.knownRecipes.includes(r.id) && r.ingredients.includes(food)
    && r.ingredients.every(i => state.unlocked.includes(i)));
  const seen = new Set((state.lensSeen || []).map(x => x.dish)), fresh = left.filter(r => !seen.has(r.id));
  return left.length ? pick(fresh.length ? fresh : left) : null;
}
function lensArt(r) { const a = artEl(r.art, "?", r.color); a.classList.add("lens-art"); a.title = ""; return a; } // (never its name)
function showLens() {
  const run = { food: null, dish: null };
  fromShrine({ cardClass: "tool-card lens-card", custom: done => buildLens(done, run) }, run);
}
function buildLens(done, run) {
  const f = document.createDocumentFragment();
  f.appendChild(cardHead("lens", itemWords("lens").name));
  if (run.dish) {
    f.append(el("p", "tc-line", t("lensSaw", { name: ingName(run.food) })), lensArt(recipeById(run.dish)), el("p", "tc-note", t("lensSaved", { name: ingName(run.food) })));
    f.appendChild(cardButtons([[t("researchBook"), "gold", () => { run.leave = true; done(); openBookOn(run.food); }], [t("ok"), "red", done]]));
    return f;
  }
  f.appendChild(el("p", "tc-step", t("researchPick")));
  const grid = el("div", "tc-foods");
  for (const k of researchFoods()) grid.appendChild(foodPickBtn(k, run.food === k, () => { run.food = k; openNextModal(); }));
  f.append(grid, cardButtons([[t("cancel"), "cream", done], [t("lensGo"), "red", () => doLens(run), !run.food]]));
  return f;
}
function doLens(run) {
  if (state.over || !itemCount("lens") || !run.food) return;
  const r = lensDish(run.food);
  if (!r) return;
  addItem("lens", -econ("ITEM_USE_COST", 1));
  if (!(state.lensSeen || []).some(x => x.dish === r.id && x.food === run.food)) state.lensSeen = [...(state.lensSeen || []), { dish: r.id, food: run.food }];
  logAction("lens", { food: run.food, dish: r.id });
  run.dish = r.id;
  sfx.pop();
  render();
  openNextModal();
}

// ----- the Tool Recharge Ticket: one more use today for a tool used today (not the jar, which has no daily limit) -----
function rechargeTargets() { return TOOLS.filter(x => x.uses > 0 && toolOwned(x.id) && toolUsed(x.id) > 0); }
// "nothing to recharge", naming the jar only once it is owned (see itemWords)
function rechargeNoneText() { return t(toolOwned("jar") ? "rechargeNone" : "rechargeNoneNoJar"); }
function showRecharge() {
  fromShrine({ cardClass: "tool-card recharge-card", custom: done => {
    const f = document.createDocumentFragment(), list = rechargeTargets();
    f.append(cardHead("recharge", itemWords("recharge").name), el("p", "tc-step", list.length ? t("rechargePick") : rechargeNoneText()));
    for (const x of list) {
      const row = el("div", "tool-row owned"), w = toolWords(x.id), words = el("div", "tool-words"), b = el("button", "btn red", t("rechargeGo"));
      words.append(el("b", "tool-name", w.name), el("span", "tool-uses out", t("toolUsesLeft", { n: toolLeft(x.id), max: x.uses })));
      b.type = "button";
      b.onclick = () => { if (doRecharge(x.id)) done(); };
      row.append(gameIcon(x.id, "tool-icon"), words, b);
      f.appendChild(row);
    }
    f.appendChild(cardButtons([[t("cancel"), "cream", done]]));
    return f;
  } });
}
function doRecharge(id) {
  if (state.over || !itemCount("recharge") || !rechargeTargets().some(x => x.id === id)) return false;
  addItem("recharge", -econ("ITEM_USE_COST", 1));
  toolDay()[id]--;
  logAction("recharge", { tool: id });
  sfx.pop();
  toast(t("rechargeDone", { name: toolWords(id).name }));
  render();
  // (the day checked again, as after the converter: the testers' report of 12/18 (R4), the last ticket given to a tool that
  // can't save the day left it waiting, with no hint, rescue or end, until a reload)
  checkStuck();
  return true;
}

// ----- the Mystery Stew: three different 1★ foods test their unknown pairs at once; no dish comes out -----
// Pairs already found, cooked with no dish or ruled out are skipped; each other pair is a new recipe (found at once, as if
// cooked: unlocks and tasting requests count it; its first-sale reward waits for a real sale) or a failed pair. The
// ticket and the foods go only once it is confirmed; with no unknown pair among them nothing is used. The Magic Tasting
// Spoon gives nothing back here. The last recipe found wins the game there and then.
function stewTypes() { return Math.max(2, econ("STEW_INGREDIENT_TYPES", 3)); }
function stewQ() { return Math.max(0, econ("STEW_INGREDIENT_STARS", 1) - 1); }
function stewFoods() {
  const per = econ("STEW_UNITS_PER_TYPE", 1), units = onHand().filter(i => i.q === stewQ());
  return [...new Set(units.map(i => i.type))].filter(k => units.filter(i => i.type === k).length >= per);
}
function stewPairs(types) {
  const out = [];
  for (let i = 0; i < types.length; i++) for (let j = i + 1; j < types.length; j++) {
    const a = types[i], b = types[j], r = findRecipe(a, b);
    out.push({ a, b, r, known: r ? state.knownRecipes.includes(r.id) : triedPair(a, b) });
  }
  return out.slice(0, Math.max(1, econ("STEW_MAX_PAIRS", 3)));
}
function showStew() {
  const run = { foods: [], result: null };
  fromShrine({ cardClass: "tool-card stew-card", custom: done => buildStew(done, run) });
}
function buildStew(done, run) {
  const f = document.createDocumentFragment(), need = stewTypes();
  f.appendChild(cardHead("stew", itemWords("stew").name));
  if (run.result) {
    const list = el("div", "stew-results");
    for (const p of run.result) {
      const row = el("div", "stew-res " + p.res), pair = el("span", "stew-pair"), what = el("span", "stew-what");
      pair.append(ingredientArt(p.a), el("span", "tc-plus", "+"), ingredientArt(p.b));
      if (p.res === "new") { const r = recipeById(p.r); what.append(dishArt(r), el("b", "", t("stewNew", { name: dishName(r) }))); }
      else what.appendChild(el("span", "", t(p.res === "miss" ? "stewMiss" : "stewKnown")));
      row.append(pair, what);
      list.appendChild(row);
    }
    f.append(el("p", "tc-line", t("stewDone")), list, el("p", "tc-note", t("stewNote")));
    f.appendChild(cardButtons([[t("ok"), "red", done]]));
    return f;
  }
  f.appendChild(el("p", "tc-step", t("stewPick", { n: need, q: qName(stewQ()) })));
  const grid = el("div", "tc-foods");
  run.foods = run.foods.filter(k => stewFoods().includes(k));
  for (const k of stewFoods()) {
    const on = run.foods.includes(k);
    const b = foodPickBtn(k, on, () => {
      if (on) run.foods = run.foods.filter(x => x !== k); else if (run.foods.length < need) run.foods.push(k);
      openNextModal();
    });
    if (!on && run.foods.length >= need) b.disabled = true;
    grid.appendChild(b);
  }
  f.appendChild(grid);
  const full = run.foods.length === need, fresh = full ? stewPairs(run.foods).filter(p => !p.known).length : 0;
  f.appendChild(el("p", "tc-line" + (full && !fresh ? " tc-warn" : ""),
    !full ? t("stewNeed", { n: need - run.foods.length }) : fresh ? t("stewCount", { n: fresh }) : t("stewNoneNew")));
  f.appendChild(cardButtons([[t("cancel"), "cream", done], [t("stewGo"), "red", () => doStew(run), !(full && fresh >= econ("STEW_MIN_UNKNOWN_PAIRS", 1))]]));
  return f;
}
function doStew(run) {
  const need = stewTypes(), per = econ("STEW_UNITS_PER_TYPE", 1), fee = econ("STEW_COIN_COST", 0);
  if (state.over || itemCount("stew") < econ("STEW_TICKETS", 1) || run.foods.length !== need || state.coins < fee) return;
  const units = run.foods.map(k => onHand().filter(i => i.type === k && i.q === stewQ()).slice(0, per));
  if (units.some(u => u.length < per)) return;
  const pairs = stewPairs(run.foods);
  if (pairs.filter(p => !p.known).length < econ("STEW_MIN_UNKNOWN_PAIRS", 1)) return;
  addItem("stew", -econ("STEW_TICKETS", 1));
  const used = units.flat();
  state.inventory = state.inventory.filter(i => !used.includes(i));
  state.coins -= fee;
  const finds = [], misses = [], most = econ("STEW_MAX_NEW_RECIPES", 3);
  run.result = pairs.map(p => {
    if (p.known || (p.r && finds.length >= most)) return { a: p.a, b: p.b, res: "known" };
    if (p.r) { state.knownRecipes.push(p.r.id); noteTastingFind(p.r); finds.push(p.r.id); return { a: p.a, b: p.b, r: p.r.id, res: "new" }; }
    const key = pairKey(p.a, p.b);
    if (!state.failedPairs.includes(key)) state.failedPairs.push(key);
    misses.push(key);
    return { a: p.a, b: p.b, res: "miss" };
  });
  logAction("stew", { foods: run.foods.join("|"), newRecipes: finds, misses: misses.join("|") });
  if (finds.length) dropDeadTastings();
  if (finds.length) figEvent([...recipeMilestones(), "newDish"]);
  render();
  if (finds.length) { setTimeout(() => sfx.fanfare(), 200); glowRecipeBtn(); } else sfx.miss();
  openNextModal();
  if (finds.length && hasWon()) return endGame("win");
  if (finds.length && checkUnlocks()) render();
  checkStuck();
}

// ----- lucky bags -----
function bagWeight(r) { return Math.max(0, econ(`LUCKY_BAG_${r.key}_WEIGHT`, 1)); }
// a reward that can never be used again in this game is left out of the draw (the sheet: "remove permanently unusable
// rewards"): the Temple Fair's summon ticket once the figurine collection is complete; and one with nothing to use it on
// when the bag is opened (12/17, the testers: 252 juices in 500 draws with no target): the Inspiration Juice with no food
// that still has a wrong pair to rule out, the Recipe Lens with no recipe left to find among the unlocked foods
function rewardRetired(id) {
  if (id === "summon") return figsComplete();
  if (id === "juice") return !juiceTargets().length;
  if (id === "lens") return !researchFoods().length;
  return false;
}
function drawBagOptions() {
  let pool = BAG_REWARDS.filter(r => bagWeight(r) > 0 && !rewardRetired(r.id));
  const out = [], n = Math.min(Math.max(1, econ("LUCKY_BAG_OPTIONS", 3)), pool.length);
  while (out.length < n) { // by weight, without drawing the same reward twice
    let x = Math.random() * pool.reduce((s, r) => s + bagWeight(r), 0), chosen = pool[pool.length - 1];
    for (const r of pool) if ((x -= bagWeight(r)) < 0) { chosen = r; break; }
    out.push(chosen.id);
    pool = pool.filter(r => r !== chosen);
  }
  return out;
}
function grantBags(n) { for (let i = 0; i < n; i++) state.bags.push({ id: newId(), options: null }); }
// the first bag waiting; its rewards are drawn the first time it is shown and kept (saved at once): closing the page never
// draws them again
function openBag(fromHub = false) {
  const bag = state.bags[0];
  if (!bag || state.over || modalQueue.some(m => m.cardClass === "bag-card")) return;
  if (!Array.isArray(bag.options) || !bag.options.length) { bag.options = drawBagOptions(); saveGame(); }
  const run = { bag, choice: null };
  // (closed outside the shrine: the tip on where the items wait, 12/16)
  const opts = { cardClass: "bag-card", custom: done => buildBag(done, run), onClick: () => showTip("bag", SHRINE_TIP_AT) };
  if (fromHub) fromShrine(opts); else showModal(opts);
}
function buildBag(done, run) {
  const f = document.createDocumentFragment(), bag = run.bag;
  const head = el("div", "bag-head");
  head.append(gameIcon("bag", "bag-pic"), el("h1", "tc-title bag-title", t("bagTitle")), el("p", "bag-sub", t("bagSub")));
  const row = el("div", "bag-options");
  const take = el("button", "btn red big bag-take", run.choice ? t("bagTake", { name: itemWords(run.choice).name }) : t("bagPick"));
  take.type = "button";
  take.disabled = !run.choice;
  for (const id of bag.options) {
    const w = itemWords(id), b = el("button", "bag-option" + (run.choice === id ? " on" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", run.choice === id ? "true" : "false");
    const words = el("span", "bag-option-words");
    words.append(el("b", "bag-option-name", w.name), el("span", "bag-option-effect", itemKnown(id) ? w.effect : t("itemHiddenEffect")));
    b.append(gameIcon(id, "bag-option-icon"), words);
    if (itemCount(id)) b.appendChild(el("i", "bag-option-have", t("bagHave", { n: itemCount(id) })));
    b.onclick = () => { run.choice = id; openNextModal(); };
    row.appendChild(b);
  }
  take.onclick = () => {
    if (!run.choice || state.bags[0] !== bag || !bag.options.includes(run.choice)) return;
    state.bags.shift();
    addItem(run.choice);
    run.took = true;
    logAction("lucky_bag", { options: bag.options.join("|"), chose: run.choice, left: state.bags.length });
    sfx.pop();
    toast(t("bagGot", { name: itemWords(run.choice).name }));
    render();
    const next = state.bags[0];
    if (!next || state.over) { done(); return checkStuck(); } // (a stuck day is checked again with the reward taken)
    if (!Array.isArray(next.options) || !next.options.length) { next.options = drawBagOptions(); saveGame(); }
    run.bag = next; run.choice = null;
    openNextModal(); // (the next bag, in the same card)
  };
  const later = el("button", "btn gold big bag-later", t("bagLater"));
  later.type = "button";
  // (a reward taken in this card and the next bag left for later: the day is checked again with it, as when the last bag is
  // taken; the testers' report of 12/18 (R4): the emergency rescue's check was skipped)
  later.onclick = () => { done(); if (run.took) checkStuck(); };
  const foot = el("div", "tc-btns");
  foot.append(later, take);
  f.append(head, row);
  if (state.bags.length > 1) f.appendChild(el("p", "bag-more", t("bagMore", { n: state.bags.length - 1 })));
  f.appendChild(foot);
  return f;
}

// ----- the Temple Fair and the figurines -----
function figAll() {
  const list = D.figurines || [];
  return [...list.filter(f => !f.hidden).slice(0, Math.max(0, econ("FIGURINE_REGULAR_DESIGNS", 10))),
    ...list.filter(f => f.hidden).slice(0, Math.max(0, econ("HIDDEN_DESIGNS", 1)))];
}
function figRegular() { return figAll().filter(f => !f.hidden); }
function figHidden() { return figAll().filter(f => f.hidden); }
function figBy(key) { return figAll().find(f => f.key === key) || null; }
function figName(f) { return f.name || lookName(`customer_${f.key}.png`) || f.key; }
function figsOwned(fr = state.fair) { return ((fr && fr.owned) || []).filter(k => figBy(k)); }
function figOwned(key) { return figsOwned().includes(key); }
function classmatesDone() { return figRegular().every(f => figOwned(f.key)); }
function figsComplete() { const all = figAll(); return all.length > 0 && all.every(f => figOwned(f.key)); }
// A figurine's picture: its own art (all eleven drawn by the team), else the classmate's cover pose standing on a wooden
// base; dark = a black silhouette of that picture (one not owned yet).
function figArt(f, cls = "", dark = false) {
  const box = el("div", "fig-art" + (cls ? " " + cls : "") + (dark ? " dark" : ""));
  const standIn = () => {
    box.classList.add("stand-in");
    box.textContent = "";
    const look = `customer_${f.key}.png`, pose = D.ui.coverArt ? D.ui.coverArt.replace("{name}", artShortName(f.key)) : look;
    const img = uiImg(pose, "fig-pose");
    img.onerror = () => { if (artRetry(img) || img.dataset.plain) return; img.dataset.plain = "1"; setArt(img, look); };
    box.append(el("i", "fig-base"), img);
  };
  if (f.art && dark) {
    // (one not owned: a soft tan silhouette of its picture, the user's picture of 12/16)
    const sil = el("i", "fig-sil");
    artCss(sil.style, "-webkit-mask-image", f.art);
    artCss(sil.style, "mask-image", f.art);
    if (f.drop) sil.style.translate = `0 ${f.drop}%`;
    box.appendChild(sil);
  } else if (f.art) {
    const img = uiImg(f.art, "fig-img");
    img.onerror = standIn;
    if (f.drop) img.style.translate = `0 ${f.drop}%`; // (its wooden base level with the others': data/game_data.js)
    box.appendChild(img);
  } else standIn();
  return box;
}
function figPrice(slot) {
  return slot.kind === "box" ? econ("FAIR_BOX_PRICE", 16) : slot.kind === "jay" ? econ("HIDDEN_FIGURINE_PRICE", 44) : econ("FIGURINE_PRICE", 20);
}
function fairToday() { const f = state.fair && state.fair.today; return f && f.day === state.day ? f : null; }
function fairUnsold() { const f = fairToday(); return f ? f.slots.filter(s => !s.sold) : []; }
function unownedClassmates() { return figRegular().filter(f => !figOwned(f.key)).map(f => f.key); }
// up to n of these designs, not in `skip`, the never-seen ones first
function fairPick(keys, n, skip = []) {
  const left = keys.filter(k => !skip.includes(k)), seen = state.fair.seen;
  return [...shuffle(left.filter(k => !seen.includes(k))), ...shuffle(left.filter(k => seen.includes(k)))].slice(0, n);
}
// Today's shelf (saved, so a reload never draws it again): up to FAIR_FACE_UP classmates face up, never-seen first, and
// with FAIR_BOX_MIN_MISSING or more classmates missing a mystery box holding another one (drawn now, never one of the
// face-up ones); every classmate owned: Jay alone.
function fairStock(kind) {
  const fr = state.fair, slots = [], unowned = unownedClassmates();
  if (!unowned.length) { for (const f of figHidden()) if (!figOwned(f.key)) slots.push({ kind: "jay", key: f.key, sold: false }); }
  else {
    const face = fairPick(unowned, Math.max(0, econ("FAIR_FACE_UP", 2)));
    for (const k of face) { slots.push({ kind: "fig", key: k, sold: false }); if (!fr.seen.includes(k)) fr.seen.push(k); }
    if (unowned.length >= econ("FAIR_BOX_MIN_MISSING", 3)) {
      const boxed = [];
      for (let i = 0; i < econ("FAIR_BOX_LIMIT", 1); i++) {
        const rest = unowned.filter(k => !face.includes(k) && !boxed.includes(k));
        if (!rest.length) break;
        boxed.push(pick(rest));
        slots.push({ kind: "box", key: boxed[boxed.length - 1], sold: false });
      }
    }
  }
  fr.today = { day: state.day, kind, slots, id: newId() }; // (id: the red dot tells one fair from the next)
  logAction("fair_open", { kind, slots: slots.map(s => s.kind + ":" + s.key).join("|") });
}
// the morning's roll (once a day from FAIR_FIRST_DAY, until the collection is complete): FAIR_CHANCE, or
// FAIR_CHANCE_ALL_UNLOCKED when every food is unlocked this morning; after FAIR_MISS_LIMIT misses in a row, for sure.
// Only a natural fair starts the count again (a summoned one changes neither the count nor the odds).
function fairMorning() {
  const fr = state.fair;
  if (!fr || fr.checked === state.day) return false;
  fr.checked = state.day;
  if (state.day < econ("FAIR_FIRST_DAY", 5) || figsComplete()) return false;
  const all = state.pool.every(k => state.unlocked.includes(k));
  const chance = all ? econ("FAIR_CHANCE_ALL_UNLOCKED", 0.5) : econ("FAIR_CHANCE", 0.2);
  const sure = fr.misses >= econ("FAIR_GUARANTEE_DAY", econ("FAIR_MISS_LIMIT", 3) + 1) - 1;
  const open = sure || Math.random() < chance;
  logAction("fair_check", { chance, misses: fr.misses, sure, open });
  if (!open) { fr.misses++; return false; }
  fr.misses = 0;
  fairStock("natural");
  preloadFair();
  figEvent("fairOpen"); // (手办互动)
  return true;
}
// What a summon ticket would do now: "open" a fair (none today; with every classmate owned, a fair of Jay alone), "rotate"
// today's unsold face-up figurines to other classmates, or null: nothing would change, and then the ticket is not used.
function fairRotation(today) {
  const open = today.slots.filter(s => s.kind === "fig" && !s.sold);
  const skip = today.slots.filter(s => s.kind === "fig" || (s.kind === "box" && !s.sold)).map(s => s.key);
  const fresh = fairPick(unownedClassmates(), open.length, skip);
  return { open, fresh };
}
function fairSummonPlan() {
  if (!state.fair || figsComplete()) return null;
  const today = fairToday();
  if (!today) return "open"; // (every classmate collected: a fair of Jay alone, fairStock)
  // (a fair open: only its unsold face-up figurines change, never the steamer, and nothing sold comes back: the brief of
  // 12/16 evening; sold out, only the steamer left or no other classmate to bring: the ticket stays)
  return fairRotation(today).fresh.length ? "rotate" : null;
}
// a summon ticket used from its reward page: the fair's page then shows what it did
function useSummon() {
  const plan = fairSummonPlan();
  if (!itemCount("summon") || !plan || state.over) return;
  const before = fairToday() ? fairToday().slots.map(s => s.key) : [];
  summonFair(plan);
  const now = fairToday();
  if (plan === "rotate" && now && fxOn() && !reducedMotion()) // (the fair's page shows the cloth rolling up on the new ones)
    stallReveal = { stamp: fairStamp(now), changed: now.slots.map((s, i) => (s.key !== before[i] ? i : -1)).filter(i => i >= 0) };
  shrineTab = "fair";
  goModal(shrineOpts());
}
// what a summon ticket does (and saves): a fair opened (Jay's alone once every classmate is owned) or today's unsold face-up
// figurines changed
function summonFair(plan) {
  addItem("summon", -econ("ITEM_USE_COST", 1));
  if (plan === "rotate") {
    const today = fairToday(), { open, fresh } = fairRotation(today);
    open.forEach((s, i) => { if (fresh[i]) { s.key = fresh[i]; if (!state.fair.seen.includes(s.key)) state.fair.seen.push(s.key); } });
    today.ver = (today.ver || 0) + 1; // (new figurines: new for the red dot too)
    logAction("fair_summon", { plan, slots: today.slots.map(s => s.kind + ":" + s.key + (s.sold ? ":sold" : "")).join("|") });
  } else {
    fairStock("summon");
    logAction("fair_summon", { plan });
    figEvent("fairOpen");
  }
  sfx.pop();
  toast(t(plan === "rotate" ? "fairRotated" : "fairSummoned"));
  render();
  saveGame();
}
// ----- a figurine bought (12/16, the team's brief): the steamer blind box opening, the result card, the class photo -----
// Buying settles everything at once (the coins, the collection, the counter, the class photo) and saves; the cards only
// show what was settled, so skipping, a click too many or a reload never charges or draws again. A face-up classmate opens
// the result card at once; a mystery box, and Jay (alone in a steamer of his own once every classmate is owned: his name
// and picture stay hidden until it opens), open the steamer first.
// (a figurine's card up or waiting: nothing more is bought meanwhile)
function figCardUp() { return modalQueue.some(m => m && typeof m.cardClass === "string" && m.cardClass.split(" ").includes("fig-card")); }
function buyFig(i) {
  const today = fairToday(), slot = today && today.slots[i];
  if (stallBusy || figCardUp() || !slot || slot.sold || state.over || figOwned(slot.key)) return;
  const price = figPrice(slot);
  if (state.coins < price) { figEvent("noCoins"); return; } // (还差 X 金币 tried: the figurines' noCoins line may come)
  const before = figsOwned().length;
  state.coins -= price;
  slot.sold = true;
  state.fair.owned.push(slot.key);
  if (!state.fair.seen.includes(slot.key)) state.fair.seen.push(slot.key);
  // (the user, 12/16: a figurine bought goes on the counter while it has room; when it is full the player swaps by hand)
  const shown = counterFigs();
  if (shown.length < counterCap()) state.fair.display = [...shown, slot.key];
  const photo = figsComplete() && !state.fair.photo;
  if (photo) state.fair.photo = true;
  logAction("figurine", { kind: slot.kind, key: slot.key, price, owned: figsOwned().length });
  figEvent(photo ? ["allFigs"] : [...(slot.kind === "box" ? ["boxOpen"] : []), "figBought"]); // (手办互动)
  saveGame();
  bumpCoins();
  render();
  stallSold = { stamp: fairStamp(today), slot: i }; // (it leaves and its 已售 board drops when the fair shows again)
  // (then the day is checked again, as after an offering: coins spent on a figurine can leave nothing to sell; 12/17, the
  // loss used to wait for a reload)
  const card = () => { fromShrine(figCardOpts({ key: slot.key, mode: "new", steamer: slot.kind === "box", before, after: figsOwned().length, photo,
    classDone: slot.kind !== "jay" && classmatesDone() && !figsComplete() })); checkStuck(); };
  // (the brief of 12/16 evening: the figurine or steamer hops on its stand first; meanwhile nothing else is bought)
  const item = document.querySelector(`#modal-card .stall-place[data-i="${i}"] .stall-item`);
  if (!item || !fxOn() || reducedMotion()) return card();
  stallBusy = true;
  item.classList.add("hop");
  document.querySelectorAll("#modal-card .stall-buy, #modal-card .fair-summon").forEach(b => { b.disabled = true; });
  setTimeout(() => { stallBusy = false; card(); }, 340);
}
// a figurine's five lines (the user's, 12/16): the first is its own line, on the result card and its page, in the language's
// quotation marks; the counter says one of the five
function figLines(f) {
  const v = (S.figQuotes && S.figQuotes[f.key]) || (LANGS.en.figQuotes && LANGS.en.figQuotes[f.key]);
  return Array.isArray(v) ? v : v ? [v] : [];
}
function figLine(f) { return figLines(f)[0] || ""; }
function figQuote(f) { const q = figLine(f); return q ? t("figQuoteFmt", { q }) : ""; }
// a four-pointed gold star (drawn by the game)
const FS_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C12.9 7.6 16.4 11.1 24 12C16.4 12.9 12.9 16.4 12 24C11.1 16.4 7.6 12.9 0 12C7.6 11.1 11.1 7.6 12 0Z"/></svg>';
function fsStar(cls = "fs-star") { const s = el("i", cls); s.innerHTML = FS_STAR; return s; }
// pictures loaded (and decoded) before an animation uses them, so none blinks in; given up after ms
function preloadArt(files, ms = 1200) {
  const all = files.filter(Boolean).map(f => { const img = uiImg(f); return img.decode ? img.decode().catch(() => {}) : Promise.resolve(); });
  return Promise.race([Promise.all(all), new Promise(r => setTimeout(r, ms))]);
}
function boxArt() { const b = D.ui.blindBox; return b && b.closed && b.base && b.lid ? b : null; }
// o: { key, mode: "new" (just got: the title, the collection's count growing, 收下！) or "view" (from the collection: its
// line, the counter, 关闭), steamer (open the steamer first), before / after (the count), photo (the whole set just
// collected: the class photo's card comes next), classDone (every classmate collected: the hidden one comes next) }
function figCardOpts(o) {
  return { cardClass: "fig-card" + (o.mode === "view" ? " fig-view" : ""), custom: close => buildFigCard(close, o), fit: fitFigCard };
}
// The card is sized in screen pixels (--u, like the day's summary: 470 wide, the class photo's 780) and drawn smaller on a
// narrow screen (a phone: as wide as it allows) or a short one (at most 86% of its height: the brief, no scroll bar and room
// above and below), down to 55%.
function fitFigCard() {
  const card = $("modal-card"), m = $("modal");
  if (!card.classList.contains("fig-card")) return;
  card.style.removeProperty("--u");
  const px = parseFloat(getComputedStyle($("stage")).getPropertyValue("--px")) || 1;
  const wide = card.classList.contains("fig-photo-view") ? 780 : 470;
  let u = Math.min(px, (m.clientWidth - 28 * px) / wide);
  card.style.setProperty("--u", u.toFixed(4) + "px");
  const room = m.clientHeight * .86, natural = card.offsetHeight;
  if (natural > room) u = Math.max(px * .55, u * room / natural);
  card.style.setProperty("--u", u.toFixed(4) + "px");
}
function buildFigCard(close, o) {
  const fig = figBy(o.key), isNew = o.mode === "new", special = !!fig.hidden, bb = boxArt();
  const steamer = (isNew && !!o.steamer && !!bb && fxOn() && !reducedMotion()) || (!!o.warm && !!bb);
  const f = document.createDocumentFragment(), root = el("div", "fs" + (special ? " special" : ""));
  const parts = { root };
  const head = el("div", "fs-head");
  if (isNew) {
    const title = el("h1", "fs-title");
    title.append(fsStar(), el("span", "", t(special ? "figShowHidden" : "figShowNew")), fsStar());
    head.appendChild(title);
    if (steamer) head.appendChild(parts.guess = el("p", "fs-guess", t("figShowGuess")));
  }
  // the stage: gold rays and the shadow behind; the steamer's glow, its base, the figurine (between the base and the lid,
  // shown only inside the opening while it rises), its lid, the whole steamer (with the light at its seam) on top; stars,
  // steam and confetti over everything
  const stage = el("div", "fs-stage"), rays = el("div", "fs-rays"), sparks = el("div", "fs-sparks"), shadow = el("i", "fs-shadow");
  rays.appendChild(el("i"));
  for (let i = 0; i < 5; i++) sparks.appendChild(fsStar("fs-spark s" + i));
  const figwrap = el("div", "fs-figwrap"), figBox = el("div", "fs-fig");
  figBox.appendChild(figArt(fig, "fs-fig-art"));
  figwrap.appendChild(figBox);
  stage.append(rays, shadow);
  if (steamer) {
    const back = el("i", "fs-backglow"), baseBox = el("div", "fs-box fs-base"), lidBox = el("div", "fs-box fs-lid");
    const closedBox = el("div", "fs-box fs-closed"), shake = el("div", "fs-shake"), light = el("i", "fs-light"), seam = el("i", "fs-seam");
    const steam = el("div", "fs-fx fs-steam"); // (the steam out of the open steamer goes behind the figurine)
    baseBox.append(uiImg(bb.base), light);
    lidBox.appendChild(uiImg(bb.lid));
    shake.append(uiImg(bb.closed), seam);
    closedBox.appendChild(shake);
    stage.append(back, baseBox, steam, figwrap, lidBox, closedBox);
    Object.assign(parts, { back, baseBox, lidBox, closedBox, shake, light, seam, steam });
  } else stage.appendChild(figwrap);
  const fx = el("div", "fs-fx");
  stage.append(sparks, fx);
  Object.assign(parts, { stage, rays, sparks, shadow, figwrap, figBox, fx });
  const name = el("p", "fs-name");
  name.appendChild(el("span", "fs-name-text", figName(fig)));
  if (special) name.appendChild(el("i", "fs-tag", t("figHiddenTag")));
  root.append(head, stage, name, el("p", "fs-quote", figQuote(fig)));
  if (isNew) {
    parts.prog = figProgress(o.before ?? figsOwned().length, o.after ?? figsOwned().length, figAll().length);
    root.appendChild(parts.prog.node);
    if (o.classDone) root.appendChild(el("p", "fs-note", t("figClassDone")));
  } else if (!state.over && counterCap() > 0 && figOwned(o.key)) root.appendChild(figCounterBox(o));
  const ok = el("button", "btn red fs-ok", isNew ? t(special ? "figShowLucky" : "figShowOk") : t("figClose"));
  ok.type = "button";
  root.appendChild(ok);
  if (o.warm) { // (figWarmUp: every part showing at once, still; no button, sound or timer)
    root.classList.add("anim", "go", "open", "rise", "landed");
    for (const k of o.warm) if (figBy(k) && k !== o.key) figBox.appendChild(figArt(figBy(k), "fs-fig-art"));
    const puff = el("i", "fs-puff warm-puff"), paper = el("i", "fs-paper warm-paper"), bit = fsStar("fs-bit warm-bit"), ring = el("i", "fs-ring warm-ring");
    parts.fx.append(puff, paper, bit, ring);
    if (parts.steam) parts.steam.appendChild(el("i", "fs-puff warm-puff"));
    f.appendChild(root);
    return f;
  }
  const run = { done: false, okAt: 0, timers: [], anims: [], parts };
  ok.onclick = () => {
    if (!run.done || performance.now() < run.okAt) return; // (never with the click that skipped the animation)
    figShowStop(run);
    if (isNew && o.photo) modalQueue.splice(1, 0, figAllOpts()); // (the whole set: the celebration comes next)
    close();
  };
  if (steamer) {
    root.appendChild(el("p", "fs-skip", t("figShowSkip")));
    root.classList.add("anim", "intro");
    root.addEventListener("pointerdown", () => { if (!run.done) figShowSkip(run); });
    setTimeout(() => figShowPlay(run, o, special), 0); // (once the card is laid out)
  } else if (isNew && fxOn() && !reducedMotion()) {
    root.classList.add("pop", "intro");
    setTimeout(() => { if (!run.done) figShowEnd(run, false); }, 40); // (laid out first, so the words fade in)
  } else figShowEnd(run, true);
  f.appendChild(root);
  return f;
}
// The figurine's card rehearsed once (12/18, the testers' report: the first card stalled 119-179 ms, the next ones 9-18 ms; it
// reproduces with software drawing, 1.2-1.7 s then 0.4 s: the first time the browser draws the card's effects (the rays, the
// masks, the blur at the seam, the steam, the card's shadow) it builds their GPU programs and decodes the pictures at their
// size). Once the fair has been in sight a moment (its own opening over), the card (a mystery box's steamer, open, the lid off,
// the figurine rising, the fair's figurines, a puff, confetti and the ring) is drawn once, still, at 1% opacity and out of
// the way of clicks, for a few frames, then removed. Once a page load; not while a figurine's card is up or without motion.
let figWarmDone = false;
function figWarmUp() {
  if (figWarmDone || !fxOn() || reducedMotion() || figCardUp() || !boxArt() || state.over) return;
  const m = $("modal"), today = fairToday();
  if (m.classList.contains("hidden") || !(modalQueue[0] && modalQueue[0].cardClass === "shrine-card" && shrineTab === "fair")) return;
  figWarmDone = true;
  const keys = today ? today.slots.map(s => s.key).filter(k => figBy(k)) : [];
  const key = keys.find(k => !figBy(k).hidden) || (figRegular()[0] || {}).key;
  if (!key) return;
  const box = el("div", "modal-card fig-card fig-warm");
  box.setAttribute("aria-hidden", "true");
  box.inert = true; // (nothing in it can be focused or clicked)
  box.appendChild(buildFigCard(() => {}, { key, mode: "new", steamer: true, warm: keys }));
  m.appendChild(box);
  const gone = () => box.remove();
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(gone, 250)));
  setTimeout(gone, 1500); // (and in any case: a page where frames don't come, a hidden tab)
}
// "已收藏 3/11" and a bar, from n to `after` when go() runs
function figProgress(n, after, total) {
  const node = el("div", "fs-progress"), words = el("span", "fs-count"), num = el("b", "fs-num", String(n)), bar = el("i", "fs-bar"), fill = el("i", "fs-fill");
  words.append(t("figShowCount") + " ", num, el("b", "fs-total", "/" + total));
  bar.appendChild(fill);
  node.append(words, bar);
  const pct = k => (total ? Math.min(100, k / total * 100) : 0) + "%";
  fill.style.width = pct(n);
  return { node, go(instant) {
    if (instant) { fill.style.transition = "none"; fill.style.width = pct(after); num.textContent = after; return; }
    fill.style.width = pct(after);
    if (after !== n) setTimeout(() => { if (!num.isConnected) return; num.textContent = after; num.classList.add("bump"); }, 600);
  } };
}
// the result: everything still to come shown (one after another, or at once when skipped or without motion)
function figShowEnd(run, instant) {
  const p = run.parts;
  run.done = true;
  p.root.classList.remove("anim");
  p.root.classList.add("done", "landed");
  if (instant) p.root.classList.add("skipped");
  if (p.prog) p.prog.go(instant);
  // (the button waits until it shows, and after a skip long enough that the skipping tap's click cannot close the card; a
  // figurine's page has nothing to skip)
  run.okAt = !p.prog ? 0 : performance.now() + (instant ? 350 : 420);
}
function figShowStop(run) {
  run.timers.forEach(clearTimeout);
  run.timers = [];
  run.anims.forEach(a => { try { a.cancel(); } catch (e) {} });
  run.anims = [];
  for (const layer of [run.parts.fx, run.parts.steam]) if (layer) layer.innerHTML = "";
}
function figShowSkip(run) {
  if (run.done) return;
  figShowStop(run);
  figShowEnd(run, true);
}
// The opening (the brief: about 2.4 s; Jay's longer): 1. the steamer drops in and bounces (0.4 s); 2. it shakes harder and
// faster on its foot, steam and a growing gold light at its seam (0.75 s; Jay one shake more and a 0.4 s pause); 3. the
// whole steamer becomes its base and lid (they match it), the lid flies off up and right, gold light from inside, steam,
// stars and confetti (Jay: more, and a gold ring); 4. the figurine rises out of it from 55% to 110% and lands at 100%
// (shown only above the steamer's front rim while inside), the base sinks and fades, rays and stars come; 5. the title,
// name, line, count and button, one after another.
function figShowPlay(run, o, special) {
  const p = run.parts, root = p.root;
  if (run.done || !root.isConnected) return;
  const bb = boxArt();
  preloadArt([bb.closed, bb.base, bb.lid, figBy(o.key).art]).then(() => {
    if (run.done || !root.isConnected) return;
    const u = parseFloat(getComputedStyle(root).getPropertyValue("--u")) || 1;
    const A = (node, kf, opt) => { if (!node || !node.animate) return null; const a = node.animate(kf, { fill: "both", ...opt }); run.anims.push(a); return a; };
    const at = (ms, fn) => run.timers.push(setTimeout(() => { if (!run.done && root.isConnected) fn(); }, ms));
    const T2 = special ? 960 : 760, HOLD = special ? 400 : 0, T4 = special ? 700 : 560;
    const t2 = 400, t3 = t2 + T2 + HOLD, t4 = t3 + 320, peak = t4 + Math.round(T4 * (special ? .5 : .56)), t5 = t4 + T4;
    const box = { x: p.closedBox.offsetLeft, y: p.closedBox.offsetTop, w: p.closedBox.offsetWidth };
    const bx = fx => box.x + box.w * fx, by = fy => box.y + box.w * fy; // a point of the steamer's frame, in the stage
    root.classList.add("go");
    // 1.
    A(p.closedBox, [{ transform: `translateY(${-50 * u}px)`, opacity: 0, easing: "cubic-bezier(.55,0,.85,.45)" },
      { transform: "translateY(0)", opacity: 1, offset: .62, easing: "cubic-bezier(.2,.7,.4,1)" },
      { transform: `translateY(${-7 * u}px)`, offset: .82, easing: "cubic-bezier(.55,0,.85,.45)" }, { transform: "translateY(0)", opacity: 1 }], { duration: 400 });
    A(p.shadow, [{ opacity: .1, transform: "scaleX(.5)" }, { opacity: 1, transform: "scaleX(1)", offset: .62 },
      { opacity: .85, transform: "scaleX(.9)", offset: .82 }, { opacity: 1, transform: "scaleX(1)" }], { duration: 400 });
    // 2.
    const swing = special ? [0, -3, 3, -4, 4, -5, 5, -5, 5, -5.5, 5, -3, 0] : [0, -3, 3, -4, 4, -5, 5, -4.5, 3, 0];
    const when = special ? [0, .12, .23, .33, .42, .51, .59, .67, .74, .81, .88, .94, 1] : [0, .16, .31, .44, .56, .66, .75, .84, .92, 1];
    at(t2, () => {
      A(p.shake, swing.map((d, i) => ({ transform: `rotate(${d}deg)`, offset: when[i] })), { duration: T2, easing: "ease-in-out", fill: "none" });
      A(p.seam, [{ opacity: 0 }, { opacity: special ? 1 : .85 }], { duration: T2 + HOLD, easing: "ease-in" });
      A(p.back, [{ opacity: 0, transform: "scale(.6)" }, { opacity: special ? 1 : .7, transform: "scale(1)" }], { duration: T2 + HOLD, easing: "ease-in" });
    });
    [.25, .5, .78].forEach(k => at(t2 + T2 * k, () => sfx.tick()));
    for (let k = 0; k < (special ? 10 : 7); k++) at(t2 + 140 + k * ((T2 + HOLD - 200) / (special ? 10 : 7)), () =>
      fsPuff(run, bx(.3 + Math.random() * .4), by(.6), 14 * u + Math.random() * 10 * u, 46 * u + Math.random() * 30 * u, 900, (Math.random() - .5) * 30 * u));
    if (special) at(t2 + T2, () => A(p.shake, [{ transform: "rotate(0)" }, { transform: "rotate(-1deg)" }, { transform: "rotate(1deg)" },
      { transform: "rotate(-1deg)" }, { transform: "rotate(0)" }], { duration: HOLD, fill: "none" }));
    // 3.
    at(t3, () => {
      root.classList.add("open");
      sfx.pop();
      A(p.lidBox, [{ transform: "none", opacity: 1 }, { transform: `translate(${26 * u}px, ${-118 * u}px) rotate(15deg)`, opacity: 1, offset: .55 },
        { transform: `translate(${64 * u}px, ${-152 * u}px) rotate(19deg)`, opacity: 0 }], { duration: 420, easing: "cubic-bezier(.2,.75,.35,1)" });
      A(p.light, [{ opacity: 0, transform: "scaleY(.3)" }, { opacity: 1, transform: "scaleY(1)", offset: .35 }, { opacity: .9, transform: "scaleY(1)" }], { duration: 420 });
      if (p.guess) A(p.guess, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 });
      for (let k = 0; k < (special ? 9 : 6); k++) fsPuff(run, bx(.32 + Math.random() * .36), by(.46), 20 * u + Math.random() * 14 * u, 80 * u + Math.random() * 50 * u, 750, (Math.random() - .5) * 70 * u, p.steam);
      fsBurst(run, bx(.5), by(.48), special ? 13 : 6, special ? 22 : 11, special, u);
      if (special) fsRing(run, bx(.5), by(.5), 70 * u);
    });
    // 4.
    at(t4, () => {
      root.classList.add("rise");
      const up = [{ transform: `translateY(${56 * u}px) scale(.55)`, easing: "cubic-bezier(.15,.75,.35,1)" },
        { transform: `translateY(${-84 * u}px) scale(1.1)`, offset: special ? .5 : .56, easing: "cubic-bezier(.55,0,.8,.4)" }];
      A(p.figBox, special ? [...up, { transform: "translateY(0) scale(.98)", offset: .78, easing: "cubic-bezier(.2,.7,.4,1)" },
        { transform: `translateY(${-12 * u}px) scale(1.01)`, offset: .89, easing: "cubic-bezier(.55,0,.8,.4)" }, { transform: "translateY(0) scale(1)" }]
        : [...up, { transform: "translateY(0) scale(1)" }], { duration: T4 });
    });
    at(peak, () => {
      root.classList.add("free"); // (out of the steamer: no more mask)
      A(p.baseBox, [{ transform: "none", opacity: 1 }, { transform: `translateY(${26 * u}px)`, opacity: 0 }], { duration: 260, easing: "ease-in" });
      A(p.back, [{ opacity: special ? 1 : .7 }, { opacity: 0 }], { duration: 300 });
      A(p.rays, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
      A(p.sparks, [{ opacity: 0 }, { opacity: 1 }], { duration: 420 });
      A(p.shadow, [{ transform: "scaleX(1)" }, { transform: "scaleX(.84)" }], { duration: 300 });
      if (special) sfx.jackpot(); else sfx.fanfare();
    });
    // 5.
    at(t5, () => {
      figShowEnd(run, false);
      run.timers.push(setTimeout(() => { if (root.isConnected) figShowStop(run); }, 1300));
    });
  });
}
// steam: a soft white puff rising from (x, y) and fading
function fsPuff(run, x, y, size, rise, dur, drift, layer = run.parts.fx) {
  const node = el("i", "fs-puff");
  Object.assign(node.style, { left: x - size / 2 + "px", top: y - size / 2 + "px", width: size + "px", height: size + "px" });
  layer.appendChild(node);
  const a = node.animate([{ opacity: 0, transform: "translate(0, 0) scale(.5)" },
    { opacity: .85, transform: `translate(${drift * .3}px, ${-rise * .3}px) scale(.9)`, offset: .25 },
    { opacity: 0, transform: `translate(${drift}px, ${-rise}px) scale(1.7)` }], { duration: dur, easing: "ease-out" });
  run.anims.push(a);
  a.onfinish = () => node.remove();
}
// gold stars and paper confetti flying out of the steamer (Jay's: more, and a few colours besides red and gold)
function fsBurst(run, x, y, stars, papers, special, u) {
  const colours = special ? ["#D31332", "#F2B33D", "#FFD866", "#4CB4E7", "#6CC24A", "#F28AB2"] : ["#D31332", "#F2B33D", "#FFD866", "#E8473B"];
  for (let i = 0; i < stars + papers; i++) {
    const star = i < stars, node = star ? fsStar("fs-bit") : el("i", "fs-paper");
    const size = star ? (11 + Math.random() * 11) * u : 0, ang = (-160 + Math.random() * 140) * Math.PI / 180;
    const dist = (80 + Math.random() * 90) * u, dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
    if (star) Object.assign(node.style, { width: size + "px", height: size + "px", left: x - size / 2 + "px", top: y - size / 2 + "px" });
    else Object.assign(node.style, { width: 6 * u + "px", height: 10 * u + "px", left: x - 3 * u + "px", top: y - 5 * u + "px", background: colours[i % colours.length] });
    run.parts.fx.appendChild(node);
    const spin = (Math.random() < .5 ? -1 : 1) * (180 + Math.random() * 360);
    const a = node.animate([{ opacity: 1, transform: "translate(0, 0) rotate(0deg) scale(.4)" },
      { opacity: 1, transform: `translate(${dx}px, ${dy}px) rotate(${spin * .7}deg) scale(1)`, offset: .6 },
      { opacity: 0, transform: `translate(${dx * 1.1}px, ${dy + (star ? 10 : 40) * u}px) rotate(${spin}deg) scale(${star ? .6 : 1})` }],
      { duration: 900 + Math.random() * 300, easing: "cubic-bezier(.15,.7,.4,1)", delay: Math.random() * 80 });
    run.anims.push(a);
    a.onfinish = () => node.remove();
  }
}
// Jay's soft gold ring spreading from the steamer
function fsRing(run, x, y, r) {
  const node = el("i", "fs-ring");
  Object.assign(node.style, { left: x - r + "px", top: y - r + "px", width: 2 * r + "px", height: 2 * r + "px" });
  run.parts.fx.appendChild(node);
  const a = node.animate([{ opacity: .95, transform: "scale(.25)" }, { opacity: 0, transform: "scale(2.3)" }], { duration: 750, easing: "cubic-bezier(.2,.7,.4,1)" });
  run.anims.push(a);
  a.onfinish = () => node.remove();
}
// a figurine's page (from the collection): 摆上柜台 / 从柜台拿下, or, with the counter full, which one it replaces
function figCounterBox(o) {
  const box = el("div", "fs-counter"), list = counterFigs(), on = list.includes(o.key), redo = () => openNextModal();
  if (o.swap && !on && list.length >= counterCap()) {
    box.appendChild(el("p", "fs-counter-ask", t("figCounterSwap")));
    const row = el("div", "fs-swap");
    for (const k of list) {
      const f = figBy(k), b = el("button", "fs-swap-btn");
      b.type = "button";
      b.append(figArt(f, "fs-swap-art"), el("span", "fs-swap-name", figName(f)));
      b.onclick = () => { putOnCounter(o.key, k); o.swap = false; redo(); };
      row.appendChild(b);
    }
    const no = el("button", "btn cream fs-counter-btn", t("cancel"));
    no.type = "button";
    no.onclick = () => { o.swap = false; redo(); };
    box.append(row, no);
  } else {
    const b = el("button", "btn " + (on ? "cream" : "gold") + " fs-counter-btn", t(on ? "figCounterTake" : "figCounterPut"));
    b.type = "button";
    b.onclick = () => { if (on) takeOffCounter(o.key); else if (!putOnCounter(o.key)) o.swap = true; redo(); };
    box.appendChild(b);
  }
  return box;
}
// The whole set (the brief: the first time only, after the last figurine's card): 全员到齐！, the class photo, stars and a
// little confetti, 查看纪念合照 (the photo large; the collection's 查看合照 opens that view again)
function figAllOpts(view = "all") {
  const run = { view };
  return { cardClass: "fig-card fig-all", custom: close => buildFigAll(close, run), fit: fitFigCard,
    onClick: () => { if (!state.over && !modalQueue.length) modalQueue.unshift(shrineOpts()); } };
}
function buildFigAll(close, run) {
  const f = document.createDocumentFragment(), root = el("div", "fs fs-all done landed skipped"), photo = run.view === "photo";
  $("modal-card").classList.toggle("fig-photo-view", photo);
  const title = el("h1", "fs-title");
  title.append(fsStar(), el("span", "", t(photo ? "figPhotoTitle" : "figAllTitle")), fsStar());
  if (photo) {
    const b = el("button", "btn red fs-ok", t("figClose"));
    b.type = "button";
    b.onclick = close;
    root.append(title, classPhoto(), b);
  } else {
    const sparks = el("div", "fs-sparks fs-all-sparks"), confetti = el("div", "fs-confetti");
    for (let i = 0; i < 6; i++) sparks.appendChild(fsStar("fs-spark s" + i));
    if (fxOn() && !reducedMotion()) {
      const colours = ["#D31332", "#F2B33D", "#FFD866", "#E8473B"];
      for (let i = 0; i < 16; i++) {
        const c = el("i");
        c.style.cssText = `--x:${4 + Math.random() * 92}%;--c:${colours[i % 4]};--d:${1.6 + Math.random() * 1.2}s;--w:${Math.random() * .6}s;`
          + `--dx:${(Math.random() - .5) * 60}px;--r:${(Math.random() < .5 ? -1 : 1) * (240 + Math.random() * 300)}deg`;
        confetti.appendChild(c);
      }
    }
    const b = el("button", "btn red fs-ok", t("figAllPhoto"));
    b.type = "button";
    b.onclick = () => { run.view = "photo"; openNextModal(); };
    const pic = el("div", "fs-all-photo");
    pic.appendChild(classPhoto(false));
    root.append(confetti, sparks, title, el("p", "fs-all-sub", t("figAllSub")), pic, b);
  }
  f.appendChild(root);
  return f;
}
// 庙会 (12/16, the user's brief "重新设计食神神龛中的「庙会」页面": one temple fair stall instead of three cards). A wooden
// stall under a red and yellow awning, a red lantern at each side, a warm spotlight on each place of one shared shelf. A
// place: the figurine (a steamer for a mystery box or Jay's: what is inside never shows), its name, and one red button with
// the coin, the price and 买下 (disabled, with 还差 N 金币, when coins are short; the figurine keeps its colours). Bought:
// after its card, back on the fair, the place is empty, a red 已售 board drops in on its strings and swings still, its
// light dims; a box's figurine never comes back to the shelf. All sold: the lights dim, the lanterns sway, 今日售罄！ drops
// in the middle (once a batch). The first look at a fair: the awning unrolls, the lanterns light one after the other, the
// figurines pop up 0.12 s apart (once a fair). 换一批 (a summon ticket): the awning's cloth comes down over the shelf, the
// new batch is stocked behind it and saved, the cloth rolls up and the new figurines pop up. States: no fair yet (the
// state line, the stall shut), open, partly sold, sold out, every figurine collected. The odds, the guarantee, the hours
// and the collection's rules: the "?" by the coins. Nothing here changes a rule: only how it looks.
// ----- the Temple Fair's stall (the team's brief and six pictures, 12/16 evening) -----
// Laid out in the stall picture's own pixels (ui_fair_stall.png, 1536 x 1024: its drawing fills x 94-1440, y 63-961) and
// drawn in cqw of the stall's box (a CSS container), so every piece keeps its place and scales with the stall; words keep
// their own sizes. Back to front (the brief): the stall, the spotlights, the stands on the counter's top, the figurines and
// the steamer, the 已售 boards, the names (on the counter's front edge) and the buttons (on its front panel), the lanterns
// (in front of the posts), the awning (its rod over the posts' tops), the sold-out board. The places stand at 1/6, 1/2 and
// 5/6 of the cloth behind them (fewer places: evenly spread).
const STALL = { x: 94, y: 40, w: 1346, h: 921, cloth: [205, 1325], awning: [67, 40, 1400], lanterns: [150, 1384], lanternY: 262,
  lanternW: 128, standTop: 652, standW: 270, fig: 350, steamer: 264, soldW: 240, soldBottom: 612, cordTop: 215, soldoutY: 300, soldoutW: 760,
  nameY: 738, btnY: 846, curtain: [178, 250, 1178, 418], stripe: 189.2, stripeAt: 97.6 };
let stallSold = null;   // { stamp, slot }: the place whose figurine leaves and whose 已售 board drops when the fair shows again
let stallReveal = null; // { stamp, changed }: after 换一批 the cloth rolls up and only the changed places' figurines pop up
let stallBusy = false;  // 换一批 under way, or a figurine's hop before its card: no second ticket, nothing else bought
const sq = v => (v * 100 / STALL.w).toFixed(3) + "cqw"; // the stall's pixels -> cqw of its box
function stallBox(cls, x, y, w, h) {
  const d = el("div", "stall-box " + cls);
  Object.assign(d.style, { left: sq(x - STALL.x), top: sq(y - STALL.y), width: sq(w) });
  if (h !== undefined) d.style.height = sq(h);
  return d;
}
// one of the fair's pictures (D.ui.fair[key]) in a box that is its drawing: the drawing's left edge at x, its top at y, w wide
// (the stall's pixels); the picture inside runs over into its transparent margins
function stallPic(key, x, y, w, cls = "") {
  const a = D.ui.fair[key], [x0, y0, x1, y1] = a.box, bw = x1 - x0, bh = y1 - y0;
  const box = stallBox("stall-pic" + (cls ? " " + cls : ""), x, y, w, w * bh / bw), img = uiImg(a.file);
  img.alt = "";
  img.draggable = false;
  Object.assign(img.style, { left: (-x0 / bw * 100).toFixed(3) + "%", top: (-y0 / bh * 100).toFixed(3) + "%",
    width: (a.size[0] / bw * 100).toFixed(3) + "%", height: (a.size[1] / bh * 100).toFixed(3) + "%" });
  box.appendChild(img);
  return box;
}
function stallPicH(key, w) { const b = D.ui.fair[key].box; return w * (b[3] - b[1]) / (b[2] - b[0]); }
// words on a picture (its `text` box: the 已售 board's red middle, the sold-out board's cream one), added by the game in the
// game's language (the boards carry no words)
function stallPicText(box, key, cls, text) {
  const a = D.ui.fair[key], [x0, y0, x1, y1] = a.box, [tx0, ty0, tx1, ty1] = a.text, bw = x1 - x0, bh = y1 - y0;
  const words = el("span", cls, text);
  Object.assign(words.style, { left: ((tx0 - x0) / bw * 100).toFixed(3) + "%", top: ((ty0 - y0) / bh * 100).toFixed(3) + "%",
    width: ((tx1 - tx0) / bw * 100).toFixed(3) + "%", height: ((ty1 - ty0) / bh * 100).toFixed(3) + "%" });
  box.appendChild(words);
  return box;
}
function fairArtFiles() { return D.ui.fair ? Object.values(D.ui.fair).map(a => a.file) : []; }
// the stall's pictures and today's figurines loaded early (the brief: nothing blinks in while it animates)
function preloadFair() {
  const td = fairToday();
  preloadArt([...fairArtFiles(), ...(td ? td.slots.map(s => figBy(s.key) && figBy(s.key).art) : [])], 4000);
}
// 换一批's cloth: red and yellow stripes in line with the awning's, each with a round foot (drawn by the game: the brief asks
// not to stretch the awning's picture)
function curtainSvg() {
  const [cx, , w, h] = STALL.curtain, sw = STALL.stripe, ry = 34, line = "#3A0C02";
  let x = ((STALL.stripeAt - cx) % sw + sw) % sw - sw, k = Math.round((x + cx - STALL.stripeAt) / sw), body = "";
  for (; x < w; x += sw, k++) {
    const c = k % 2 ? "#FBC512" : "#EE2024", d = k % 2 ? "#E9A60C" : "#C8141B";
    body += `<path d="M${x.toFixed(1)} -4H${(x + sw).toFixed(1)}V${h - ry - 6}A${sw / 2} ${ry} 0 0 1 ${x.toFixed(1)} ${h - ry - 6}Z" fill="${c}" stroke="${line}" stroke-width="6"/>`
      + `<path d="M${(x + 8).toFixed(1)} ${h - ry - 40}H${(x + sw - 8).toFixed(1)}V${h - ry - 12}A${sw / 2 - 8} ${ry - 8} 0 0 1 ${(x + 8).toFixed(1)} ${h - ry - 12}Z" fill="${d}" opacity=".55"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
}
const CAL_SVG = n => `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="7" width="32" height="29" rx="5" fill="#FFF8EC" stroke="#6E421D" stroke-width="2.5"/>`
  + `<path d="M4 15h32V12a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5z" fill="#E0443A" stroke="#6E421D" stroke-width="2.5"/>`
  + `<path d="M13 4v7M27 4v7" stroke="#6E421D" stroke-width="3" stroke-linecap="round"/>`
  + `<text x="20" y="32" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="16" fill="#4A2A12">${n}</text></svg>`;
const LANTERN_SVG = '<svg viewBox="0 0 60 104" aria-hidden="true"><path d="M30 0v12" stroke="#6E421D" stroke-width="2.5"/>'
  + '<rect x="18" y="11" width="24" height="9" rx="3" fill="#E2A63A" stroke="#6E421D" stroke-width="2"/>'
  + '<ellipse cx="30" cy="48" rx="27" ry="30" fill="#D6332B" stroke="#7A1610" stroke-width="2.5"/>'
  + '<path d="M30 18c-10 8-10 52 0 60M30 18c10 8 10 52 0 60M16 24c-6 12-6 36 0 48M44 24c6 12 6 36 0 48" fill="none" stroke="#9E1F1A" stroke-width="2"/>'
  + '<ellipse cx="22" cy="36" rx="5" ry="9" fill="#FF8A6E" opacity=".55"/>'
  + '<rect x="18" y="76" width="24" height="9" rx="3" fill="#E2A63A" stroke="#6E421D" stroke-width="2"/>'
  + '<path d="M26 85h8l2 16h-12z" fill="#F2C14E" stroke="#B8801C" stroke-width="1.5"/></svg>';
// the line over a stall with no fair (the brief's words, 12/16 evening): before the first day, a normal day without one,
// the day before the guarantee
function fairStateText() {
  const first = econ("FAIR_FIRST_DAY", 5), g = econ("FAIR_GUARANTEE_DAY", econ("FAIR_MISS_LIMIT", 3) + 1);
  if (state.day < first) return t("fairStateEarly", { n: first });
  return state.fair.misses >= g - 1 ? t("fairStateSure") : t("fairStateNone"); // (the morning after g - 1 misses in a row is sure)
}
// the page's five states (the brief): no fair yet (the stall shut: the awning rolled up, the lanterns out, the steamer and the
// collection so far), open, partly sold, sold out, every figurine collected
function drawFairPage(page) {
  const today = fairToday(), done = figsComplete(), stamp = today ? fairStamp(today) : "", motion = fxOn() && !reducedMotion();
  if (today && !done && !figWarmDone) setTimeout(figWarmUp, 1400); // (the figurine's card rehearsed, once its opening is over)
  const open = !!today && !done, soldOut = open && today.slots.length > 0 && today.slots.every(s => s.sold);
  // (the line over the stall: 明早收摊 while a fair is open, the user's picture and the brief; none once every figurine is
  // collected: the stall says it)
  if (!done) page.appendChild(el("p", "fair-state" + (today ? " open" : ""), today ? t("fairCloseTomorrow") : fairStateText()));
  const stall = el("div", "stall " + (done ? "lit done" : open ? "lit" + (soldOut ? " soldout" : "") : "shut"));
  stall.appendChild(stallPic("stall", 94, 63, STALL.w, "stall-body"));
  const drop = open && stallSold && stallSold.stamp === stamp ? stallSold.slot : -1;
  if (open) stallSold = null;
  const fresh = open && stallReveal && stallReveal.stamp === stamp && motion ? stallReveal.changed : null;
  stallReveal = null;
  const showOut = soldOut && !today.soldOutShown && motion; // (the sold-out show: once a batch)
  if (soldOut && !today.soldOutShown) { today.soldOutShown = true; saveGame(); }
  if (open) {
    const n = today.slots.length, [c0, c1] = STALL.cloth, st = D.ui.fair.stand;
    const surf = STALL.standTop + (st.face - st.box[1]) * STALL.standW / (st.box[2] - st.box[0]); // (the stands' top faces)
    today.slots.forEach((s, i) => {
      // (Jay stands on the shelf face up, his own picture, 44 coins: the user, 12/17 "Jay手办一直没显示出来"; until then in a gold
      // steamer, hidden until opened, the team's 12/16 brief)
      const cx = c0 + (c1 - c0) * (2 * i + 1) / (2 * n), fig = figBy(s.key), hid = s.kind === "box";
      const leaving = i === drop && s.sold && motion, k = fresh ? fresh.indexOf(i) : -1;
      // (its kind as "k-…": a bare "jay" class took the delivery scooter's .jay rule, which moved Jay's place out of sight below
      // the stall: why his figurine never showed, the user 12/17)
      const place = el("div", "stall-place k-" + s.kind + (s.sold ? " sold" : "") + (leaving ? " drop" : "") + (k >= 0 ? " fresh" : ""));
      place.dataset.i = i;
      place.style.setProperty("--i", i);
      if (k >= 0) place.style.setProperty("--k", k);
      place.append(stallBox("stall-spot", cx - 200, 284, 400, surf + 12 - 284), stallPic("stand", cx - STALL.standW / 2, STALL.standTop, STALL.standW, "stall-stand"));
      if (!s.sold || leaving) {
        // the figurine on its own wooden base on the stand (its base's foot at 99% of its picture), or the steamer
        place.appendChild(stallBox("stall-shadow", cx - (hid ? 118 : 100), surf - 15, hid ? 236 : 200, 36));
        let item;
        if (hid) {
          item = stallPic("steamer", cx - STALL.steamer / 2, surf + 8 - stallPicH("steamer", STALL.steamer), STALL.steamer, "stall-item steamer");
          for (let t2 = 0; t2 < 4; t2++) item.appendChild(fsStar("stall-twinkle t" + t2));
        } else {
          item = stallBox("stall-item", cx - STALL.fig / 2, surf + 14 - .99 * STALL.fig, STALL.fig, STALL.fig);
          item.appendChild(figArt(fig));
          if (s.kind === "jay") { item.appendChild(el("b", "stall-hidden-tag", t("figHiddenTag"))); for (let t2 = 0; t2 < 4; t2++) item.appendChild(fsStar("stall-twinkle t" + t2)); }
        }
        place.appendChild(item);
      }
      if (s.sold && !(soldOut && !showOut)) {
        // the 已售 board hangs just over the empty stand, on a cord from under the awning (the user, 12/16 night: "已售牌子不要放在
        // 顶上"); it drops and swings from the cord's top, inside a box that hides what is above it (behind the awning)
        const bw = STALL.soldW, bh = stallPicH("sold", bw), top = STALL.soldBottom - bh, pad = 70;
        const wrap = stallBox("stall-board-wrap", cx - bw / 2 - pad, STALL.cordTop, bw + 2 * pad, STALL.soldBottom + 24 - STALL.cordTop);
        const swing = el("div", "stall-board"), cord = el("i", "stall-board-cord"), pic = stallPic("sold", 0, 0, bw);
        cord.style.height = sq(top - STALL.cordTop + 14); // (into the board's knot)
        Object.assign(pic.style, { left: sq(pad), top: sq(top - STALL.cordTop) });
        swing.append(cord, stallPicText(pic, "sold", "stall-board-text", t("fairSold")));
        wrap.appendChild(swing);
        place.appendChild(wrap);
      }
      // (the shelf names the figurines it shows: the user, 12/16 "庙会货架上可以显示名字"; a steamer's stays hidden until it
      // opens, Jay's too; a sold place keeps its name, until the fair is sold out)
      if (!(soldOut && !showOut)) {
        const name = stallBox("stall-name", cx - 180, STALL.nameY, 360);
        name.textContent = hid ? t("fairBoxName") : figName(fig);
        if (hid) name.title = t("fairBoxSub");
        place.appendChild(name);
      }
      if (!s.sold) {
        const price = figPrice(s), short = Math.max(0, price - state.coins), act = stallBox("stall-act", cx - 185, STALL.btnY, 370);
        const b = el("button", "btn red stall-buy" + (short ? " short" : ""));
        b.type = "button";
        if (short) b.textContent = t("fairNeed", { n: short }); // (not enough coins: 还差 X 金币 on a greyed button, the figurine in colour)
        else b.append(uiImg(D.ui.coin, "stall-coin"), el("b", "stall-price", price), el("span", "stall-buy-word", t("fairBuy")));
        b.disabled = state.over || stallBusy; // (还差 X 金币 stays clickable: a try starts the figurines' noCoins line, 12/17)
        if (short) b.setAttribute("aria-disabled", "true");
        b.onclick = () => { if (short) bumpEl(b); buyFig(i); };
        act.appendChild(b);
        place.appendChild(act);
      }
      stall.appendChild(place);
    });
    if (soldOut) {
      const w = STALL.soldoutW, h = stallPicH("soldout", w), x = STALL.x + STALL.w / 2 - w / 2;
      stall.appendChild(stallPicText(stallPic("soldout", x, STALL.soldoutY, w, "stall-soldout"), "soldout", "stall-soldout-text", t("fairSoldOutTitle")));
      const line = stallBox("stall-soldout-line", STALL.x, STALL.soldoutY + h + 16, STALL.w);
      line.appendChild(el("span", "", t("fairSoldOutLine")));
      stall.appendChild(line);
      if (showOut) stall.classList.add("soldout-go", ...(drop >= 0 ? ["late"] : []));
    }
    const curtain = stallBox("stall-curtain-wrap", ...STALL.curtain), cloth = el("div", "stall-curtain");
    cloth.innerHTML = curtainSvg();
    curtain.appendChild(cloth);
    stall.appendChild(curtain);
    if (fresh) stall.classList.add("reveal");
  } else if (done) {
    // every figurine collected (the brief's fifth state): 全员到齐！ under the lit stall, no more summons
    const box = stallBox("stall-done", STALL.cloth[0], 330, STALL.cloth[1] - STALL.cloth[0]);
    box.append(el("b", "stall-done-title", t("fairDoneTitle")), el("span", "stall-done-line", t("fairDoneLine", { n: figAll().length })));
    for (let t2 = 0; t2 < 5; t2++) box.appendChild(fsStar("stall-twinkle d" + t2));
    stall.appendChild(box);
  } else {
    const bb = boxArt();
    if (bb) stall.appendChild(stallPic("steamer", STALL.x + STALL.w / 2 - 125, 596 - stallPicH("steamer", 250), 250, "stall-shut-pic"));
    const pr = stallBox("stall-progress", STALL.x, STALL.btnY, STALL.w);
    pr.appendChild(figProgress(figsOwned().length, figsOwned().length, figAll().length).node);
    stall.appendChild(pr);
  }
  // the lanterns in front of the posts, lit with a warm glow while the stall is open; the awning (rolled up when shut)
  STALL.lanterns.forEach((cx, k) => {
    const side = k ? "r" : "l";
    if (open || done) stall.appendChild(stallBox("stall-glow " + side, cx - 130, 235, 260, 260));
    stall.appendChild(stallPic("lantern", cx - STALL.lanternW / 2, STALL.lanternY, STALL.lanternW, "stall-lantern " + side));
  });
  stall.appendChild(stallPic("awning", STALL.awning[0], STALL.awning[1], STALL.awning[2], "stall-awning"));
  page.appendChild(stall);
  // the opening, once a fair (natural or summoned): after its pictures are decoded (nothing blinks in), the stall rises, the
  // awning unrolls, the lanterns light, the stands, figurines and spotlights come one after another; the buttons wait for it
  if (open && !today.introShown) {
    today.introShown = true;
    saveGame();
    if (motion && !fresh) {
      stall.classList.add("intro-wait");
      const imgs = [...stall.querySelectorAll("img")];
      Promise.race([Promise.all(imgs.map(img => img.decode ? img.decode().catch(() => {}) : 0)), new Promise(r => setTimeout(r, 900))]).then(() => {
        if (!stall.isConnected) return;
        stall.classList.remove("intro-wait");
        stall.classList.add("intro", "wait");
        setTimeout(() => stall.classList.remove("wait"), 950);
      });
    }
  }
  if (!open) preloadFair(); // (ready for the fair to come)
}
// the fair's foot (the brief's table, 12/16 evening): 关闭, and on its right 召唤庙会 / 换一批 ×N with the summon ticket's
// picture while a ticket would do something, or 查看收藏 once every figurine is collected; sold out: only 下次再逛, whatever
// tickets there are (a ticket never restocks); one button alone stands in the middle
function fairFoot(done) {
  const foot = el("div", "shrine-foot fair-foot"), today = fairToday(), all = figsComplete();
  const btn = (label, cls, fn) => { const b = el("button", "btn " + cls, label); b.type = "button"; b.onclick = fn; return b; };
  if (!all && today && today.slots.length && today.slots.every(s => s.sold)) {
    foot.appendChild(btn(t("fairNextTime"), "red shrine-close2", done));
    return foot;
  }
  const close = btn(t("shrineClose"), "cream shrine-close2", done);
  foot.appendChild(close);
  const plan = fairSummonPlan(), tickets = itemCount("summon");
  let right = null;
  if (all) right = btn(t("fairSeeFigs"), "gold shrine-foot-btn", () => { shrineTab = "figs"; redrawShrine(); });
  else if (tickets && plan) {
    right = el("button", "btn gold shrine-foot-btn fair-summon");
    right.type = "button";
    right.append(gameIcon("summon", "fair-summon-icon"), el("span", "", t("fairSummon_" + plan, { n: tickets })));
    right.onclick = stallRefresh;
    right.disabled = stallBusy || state.over;
  }
  if (right) foot.appendChild(right); else close.className = "btn red shrine-close2";
  return foot;
}
// the "?" by the coins on the fair's page: when a fair comes (from the game's settings), what figurines are for, what a
// summon ticket can do (the brief's rules bubble)
function fairHelp() {
  const wrap = el("span", "fair-help-wrap"), help = el("button", "fair-help", "?"), rules = el("div", "fair-rules");
  help.type = "button";
  help.title = t("fairRulesBtn");
  help.setAttribute("aria-label", t("fairRulesBtn"));
  help.setAttribute("aria-expanded", "false");
  rules.hidden = true;
  // (the user's picture of 12/16: a bubble from the "?", 庙会什么时候开？, a calendar, a basket of food and a lantern before
  // each case, its chance in red, then what the figurines are for and, the brief of 12/16 evening, what a ticket can do)
  const v = { n: econ("FAIR_FIRST_DAY", 5), a: Math.round(econ("FAIR_CHANCE", 0.2) * 100), b: Math.round(econ("FAIR_CHANCE_ALL_UNLOCKED", 0.5) * 100),
    m: econ("FAIR_MISS_LIMIT", 3), g: econ("FAIR_GUARANTEE_DAY", 4) };
  rules.appendChild(el("h3", "fair-rules-title", t("fairHelpTitle")));
  const icon = kind => {
    const box = el("span", "fair-rules-icon");
    if (kind === "cal") box.innerHTML = CAL_SVG(v.n);
    else if (kind === "lantern") box.innerHTML = LANTERN_SVG;
    else { const img = uiImg((D.ui.sumIcons || {}).restock || ""); img.alt = ""; box.appendChild(img); }
    return box;
  };
  for (const [kind, k] of [["cal", 1], ["basket", 2], ["lantern", 3]]) {
    const row = el("div", "fair-rules-row");
    row.append(icon(kind), el("span", "fair-rules-when", t("fairHelpWhen" + k, v)), el("i", "fair-rules-sep"), el("b", "fair-rules-chance", t("fairHelpChance" + k, v)));
    rules.appendChild(row);
  }
  const note = el("p", "fair-rules-note");
  t("fairHelpNote").split("\n").forEach((line, i) => { if (i) note.appendChild(el("br")); note.append(line); });
  rules.appendChild(note);
  const ticket = el("p", "fair-rules-ticket");
  ticket.append(gameIcon("summon", "fair-rules-ticket-pic"), el("span", "", t("fairHelpTicket")));
  rules.appendChild(ticket);
  const shut = () => { rules.hidden = true; help.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", away, true); };
  const away = e => { if (!wrap.isConnected) return document.removeEventListener("pointerdown", away, true); if (!wrap.contains(e.target)) shut(); };
  help.onclick = e => {
    e.stopPropagation();
    if (!rules.hidden) return shut();
    rules.hidden = false;
    help.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", away, true); // (a tap anywhere else closes it)
  };
  wrap.append(help, rules);
  return wrap;
}
// 换一批 (a summon ticket while a fair is open: only its unsold face-up figurines change): the cloth comes down from under the
// awning, the ticket is used and the new figurines saved (and loaded) behind it, then it rolls up and only the changed places'
// figurines pop up, the sold boards and the steamer as they were. A summon with no fair opens one (its opening plays).
function stallRefresh() {
  const plan = fairSummonPlan();
  if (stallBusy || state.over || !itemCount("summon") || !plan) return;
  stallBusy = true;
  const stall = document.querySelector("#modal-card .stall");
  const cloth = plan === "rotate" && !!stall && fxOn() && !reducedMotion();
  document.querySelectorAll("#modal-card .fair-summon, #modal-card .stall-buy").forEach(b => { b.disabled = true; });
  const go = () => {
    const before = fairToday() ? fairToday().slots.map(s => s.key) : [];
    summonFair(plan); // (saves)
    const now = fairToday(), changed = plan === "rotate" && now ? now.slots.map((s, i) => (s.key !== before[i] ? i : -1)).filter(i => i >= 0) : [];
    const show = () => {
      if (cloth && now) stallReveal = { stamp: fairStamp(now), changed };
      redrawShrine();
      setTimeout(() => { stallBusy = false; const b = document.querySelector("#modal-card .fair-summon"); if (b) b.disabled = state.over; },
        cloth ? 700 + Math.max(0, changed.length - 1) * 120 : 0);
    };
    if (cloth && changed.length) preloadArt(changed.map(i => (figBy(now.slots[i].key) || {}).art), 350).then(show);
    else show();
  };
  if (cloth) { stall.classList.add("curtain"); setTimeout(go, 300); } else go();
}
let shrineScrollKeep = null; // { tab, top }: where the shrine's page was scrolled, kept while a card opened from it is up
function keepShrineScroll() {
  const pageEl = document.querySelector("#modal-card .shrine-page");
  shrineScrollKeep = pageEl ? { tab: shrineTab, top: pageEl.scrollTop } : null;
}
// 手办收藏 (the user's reference picture, 12/16): the counter's shelf (柜台展示 n/3, 点手办，摆上柜台; three wooden stands, a
// gold + on an empty one), 已收藏 n/11 with a bar and its percent, the cards (6 + 5; one not owned is a soft silhouette with
// no name, the hidden one "?"), 集齐 11 款，解锁全员合照, the class photo's button once it is unlocked
function drawFigsPage(page) {
  if (counterCap() > 0) page.appendChild(counterRow());
  page.appendChild(figGrid(figsOwned(), { open: true }));
  const foot = el("div", "figs-foot-row");
  if (state.fair.photo) {
    const b = el("button", "btn gold figs-photo", t("figsPhoto"));
    b.type = "button";
    b.onclick = () => { keepShrineScroll(); fromShrine(figAllOpts("photo")); };
    foot.appendChild(b);
  } else foot.appendChild(el("p", "figs-foot", t("figsFoot", { n: figAll().length })));
  // 柜台趣事 (the table V1.1): the talks of two or three heard so far, to play again. Always there (12/17, the user could not
  // find it: it used to wait for the first talk heard); none heard yet, its card says how to hear one (figTalkNone).
  const b = el("button", "btn cream figs-talks", t("figTalkBtn"));
  b.type = "button";
  b.onclick = () => { keepShrineScroll(); fromShrine(figTalksOpts()); };
  foot.appendChild(b);
  page.appendChild(foot);
}
// 柜台趣事: every talk of two or three figurines heard (on a click or an event), the trios and event trios by their names, a
// pair by its two names; a row opened plays its lines again, one after the other. Nothing hidden is listed, no count shown.
function figTalksOpts() { return { cardClass: "tool-card figtalk-card", custom: done => buildFigTalks(done) }; }
function buildFigTalks(done) {
  const f = document.createDocumentFragment(), seen = talksSeen().filter(id => talkRaw(id).length).sort();
  f.appendChild(el("h1", "tc-title", t("figTalkTitle")));
  const list = el("div", "figtalk-list");
  if (!seen.length) list.appendChild(el("p", "figtalk-none", t("figTalkNone")));
  for (const id of seen) {
    const who = talkWho(id), row = el("div", "figtalk-row"), head = el("button", "figtalk-head"), faces = el("span", "figtalk-faces"), body = el("div", "figtalk-lines");
    head.type = "button";
    for (const k of who) faces.appendChild(figArt(figBy(k), "figtalk-face"));
    head.append(faces, el("b", "figtalk-name", talkName(id) || who.map(k => figName(figBy(k))).join(" × ")), el("span", "figtalk-play", "▶ " + t("figTalkPlay")));
    head.onclick = () => {
      body.innerHTML = "";
      talkLines(id).forEach((line, i) => {
        const r = el("div", "figtalk-line");
        r.style.animationDelay = (i * 1.1).toFixed(1) + "s";
        r.append(figArt(figBy(who[i]), "figtalk-ava"), el("span", "figtalk-say", line));
        body.appendChild(r);
      });
    };
    row.append(head, body);
    list.appendChild(row);
  }
  f.append(list, cardButtons([[t("shrineClose"), "red", done]]));
  return f;
}
// the counter's shelf on the collection page: its stands in order, each figurine with ‹ (left), × (off) and › (right)
function counterRow() {
  const list = counterFigs(), cap = counterCap(), box = el("div", "counter-row2"), head = el("div", "counter-row2-head");
  const title = el("b", "counter-row2-title", t("figCounterTitle") + " ");
  title.appendChild(el("span", "counter-row2-n", `${list.length}/${cap}`));
  head.append(title, el("span", "counter-row2-sub", t("figCounterSub")));
  const shelf = el("div", "counter-shelf");
  for (let i = 0; i < cap; i++) {
    const k = list[i], spot = el("div", "counter-spot" + (k ? " full" : ""));
    spot.appendChild(el("i", "counter-disc"));
    if (!k) { spot.appendChild(el("i", "counter-plus", "+")); shelf.appendChild(spot); continue; }
    const f = figBy(k), btns = el("div", "counter-spot-btns");
    const mk = (label, title, act, off) => {
      const b = el("button", "counter-slot-btn", label);
      b.type = "button";
      b.title = title;
      b.setAttribute("aria-label", `${title}: ${figName(f)}`);
      b.disabled = off || state.over;
      b.onclick = () => { if (act()) { keepShrineScroll(); redrawShrine(); } };
      return b;
    };
    btns.append(mk("‹", t("figCounterLeft"), () => moveOnCounter(k, -1), i === 0), mk("×", t("figCounterOff"), () => takeOffCounter(k), false),
      mk("›", t("figCounterRight"), () => moveOnCounter(k, 1), i === list.length - 1));
    spot.append(figArt(f, "counter-spot-art"), btns);
    spot.title = figName(f);
    shelf.appendChild(spot);
  }
  box.append(head, el("i", "counter-row2-sep"), shelf);
  return box;
}
// opts.open: a click on an owned figurine opens its page. The cards are one size, six in the first row and five in the
// second, so every base and name lines up (the brief of 12/16).
function figGrid(owned, opts = {}) {
  const box = el("div", "figs-wrap"), all = figAll(), n = owned.filter(k => figBy(k)).length, pct = all.length ? Math.round(n / all.length * 100) : 0;
  const count = el("div", "figs-count2"), bar = el("i", "figs-bar"), fill = el("i", "figs-fill");
  fill.style.width = pct + "%";
  bar.append(fill, el("span", "figs-pct", pct + "%"));
  count.append(el("b", "figs-count-words", t("figsCount", { n, total: all.length })), bar);
  box.appendChild(count);
  const grid = el("div", "figs-grid");
  for (const f of all) {
    const have = owned.includes(f.key), anon = f.hidden && !have, open = !!opts.open && have;
    const cell = el(open ? "button" : "div", "fig-cell" + (have ? " have" : "") + (f.hidden ? " hidden-design" : ""));
    if (anon) { const q = el("div", "fig-art anon"); q.appendChild(el("b", "fig-q", "?")); cell.appendChild(q); }
    else cell.appendChild(figArt(f, "", !have));
    // (a name only once owned; the user's picture of 12/16 shows none on the others, the soft silhouette alone)
    // (one not owned keeps an empty name line, so every card is one size)
    cell.appendChild(el("span", "fig-name" + (have ? "" : " blank"), have ? figName(f) : "\u00a0"));
    if (!have) cell.setAttribute("aria-label", t("figHiddenName"));
    if (f.hidden) cell.appendChild(el("i", "fig-tag", t("figHiddenTag")));
    if (open) {
      cell.type = "button";
      cell.title = figName(f);
      cell.onclick = () => { keepShrineScroll(); fromShrine(figCardOpts({ key: f.key, mode: "view" })); };
    }
    grid.appendChild(cell);
  }
  box.appendChild(grid);
  return box;
}
// The class photo (12/17, the team's two pictures, D.ui.classPhotos): 手办合照 (the figurines on their stands) first, 角色合照
// (the classmates) behind a switch under it; the celebration card shows the first alone (canSwitch false).
function classPhoto(canSwitch = true) {
  const gallery = el("div", "class-photo-gallery");
  const box = el("div", "class-photo");
  const pictures = D.ui.classPhotos;
  const image = uiImg(pictures[0][0], "class-photo-bg");
  image.setAttribute("aria-label", t(pictures[0][1])); // (alt stays "": see artEl)
  box.appendChild(image);
  gallery.appendChild(box);
  if (canSwitch) {
    const controls = el("div", "class-photo-controls");
    const buttons = pictures.map(([file, key], index) => {
      const button = el("button", "class-photo-choice", t(key));
      button.type = "button";
      button.setAttribute("aria-pressed", String(index === 0));
      button.onclick = () => {
        setArt(image, file);
        image.setAttribute("aria-label", t(key));
        for (const choice of buttons) {
          choice.setAttribute("aria-pressed", String(choice === button));
        }
      };
      controls.appendChild(button);
      return button;
    });
    gallery.appendChild(controls);
  }
  return gallery;
}
// The restaurant counter (the user, 12/16): up to COUNTER_FIGURINES figurines the player chose, in their order; one bought
// goes up by itself while there is room, and the collection page swaps and orders them. A tap makes one hop and say its line
// in a bubble for 2.5 s (the brief of 12/16): one bubble at a time, a tap while it hops changes nothing, the bubble never
// takes a click.
function counterCap() { return Math.max(0, econ("COUNTER_FIGURINES", 3)); }
function counterFigs(fr = state && state.fair) {
  const own = figsOwned(fr);
  return [...new Set(((fr && fr.display) || []).filter(k => own.includes(k)))].slice(0, counterCap());
}
function setCounter(list, what) {
  state.fair.display = list;
  logAction("counter_figs", { ...what, now: list.join("|") });
  figEvent("display"); // (手办互动)
  renderCounterFigs();
  saveGame();
  return true;
}
// put one on the counter: in the next free place, or in the place of `out`
function putOnCounter(key, out = null) {
  const list = counterFigs();
  if (state.over || !figOwned(key) || list.includes(key)) return false;
  if (out) { const i = list.indexOf(out); if (i < 0) return false; list[i] = key; }
  else if (list.length < counterCap()) list.push(key);
  else return false;
  return setCounter(list, { put: key, out: out || "" });
}
function takeOffCounter(key) {
  const list = counterFigs();
  if (state.over || !list.includes(key)) return false;
  return setCounter(list.filter(k => k !== key), { off: key });
}
function moveOnCounter(key, dir) {
  const list = counterFigs(), i = list.indexOf(key), j = i + dir;
  if (state.over || i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return setCounter(list, { moved: key, dir });
}
function renderCounterFigs() {
  let shelf = $("counter-figs");
  const shown = state && !state.over ? counterFigs() : [];
  if (!shown.length) { if (shelf) shelf.remove(); hideFigBubble(); return; }
  if (!shelf) {
    shelf = el("div", "counter-figs");
    shelf.id = "counter-figs";
    $("scene").appendChild(shelf);
  }
  const key = shown.join("|") + "|" + lang;
  if (shelf.dataset.key !== key) {
    shelf.dataset.key = key;
    shelf.innerHTML = "";
    hideFigBubble();
    for (const k of shown) {
      const f = figBy(k), b = el("button", "counter-fig-btn");
      b.type = "button";
      b.dataset.key = k;
      b.title = t("counterFigsTitle", { name: figName(f) });
      b.setAttribute("aria-label", b.title);
      b.appendChild(figArt(f, "counter-fig"));
      b.onclick = () => figSay(b, k);
      shelf.appendChild(b);
    }
  }
  // (standing on the countertop: by the door on the computer, at the left end on a phone, which has no door)
  shelf.style.top = (sceneUi("figurineStandY") ?? sceneUi("counterTopY") ?? 66) + "%";
  shelf.style.left = (portrait ? 1.5 : Math.max(1, doorX() + 6.5)) + "%";
  if ($("modal").classList.contains("hidden")) showTip("counterFigs", [["#counter-figs .counter-fig-btn", "right"]]); // (12/16)
}
let figBubble = null; // { node, timer }
let figTalk = null; // a pair's little talk under way: { timers }
const figLastLine = {}; // the line each figurine said last (never the same twice in a row)
function hideFigBubble() {
  if (figTalk) { figTalk.timers.forEach(clearTimeout); figTalk = null; }
  if (!figBubble) return;
  clearTimeout(figBubble.timer);
  figBubble.node.remove();
  figBubble = null;
}
function figHop(btn) {
  const art = btn.querySelector(".fig-art");
  if (!art || !art.animate || !fxOn() || reducedMotion()) return;
  btn.classList.add("hop");
  const a = art.animate([{ transform: "translateY(0)", easing: "cubic-bezier(.2,.7,.4,1)" }, { transform: "translateY(-5px)", offset: .38, easing: "cubic-bezier(.55,0,.8,.45)" },
    { transform: "translateY(0)", offset: .7, easing: "cubic-bezier(.2,.7,.4,1)" }, { transform: "translateY(-1.5px)", offset: .85, easing: "ease-in" },
    { transform: "translateY(0)" }], { duration: 480 });
  a.onfinish = a.oncancel = () => btn.classList.remove("hop");
}
// ----- 手办互动 (the user's table "手办互动与隐藏 Combo" V1.1, 12/16 night: data/game_data.js figTalks, the strings' figTalkLines
// and figEventLines) -----
// Only the figurines on the counter (up to 3) take part. A click: one of the clicked figurine's five lines, or a pair (A) or a
// trio (B) it is in whose others are on the counter too, by the table's odds; a trio never heard yet plays first. A talk goes
// one bubble after the other in the table's order (a line 1.5-2.4 s by its length, one alone 2.5 s), the speaker hopping; a
// click on another figurine cuts it short. An event (C, D, single lines): the best kind the counter allows is judged once
// (trio 70%, pair 40%, single 20%; a milestone the first time for sure), at most 2 a game day, 45 s apart, each event once a
// day, after the player has finished what they are doing (0.5 s after; dropped after maxWaitSec). Fun only: nothing else
// changes. The multi-figurine talks heard are kept (state.fair.talks) for 柜台趣事 in the collection.
const FT = () => D.figTalks || { pairs: {}, trios: {}, eventPairs: {}, eventTrios: {}, eventSingles: {} };
function figBtnOf(k) { return document.querySelector(`#counter-figs .counter-fig-btn[data-key="${k}"]`); }
function talkRaw(id) { return (S.figTalkLines || {})[id] || (LANGS.en.figTalkLines || {})[id] || []; }
function talkLines(id) { return /^[BD]/.test(id) ? talkRaw(id).slice(1) : talkRaw(id); }
function talkName(id) { return /^[BD]/.test(id) ? talkRaw(id)[0] || "" : ""; }
function talkWho(id) { const f = FT(); return f.pairs[id] || f.trios[id] || (f.eventPairs[id] || f.eventTrios[id] || []).slice(1); }
function talksSeen() { return (state && state.fair && state.fair.talks) || []; }
function noteTalk(id) { if (!state.fair.talks) state.fair.talks = []; if (!state.fair.talks.includes(id)) { state.fair.talks.push(id); saveGame(); } }
let figLastTalk = null;
// a talk: [[figurine, line], ...] in order
function playTalk(steps, id = null) {
  hideFigBubble();
  const talk = { timers: [], keys: steps.map(s => s[0]), id };
  let at = 0;
  figTalk = talk;
  steps.forEach(([k, line], i) => {
    const ms = steps.length === 1 ? 2500 : Math.min(2400, 1500 + String(line).length * 45);
    const say = () => {
      if (figTalk !== talk) return;
      const b = figBtnOf(k);
      if (!b) { hideFigBubble(); return; } // (it left the counter: the talk ends)
      if (!b.classList.contains("hop")) figHop(b);
      showFigBubble(b, line, ms);
    };
    if (i === 0) say(); else talk.timers.push(setTimeout(say, at)); // (the first at once)
    at += ms + 250;
  });
  talk.timers.push(setTimeout(() => { if (figTalk === talk) figTalk = null; }, at));
  if (id) { noteTalk(id); logAction("figurine_talk", { id }); }
}
const figPokes = {}; // a figurine's recent clicks (pokeTimes within pokeSec: the poke5 event)
function figSay(btn, key) {
  if (btn.classList.contains("hop") || (figTalk && figTalk.keys.includes(key))) return; // (its own talk goes on)
  const f = FT(), now = Date.now(), pk = (figPokes[key] || []).filter(t0 => now - t0 < (f.pokeSec || 3) * 1000);
  pk.push(now);
  figPokes[key] = pk;
  if (pk.length >= (f.pokeTimes || 5)) { figPokes[key] = []; figEvent("poke5", { who: key }); }
  if (tipActive) { hideFigBubble(); figHop(btn); return; } // (no bubble over a first-time tip)
  const on = counterFigs(), mine = map => Object.entries(map).filter(([, w]) => w.includes(key) && w.every(k => on.includes(k)));
  const pairs = mine(f.pairs), trios = mine(f.trios), fresh = trios.filter(([id]) => !talksSeen().includes(id));
  let kind = "single";
  if (fresh.length) kind = "trio";
  else if (pairs.length || trios.length) {
    const odds = (f.clickOdds || {})[pairs.length && trios.length ? "both" : pairs.length ? "pairsOnly" : "triosOnly"] || [1, 0, 0], r = Math.random();
    kind = r < odds[0] ? "single" : r < odds[0] + odds[1] ? "pair" : "trio";
  }
  if (kind !== "single") {
    const list = kind === "trio" ? (fresh.length ? fresh : trios) : pairs, pool = list.filter(([id]) => id !== figLastTalk);
    const [id, who] = pick(pool.length ? pool : list), lines = talkLines(id);
    figLastTalk = id;
    return playTalk(who.map((k, i) => [k, lines[i]]), id);
  }
  const lines = figLines(figBy(key)), fresh1 = lines.filter(l => l !== figLastLine[key]), line = pick(fresh1.length ? fresh1 : lines);
  figLastLine[key] = line;
  figLastTalk = null;
  playTalk([[key, line]]);
}
// events
const figPending = [];
let figTickTimer = 0, figQuietSince = 0;
function figEvent(keys, opts = {}) {
  keys = [].concat(keys).filter(Boolean);
  if (!keys.length || !state || state.over || !counterFigs().length || !D.figTalks) return;
  figPending.push({ keys: [].concat(keys), opts, at: Date.now(), day: state.day });
  if (figPending.length > 3) figPending.shift();
  figTick();
}
// what pauses them (the table: dragging, seasoning, a popup, a tip, another talk, the day's summary)
function figBusy() {
  return !!dragging || !!touchDrag || seasoning || !!tipActive || !!figTalk || !!figBubble || !$("modal").classList.contains("hidden") || !!state.dayEnded;
}
function figTick() { clearTimeout(figTickTimer); if (figPending.length) figTickTimer = setTimeout(figCheck, 250); }
function figCheck() {
  const f = FT(), now = Date.now();
  while (figPending.length && (!state || state.over || figPending[0].day !== state.day || now - figPending[0].at > (f.maxWaitSec || 15) * 1000)) figPending.shift();
  if (!figPending.length) return;
  if (figBusy() || !counterFigs().length) { figQuietSince = 0; return figTick(); }
  if (!figQuietSince) figQuietSince = now;
  if (now - figQuietSince < (f.quietMs ?? 500)) return figTick();
  figQuietSince = 0;
  figPlayEvent(figPending.shift());
  figTick();
}
function figPlayEvent(ev) {
  const f = FT(), now = Date.now(), on = counterFigs();
  let lim = state.figTalk;
  if (!lim || lim.day !== state.day) lim = state.figTalk = { day: state.day, n: 0, last: 0, done: [] };
  if (lim.n >= (f.perDay ?? 2) || now - lim.last < (f.gapSec ?? 45) * 1000) return;
  const keys = ev.keys.filter(k => !lim.done.includes(k));
  if (!keys.length) return;
  const multi = (map, kind) => Object.entries(map || {}).filter(([, v]) => keys.includes(v[0]) && v.slice(1).every(k => on.includes(k)))
    .map(([id, v]) => ({ id, key: v[0], who: v.slice(1), kind }));
  const trios = multi(f.eventTrios, "trio"), pairs = multi(f.eventPairs, "pair"), singles = [];
  for (const k of keys) {
    let who = ((f.eventSingles || {})[k] || []).filter(w => on.includes(w));
    if (ev.opts.who && who.includes(ev.opts.who)) who = [ev.opts.who]; // (poked: the poked one answers, when it has a line)
    for (const w of who) singles.push({ id: null, key: k, who: [w], kind: "single" });
  }
  const best = trios.length ? trios : pairs.length ? pairs : singles;
  if (!best.length) return;
  const heard = state.fair.talkMilestones || [], first = keys.find(k => (f.milestones || []).includes(k) && !heard.includes(k));
  if (Math.random() >= (first ? 1 : (f.eventChance || {})[best[0].kind] ?? 0)) return;
  const c = pick(best);
  lim.n++;
  lim.last = now;
  lim.done.push(c.key);
  if (first) state.fair.talkMilestones = [...heard, first];
  const lines = c.id ? talkLines(c.id) : [((S.figEventLines || {})[c.key] || (LANGS.en.figEventLines || {})[c.key] || {})[c.who[0]] || ""];
  playTalk(c.who.map((k, i) => [k, lines[i]]), c.id);
  saveGame();
}
// idle (no input for 60 and 90 s) and the recipe book opened 3 times in 30 s
let lastInputAt = Date.now(), idleFired = 0;
function noteInput() { lastInputAt = Date.now(); idleFired = 0; }
document.addEventListener("pointerdown", noteInput, true);
document.addEventListener("keydown", noteInput, true);
setInterval(() => {
  if (!state || state.over || !counterFigs().length || !$("title-screen").classList.contains("gone")) return; // (playing, not on the cover)
  const idle = (Date.now() - lastInputAt) / 1000, [a, b] = FT().idleSec || [60, 90];
  if (idle >= b && idleFired < 2) { idleFired = 2; figEvent(["idle90", "idle"]); }
  else if (idle >= a && idleFired < 1) { idleFired = 1; figEvent(["idle60", "idle"]); }
}, 5000);
const bookOpens = [];
function noteBookOpen() {
  const f = FT(), now = Date.now();
  while (bookOpens.length && now - bookOpens[0] > (f.bookSec || 30) * 1000) bookOpens.shift();
  bookOpens.push(now);
  if (bookOpens.length >= (f.bookTimes || 3)) { bookOpens.length = 0; figEvent("book3"); }
}
// the recipe count's milestones (80 and 87 of 88: eight and one to go)
function recipeMilestones() {
  const n = state.knownRecipes.length, all = state.poolRecipes.length, m = state.fair.recipeMarks || (state.fair.recipeMarks = []);
  const k = n >= all - 1 && !m.includes(87) ? 87 : n >= all - 8 && !m.includes(80) ? 80 : 0;
  if (!k) return [];
  m.push(k);
  if (k === 87 && !m.includes(80)) m.push(80);
  return ["recipes" + k];
}
const FIG_DISH_EVENTS = { onion: "dishOnion", seaweed: "dishSeaweed", durian: "dishDurian", squid: "dishSquid" }; // (做出含X的菜)
// the bubble right over the figurine (under it only when there is no room above), its tail pointing at it, kept inside the
// scene, as wide as its words (two lines at most); it floats up as it comes and fades after ms
function showFigBubble(btn, text, ms = 2500) {
  const talk = figTalk;
  figTalk = null; // (hideFigBubble must not end the talk that is showing this line)
  hideFigBubble();
  figTalk = talk;
  const scene = $("scene"), node = el("div", "fig-bubble", text);
  scene.appendChild(node);
  // (the scene's own scale on screen, whatever scales it: the stage, a panel)
  const sr = scene.getBoundingClientRect(), br = btn.getBoundingClientRect(), s = sr.width / scene.offsetWidth || stageScale || 1;
  const cx = (br.left + br.width / 2 - sr.left) / s, top = (br.top - sr.top) / s, bottom = (br.bottom - sr.top) / s;
  const w = node.offsetWidth, h = node.offsetHeight, room = 8, gap = 9;
  const left = Math.max(room, Math.min(scene.clientWidth - w - room, cx - w / 2)), up = top - h - gap >= room;
  node.style.left = left + "px";
  node.style.top = (up ? top - h - gap : bottom + gap) + "px";
  node.style.setProperty("--tail", Math.max(14, Math.min(w - 14, cx - left)) + "px");
  node.classList.add(up ? "up" : "down");
  const me = { node, timer: 0 };
  me.timer = setTimeout(() => {
    node.classList.add("out");
    me.timer = setTimeout(() => { if (figBubble !== me) return node.remove(); node.remove(); figBubble = null; }, 300);
  }, ms);
  figBubble = me;
}
// The shrine has two buttons: its picture where the kitchen's chalkboard was (the computer; the user, 12/15 night) and a
// small one in the top bar (a phone, which has no chalkboard; style.css shows one or the other). Both show the red dot of
// what is new (12/16): "庙会" for today's fair not seen yet, else the number of new lucky bags, else a dot.
function renderShrineBtn() {
  // (12/16: only what is new, see shrineNews: "庙会" for today's fair, the number of new lucky bags, else a dot)
  const n = shrineNews(), fair = n.fair, mark = fair ? t("shrineFairTag") : n.bags ? String(n.bags) : n.tools || n.figs ? "" : null;
  for (const [id, label, tagId] of [["shrine-btn", "shrine-label", "shrine-tag"], ["shrine-spot", "shrine-spot-label", "shrine-spot-tag"]]) {
    const btn = $(id);
    if (!btn) continue;
    $(label).textContent = t(id === "shrine-spot" ? "shrineSpot" : "shrineBtn");
    btn.title = t("shrineBtnTitle");
    const tag = $(tagId);
    tag.textContent = mark || "";
    tag.hidden = mark === null;
    tag.classList.toggle("fair", fair);
    tag.classList.toggle("dot", mark === "");
    btn.classList.toggle("fair", fair);
  }
}

// ---------- rendering ----------

function render(popStack = null, popDish = null) {
  renderTopBar();
  renderPantry(popStack);
  renderPot();
  renderTray(popDish);
  renderCounter();
  renderRollArea();
  renderClosing();
  renderShop();
  fitPantry(); // after the market: the pantry gets the rest of the column
  renderBottomTabs();
  updateRefreshButtons();
  refreshOrders();
  renderShrineBtn();   // (the God of Food's shrine, 12/15)
  renderCounterFigs();
  saveSoon(); // every move ends in a render (saved once the moves pause)
}

function renderTopBar() {
  $("day-num").textContent = TEST_DAYS > 0 ? t("dayOf", { n: state.day, max: TEST_DAYS }) : state.day;
  $("left-num").textContent = Math.max(0, CUSTOMERS_PER_DAY - state.servedToday);
  $("coin-num").textContent = coinShown ?? state.coins;
  const found = state.knownRecipes.filter(id => state.poolRecipes.includes(id)).length;
  $("recipe-label").textContent = t("recipeBtn"); // (the user, 12/13: only "菜谱" by the wok; the progress is in the top bar)
  drawBookProgress(found, state.poolRecipes.length);

  if (roadHold) drawRoad(roadSnap); else drawRoad(roadView());
}
function bumpEl(e) { e.classList.remove("bump"); void e.offsetWidth; e.classList.add("bump"); }

// The portrait layout's market and pantry share the bottom of the screen; two tabs pick which one shows. The game picks
// at its moments (the morning market and closing time: the market; once the shop opens: the pantry) and a tap on a tab
// switches any time. Food bought while the pantry is hidden flies onto its tab, which shows how much is on hand.
// (The desktop layout shows both: there bottomTab only waits for a turn to portrait.)
let bottomTab = "market";
function setBottomTab(id) {
  bottomTab = id;
  $("stage").dataset.bottom = id;
  renderBottomTabs();
  if (id === "pantry") fitPantry(true);
  if (tipActive) drawTip();
}
function pantryShown() { return !portrait || bottomTab === "pantry"; }
function renderBottomTabs() {
  for (const b of document.querySelectorAll("#bottom-tabs .bottom-tab")) {
    const on = b.dataset.tab === bottomTab;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
  }
  $("tab-market-label").textContent = t("tabMarket");
  // the market's sign (morning: regular prices / open: +50%) as a note on its tab: the phone has no room for the sign
  const open = !!state && state.shopOpen && DAYTIME_MARKUP > 0, note = $("tab-market-note");
  note.textContent = !state ? "" : open ? t("tabDaytime", { pct: MARKUP_PCT }) : t("tabMorning");
  note.classList.toggle("open", open);
  $("tab-pantry-label").textContent = t("tabPantry");
  $("tab-pantry-count").textContent = state ? onHand().length : 0;
}

// The middle of the top bar (the user, 12/12: "中间放两个进度块，每块都有图标、数字和一条进度条"): two progress blocks.
// The second: the recipes found / all the dishes this game can make, and a bar; the number hops on a new recipe.
let bookShown = -1;
function drawBookProgress(found, all) {
  $("book-name").textContent = t(portrait ? "progBookShort" : "progBook"); // (English phones: the book mark and the count)
  $("book-num").textContent = `${found}/${all}`;
  $("book-fill").style.width = (all ? found / all * 100 : 0) + "%";
  $("book-prog").title = t("progBookTitle", { n: found, total: all });
  if (bookShown >= 0 && found > bookShown) bumpEl($("book-num"));
  bookShown = found;
}

// The unlock panel in the middle of the top bar (the user's reference picture, 12/13; before it the foods block of
// 12/12 and the unlock road of UI brief 12/10), left to right: the food the next unlock brings (its picture and name),
// 本阶段新菜 f/n with a cell per recipe the stage needs, lit as they are found (left out when the stage needs none), and
// 累计销售额 sales/threshold over a gold bar (sales / threshold: the sales keep counting, the threshold moves on at each
// unlock). Sales reached and recipes still missing: the panel waits ("wait": the cells still to light are ringed). The
// food count ("食材 19/21") is only in the panel's tooltip now. After an unlock's celebration the panel moves on
// (releaseRoad): the next food pops in and the bar fills again from empty. Every food unlocked (the user, 12/12): "✓ All
// ingredients unlocked" with a small gold stamp, and the sales with a full bar.
let roadHold = 0, roadSnap = null, roadKey = "";
function roadView() {
  const stage = state.unlockOrder.length;
  const left = Math.max(0, Math.min(THRESHOLDS.length - stage, state.pool.length - state.unlocked.length));
  const next = left ? upcomingUnlocks()[0] || null : null;
  const n = next ? stageNeeds() : null;
  const goal = n ? n.sales : 0;
  return { stage, have: state.unlocked.length, total: state.unlocked.length + left, next, goal,
    progress: n ? Math.max(0, Math.min(1, state.earnedTotal / goal)) : 1,
    need: n ? n.recipes : 0, found: n ? Math.min(n.found, n.recipes) : 0, carried: n ? Math.min(n.found, n.recipes, carriedRecipes()) : 0,
    wait: !!n && state.earnedTotal >= goal && n.found < n.recipes };
}
// The recipes of this stage that were found before its unlock, beyond the last stage's need (UNLOCK_RECIPE_CARRYOVER), from
// the log's last unlock. (12/17 evening, the testers: the panel's tooltip called them all "found since the last unlock".)
function carriedRecipes() {
  if (econ("UNLOCK_RECIPE_CARRYOVER", 1) !== 1) return 0;
  const last = (state.log || []).filter(l => l && l.action === "unlock").pop();
  return last ? Math.max(0, (Number(last.newRecipes) || 0) - (Number(last.recipesNeeded) || 0)) : 0;
}
function drawRoad(v, moveOn = false) {
  const block = $("road"), done = !v.next, fill = $("road-fill");
  block.classList.toggle("done", done);
  block.classList.toggle("sales-only", !done && !v.need);
  block.classList.toggle("wait", !done && !!v.wait);
  block.title = done ? t("progIngDoneTitle", { n: state.earnedTotal }) : t("progIngTitle", { n: v.have, total: v.total });
  $("road-done-text").textContent = t("progIngDone");
  // a tasting request's state takes the place of "✓ 食材全部解锁" (the user's spec, 12/13 evening: next to the recipes)
  const sb = $("tasting-status"), ts = done && sb ? tastingStatus() : null; // (an older cached page has no such button)
  block.classList.toggle("tasting", !!ts);
  if (sb) sb.hidden = !ts;
  if (ts) {
    $("tasting-status-text").textContent = ts.text;
    sb.title = ts.text;
    sb.classList.toggle("pick", !!ts.pick);
    sb.disabled = !ts.act;
    sb.onclick = ts.act ? e => { e.stopPropagation(); ts.act(); } : null;
  }
  $("road-next-label").textContent = t("roadNextLabel");
  if (!done) {
    $("road-next-name").textContent = ingName(v.next);
    $("road-next-name").classList.toggle("long", ingName(v.next).length > 8); // (set smaller on phones)
    $("road-next").title = t(v.need ? "roadNextTitle" : "roadNextTitleSales", { name: ingName(v.next), goal: v.goal, need: v.need });
  }
  // the new recipes: a cell each, lit as they are found (a cell just lit pops)
  $("road-rec-label").textContent = t(portrait ? "roadRecLabelShort" : "roadRecLabel");
  $("road-rec-num").textContent = `${v.found}/${v.need}`;
  $("road-recipes").title = t(v.carried ? "roadRecTitleCarry" : "roadRecTitle", { f: v.found, need: v.need, c: v.carried });
  const cells = $("road-cells");
  let lit = cells.querySelectorAll(".on").length;
  if (cells.children.length !== v.need) {
    cells.innerHTML = "";
    for (let i = 0; i < v.need; i++) cells.appendChild(el("i", "unlock-cell"));
    lit = v.found;
  }
  [...cells.children].forEach((cell, i) => {
    const on = i < v.found;
    if (on && i >= lit) { cell.classList.remove("new"); void cell.offsetWidth; cell.classList.add("new"); }
    cell.classList.toggle("on", on);
  });
  // the sales against this stage's threshold
  $("road-sales-label").textContent = t(portrait ? "roadSalesLabelShort" : "roadSalesLabel");
  $("road-sales-num").textContent = done ? state.earnedTotal : `${state.earnedTotal}/${v.goal}`;
  $("road-sales").title = done ? t("progIngDoneTitle", { n: state.earnedTotal }) : t("roadSalesTitle", { n: state.earnedTotal, goal: v.goal });
  if (moveOn) { // a new stage: the bar fills again from empty, the next food pops in
    fill.style.transition = "none"; fill.style.width = "0"; void fill.offsetWidth; fill.style.transition = "";
    bumpEl($("road-pic"));
  }
  fill.style.width = (v.progress * 100) + "%";
  const key = `${v.next}|${lang}`;
  if (key === roadKey) return; // the picture is drawn again only when the food changes
  roadKey = key;
  const pic = $("road-pic");
  pic.innerHTML = "";
  if (v.next) pic.appendChild(ingredientArt(v.next));
}
function releaseRoad() {
  if (roadHold > 0) roadHold--;
  if (roadHold === 0) drawRoad(roadView(), true);
}

// Pantry: one pile per food + star tier, with a count. Click a pile to put one in the wok;
// drop a pile on itself (or double-click it) to merge two into one with an extra star.
// The pantry by taste (the user, 12/11 night: "食材柜也按按照口味来个按钮吧"): tabs like the recipe book's, All and each
// taste unlocked so far (how many foods of it are on hand in the tooltip); a taste with none is greyed out. Only the
// piles of the chosen taste are shown; when it has none left, All comes back. (Not saved: a new game starts on All.)
let pantryTaste = "all";
function drawPantryTabs(items) {
  const box = $("pantry-tabs");
  if (!box) return;
  box.innerHTML = "";
  for (const id of ["all", ...openTastes()]) {
    const n = items.filter(i => id === "all" || D.ingredients[i.type].taste === id).length;
    const tab = el("button", "pantry-tab" + (id === pantryTaste ? " on" : ""));
    tab.type = "button";
    tab.style.setProperty("--c", id === "all" ? "#8A5632" : (D.tasteColors && D.tasteColors[id]) || "#8A5632");
    tab.append(el("span", "", id === "all" ? t("bookAll") : tasteName(id))); // (how many: in the tooltip)
    tab.disabled = id !== "all" && !n;
    tab.title = id === "all" ? t("pantryAllTitle", { n }) : t("pantryTabTitle", { taste: tasteName(id), n });
    tab.setAttribute("aria-pressed", id === pantryTaste ? "true" : "false");
    tab.onclick = () => { pantryTaste = id; renderPantry(); fitPantry(true); };
    box.appendChild(tab);
  }
}
function renderPantry(popStack) {
  const grid = $("pantry");
  grid.innerHTML = "";
  const order = Object.keys(D.ingredients);
  const piles = new Map();
  const items = onHand();
  if (pantryTaste !== "all" && !items.some(i => D.ingredients[i.type].taste === pantryTaste)) pantryTaste = "all";
  drawPantryTabs(items);
  // A food in the wok still counts towards its pile's place, and a pile whose last food is in the wok leaves its cell
  // empty: the piles stay where they were while the player picks two foods, so the second tap lands on the food they saw
  // there (night of 12/13: on a phone, 草莓 then 大蒜 put 咖啡 in the wok, the piles having moved under the finger).
  // They take their sorted places again once the wok is emptied (cooked, or the foods taken back).
  const inWok = state.pot.filter(Boolean);
  for (const i of [...items, ...inWok]) {
    if (pantryTaste !== "all" && D.ingredients[i.type].taste !== pantryTaste) continue;
    const k = stackKey(i.type, i.q);
    if (!piles.has(k)) piles.set(k, { type: i.type, q: i.q, items: [], wok: 0 });
    if (inWok.includes(i)) piles.get(k).wok++;
    else piles.get(k).items.push(i);
  }
  // the most stars first (the user, 12/12 night: "食材柜里高星级的排在最前面"), then the biggest piles ("食材柜的食材要按照
  // 数量从高到低排列"), then the foods' usual order
  const size = p => p.items.length + p.wok;
  const list = [...piles.values()].sort((a, b) => b.q - a.q || size(b) - size(a) || order.indexOf(a.type) - order.indexOf(b.type));
  if (!list.length) grid.appendChild(el("div", "empty-note", "…"));
  const partner = inWok.length === 1 ? inWok[0].type : null;
  for (const pile of list) {
    // a pile whose last food sits in the wok keeps its cell, drawn faded with "锅里" (the user, 12/13: "食材柜怎么第一个空了",
    // then "改成淡色剪影"; it was left empty); tapping it takes the food back out of the wok, like tapping it there. (Since
    // 12/15 night also when every food on hand is in the wok: until then the pantry showed "…" alone.)
    if (!pile.items.length) {
      const ghost = el("div", "stack ghost");
      ghost.appendChild(fitArt(ingredientArt(pile.type, pile.q)));
      ghost.append(el("div", "wok-mark", t("inWokMark")), el("div", "label", ingName(pile.type)));
      ghost.title = t("inWokTitle", { name: ingName(pile.type) });
      ghost.addEventListener("click", () => {
        const slot = state.pot.findIndex(i => i && i.type === pile.type && i.q === pile.q);
        if (slot >= 0) removeFromPot(slot);
      });
      grid.appendChild(ghost);
      continue;
    }
    const k = stackKey(pile.type, pile.q);
    const canMerge = pile.items.length >= 2 && pile.q < QUALITY_COUNT - 1;
    const tried = partner && pile.type !== partner && state.failedPairs.includes(pairKey(partner, pile.type));
    // with one food in the wok: a pile that makes a dish you already know with it says so (the user, 12/11)
    const knownDish = partner && pile.type !== partner && (r => r && state.knownRecipes.includes(r.id) ? r : null)(findRecipe(partner, pile.type));
    const node = el("div", "stack" + (k === popStack ? " pop" : "") + (canMerge ? " can-merge" : "") + (tried ? " tried" : "") +
      (knownDish ? " known-pair" : ""));
    node.dataset.key = k;
    const art = fitArt(ingredientArt(pile.type, pile.q));
    node.appendChild(art);
    node.appendChild(el("div", "count", "×" + pile.items.length)); // every pile, ×1 and starred ones too (UI brief v6)
    // a food of this pile in the wok and more left, at any stars: the pile keeps its place (as all of them do while the wok
    // is filled) and says 锅里 at its foot (the user, 12/15 night: "其他星级的拿了 也需要留在原地 有这个锅里的标记")
    if (pile.wok) node.appendChild(el("div", "wok-mark part", pile.wok > 1 ? t("inWokMarkN", { n: pile.wok }) : t("inWokMark")));
    if (tried) node.appendChild(el("div", "tried-mark", t("triedMark")));
    if (knownDish) node.appendChild(el("div", "known-mark", t("knownMark")));
    node.appendChild(el("div", "label", ingName(pile.type)));
    node.title = `${ingName(pile.type)} ${qName(pile.q)} · ${tasteName(D.ingredients[pile.type].taste)}` +
      (pile.wok ? " · " + t("inWokPart", { n: pile.wok }) : "") +
      (tried ? " · " + t("triedWith", { name: ingName(partner) }) : "") +
      (knownDish ? " · " + t("knownWith", { name: ingName(partner), dish: dishName(knownDish) }) : "");
    makeDraggable(node, { kind: "stack", type: pile.type, q: pile.q }, art);
    makeDropTarget(node,
      d => d.kind === "stack",
      d => (d.type === pile.type && d.q === pile.q) ? mergeStack(pile.type, pile.q)
        : toast(t(d.type === pile.type ? "mergeNeedTwo" : "mergeDiffType"), true));
    // single click = into the wok; double click = merge (the single click waits a moment). Counted here, not with
    // dblclick, so two quick taps on a phone merge too (the pile is drawn anew in between: pileTap is kept outside)
    node.addEventListener("click", () => {
      const now = Date.now(), twice = pileTap.key === k && now - pileTap.at < 300;
      clearTimeout(pileTap.timer);
      if (twice) { pileTap.key = ""; pileTap.pending = null; pileTap.merged = now; return mergeStack(pile.type, pile.q); }
      // A tap on another pile while the last tap still waits puts that last one in the wok first, now: it can't be
      // half of a double tap any more (12/13 playtest: coffee then scallop within 40ms left only the scallop in the wok)
      runPileTap();
      const { type, q } = pile;
      Object.assign(pileTap, { key: k, at: now, pending: () => {
        const item = onHand().find(i => i.type === type && i.q === q);
        if (item) putInPot(item.id);
      } });
      pileTap.timer = setTimeout(runPileTap, 300);
    });
    node.addEventListener("dblclick", () => { // a slower double click with a mouse
      if (Date.now() - pileTap.merged < 700) return;
      clearTimeout(pileTap.timer);
      pileTap.key = "";
      pileTap.pending = null;
      mergeStack(pile.type, pile.q);
    });
    grid.appendChild(node);
  }
}

const pileTap = { key: "", at: 0, timer: 0, merged: 0, pending: null }; // the last tap on a pile, to tell one tap from two
function runPileTap() { // the waiting single tap, if any: its food goes into the wok
  clearTimeout(pileTap.timer);
  const run = pileTap.pending;
  pileTap.key = "";
  pileTap.pending = null;
  if (run) run();
}

// UI brief v6 (14.5, 14.9): the pantry never scrolls. The foods stand right on the panel (no cubby frames), 76px, 5 a
// row, 16px apart, with the name always under each (two lines for a long English name while there is room, else one
// line cut short, the whole name in the tooltip). With many piles they get smaller and more fit a row, down to 56px;
// if even that does not fit, the market's foods are drawn smaller (2 steps) so the market panel gets shorter; only
// then (some 30 piles) the foods go below 56px.
const CUBBY = { max: 84, min: 56, last: 36, gap: 16, rowGap: 8, label: 19, label2: 34, cols: 5, edge: 8 }; // edge: room for the badges
// (12/17 night, the team's note on lag: it measured the pantry and the market at every move, each time making the browser lay
// out the whole page several times, some 40% of a move's refresh. It now does so only when something it depends on has
// changed: the piles and their labels, the market's shelf, the layout, the language, the fonts; or the pantry's own box
// (a ResizeObserver, pantryWatch: on a phone the room left to it changes with the tray, for one); `force`: always, after a
// tab or the window changed.)
let pantryFitKey = "", pantryWatch = null;
function fitPantry(force = false) {
  const grid = $("pantry"), shop = $("shop");
  if (!$("stage").classList.contains("framed")) return;
  const stacks = grid.querySelectorAll(".stack");
  const key = [portrait, STAGE_W, STAGE_H, bottomTab, pantryTaste, lang, document.fonts ? document.fonts.status : "", stacks.length,
    [...grid.querySelectorAll(".stack .label")].map(l => l.textContent).join("|"), shop.className.replace(/\bshort(er)?\b/g, ""),
    [...shop.children].map(c => c.className + ":" + c.childElementCount).join(","), $("market-panel").className,
    ($("shop-note") || {}).textContent, state && state.shopOpen, state && state.dayEnded].join("~");
  if (!pantryWatch && window.ResizeObserver) {
    let size = "";
    pantryWatch = new ResizeObserver(([e]) => {
      const now = Math.round(e.contentRect.width) + "x" + Math.round(e.contentRect.height);
      if (now !== size) { size = now; if (state) fitPantry(true); }
    });
    pantryWatch.observe(grid);
  }
  if (!force && key === pantryFitKey) return;
  if (!grid.offsetParent) { pantryFitKey = ""; return; } // (hidden: measured when it shows)
  pantryFitKey = key;
  const n = stacks.length;
  const W = grid.clientWidth;
  const biggest = Math.min(CUBBY.max, Math.floor((W - (CUBBY.cols - 1) * CUBBY.gap - 2 * CUBBY.edge) / CUBBY.cols));
  grid.style.setProperty("--cub", biggest + "px");
  grid.classList.remove("two-line");
  const long = [...grid.querySelectorAll(".stack .label")].some(l => l.scrollWidth > l.clientWidth + 1);
  const pick = (min, label) => {
    const H = grid.clientHeight - parseFloat(getComputedStyle(grid).paddingTop); // the room under the panel's title
    for (let s = biggest; s >= min; s -= 2) {
      const cols = Math.max(CUBBY.cols, Math.floor((W - 2 * CUBBY.edge + CUBBY.gap) / (s + CUBBY.gap)));
      const rows = Math.ceil(n / cols);
      if (rows * (s + label) + (rows - 1) * CUBBY.rowGap <= H) return { s, cols, label };
    }
    return null;
  };
  const steps = portrait ? [[CUBBY.label, ""]] : [[CUBBY.label, ""], [CUBBY.label, "short"], [CUBBY.label, "shorter"]];
  if (long) steps.unshift([CUBBY.label2, ""]);
  let fit = null;
  for (const [label, market] of steps) {
    shop.classList.toggle("short", market === "short");
    shop.classList.toggle("shorter", market === "shorter");
    if ((fit = pick(CUBBY.min, label))) break;
  }
  fit = fit || pick(CUBBY.last, CUBBY.label) ||
    { s: CUBBY.last, cols: Math.floor((W + CUBBY.gap) / (CUBBY.last + CUBBY.gap)), label: CUBBY.label };
  grid.classList.toggle("two-line", fit.label === CUBBY.label2);
  grid.style.setProperty("--cub", fit.s + "px");
  grid.style.setProperty("--cub-cols", fit.cols);
  grid.style.setProperty("--cub-label", fit.label + "px");
}

let potLine = { key: "", i: 0 };
function renderPot() {
  document.querySelectorAll(".pot-slot").forEach(slotNode => {
    const slot = +slotNode.dataset.slot;
    slotNode.innerHTML = "";
    const item = state.pot[slot];
    if (item && !cookAnim) slotNode.appendChild(ingredientArt(item.type, item.q));
  });
  const [a, b] = state.pot;
  $("cook-btn").disabled = !cookAnim && (!(a && b) || state.over);
  // Warn (but still allow cooking) when this exact pair already failed before; and say so when the two foods make a
  // dish already discovered (the user, 12/11: "已经制作过的菜 再放到锅子旁边的时候 可以提醒 已经发现这道菜了").
  // The stamps go while the foods are in the wok.
  // (a pair ruled out by the juice or the juicer, 12/15, is a known failure too: "已排除" on the wok)
  const failedBefore = !!(a && b && state.failedPairs.includes(pairKey(a.type, b.type)));
  const triedBefore = failedBefore || !!(a && b && a.type !== b.type && ruledOut(a.type, b.type));
  const recipe = a && b && a.type !== b.type ? findRecipe(a.type, b.type) : null;
  const known = !!(recipe && state.knownRecipes.includes(recipe.id));
  // The line under Cook! (the user, 12/12 night): a known dish's name, then one line in the kitchen's voice ("老配方，
  // 熟悉的怪味！"); an untried pair and a pair that failed before get lines of their own. A line is picked again only
  // when the pair in the wok changes.
  const hint = $("pot-hint"), kind = !(a && b) || a.type === b.type ? "" : triedBefore ? "tried" : known ? "known" : "new";
  hint.innerHTML = "";
  if (!kind) hint.textContent = t("potHint");
  else {
    const key = kind + ":" + pairKey(a.type, b.type);
    if (potLine.key !== key) potLine = { key, i: Math.floor(Math.random() * 1000) };
    if (known) hint.append(el("b", "pot-dish", dishName(recipe)), document.createElement("br"));
    hint.append(document.createTextNode(tPick({ known: "potLinesKnown", new: "potLinesNew", tried: "potLinesTried" }[kind], potLine.i)));
  }
  hint.classList.toggle("warn", triedBefore);
  hint.classList.toggle("known", known);
  $("wok").classList.toggle("tried", triedBefore && !cookAnim);
  $("wok").classList.toggle("known", known && !cookAnim);
  const stamp = $("wok-stamp");
  stamp.innerHTML = "";
  stamp.title = "";
  if (known) {
    stamp.append(dishArt(recipe), el("span", "", t("knownStamp")));
    stamp.title = t("potKnown", { dish: dishName(recipe) });
  } else stamp.textContent = t(failedBefore ? "triedStamp" : "ruledOutStamp");
  drawRecook();
}
// The 再次放入相同食材 button on the stove's front (recook): a turning arrow, the two foods (faded when none is on hand) and
// its words; drawn anew only when what it shows changes.
function drawRecook() {
  const btn = $("recook-btn"), p = state.lastPair;
  const show = !!(p && D.ingredients[p.a] && D.ingredients[p.b] && !cookAnim && !state.over && !state.pot.some(Boolean));
  btn.hidden = !show;
  if (!show) return;
  const has = [p.a, p.b].map(k => onHand().some(i => i.type === k));
  const key = [lang, p.a, p.b, p.dish, ...has].join("|");
  if (btn.dataset.key === key) return;
  btn.dataset.key = key;
  btn.innerHTML = '<svg class="recook-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/>' +
    '<path d="M18.6 2.8l-.9 4.6-4.6-.9"/></svg>';
  const pics = el("span", "recook-pics");
  [p.a, p.b].forEach((k, i) => {
    const pic = fitArt(ingredientArt(k));
    if (!has[i]) pic.classList.add("gone");
    pics.appendChild(pic);
  });
  btn.append(pics, el("span", "recook-word", t("recookBtn")));
  const r = recipeById(p.dish);
  btn.title = t("recookTitle", { a: ingName(p.a), b: ingName(p.b), dish: r ? dishName(r) : "?" }) +
    (has.every(Boolean) ? "" : " · " + (has.some(Boolean) ? t("recookMissing", { name: ingName(has[0] ? p.b : p.a) })
      : t("recookMissing2", { a: ingName(p.a), b: ingName(p.b) })));
  btn.setAttribute("aria-label", btn.title);
}

// The dish tray (UI brief v2, 12/10), right next to the wok: each ready dish is its picture on a plate with a
// star badge. Its name, ingredients, price, tastes and seasoning show in a tooltip (hover) and, for the dish
// tapped (selected), in the line under the tray, with its Season button. Drag a dish onto its twin (same dish,
// same ★) to merge, or onto a customer to serve (a shortcut for the order card's Serve button). While a dish is
// dragged or selected, the customers who would take it glow: green = a full match, yellow = half price.
// More than fit: the strip scrolls; a "+N" chip at its end says how many are out of view.
let selectedDish = null; // id of the dish picked on the tray (red ring), shown over it with its Season button
// Season only a dish you picked (the user, 12/13: "不应该是选中某个菜的时候才会选择是否调味？" → 先选菜再调味; until
// then the newest dish stood in when none was picked, and with two dishes nobody could tell which one the button meant).
// With none picked, the line over the tray says so beside a greyed Season button, so the option stays in sight (12/12
// night: "调味这个按钮没显示出来 玩家会忘记有这个选项"). A dish just cooked is picked for you. A picked dish narrows the
// order slips' outline to itself; with none picked they are outlined for the best ready dish.
let dishPicked = false, trayShown = null;
function selectedDishObj() { return state.dishes.find(d => d.id === selectedDish) || null; }
function glowDish() { return dishPicked ? selectedDishObj() : null; }
// a tap picks a dish (red ring); a tap on the picked one un-picks it
function selectDish(id) {
  if (id === null) { selectedDish = null; dishPicked = false; } else { selectedDish = id; dishPicked = true; }
  hideDishTip(); renderTray(); glowAcceptors(glowDish()); updateSlipReactions(); nudgeSeason(selectedDishObj());
}
function renderTray(popDish) {
  const tray = $("tray");
  tray.innerHTML = "";
  if (selectedDish !== null && !selectedDishObj()) { selectedDish = null; dishPicked = false; }
  $("tray-empty").textContent = state.dishes.length ? "" : t("noDishes");
  const tcs = tastingCusts(); // (accepted tasting requests at the counter: the dishes that complete one say so)
  for (const dish of state.dishes) {
    const r = recipeById(dish.recipeId);
    const twin = state.dishes.some(d => isTwin(d, dish));
    const picked = dishPicked && dish.id === selectedDish;
    const node = el("div", "tray-dish" + (dish.id === popDish ? " pop" : "") + (twin ? " can-merge" : "")
      + (picked ? " selected" : ""));
    node.dataset.id = dish.id;
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.setAttribute("aria-pressed", picked ? "true" : "false");
    node.setAttribute("aria-label", `${dishName(r)} · ${qName(dish.q)} · ${t("price")} ${dish.price}`);
    const art = dishArt(r, 0);
    const stars = el("span", `dish-stars q${dish.q + 1}`); // its stars, drawn as the game's star (the user, 12/12 night)
    for (let i = 0; i <= dish.q; i++) stars.appendChild(sprite("penStar", "pen-star"));
    node.append(el("span", "plate"), art, stars);
    if (dish.extraTastes && dish.extraTastes.length) { // (the Flavor Infuser, 12/15: the taste it added, as a small chip)
      const add = el("span", "dish-extra");
      for (const x of dish.extraTastes) add.appendChild(tasteChip(x));
      add.title = t("infusedTitle", { list: listJoin(dish.extraTastes.map(tasteName)) });
      node.appendChild(add);
    }
    if (dish.jarRetry) node.classList.add("jar-wait");
    const tc = tcs.find(c => tastingQualifies(dish, c));
    if (tc) { // "可完成委托" (the spec's 可完成试吃, renamed 12/14) with the request's icon
      const tag = el("span", "dish-tasting");
      tag.append(uiImg(D.ui.tastingIcon), el("span", "", t("tastingDishTag")));
      tag.title = t("tastingDishTitle", { name: tcs.filter(c => tastingQualifies(dish, c)).map(guestName).join(t("listSep")) });
      node.appendChild(tag);
      node.classList.add("for-tasting");
    }
    node.onclick = () => selectDish(picked ? null : dish.id);
    node.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); node.click(); } };
    node.addEventListener("mouseenter", () => showDishTip(dish, node));
    node.addEventListener("mouseleave", hideDishTip);
    node.addEventListener("dragstart", () => { hideDishTip(); glowAcceptors(dish); });
    node.addEventListener("dragend", () => glowAcceptors(glowDish()));
    makeDraggable(node, { kind: "dish", id: dish.id }, art);
    // drop an identical dish (same dish, same ★) on this one to merge the two
    makeDropTarget(node, d => d.kind === "dish" && d.id !== dish.id && isTwin(state.dishes.find(x => x.id === d.id), dish),
      d => mergeDishes(d.id, dish.id));
    tray.appendChild(node);
  }
  renderDishDetail();
  requestAnimationFrame(updateTrayMore);
  // a dish newly shown over the tray (just cooked, the newest, or picked from a slip's hint) is scrolled into view; the
  // player's own scrolling is left alone otherwise
  if (selectedDish !== trayShown) {
    trayShown = selectedDish;
    const n = tray.querySelector(`.tray-dish[data-id="${selectedDish}"]`);
    if (n) requestAnimationFrame(() => {
      const box = tray.getBoundingClientRect(), r = n.getBoundingClientRect();
      if (r.right > box.right + 1) tray.scrollLeft += (r.right - box.right) / stageScale + 12;
      else if (r.left < box.left - 1) tray.scrollLeft -= (box.left - r.left) / stageScale + 12;
    });
  }
  if (state.dishes.some(a => state.dishes.some(b => isTwin(a, b)))) showTip("dishMerge", "#tray-area", "above");
}
// What the tooltip and the line over the tray say about a dish: its two ingredients, stars and price, tastes; the
// tooltip also its bonuses and how many seasoning rolls it has had (the line over the tray keeps to the first two lines:
// the user, 12/12 night). A price over a customer's budget is said in the serve picker, in the customer's words.
function dishFacts(dish, short = false) {
  const r = recipeById(dish.recipeId);
  const box = el("div", "dish-facts");
  const head = el("div", "facts-head");
  head.append(el("span", "dname", dishName(r)));
  const ings = el("span", "facts-ings");
  r.ingredients.forEach((i, k) => { if (k) ings.append(el("span", "", "+")); ings.append(ingredientArt(i)); });
  head.append(ings);
  const price = el("div", "price-line");
  price.append(starred(el("span"), qName(dish.q)), ` · ${t("price")} `, el("b", "", dish.price)); // ("1★" with the game's star)
  const chips = el("span", "chips");
  dishTastes(dish).forEach(x => { const c = tasteChip(x); if ((dish.extraTastes || []).includes(x)) c.classList.add("added"); chips.appendChild(c); });
  price.appendChild(chips);
  box.append(head, price);
  if (short) return box;
  const extras = [];
  if (dish.qualityBonus > 0) extras.push(t("starBonus", { n: dish.qualityBonus }));
  if (dish.seasonBonus > 0) extras.push(t("seasonBonus", { n: dish.seasonBonus }));
  if (toolOwned("jar") && Number.isFinite(jarCap(dish))) extras.push(t("jarStatus", { used: dish.jarUsed || 0, max: jarCap(dish) })); // (12/18)
  if (!state.soldRecipes.includes(r.id) && econ("DISCOVERY_BONUS", 0) > 0) extras.push(t("firstSaleTag", { n: econ("DISCOVERY_BONUS", 0) }));
  extras.push(t("seasonStatus", { used: dish.seasonUsed, max: SEASON_MAX }));
  box.appendChild(el("div", "bonus", extras.join(" · ")));
  return box;
}
// The line over the tray: the picked dish and its Season button. With dishes but none picked: "点一道菜，再调味"
// and a greyed Season button where the real one stands (the user, 12/13).
function renderDishDetail() {
  const box = $("tray-detail");
  box.innerHTML = "";
  const dish = selectedDishObj();
  box.classList.toggle("empty", !dish);
  if (!dish) {
    if (!state.dishes.length) return;
    const col = el("div", "season-col"), idle = el("button", "btn red season-btn", t("seasonBtnIdle"));
    idle.type = "button";
    idle.disabled = true;
    col.appendChild(idle);
    box.append(el("p", "dish-facts pick-hint", t("trayPick")), col);
    return;
  }
  // The Season button (the user, 12/12 night): how many of its rolls are used, "调味（0/2）", off at 2/2. It only opens
  // a popup (askSeason) with the price a success sells for and which faces win or lose; "掷骰调味" there rolls.
  const col = el("div", "season-col"), btn = el("button", "btn red season-btn", t("seasonBtn", { used: dish.seasonUsed, max: SEASON_MAX }));
  btn.type = "button";
  btn.disabled = dish.seasonUsed >= SEASON_MAX || state.over || seasoning || !!dish.jarRetry;
  btn.onclick = () => askSeason(dish.id);
  col.appendChild(btn);
  box.append(dishFacts(dish, true), col);
  // the Flavor Infuser (the shrine, 12/15), once it is unlocked: a small "加风味" under the Season button (greyed, with the
  // reason, when it can't be used on this dish now). (Until 12/16 a third line under the dish's tastes: on the computer it
  // pushed a long name, wrapped in two, out of the top of the kitchen, and on a phone its tastes ran under Season.)
  const line = box.querySelector(".dish-facts");
  if (toolOwned("infuser") && line) {
    const why = infuseBlock(dish), add = el("button", "infuse-btn");
    add.type = "button";
    // (bigger, its own colour and today's uses like the Season button's: the user, 12/17 "加风味不够明显")
    add.append(gameIcon("infuser", "infuse-btn-icon"), el("span", "", t("infuseBtnN", { used: toolUsed("infuser"), max: TOOL_BY.infuser.uses })));
    add.disabled = !!why || state.over || seasoning || !!dish.jarRetry;
    add.title = why || t("infuseBtnTitle", { fee: TOOL_BY.infuser.fee });
    add.onclick = () => askInfuse(dish.id);
    col.appendChild(add);
  }
}
// "给这道菜调味？": what a success would make this dish sell for ("调味成功，售价变为 21 金币", "当前售价 13 金币 → 21
// 金币"), then the faces as dice and numbers (not colour alone): 3-6 win, 1-2 ruin it; 取消 | 掷骰调味. Only the roll
// uses one of the dish's seasoning chances.
function askSeason(dishId) {
  const dish = state.dishes.find(d => d.id === dishId);
  if (!dish || seasoning || state.over || dish.seasonUsed >= SEASON_MAX) return;
  hideDishTip();
  const r = recipeById(dish.recipeId), from = dish.price, to = from + seasonBonusFor(dish.seasonUsed + 1, from);
  const top = el("div", "season-ask-top"), words = el("div", "season-ask-words"), big = el("div", "season-ask-big");
  big.innerHTML = t("seasonWillBe", { to: "<b>" + to + "</b>" }); // (our own string, a number in it)
  words.append(big, el("div", "season-ask-from", t("seasonFromTo", { from, to })));
  top.append(dishArt(r, dish.q), words);
  const odds = (lo, hi, cls, key) => {
    const row = el("div", "season-odds " + cls), dice = el("span", "season-faces"), nums = [];
    for (let n = lo; n <= hi; n++) { const d = el("span", "die mini"); drawDie(d, n); dice.appendChild(d); nums.push(n); }
    row.append(dice, el("span", "", t(key, { faces: nums.join(t("listSep")) })));
    return row;
  };
  const body = el("div", "season-ask-body");
  body.append(top, odds(SEASON_MIN_ROLL, 6, "ok", "seasonOkFaces"));
  if (SEASON_MIN_ROLL > 1) body.appendChild(odds(1, SEASON_MIN_ROLL - 1, "bad", "seasonBadFaces"));
  if (toolOwned("jar")) body.appendChild(el("p", "season-jar-note", !Number.isFinite(jarCap(dish)) ? t("seasonJarNote", { fee: jarFee(1) }) // (12/15)
    : t(jarLeft(dish) > 0 ? "seasonJarNote3" : "seasonJarNoneLeft", { fee: jarFee(1), max: jarCap(dish), left: jarLeft(dish) }))); // (3★: 12/18)
  if (itemCount("seasonTicket") > 0) { // a lucky seasoning ticket (a bag reward, 12/15): this attempt succeeds for sure
    const tk = el("button", "btn gold season-ticket-btn");
    tk.type = "button";
    tk.append(gameIcon("seasonTicket", "season-ticket-icon"), el("span", "", t("ticketUse", { n: itemCount("seasonTicket") })));
    tk.onclick = () => { closeModal(); season(dish.id, { ticket: true }); };
    body.appendChild(tk);
  }
  showModal({ title: t("seasonAskTitle"), body, cardClass: "season-card", button: t("seasonRollBtn"), cancel: t("cancel"),
    onClick: () => season(dish.id) });
}
// The waiting customer this dish would earn the most from, and what one more successful seasoning would add there
// (null: nobody at the counter would take it)
function seasonOutlook(dish) {
  const takers = state.counter.filter(c => c && takesDish(dish, c));
  if (!takers.length) return null;
  const best = takers.reduce((a, c) => paymentFor(dish, c).total > paymentFor(dish, a).total ? c : a);
  const bonus = seasonBonusFor(dish.seasonUsed + 1, dish.price);
  const after = { ...dish, price: dish.price + bonus, seasonBonus: (dish.seasonBonus || 0) + bonus };
  return { cust: best, gain: paymentFor(after, best).total - paymentFor(dish, best).total };
}
// Picking a dish that seasoning would make sell for more (to a customer at the counter): its Season button glows once
// and "试试调味，让这道菜卖得更贵！" shows for a moment; once per dish, never blinking on (the user, 12/12). If one more
// success would earn nothing more from that customer (their budget is reached), "已达这位顾客的预算，继续调味不会增加菜钱"
// shows for a moment instead (again at each new price), and nothing glows.
const seasonNudged = new Set();
function nudgeSeason(dish) {
  if (!dish || dish.seasonUsed >= SEASON_MAX || seasoning || state.over) return;
  const out = seasonOutlook(dish);
  if (!out || out.gain <= 0) return; // (nobody at the counter would pay more for it: nothing to say; a price over a
  // budget is said by the customer in the serve picker, the user, 12/12 night)
  const key = "try:" + dish.id;
  if (seasonNudged.has(key)) return;
  const col = document.querySelector("#tray-detail .season-col"), btn = col && col.querySelector(".season-btn");
  if (!btn) return;
  seasonNudged.add(key);
  btn.classList.add("glow-once");
  const tip = el("p", "season-tip once", t("seasonTry"));
  col.appendChild(tip);
  setTimeout(() => tip.remove(), 2800);
}
// A successful seasoning, made plain on the tray (the user, 12/12: "成功后让加价明显发生"): the price in the dish's line
// runs from the old number to the new, "调味成功 · 售价 +4" rises over the dish, and the dish shines, with a little steam.
function showSeasoned(dish, from, bonus) {
  const num = selectedDish === dish.id && document.querySelector("#tray-detail .price-line b");
  if (num && fxOn()) {
    const to = dish.price, t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 600); num.textContent = Math.round(from + (to - from) * k); if (k < 1) requestAnimationFrame(step); };
    num.textContent = from;
    bumpEl(num);
    requestAnimationFrame(step);
  }
  const node = document.querySelector(`#tray .tray-dish[data-id="${dish.id}"]`);
  if (!node) return;
  node.classList.remove("seasoned"); void node.offsetWidth; node.classList.add("seasoned");
  setTimeout(() => node.classList.remove("seasoned"), 1700);
  const p = stageXY(node);
  const pop = el("div", "season-pop", t("seasonDone", { n: bonus }));
  pop.style.left = p.x + "px"; pop.style.top = (p.y - 58) + "px";
  $("fx").appendChild(pop);
  setTimeout(() => pop.remove(), 1900);
  if (!fxOn()) return;
  sparkle(p.x, p.y - 10, 10, 60);
  for (let i = 0; i < 2; i++) {
    const w = uiImg(D.ui.steam || "ui_steam.png", "season-steam s" + i);
    w.style.left = (p.x - 26 + i * 22) + "px"; w.style.top = (p.y - 46) + "px";
    $("fx").appendChild(w);
    setTimeout(() => w.remove(), 1500);
  }
}
function showDishTip(dish, node) {
  if (dragging) return;
  const tip = $("dish-tip");
  tip.innerHTML = "";
  tip.appendChild(dishFacts(dish));
  tip.classList.remove("hidden");
  const c = stageXY(node), half = node.offsetHeight / 2;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.round(Math.max(8, Math.min(STAGE_W - w - 8, c.x - w / 2))) + "px";
  tip.style.top = Math.round(c.y - half - h - 12) + "px";
}
function hideDishTip() { $("dish-tip").classList.add("hidden"); }
// Customers who would take this dish glow (dragged or selected): green = full price, yellow = less (80% / 70% / half).
// The user, 12/12 (no more green halo): the order slips a ready dish would serve get a line round them, a warm gold one
// at full price, a thin dark-ochre one at less (80% / 70% / half), none otherwise, like their Serve stamps; the
// customers themselves never glow. With a dish picked or dragged: for that dish only; else for the best ready dish.
function glowAcceptors(dish) {
  state.counter.forEach(c => {
    if (!c) return;
    let best = null;
    for (const d of dish ? [dish] : state.dishes) {
      if (!takesDish(d, c)) continue;
      const p = paymentFor(d, c);
      if (!best || p.mult > best.mult) best = p;
    }
    const slip = slipNodes.get(c.id), guest = guestNodes.get(c.id);
    if (slip) { slip.classList.toggle("glow-good", !!best && best.match); slip.classList.toggle("glow-half", !!best && !best.match); }
    if (guest) guest.classList.remove("glow-good", "glow-half");
  });
}
// A dish just cooked that an order takes at full price: that slip's gold line breathes twice, then stays still (the user,
// 12/12: "动态提示只在状态变化时出现"; never a steady blink, never the whole customer)
function flashOrdersFor(dish) {
  for (const c of state.counter) {
    if (!c || !takesDish(dish, c) || !paymentFor(dish, c).match) continue;
    const slip = slipNodes.get(c.id);
    if (!slip) continue;
    slip.classList.remove("flash-twice"); void slip.offsetWidth; slip.classList.add("flash-twice");
    setTimeout(() => slip.classList.remove("flash-twice"), 1600);
  }
}
// "+N" at the end of the tray: how many dishes are (partly) out of view. A click scrolls on to them (or back to
// the start once the end is reached); the mouse wheel scrolls the strip too.
function trayHidden() {
  const tray = $("tray"), box = tray.getBoundingClientRect();
  const kids = [...tray.querySelectorAll(".tray-dish")].map(n => n.getBoundingClientRect());
  return { right: kids.filter(r => r.right > box.right + 2).length, left: kids.filter(r => r.left < box.left - 2).length };
}
function updateTrayMore() {
  const more = $("tray-more"), h = trayHidden(), n = h.right || h.left;
  more.textContent = t("trayMore", { n });
  more.title = t("trayMoreTitle", { n });
  more.classList.toggle("back", !h.right && h.left > 0);
  more.classList.toggle("hidden", n === 0);
}
function scrollTray() {
  const tray = $("tray");
  if (trayHidden().right) tray.scrollBy({ left: tray.clientWidth * 0.8, behavior: "smooth" });
  else tray.scrollTo({ left: 0, behavior: "smooth" });
}

// ---------- serving from the order card (UI brief v2: merge-game style orders) ----------
// The Serve button at the bottom of each order card only shows what the payment rules (paymentFor) already
// say; it is redrawn after every move (a dish cooked, merged, seasoned or served, a customer in or out):
//   no ready dish they'd take (too few stars, or a Critic's refusal): no stamp;
//   the best one pays full price: red "Serve ✓", with "+N" when a dish also earns the full-match reward;
//   the best one has their taste but not the food they'd like (12/11 sheet: 80% / 70%): yellow "Serve 80%";
//   else (wrong taste, or a food they won't eat): yellow "Serve ½".
// Pressing it never picks a dish for you: one dish they'd take -> a confirmation with what they'd pay;
// several -> a picker: full price first, then 80% / 70%, then half price (the user, 12/12 night: a first-sale reward
// must not lift a dish that doesn't match above one that does), and within each, what it earns in all, best first.
// Identical dishes (same dish, stars, price and seasoning) are one choice, listed once with "×n" (two of the same are
// no real decision). Dragging a dish onto the customer still works the same.
const PAY_RANK = { full: 0, part: 1, half: 2 };
function serveOptions(c) {
  return state.dishes.filter(d => takesDish(d, c)).map(d => ({ dish: d, p: paymentFor(d, c) }))
    .sort((a, b) => PAY_RANK[a.p.level] - PAY_RANK[b.p.level] || b.p.total - a.p.total || b.p.mult - a.p.mult || a.dish.id - b.dish.id);
}
// A customer's reaction to the dish the player picked (the user, 12/12 night), in a speech bubble by their head, the
// same as a dragged dish's haggling (the user, 12/13: "谈价还价风味文字只能以气泡的形式出现在人物附近 不可以出现在订单上";
// it was written on their slip). Over their budget: "老板，便宜2金币呗！"; just at it (full price): one of the happy lines
// ("刚好花光，吃顿好的！"); too few stars: the stars they need instead ("这道才1★，我要2★！"), no haggling. Picking another
// dish changes it, un-picking hides it; the serve picker then spells the deal out ("菜价 9 → 按预算收 7 金币").
function pairHash(a, b) { return [...(a + "|" + b)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7); }
function updateSlipReactions() {
  const dish = glowDish(), layer = sayLayer(), here = new Set();
  for (const c of state.counter) {
    const slip = c && slipNodes.get(c.id), node = c && guestNodes.get(c.id);
    if (!slip || !node) continue;
    let bubble = layer.querySelector(`.say-bubble[data-cust="${c.id}"]`), text = "";
    if (dish) {
      const why = refusalOf(dish, c), budget = c.budget ?? budgetOf(c.type, c.minQ + 1);
      if (why === "stars") text = t("reactStars", { have: qName(dish.q), need: qName(c.minQ) });
      else if (!why) { // (the price with the markup for the food they'd like, after any discount: p.offer, as in the serve picker)
        const p = paymentFor(dish, c);
        if (p.offer > budget) text = t("reactHaggle", { gap: p.offer - budget });
        else if (p.offer === budget && p.level === "full") text = tPick("evenLines", pairHash(c.id, dish.id)); // (the same line for this pair)
      }
    }
    if (!text) { if (bubble) bubble.remove(); continue; }
    here.add(String(c.id));
    if (!bubble) {
      bubble = el("div", "say-bubble on-counter");
      bubble.dataset.cust = c.id;
      bubble.setAttribute("role", "status");
      layer.appendChild(bubble);
    }
    if (bubble.dataset.text !== text) { // (its "★" drawn as the game's star; it pops in again when it changes)
      bubble.dataset.text = text; bubble.textContent = ""; starred(bubble, text);
      bubble.style.animation = "none"; void bubble.offsetWidth; bubble.style.animation = "";
    }
    placeSayOnCounter(bubble, c);
  }
  // (a customer who left: their bubble goes too)
  layer.querySelectorAll(".say-bubble").forEach(b => { if (!here.has(b.dataset.cust)) b.remove(); });
}
// The user, 12/12 night ("对方想要高星级的菜但是我合成了一个一星的 他没有提醒我 只要在合成一个一星的就可以上菜了"): when no
// ready dish has the stars a customer needs, but one they would otherwise take is on the tray, their slip's Serve spot
// says how many more of it to make and merge ("再做1份合成"), or that merging the ones on the tray is enough ("合成后
// 上菜"); pressing it explains and picks that dish. Counted in 1★ dishes: a 2★ is two of them, a 3★ four.
function mergeHint(c) {
  if (!c || serveOptions(c).length) return null;
  let best = null;
  for (const d of state.dishes) {
    if (refusalOf(d, c) !== "stars" || refusalOf({ ...d, q: c.minQ }, c)) continue; // (they'd take it with the stars)
    const have = state.dishes.filter(x => x.recipeId === d.recipeId && x.q < c.minQ).reduce((s, x) => s + 2 ** x.q, 0);
    const n = Math.max(0, 2 ** c.minQ - have), p = paymentFor({ ...d, q: c.minQ }, c); // (what it would pay with the stars)
    const cand = { dish: d, recipe: recipeById(d.recipeId), n, rank: PAY_RANK[p.level], total: p.total };
    // the one that would pay best (full price first), then the fewest to make, then the most coins
    if (!best || cand.rank < best.rank || (cand.rank === best.rank && (n < best.n || (n === best.n && cand.total > best.total)))) best = cand;
  }
  return best;
}
function mergeHintText(c, h) {
  const v = { name: guestName(c), q: qName(c.minQ), n: h.n, dish: dishName(h.recipe),
    a: ingName(h.recipe.ingredients[0]), b: ingName(h.recipe.ingredients[1]) };
  return h.n ? t("mergeMoreTip", v) : t("mergeNowTip", v);
}
function updateServeButtons() {
  for (const c of state.counter) {
    const slip = c && slipNodes.get(c.id);
    const b = slip && slip.querySelector(".serve-stamp");
    if (!b) continue;
    const opts = serveOptions(c);
    const best = opts.reduce((a, o) => !a || o.p.mult > a.p.mult ? o : a, null);
    const hint = best ? null : mergeHint(c);
    // (no dish they'd take and no merge to suggest, but dishes on the tray: "查看菜品" opens the picker with every dish
    // and why they refuse it: the user, 12/13 "即使当前没有任何菜能卖，也可以通过「查看菜品」打开同一个列表")
    const kind = !best ? (hint ? "merge" : state.dishes.length ? "view" : "none") : best.p.level === "full" ? "good" : best.p.level;
    b.className = "serve-stamp " + kind;
    const text = b.querySelector(".stamp-text");
    text.innerHTML = "";
    const name = guestName(c);
    if (kind === "merge") {
      text.append(el("span", "", hint.n ? t("mergeMore", { n: hint.n }) : t("mergeNow")));
      b.title = mergeHintText(c, hint);
    } else if (kind === "good") {
      text.append(el("span", "", t("serveGood"))); // (just "上菜 ✓": the serve picker lists the rewards)
      const reward = Math.max(0, ...opts.map(o => o.p.reward));
      b.title = reward ? t("serveRewardTitle", { name, n: reward }) : t("serveGoodTitle", { name });
    } else if (kind === "part") {
      text.append(el("span", "", t("servePart", partVars(best.p))));
      b.title = t("servePartTitle", { name, ...partVars(best.p) });
    } else if (kind === "half") {
      // "半价上菜", as the picker's button, request or not. (From 12/14 night the slip said "普通上菜", the team's wording;
      // the user, 12/15: "不应该显示普通上菜" for a dish with neither the taste nor the food a Regular wanted, then, for a
      // customer whose request can be completed too, "也改回半价上菜".)
      text.append(el("span", "", t("serveHalf")));
      b.title = t("serveHalfTitle", { name });
    } else if (kind === "view") {
      text.append(el("span", "", t("serveView")));
      b.title = t("serveViewTitle", { name });
    } else b.title = "";
    b.disabled = kind === "none" || state.over;
  }
}
// UI brief v6 (14.13), v7 (14.16), the user's reference picture (12/11) and her table of 12/12 night: the question as
// the title, the customer's request (taste, foods, budget), then one card per dish they would take (full price first),
// then Cancel. Each card, three lines: the name in bold with its stars beside it; ✓ / ✗ for each thing they asked for
// and what they pay ("✓ 辣 · 全价"); then, small and quiet, the extras (full-match reward, what the liked food adds, the
// first sale's reward "首次出售 +5"). On the right the price this customer pays and the Serve button: green and solid
// at full price; otherwise a quiet cream button that says what happens ("半价上菜"), so five buttons don't all shout.
// The card's outline: green at full price, yellow at 80% / 70%, light brown at half. Every figure comes from
// paymentFor (12/11 sheet), which also pays the coins. Dishes they'd refuse are not listed.
// Every dish on the tray for this customer, identical ones (same dish, stars, price and seasoning) as one, in four groups
// (the user's table, 12/13: "按能不能卖、口味对不对来排，金额只在同组内决定顺序"): 1 they'd take it and it meets every demand
// (green), 2 they'd take it, their taste, another demand missed (amber), 3 they'd take it, the wrong taste (half price,
// beige), 4 they refuse it (last, faded, the reason on a dead button; too few stars first, as more stars would sell it).
// Within a group, the most coins first. Until then the picker listed only the dishes they'd take, by price level.
// two dishes the player can't tell apart: the same dish, stars, price, seasoning count and added tastes
function sameDish(a, b) {
  return a.recipeId === b.recipeId && a.q === b.q && a.price === b.price && a.seasonUsed === b.seasonUsed
    && dishTastes(a).join() === dishTastes(b).join();
}
function pickGroups(c) {
  const groups = [];
  for (const dish of state.dishes) {
    const g = groups.find(x => sameDish(x.dish, dish));
    if (g) { g.ids.push(dish.id); continue; }
    const p = paymentFor(dish, c), why = refusalOf(dish, c);
    const rank = why ? 4 : p.tasteOk && (!c.want || p.wantOk) && !p.disliked ? 1 : p.tasteOk ? 2 : 3;
    groups.push({ dish, p, why, rank, ids: [dish.id] });
  }
  const starsFirst = g => g.rank === 4 && g.why !== "stars" ? 1 : 0;
  return groups.sort((a, b) => a.rank - b.rank || starsFirst(a) - starsFirst(b) || b.p.total - a.p.total || a.dish.id - b.dish.id);
}
function pickRow(g, c, onServe) {
  const { dish, p } = g, r = recipeById(dish.recipeId), level = p.level, refused = g.rank === 4;
  const row = el("div", "pick-row haggle g" + g.rank + (g.tasting ? " tasting" : "") + (dishPicked && g.ids.includes(selectedDish) ? " selected" : ""));
  const info = el("div", "pick-info");
  const head = el("div", "pick-head");
  head.appendChild(el("span", "pick-name", dishName(r))); // (no ★ after the name since the user's notes, 12/12 night)
  if (g.ids.length > 1) head.appendChild(el("span", "pick-count", "×" + g.ids.length)); // (identical dishes, served one at a time)
  const checks = el("div", "pick-checks");
  const add = node => { if (checks.childNodes.length) checks.appendChild(el("span", "pick-dot", "·")); checks.appendChild(node); };
  const check = (ok, text) => {
    const n = el("span", "pick-check " + (ok ? "ok" : "no"));
    n.append(el("b", "", ok ? "✓" : "✗"), el("span", "", text));
    add(n);
  };
  if (g.tasting) { // (the request's own two conditions; the order's taste and foods don't apply to it)
    check(true, t("pickTastingNew"));
    check(true, t("pickTastingHas", { name: ingName(c.tasting.theme) }));
  } else {
    check(p.tasteOk, tasteName(c.taste));
    if (c.want) check(p.wantOk, ingName(c.want));
    if (c.dislike) check(!p.disliked, t(p.disliked ? "pickWith" : "pickWithout", { name: ingName(c.dislike) }));
  }
  info.append(head, checks);
  if (g.tasting) { // and what it brings besides coins
    const rw = el("div", "pick-tasting-reward");
    rw.append(gameIcon("bag"), el("span", "", t("pickTastingReward"))); // (a lucky bag since 12/15)
    info.appendChild(rw);
  } // (no 全价 / 八折 / 半价 after the checks since the user's reference picture, 12/12 night: the
  // button and the card's colour say it)
  if (refused) { // a dish they refuse: its checks, then why on a dead button; with the stars only short, how to sell it
    if (g.why === "stars" && !refusalOf({ ...dish, q: c.minQ }, c)) info.appendChild(el("div", "pick-upgrade", t("pickUpgrade", { n: c.minQ + 1 })));
    const why = el("button", "pick-btn refused", g.why === "stars" ? t("pickNeedStars", { n: c.minQ + 1 })
      : g.why === "dislike" ? t("pickRefDislike") : t("pickRefNeither"));
    why.type = "button";
    why.disabled = true;
    row.append(dishArt(r, dish.q), info, why);
    return row;
  }
  // outside, only what the order brings in ("本单到账 🪙22") and the button (the user's notes, 12/12 night: "金额拆分全部收进
  // '价格明细'"); the button says what happens, never a sum: 上菜, 八折卖出 or 半价上菜
  // (since the user's spec of 12/13: two lines level with the button, "菜价 🪙36" big and dark brown, the dish's price as
  // it stands, stars and seasoning in it; under it small "实际到账 58", the number green; it was "本单到账 🪙22")
  const price = el("div", "pick-price");
  const dishPrice = el("div", "pick-dish-price");
  dishPrice.append(el("span", "pick-price-label", t("pickPrice")), uiImg(D.ui.coin), el("b", "", dish.price));
  const got = el("div", "pick-got");
  got.append(el("span", "", t("pickTotal")), el("b", "", p.total));
  price.append(dishPrice, got);
  const btn = el("button", "pick-btn " + (g.tasting ? "good tasting" : level === "full" ? "good" : "soft"),
    g.tasting ? t("pickTastingServe") : level === "full" ? t("pickServe") : level === "part" ? t("servePart", partVars(p)) : t("serveHalf"));
  btn.type = "button";
  btn.onclick = onServe;
  row.append(dishArt(r, dish.q), info, price, btn);
  // under it, past a dashed line: over the customer's budget their haggling words ("老板，便宜点呗！我只有7金币。"), at it
  // (full price) a happy line; and on the right "价格明细 ▼" (▲ when open), folded. Open, a column on the right, one figure a
  // line, label left, value right (the user's second reference picture, 12/12 night): 菜品原价, 指定食材加价 (the rule's
  // standard amount), 八折 / 半价 X → Y, 预算封顶 19 → 16 (in the order they apply, see below), 全对奖励, 首卖奖励 (only
  // when there is one), and under a dashed line 本单到账 in green; no note under it ("按图就好"). The dish keeps its price on
  // the tray; only this sale is capped.
  // (no haggling or happy words on the card since 12/13, the user: "谈价还价风味文字只能以气泡的形式出现在人物附近": the customer
  // says them in a bubble at the counter when the dish is picked; the figures below still show the budget's cap)
  const bar = el("div", "pick-bargain");
  const toggle = el("button", "pick-detail-btn", t("priceDetail")), list = el("div", "pick-detail");
  // the bill (the user's spec, 12/13): 顾客支付 (菜品售价, 指定食材加价 in blue, the budget's cap and the discount as they
  // apply so it adds up, 菜钱小计), 系统奖励 (完美匹配, 首次出售 in gold-brown; left out with neither), a thin line and
  // 实际到账 in green. Figures from paymentFor, the same that are paid: price + markup, times the discount, rounded down,
  // then capped (the 12/13 smooth-unlock sheet; the older sheets capped first), is the subtotal; the bonuses come on top,
  // outside the budget.
  // Laid out left and right after the user's reference picture (12/13, "上菜界面应该是这样的设计 左右的"): 顾客支付 in the
  // left column, 系统奖励 in the right one (each under a pill), a thin line between them, and 实际到账 in a band across
  // the foot. With no bonus the right column says so ("无"), so the two halves keep their places.
  const line = (into, label, value, cls = "") => {
    const d = el("div", "pick-detail-row" + cls);
    d.append(el("span", "", label), el("b", "", value));
    into.appendChild(d);
  };
  const column = (cls, label) => {
    const col = el("div", "pick-detail-col " + cls);
    col.appendChild(el("div", "pick-detail-group", label));
    list.appendChild(col);
    return col;
  };
  const plus = isZh() ? "＋" : "+";
  const pay = column("pay", t("detailGroupPay"));
  line(pay, t("detailBase"), dish.price);
  if (p.markup) line(pay, t("detailMarkup"), plus + p.markup, " markup");
  // the discount and the budget's cut in the order they are applied (paymentFor's steps: since the 12/13 smooth-unlock
  // sheet, 八折 / 半价 first, then 预算封顶 if what is left is still over the budget)
  for (const s of p.steps || []) {
    const label = s.kind === "cap" ? t("detailCap") : s.kind === "part" ? t("detailPart", partVars(p)) : t("detailHalf");
    line(pay, label, s.from + " → " + s.to, " adjust");
  }
  line(pay, t("detailSubtotal"), p.pay, " subtotal");
  const bonus = column("bonus", t("detailGroupBonus"));
  if (p.reward) line(bonus, t("detailReward"), plus + p.reward, " bonus");
  if (p.discovery) line(bonus, t("detailFirst"), plus + p.discovery, " bonus");
  if (g.tasting) line(bonus, t("detailTastingReward"), t("detailTastingRewardValue"), " bonus tasting");
  if (!p.reward && !p.discovery && !g.tasting) bonus.appendChild(el("div", "pick-detail-none", t("detailNoBonus")));
  line(list, t("detailTotal"), p.total, " total");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  list.hidden = true;
  toggle.onclick = e => {
    e.stopPropagation();
    list.hidden = !list.hidden;
    toggle.setAttribute("aria-expanded", list.hidden ? "false" : "true");
    toggle.classList.toggle("open", !list.hidden);
  };
  bar.append(toggle, list);
  row.appendChild(bar);
  return row;
}
// the customer's request at the top of the picker, one row (the user's spec, 12/12 night: "左边看需求，右边看预算，下方选
// 菜"): on the left "顾客需求" (small, brown), the taste (big, in its colour) and, when there are any, "想吃：榴莲" and
// "不要：草莓" after thin bars; on the right the dish budget alone ("预算 7": "菜钱" dropped, the user, 12/12 night), level with them. When the row has no
// room for the foods, they go to a second line (a food starting a line loses its bar).
function pickRequest(c) {
  const box = el("div", "pick-request"), wants = el("div", "pick-req-wants");
  const taste = el("span", "pick-req-taste", tasteName(c.taste));
  taste.style.color = (D.tasteColors && D.tasteColors[c.taste]) || "";
  wants.append(el("span", "pick-req-title", t("pickRequest")), taste);
  if (c.want || c.dislike) {
    const foods = el("span", "pick-req-foods");
    if (c.want) foods.appendChild(el("span", "pick-req-food", t("slipLikes") + ingName(c.want)));
    if (c.dislike) foods.appendChild(el("span", "pick-req-food no", refusesDisliked(c) ? t("slipNo") + ingName(c.dislike)
      : t("pickHalfFood", { name: ingName(c.dislike) }))); // ("含草莓只付半价" for a Regular: 12/13 playtest)
    wants.appendChild(foods);
    // a food that starts a line has no bar before it (it starts a line when it begins below the one before it: sizes differ,
    // so a mere baseline shift is not a new line)
    requestAnimationFrame(() => {
      const parts = [taste, ...foods.children];
      for (let i = 1; i < parts.length; i++) parts[i].classList.toggle("line-start",
        parts[i].getBoundingClientRect().top >= parts[i - 1].getBoundingClientRect().bottom - 2);
    });
  }
  const budget = el("span", "pick-budget");
  budget.append(uiImg(D.ui.coin), el("span", "", t("pickBudget", { n: c.budget })));
  box.append(wants, budget);
  return box;
}
function closeModal() { modalQueue.shift(); openNextModal(); }
// opts.tasting: opened from the tasting request's own controls (the green pill "交委托菜 ›", the request card's "完成委托",
// the top bar's "等待上菜"): the window is titled "选一道菜完成委托" (the team's wording, 12/14 night) instead of
// "给 {name} 上哪道菜？" and lists only the request's dishes, without the usual order's section and the 二选一 note (the
// user, 12/15: "只留委托的菜"). Opened from the slip's stamp, or by a dish that completes the request dropped on the
// customer, it lists both, the request's first (二选一).
function serveClicked(custId, opts = {}) {
  const c = state.counter.find(x => x && x.id === custId);
  if (!c || state.over || seasoning || !state.dishes.length) return;
  const tGroups = tastingGroups(c); // (dishes that complete their tasting request: a section of their own, first)
  const forTasting = !!opts.tasting && tGroups.length > 0; // (none left to complete it: the usual window)
  if (!serveOptions(c).length && !tGroups.length) { // (the slip's merge hint: say it in full and pick that dish on the tray)
    const h = mergeHint(c);
    if (h) { toast(mergeHintText(c, h)); selectDish(h.dish.id); return; }
  } // (else, nothing they'd take: "查看菜品" opens the same list, every dish refused and why: the user, 12/13)
  hideDishTip();
  const groups = pickGroups(c);
  // the customer's spot is looked up again when the player answers; of identical dishes, the selected one goes
  const go = (g, mode) => {
    const slot = state.counter.findIndex(x => x && x.id === custId);
    if (slot >= 0) serve(g.ids.includes(selectedDish) ? selectedDish : g.ids[0], slot, mode);
  };
  // (the picker opens for one dish too: the user, 12/13 afternoon, "只剩一份菜可以上的时候也需要上菜按钮 点开的那个界面吧？";
  // a single dish at full price went straight to the customer for a few hours that day, from a playtest report)
  const body = el("div", "pick-body");
  const list = el("div", "pick-list");
  // a tasting request (the user's spec, 12/13 evening): its dishes first, under their own heading, then the usual order's;
  // a dish good for both is in both, and its button says which one it is settled as (二选一, never both). Opened for the
  // request (forTasting), its section alone, with no note.
  if (tGroups.length) {
    list.appendChild(pickSection(t("pickTastingHead", { name: ingName(c.tasting.theme) }), forTasting ? "" : t("pickOrNote"), true));
    for (const g of tGroups) list.appendChild(pickRow(g, c, () => { closeModal(); go(g, "tasting"); }));
    if (!forTasting) list.appendChild(pickSection(t("pickOrderHead")));
  }
  if (!forTasting) for (const g of groups) list.appendChild(pickRow(g, c, () => { closeModal(); go(g); }));
  body.append(pickRequest(c), list);
  // the customer's type beside their name, the same ink stamp as on their slip (the user, 12/12 night: "上菜的界面需要显示
  // 这个顾客的类型")
  const titleNode = () => {
    const f = document.createDocumentFragment(), [pre, post] = t("pickTitle", { name: "\u0000" }).split("\u0000");
    const stampEl = el("span", "type-stamp pick-type", typeStampName(c.type));
    stampEl.style.color = typeStampColor(c.type);
    stampEl.title = typeName(c.type);
    f.append(pre, guestName(c), stampEl, post);
    return f;
  };
  showModal({ title: forTasting ? t("pickTitleTasting") : t("pickTitle", { name: guestName(c) }),
    titleNode: forTasting ? null : titleNode, body, compact: true, picker: true, button: t("cancel"), buttonClass: "gold" });
}
// After every move: the order cards' buttons, the glow for the selected dish, and the cards' fit in the scene.
function refreshOrders() {
  sizeSlips();
  updateServeButtons();
  glowAcceptors(glowDish());
  updateSlipReactions();
  for (const [id, node] of guestNodes) {
    const c = state.counter.find(x => x && x.id === id);
    if (c) { fitGuest(node, c); fitSlip(slipNodes.get(id)); }
  }
}

// (The kitchen row's "today" chalkboard of UI brief 12/10, coins earned today and customers still to serve, gave its
// place to the God of Food's shrine on 12/15 night: the user, "食神的位置是代替原来菜板右边的那个小画板". The day and the
// customers left are in the top bar; the day's takings in its summary.)

// ---------- restaurant scene ----------
// Customers are kept as persistent nodes (not redrawn every render) so they can
// walk in through the door to their counter spot, and walk out after paying.
const WALK_MS = 800;       // must match the .guest "left" transition in style.css (1.6 s until 12/10: shorter wait)
const ARRIVAL_GAP_MS = 700; // customers arriving together come in one after another
const DOOR_X = 6;          // % from the left: where customers enter (the door's middle, measured when it is drawn)
const EXIT_X = 112;        // % from the left: off-screen right, where they leave
const guestNodes = new Map(); // customer id -> DOM node
let nextArrivalAt = 0;

const DOOR_AREA = 16;      // % on the left kept clear for the door; spots share the rest
// Behind the counter the spots stay within the drawn counter (up to a little before counterRightX), so
// nobody's legs show past its end.
function slotX(slot) {
  const end = behindCounter() ? Math.min(100, (D.ui.counterRightX ?? 100) - 4) : 100;
  const door = portrait ? sceneUi("doorArea") ?? DOOR_AREA : DOOR_AREA;
  return door + (slot + 0.5) / COUNTER_SLOTS * (end - door);
}
function doorX() {
  const door = $("door"), w = $("scene").clientWidth;
  return door && w ? (door.offsetLeft + door.offsetWidth / 2) / w * 100 : DOOR_X;
}

function createGuest(c, slot) {
  if (!c.look) c.look = pickLook(c.type);
  const ct = D.customerTypes[c.type];
  const node = el("div", "guest walking");
  node.style.left = doorX() + "%";
  artCss(node.style, "--pic", c.look); // for the counter's shadow on them (style.css)
  placeGuest(node, c);
  const body = el("div", "body");
  body.appendChild(artEl(c.look, typeName(c.type), ct.color, 0, !lookName(c.look)));
  node.append(body);
  setFace(node, c, "wait"); // UI brief v7 (15.2): the waiting face; the others are loaded now so they swap at once
  for (const mood of ["happy", "disgust"]) { const pre = new Image(); pre.onerror = () => smallLost(pre.src); pre.onload = () => smallSeen(pre.getAttribute("src")); pre.src = artPath(faceFile(c.look, mood)); }
  makeDropTarget(node, d => d.kind === "dish", d => dropServe(c.id, d.id), d => markMatch(slipNodes.get(c.id), c, d));
  return node;
}

// ---------- order slips (UI brief v5, Feier's chosen style) ----------
// Each order is a paper slip clipped with a clothespin to one red string across the top of the scene (the
// "order rail"): all at the same height, over their counter spot (not over the head, so a classmate's height
// doesn't move it), tilted a little for a handmade feel. The art has no text; the game writes on it:
//   red band: the name, handwritten and large, and the customer type as a rubber stamp in the type's colour;
//   then "Wants: <taste>" handwritten, the food they'd like, the food they won't eat struck through in red pen;
//   then the minimum stars as hand-drawn stars, and the budget (coin + number, never handwritten);
//   at the bottom the Serve stamp (red = a dish matches, yellow = half price, none = no dish has their stars);
//   on the folded corner, ↻ to swap the customer, with its cost.
// Served: a "Served" stamp lands on the slip, then it tears off and flies away. A new customer: a new slip
// slides down onto the string. A dish dragged over a slip or its customer serves the same way.
const slipNodes = new Map(); // customer id -> slip node
function spriteStyle(name) {
  const s = D.ui.sprites[name], [W, H] = D.ui.sheetSizes[s.sheet], [x, y, w, h] = s.rect;
  return { backgroundRepeat: "no-repeat",
    backgroundSize: `${W / w * 100}% ${H / h * 100}%`,
    backgroundPosition: `${w < W ? x / (W - w) * 100 : 0}% ${h < H ? y / (H - h) * 100 : 0}%` };
}
function sprite(name, cls) {
  const n = el("span", "sprite " + (cls || ""));
  Object.assign(n.style, spriteStyle(name));
  artCss(n.style, "background-image", D.ui[D.ui.sprites[name].sheet]);
  return n;
}
// a rubber stamp: the red stamp art (tinted to another hue if given) with words on it
function stamp(cls, text, shape = "stampRect") {
  const n = el("span", "stamp " + cls);
  n.append(sprite(shape, "stamp-ink"), el("span", "stamp-text", text));
  return n;
}
function hueOf(hex) { // 0-360, for tinting the red stamp to a customer type's colour
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function slipTilt(id) { return ((id * 37) % 9 - 4) / 2; } // -2° ... +2°, the same for a customer every time
function createSlip(c, slot) {
  const slip = el("div", "slip waiting");
  slip.style.left = slotX(slot) + "%";
  slip.style.setProperty("--tilt", slipTilt(c.id) + "deg");
  const pin = uiImg(D.ui.clothespin, "pin");
  const paper = el("div", "slip-paper");
  slip.append(paper, pin);
  fillSlip(slip, c);
  makeDropTarget(slip, d => d.kind === "dish", d => dropServe(c.id, d.id), d => markMatch(slip, c, d));
  return slip;
}
function fillSlip(slip, c) {
  const paper = slip.querySelector(".slip-paper");
  paper.innerHTML = "";
  // the slip picture and its shadow on a layer of their own (text inside a filtered element can fail to draw)
  paper.appendChild(el("div", "slip-art"));
  // UI brief v7 (14.15): the rows stack from the top, 6px apart, with no empty row between them: the name with the
  // type stamp, "Wants: <taste>", the foods (the one they'd like and the one they won't eat, on one line; no line
  // when they have neither), the stars with the budget. The Serve stamp is at the bottom, beside the curled corner.
  const rows = el("div", "slip-rows");
  const head = el("div", "slip-head");
  const name = el("div", "slip-name", guestName(c)); // (a name too long for the row is drawn smaller: fitSlip)
  // 14.17: the customer type as a rectangular ink stamp, the word written across it in the type's stamp colour
  const type = el("span", "type-stamp", typeStampName(c.type));
  type.style.color = typeStampColor(c.type);
  type.title = typeName(c.type);
  head.append(name, type);
  // the taste in its own colour, underlined in red pen
  const wants = el("div", "slip-line slip-wants match m-taste");
  const taste = el("span", "slip-taste", tasteName(c.taste));
  taste.style.color = (D.tasteColors && D.tasteColors[c.taste]) || "";
  wants.append(el("span", "slip-label", t("slipWants")), taste);
  rows.append(head, wants);
  if (c.want || c.dislike) {
    const foods = el("div", "slip-line slip-foods");
    // the food they'd like, with the full-match reward it brings with their taste on a little gold coin ("+6"; 12/11
    // sheet: FULL_MATCH_REWARD_<tier>); the tooltip also gives the price markup and what missing it costs
    if (c.want) {
      const reward = econFor("FULL_MATCH_REWARD", c, 0), miss = Math.round(econFor("MISSING_INGREDIENT_MULTIPLIER", c, 1) * 100);
      const like = el("span", "slip-like match m-want");
      like.title = t("wantRewardTitle", { name: ingName(c.want), taste: tasteName(c.taste), r: reward,
        m: econFor("INGREDIENT_MATCH_MARKUP", c, 0), miss: miss >= 100 ? t("wantMissFull") : t("wantMissPct", partVars(miss)) });
      like.append(el("span", "slip-label", t("slipLikes")), fitArt(ingredientArt(c.want))); // (just what they'd like: no coin)
      foods.appendChild(like);
    }
    // the food they won't eat, faded, one red pen line through it (a Food Critic refuses a dish with it)
    // ("不要：" on every slip: a Regular's read "含🍓半价" for a few hours on 12/13, then the user: "这里只显示想吃和不要的食材
    // 含半价这三个字删除"; the tooltip says what it costs: half for a Regular, a refusal from a Food Critic)
    if (c.dislike) {
      const no = el("span", "slip-no food-no match m-dislike");
      no.title = t(refusesDisliked(c) ? "dislikeRefuseTitle" : "dislikeTitle", { name: ingName(c.dislike) });
      no.setAttribute("aria-label", no.title);
      const food = el("span", "no-food");
      food.appendChild(fitArt(ingredientArt(c.dislike)));
      no.append(el("span", "slip-label", t("slipNo")), food);
      foods.appendChild(no);
    }
    rows.appendChild(foods);
  }
  const needs = el("div", "slip-needs");
  // the minimum stars, then the budget
  const stars = el("span", `slip-stars q${c.minQ + 1} match m-stars`);
  stars.title = t("minQuality", { q: qName(c.minQ) });
  // the minimum stars as that many hand-drawn stars, no number and no "+" (the user, 12/12 night: "订单上只用星星的数量来表明
  // 几星级")
  for (let i = 0; i <= c.minQ; i++) stars.appendChild(sprite("penStar", "pen-star"));
  const budget = el("span", "slip-budget");
  budget.title = t("budgetTitle", { n: c.budget });
  budget.append(uiImg(D.ui.coin), el("span", "", c.budget));
  needs.append(stars, el("span", "needs-dot", "·"), budget);
  rows.appendChild(needs);
  // (no full-match reward on the slip, the user, 12/12 night: "订单上不要显示全对奖励了"; the serve picker says what it is
  // and what sets it off, and the liked food's tooltip too)
  // the Serve slot at the bottom: a flat ink stamp when a ready dish fits (updateServeButtons), else empty
  const slot = el("div", "serve-slot");
  const serveBtn = el("button", "serve-stamp none");
  serveBtn.type = "button";
  serveBtn.appendChild(el("span", "stamp-text"));
  serveBtn.onclick = e => { e.stopPropagation(); serveClicked(c.id); };
  slot.appendChild(serveBtn);
  paper.append(rows, slot);
  // swapping (14.12): the paper's own curled corner with ↻ on it, and next to it what a swap costs (14.15: "Free
  // swap" / "Swap: 2 coins", no longer by the budget) (updateRefreshButtons)
  slip.classList.toggle("has-swap", refreshEnabled());
  if (refreshEnabled()) {
    const swap = el("button", "swap-corner");
    swap.type = "button";
    swap.onclick = e => { e.stopPropagation(); refreshCustomer(c.id); };
    paper.appendChild(swap);
  }
  const done = stamp("served-stamp", t("servedStamp"), "stampRound");
  done.appendChild(el("span", "served-n"));
  paper.appendChild(done);
}
function typeStampColor(type) {
  return ((D.ui && D.ui.typeStampColors) || {})[type] || D.customerTypes[type].color;
}
// UI brief v7 (14.15): every slip is the same size (style.css #order-rail: --w x --h, the slip picture drawn as a
// 9-slice at --k), hangs from the string and must end SLIP_HEAD_GAP px above the tallest classmate's head; the
// scene is set up so that it does (data/game_data.js sceneBgSize, counterTopY). Should it ever not, every slip is
// drawn smaller alike (--fit on the rail), never the customers.
const SLIP_HEAD_GAP = 8, SLIP_TOP = 132, SLIP_BOTTOM = 124; // the picture's see-through margin above and below the paper (px of 1402)
function sizeSlips() {
  const rail = $("order-rail"), h = $("scene").clientHeight;
  rail.style.removeProperty("--fit");
  if (!behindCounter() || !h) return;
  const cs = getComputedStyle(rail), num = (v, d) => parseFloat(cs.getPropertyValue(v)) || d;
  const railY = num("--rail-y", 20), H = num("--h", 240), k = num("--k", .13);
  const line = h * (sceneUi("counterTopY") ?? 66) / 100;
  const looks = (D.customerLooks || []).length ? D.customerLooks : Object.values(D.customerTypes).map(x => x.art);
  const head = Math.min(...looks.map(look => { const c = { look }, f = figureOf(c); return line - (f.waist - f.top) * 340 * guestSize(c); }));
  const top = railY - k * SLIP_TOP, paper = H - k * SLIP_BOTTOM + 4; // +4: the tilt
  const fit = (head - SLIP_HEAD_GAP - top) / paper;
  if (fit < 1) rail.style.setProperty("--fit", Math.max(.6, fit).toFixed(3));
}
// The name is as big as its row allows next to the type stamp (the user, 12/11 night: narrower slips): a long one,
// like "Yuchen Wang", is drawn smaller until it fits, never below 22px (18px at 1600x950, the brief's minimum).
// (14.8's own size per slip is gone: see sizeSlips.)
function fitSlip(slip) {
  if (!slip) return;
  slip.style.removeProperty("--fit");
  const name = slip.querySelector(".slip-name");
  if (!name) return;
  name.style.fontSize = "";
  if (name.scrollWidth > name.clientWidth + 1) {
    const size = parseFloat(getComputedStyle(name).fontSize);
    name.style.fontSize = Math.max(22, Math.floor(size * name.clientWidth / name.scrollWidth * 10) / 10) + "px";
  }
  // the lines are centred (style.css); the Serve stamp sits in the middle of the room left of the swap price (of the
  // whole slip when swapping is off)
  const slot = slip.querySelector(".serve-slot");
  if (!slot) return;
  const stampW = slot.offsetWidth, pad = portrait ? 16 : 27; // (style.css .slip-paper's side padding)
  const swap = slip.querySelector(".swap-corner"), cost = swap && swap.querySelector(".swap-cost");
  const limit = cost ? swap.offsetLeft + cost.offsetLeft - 10 : slip.offsetWidth - pad;
  slot.style.left = Math.round(Math.max(pad, pad + (limit - pad - stampW) / 2)) + "px";
}
// The string across the top, with a knot at each end (drawn once).
function drawRail() {
  const rail = $("order-rail");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  line.setAttribute("class", "rail-string");
  line.setAttribute("viewBox", "0 0 1000 20");
  line.setAttribute("preserveAspectRatio", "none");
  line.innerHTML = '<path d="M0 8 Q500 14 1000 8" stroke="#5E1208" stroke-width="7" fill="none" vector-effect="non-scaling-stroke"/>'
    + '<path d="M0 8 Q500 14 1000 8" stroke="#D7262E" stroke-width="4" fill="none" vector-effect="non-scaling-stroke"/>';
  rail.append(line, sprite("knotLeft", "rail-knot left"), sprite("knotRight", "rail-knot right"));
}
// While a dish is dragged over a customer or their slip, tick what it matches (stars, taste, ingredient),
// grey out what it misses, and mark in red too few stars (they'd refuse it) or an ingredient they won't eat.
function markMatch(node, c, drag) {
  const dish = drag.kind === "dish" && state.dishes.find(d => d.id === drag.id);
  if (!dish || !node) return;
  const r = recipeById(dish.recipeId);
  const set = (sel, ok) => { const n = node.querySelector(sel); if (n) { n.classList.toggle("ok", ok); n.classList.toggle("no", !ok); } };
  set(".m-stars", dish.q >= c.minQ);
  set(".m-taste", dishTastes(dish).includes(c.taste));
  set(".m-want", !!c.want && r.ingredients.includes(c.want));
  set(".m-dislike", !(c.dislike && r.ingredients.includes(c.dislike)));
  haggleBubble(c, dish);
  node.classList.add("drop-ok");
  clearTimeout(markMatch.timer); // the slip's highlight goes when the dish leaves it (no dragleave on a moved node)
  markMatch.timer = setTimeout(() => { if (!dragging) node.classList.remove("drop-ok"); }, 400);
}

function walkIn(node, slot, slip) {
  const now = Date.now();
  const delay = Math.max(0, nextArrivalAt - now);
  nextArrivalAt = now + delay + ARRIVAL_GAP_MS;
  node.style.opacity = "0";
  setTimeout(() => {
    // the door swings open with a bell as the customer steps in; their slip slides down onto the string
    const door = $("door");
    door.classList.add("open");
    sfx.bell();
    setTimeout(() => door.classList.remove("open"), 1100);
    node.style.opacity = "";
    node.style.left = slotX(slot) + "%";
    if (slip) { slip.classList.remove("waiting"); slip.classList.add("arriving"); }
    setTimeout(() => {
      node.classList.remove("walking"); node.classList.add("arrived");
      if (slip) { slip.classList.remove("arriving"); slip.classList.add("arrived"); }
      serveTipWhenReady();
    }, WALK_MS);
  }, delay + 30);
}

// The 上菜 tip ("点订单上的「上菜」…") points at an order's 上菜 stamp, so it opens once a dish is ready and an order on the
// string would take one: a first dish cooked before anyone came in waits for the customer (night of 12/13: on a phone it
// opened over an empty counter, its point on the tray)
const SERVE_STAMP_SEL = "#order-rail .slip.arrived .serve-stamp:not(.none)";
function serveTipWhenReady() {
  if (state.dishes.length && document.querySelector(SERVE_STAMP_SEL)) showTip("serve", [[SERVE_STAMP_SEL, "below"], ["#tray-area", "above"]]);
}

function walkOut(node, leave) {
  // UI brief v7 (15.3): no lines or speech bubbles; a served customer reacts with their face (happy after any
  // successful serve, since 12/12 night) for about 1.2 s, with the coins above them, then walks off
  if (leave && leave.face) setFace(node, leave.cust, leave.face);
  if (leave && leave.mood) node.classList.add(leave.mood);
  node.classList.remove("arrived", "drop-ok", "glow-good", "glow-half");
  node.style.pointerEvents = "none"; // no longer at the counter: nothing can be dropped on them
  // the face stays in full view for 1.2 s; then they go as before: fade out and walk off to the right
  setTimeout(() => {
    node.classList.add("leaving");
    setTimeout(() => {
      node.classList.remove("happy", "meh");
      node.classList.add("walking");
      node.style.left = EXIT_X + "%";
      setTimeout(() => node.remove(), WALK_MS);
    }, 950);
  }, leave && leave.face ? FACE_MS : 0);
}
const FACE_MS = 1200; // UI brief v7 (15.2): how long a customer shows their reaction face
// The slip goes with its customer: served -> the "Served" stamp lands, then the slip tears off and flies
// away; swapped or the shop closing -> it slides back up.
function leaveSlip(slip, leave) {
  slip.classList.remove("waiting", "arriving", "arrived", "drop-ok", "glow-good", "glow-half");
  if (leave && leave.kind === "served") {
    slip.querySelector(".served-n").textContent = "";
    slip.classList.add("served");
    setTimeout(() => slip.classList.add("torn"), 450);
    setTimeout(() => slip.remove(), 1500);
  } else {
    slip.classList.add("lifted");
    setTimeout(() => slip.remove(), 600);
  }
}

// Customers behind the counter (GAME_DATA.ui.customersBehindCounter, UI brief 12/10): each stands so the
// countertop line (counterTopY) cuts them at the waist, whatever their height, so short classmates still
// show above it. null: the old way (everyone's feet on the floor line, set in style.css).
function behindCounter() { return !!D.ui.customersBehindCounter && $("scene").classList.contains("full-bg"); }
// Behind the counter (GAME_DATA.ui.customersBehindCounter, UI brief 12/10) every classmate stands so that the
// countertop line (counterTopY) cuts them at the waist, using where the figure is in their own picture
// (classmateFigures), so they all stand alike whatever their height or the room around them in the picture
// (the user, 12/10: "人物模型有点怪 站的不一致"). They are drawn bigger there (customerScale, UI brief v2). Their
// order slips are made to end above their heads (fitSlip), so nobody is drawn smaller for them (UI brief v6, 14.8).
function figureOf(c) {
  const key = c.look.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/^customer_/i, "").toLowerCase();
  return Object.assign({ top: 0.02, waist: 0.76 }, D.classmateFigureDefault, (D.classmateFigures || {})[key]);
}
function guestSize(c) {
  // (a tall phone's taller counter, a phone held sideways: fitStage)
  const key = land ? "landCustomerScale" : portrait && $("stage").classList.contains("roomy") ? "roomyCustomerScale" : "customerScale";
  return lookSize(c.look) * (behindCounter() ? (sceneUi(key) || sceneUi("customerScale") || 1) : 1);
}
function placeGuest(node, c) {
  if (!behindCounter()) { // on the floor in front of the counter, as before
    node.style.setProperty("--size", lookSize(c.look));
    node.style.bottom = "";
    delete node.dataset.head;
    return;
  }
  const h = $("scene").clientHeight || 676, line = h * (sceneUi("counterTopY") ?? 66) / 100, f = figureOf(c);
  const tall = 340 * guestSize(c);
  node.style.setProperty("--size", tall / 340);
  node.style.setProperty("--cut", Math.round(f.waist * tall) + "px"); // the counter's edge, from the picture's top
  node.style.setProperty("--shade", Math.round(Math.min(60, tall * .14)) + "px"); // its shadow on them: 60px on a computer,
  // in proportion on a phone, where they are drawn half as big (it covered a third of them there: night of 12/13)
  node.style.bottom = Math.round(h - line - (1 - f.waist) * tall) + "px";
  node.dataset.head = Math.round(line - (f.waist - f.top) * tall); // the top of the hair, from the scene's top
}
function fitGuest(node, c) { placeGuest(node, c); }
// The counter scene: the diner background art; without it, the top of the cover as the back
// wall above a drawn counter and floor. With the art, the counter's front is drawn a second time
// over the customers (#counter-front: the same picture, clipped from the countertop line down,
// between counterLeftX and counterRightX), and the ready dishes stand on that line.
function loadSceneArt() {
  const bg = new Image();
  bg.onload = () => {
    const scene = $("scene"), front = $("counter-front");
    for (const n of [$("scene-bg"), front]) {
      n.style.backgroundImage = `url("${artPath(D.ui.sceneBg)}")`;
      n.style.backgroundSize = sceneUi("sceneBgSize") || "cover";
      n.style.backgroundPosition = `center ${sceneUi("sceneBgY")}`;
    }
    const top = sceneUi("counterTopY") ?? 66, left = D.ui.counterLeftX ?? 2, right = D.ui.counterRightX ?? 98;
    front.style.clipPath = `inset(${top}% ${100 - right}% 0 ${left}%)`;
    scene.style.setProperty("--counter-top", top + "%");
    scene.style.setProperty("--counter-left", left + "%");
    scene.style.setProperty("--counter-right", right + "%");
    scene.classList.add("full-bg");
    scene.classList.toggle("behind-counter", !!D.ui.customersBehindCounter);
    // customers already standing there move to the new line (and within the counter)
    for (const [id, node] of guestNodes) {
      const slot = state.counter.findIndex(x => x && x.id === id);
      if (slot < 0) continue;
      fitGuest(node, state.counter[slot]);
      if (node.classList.contains("arrived")) node.style.left = slotX(slot) + "%";
      if (slipNodes.has(id)) slipNodes.get(id).style.left = slotX(slot) + "%";
    }
  };
  bg.onerror = () => { if (!artRetry(bg)) loadCoverWall(); }; // (a smaller copy that failed: the original, not the drawn wall)
  if (D.ui.sceneBg) bg.src = artPath(D.ui.sceneBg); else loadCoverWall();
}
function loadCoverWall() {
  const img = new Image();
  img.onload = () => {
    const wall = $("scene-wall");
    wall.style.backgroundImage = `url("${artPath(D.ui.cover)}")`;
    // show the image from the top down to coverWallFraction of its height
    const h = wall.offsetWidth * img.naturalHeight / img.naturalWidth;
    wall.style.backgroundSize = `100% ${h}px`;
    wall.style.height = Math.round(h * D.ui.coverWallFraction) + "px";
    $("scene-counter").style.top = wall.style.height;
    wall.classList.add("has-art");
  };
  img.onerror = () => artRetry(img);
  img.src = artPath(D.ui.cover);
}

const leaveText = new Map(); // customer id -> how they leave: { kind: served / swap / closed, mood, face }

function renderCounter() {
  const present = new Set();
  state.counter.forEach((c, slot) => {
    if (!c) return;
    present.add(c.id);
    if (!guestNodes.has(c.id)) {
      const node = createGuest(c, slot), slip = createSlip(c, slot);
      guestNodes.set(c.id, node);
      slipNodes.set(c.id, slip);
      $("guests").appendChild(node);
      $("order-rail").appendChild(slip);
      walkIn(node, slot, slip);
    }
    fitGuest(guestNodes.get(c.id), c);
  });
  for (const [id, node] of guestNodes) {
    if (!present.has(id)) {
      const leave = leaveText.get(id);
      guestNodes.delete(id);
      walkOut(node, leave);
      const slip = slipNodes.get(id);
      if (slip) { slipNodes.delete(id); leaveSlip(slip, leave); }
      leaveText.delete(id);
    }
  }
  renderTastingMarks(); // (a tasting request: the pill under the slip, the bulb by the head)
}

// The small bell + die in the corner. Hidden once today's customers are served.
function renderRollArea() {
  $("bell-area").classList.toggle("hidden", (state.servedToday >= CUSTOMERS_PER_DAY || state.over) && !customerRolling);
  const btn = $("roll-btn");
  const full = !state.counter.includes(null);
  btn.disabled = !canRollCustomer();
  btn.classList.toggle("ready", canRollCustomer());
  $("roll-label").textContent = !customerRolling && arrivalsLeft() === 0 ? t("allArrived", { n: MAX_ARRIVALS })
    : full && !customerRolling ? t("counterFull")
    : state.shopOpen || DAYTIME_MARKUP <= 0 ? t("rollCustomer") : t("openShop");
  drawRollCaption();
}

// Market stall (UI brief v6, 14.4): today's foods stand on the boards of the market shelf, each with a paper price
// tag hanging from the board under it (name; coin + price) and a "×N" badge with how many are left today. Today's
// known recipe (MARKET_KNOWN_RECIPE_GUARANTEE) comes first: its two tags glow gold, with a "+" between them and a
// ribbon with the dish under them (playtest 12/9: players didn't understand the old "Safe pick" tag).
const SHELF_ROW = 4; // foods on one board of the market shelf
function renderShop() {
  const shop = $("shop");
  shop.innerHTML = "";
  const anchor = state.marketAnchor && recipeById(state.marketAnchor);
  const pairOffers = anchor ? state.market.filter(m => m.anchor) : [];
  let pair = null, pairTitle = "";
  const items = []; // what stands on the shelf, in order: { node, span } (the known-recipe pair takes 2 places)
  // the foods you have none of (the user, 12/12 night: "每日市场会高亮你食材柜里没有的食材"): a warm halo behind the food
  // and its name marked as with a highlighter, while there is any left to buy. Food on its way (Jay) and the wok's two
  // count as had.
  const had = new Set([...state.inventory, ...state.pot.filter(Boolean)].map(i => i.type));
  if (pairOffers.length === 2) {
    pairTitle = t("pairTitle", { a: ingName(pairOffers[0].type), b: ingName(pairOffers[1].type), dish: dishName(anchor) });
    pair = el("div", "crate-pair");
    const ribbon = el("div", "pair-tag");
    ribbon.append(dishArt(anchor), el("span", "", t("pairTag")));
    pair.append(ribbon, el("div", "pair-plus", "+"));
    items.push({ node: pair, span: 2 });
  }
  for (const offer of state.market) {
    const info = D.ingredients[offer.type];
    const soldOut = offer.stock <= 0;
    const now = marketPrice(offer.type), up = now > info.price;
    const missing = !soldOut && !had.has(offer.type);
    const crate = el("button", "crate" + (soldOut ? " sold-out" : "") + (missing ? " missing" : ""));
    crate.dataset.type = offer.type;
    crate.title = `${ingName(offer.type)} · ${tasteName(info.taste)}` + (missing ? " · " + t("notInPantry") : "");
    // the food on the board, with how many are left
    const pic = el("div", "crate-pic");
    pic.appendChild(fitArt(ingredientArt(offer.type)));
    if (offer.stock !== Infinity && !soldOut) {
      pic.appendChild(el("div", "crate-count" + (offer.stock === 1 ? " low" : ""), "×" + offer.stock));
    }
    // its price tag: the name, then the coin and the price (the morning price crossed out once the shop is open)
    const tag = el("div", "price-tag");
    const name = el("div", "tag-name");
    name.appendChild(el("span", "", ingName(offer.type))); // (a span: the highlighter follows each line of a long name)
    tag.appendChild(name);
    const price = el("div", "tag-price" + (up ? " up" : ""));
    price.appendChild(uiImg(D.ui.coin));
    if (up) price.appendChild(el("s", "", info.price));
    price.appendChild(el("b", "", now));
    tag.appendChild(price);
    if (!(pair && offer.anchor) && offer.fresh && !info.start) { // a newly unlocked food on its first market day
      tag.appendChild(el("div", "crate-tag new", t("newTag")));
    }
    if (soldOut) tag.appendChild(stamp("sold-stamp", t("soldOut")));
    crate.append(pic, tag);
    if (offer.stock !== Infinity) crate.title += " · " + (soldOut ? t("soldOut") : t("stockLeft", { n: offer.stock }));
    if (up) crate.title += " · " + t("priceUp", { was: info.price, now, pct: MARKUP_PCT });
    if (pair && offer.anchor) crate.title += "\n" + pairTitle;
    // (not enough coins: greyed but still clickable, so a try says so and can start the figurines' noCoins line; 12/17
    // evening, the testers: the button was disabled, so that line could never come)
    crate.disabled = state.over || soldOut;
    crate.classList.toggle("poor", !soldOut && state.coins < now);
    crate.setAttribute("aria-disabled", !soldOut && state.coins < now ? "true" : "false");
    crate.onclick = () => buy(offer.type);
    if (pair && offer.anchor) pair.appendChild(crate); else items.push({ node: crate, span: 1 });
  }
  // UI brief v6: the shelf has 2 boards, SHELF_ROW foods a board; a market of more than 8 (late in the game) puts 5
  // smaller ones on a board, so it stays 2 boards high
  const places = items.reduce((n, it) => n + it.span, 0), perRow = places > 2 * SHELF_ROW ? SHELF_ROW + 1 : SHELF_ROW;
  shop.classList.toggle("tight", perRow > SHELF_ROW);
  shop.style.setProperty("--per-row", perRow); // (the rows start where a full board's foods would: style.css .shelf-row)
  const rows = [];
  let row = null, used = 0;
  for (const it of items) {
    if (!row || used + it.span > perRow) { row = el("div", "shelf-row"); rows.push(row); used = 0; }
    row.appendChild(it.node);
    if (it.node === pair) row.classList.add("has-pair");
    used += it.span;
  }
  if (!rows.length) rows.push(el("div", "shelf-row"));
  for (const r of rows) { r.appendChild(sprite("shelfBoard", "shelf-board")); shop.appendChild(r); }
  shop.append(sprite("shelfPost", "shelf-post left"), sprite("shelfPost", "shelf-post right"));
  const open = state.shopOpen && DAYTIME_MARKUP > 0;
  $("market-sign").classList.toggle("open", open);
  $("shop-note").textContent = DAYTIME_MARKUP <= 0 ? (marketLimited() ? t("marketNote") : t("marketAll"))
    : open ? t("marketDaytime", { pct: MARKUP_PCT }) : t("marketMorning");
  $("market-panel").title = (marketLimited()
    ? t("marketInfo", { slots: econ("MARKET_SLOTS_PER_DAY", 6), stock: stockPerType() }) : t("marketAll")) +
    (DAYTIME_MARKUP > 0 ? " " + t("marketPriceInfo", { pct: MARKUP_PCT }) : "");
}

function toast(msg, bad = false, ms = 2600) {
  const n = starred(el("div", "toast" + (bad ? " bad" : "")), msg); // (a "★" is the game's star: the user, 12/12 night)
  if (ms !== 2600) n.style.animationDuration = ms + "ms"; // (a longer one: the bags' hint, 12/18)
  $("toasts").appendChild(n);
  setTimeout(() => n.remove(), ms);
}

// ---------- setup ----------

// Scale the 1920x1080 stage to fit the window, centered.
// The window's size from the visual viewport: on a phone, window.innerWidth can report a page zoomed out to fit the
// stage's 1920px (before it is scaled), which left the game a thin strip or off the screen.
function fitStage() {
  const stage = $("stage"), vv = window.visualViewport;
  const vw = vv ? vv.width * vv.scale : window.innerWidth, vh = vv ? vv.height * vv.scale : window.innerHeight;
  const was = portrait, wasLand = land;
  // a phone held sideways, or any window this low and wide (the user, 12/13: "移动端横屏你也做一下适配吧"; the desktop
  // stage was drawn a third its size there): the phone's own parts, side by side (style.css #stage.land), on a stage
  // LAND_H tall and as wide as the window's shape. It counts as the phone layout (portrait) everywhere else.
  land = vw >= vh * 0.82 && vh < LAND_MAX_VH;
  portrait = vw < vh * 0.82 || land; // taller than wide: a phone held upright, a tablet standing
  STAGE_W = land ? Math.max(LAND_MIN_W, Math.round(LAND_H * vw / vh)) : portrait ? PORTRAIT_W : 1920;
  STAGE_H = land ? LAND_H : portrait ? Math.max(PORTRAIT_MIN_H, Math.round(PORTRAIT_W * vh / vw)) : 1080;
  stage.classList.toggle("portrait", portrait);
  stage.classList.toggle("land", land);
  // the bell: in the scene's corner on the desktop stage; on a phone, in the bar under the kitchen beside the two tabs,
  // where it covers no customer and a thumb reaches it
  const bell = $("bell-area"), home = portrait ? $("bottom-tabs") : $("scene");
  if (bell && home && bell.parentElement !== home) home.appendChild(bell);
  // the price list's button: beside the market's sign on the computer (the user's picture, 12/13 evening); a phone has no
  // sign (its tab says 今日市场), so there it sits in the market's top right corner
  const prices = $("price-list-btn"), pricesHome = portrait ? $("market-panel") : $("market-sign");
  if (prices && pricesHome && prices.parentElement !== pricesHome) pricesHome.appendChild(prices);
  stage.style.width = STAGE_W + "px";
  stage.style.height = STAGE_H + "px";
  stage.style.setProperty("--stage-h", STAGE_H + "px"); // (style.css: the recipe book's height on a phone)
  // the counter scene's height on a phone, and on a tall one ("roomy") the order slips' (style.css #stage.portrait.roomy)
  // (below 90px more the bigger slips would not fit above the heads: the phone layout stays as it was)
  const room = portrait && !land ? Math.min(PORTRAIT_SCENE_GROW, STAGE_H - PORTRAIT_SCENE_FROM) : 0, extra = room >= 90 ? room : 0;
  const rowWas = stage.style.getPropertyValue("--scene-row") + (land ? "land" : "");
  stage.style.setProperty("--scene-row", PORTRAIT_SCENE + extra + "px");
  const rail = $("order-rail");
  if (land) {
    // sideways: the kitchen, tabs and market or pantry in a column on the right (45% of the stage, 520-700px, and the
    // counter keeps at least 690px, room for three 200px slips), the counter on the left, as tall as the stage under the
    // top bar; its slips as wide as its three spots allow (31% of its width apart), the bigger ("roomy") ones from 222px
    const right = Math.max(520, Math.min(700, STAGE_W - 748, Math.round(STAGE_W * .45)));
    const slipW = Math.max(200, Math.min(250, Math.floor((STAGE_W - 58 - right) * .31) - 6));
    stage.style.setProperty("--land-right", right + "px");
    rail.style.setProperty("--w", slipW + "px");
    stage.classList.toggle("roomy", slipW >= 222);
    if (slipW >= 222) rail.style.setProperty("--h", "290px"); else rail.style.removeProperty("--h");
  } else {
    rail.style.removeProperty("--w");
    stage.classList.toggle("roomy", extra > 0);
    if (extra) rail.style.setProperty("--h", Math.round(206 + extra * .6) + "px");
    else rail.style.removeProperty("--h");
  }
  stageScale = Math.min(vw / STAGE_W, vh / STAGE_H);
  stage.style.setProperty("--px", (1 / stageScale).toFixed(4) + "px"); // one screen pixel (the day's summary is sized in them)
  viewW = vw;
  stage.style.transform = `scale(${stageScale})`;
  stage.style.left = (vw - STAGE_W * stageScale) / 2 + "px";
  stage.style.top = (vh - STAGE_H * stageScale) / 2 + "px";
  if ((portrait !== was || land !== wasLand || rowWas !== stage.style.getPropertyValue("--scene-row") + (land ? "land" : "")) && state) relayout();
  if (!$("modal").classList.contains("hidden") && modalQueue[0] && modalQueue[0].fit) modalQueue[0].fit();
  // (no more "把手机竖过来玩吧" for a phone held sideways: it has a layout of its own since 12/13, above)
  document.body.classList.remove("sideways");
}
let rotateDismissed = false; // "仍然横着玩" (the sideways hint, unused since the sideways layout of 12/13)
// The layout changed (a phone turned, a window resized across the line): the scene's picture, where the customers stand
// and how big the slips are follow, then everything is drawn again.
function relayout() {
  loadSceneArt();
  render();
  fitPantry(true);
  if (tipActive) drawTip();
}

// UI brief v6: the panels are things in the restaurant. Their pictures go into CSS variables (style.css uses
// them), so the one-file version can carry them inside the page like every other picture.
function applyPanelArt() {
  const style = $("stage").style;
  for (const [name, key] of [["--panel-frame", "panelFrame"], ["--tray-art", "dishTray"],
    ["--chalkboard", "chalkboard"], ["--price-tag", "priceTag"], ["--order-slip", "orderSlip"], ["--menu-paper", "menuPaper"]]) {
    if (D.ui[key]) artCss(style, name, D.ui[key]);
  }
  if (D.ui.stove) setArt($("stove-img"), D.ui.stove);
  if (D.ui.tastingIcon && $("tasting-status-icon")) setArt($("tasting-status-icon"), D.ui.tastingIcon);
  if (D.ui.shrine && $("shrine-icon")) setArt($("shrine-icon"), D.ui.shrine); // (the shrine's two buttons, 12/15)
  if (D.ui.shrine && $("shrine-spot-img")) setArt($("shrine-spot-img"), D.ui.shrine);
  $("stage").classList.toggle("framed", !!D.ui.panelFrame);
  $("stage").classList.toggle("tag-art", !!D.ui.priceTag);
}
// ----- developer mode (12/17 night, the user: "自己玩的时候能导出所有步骤来分析吗 能不能有个开发者模式") -----
// Off for players. On and off: five quick taps on the day counter (within 3 s), or ?dev=1 / ?dev=0 in the address (kept in
// localStorage, like the language). While it is on, a DEV button by the top bar's buttons opens a card with the game so far
// (day, coins, recipes, today's customers, steps), the latest steps, and:
//  - 下载 JSON: one file with every step and this game's whole save (its state without the log, which is the steps);
//  - 下载表格: the steps as a CSV table (Excel opens it: UTF-8 with a BOM), one row a step;
//  - 复制 JSON: the same JSON copied (in a page that may not download or copy, it is shown in a box to copy by hand);
//  - 导入存档: such a JSON (or a plain save) pasted or picked as a file, to play on from it; a game that had been lost goes
//    back to the moment before its end, and the loss check waits for the next move, so that moment can be looked at again
//    (a won game can't be loaded).
// The steps are the game's own log (state.log, also in the save): each with its day, time, action and what happened, and
// since 12/17 night the coins after it; the loss check's hints are steps too ("hint").
const DEV_KEY = "wk_dev";
let devMode = false;
let devHoldCheck = false; // (loading a lost game back: the loss check waits for the next move, so that moment can be looked at)
function devInit() {
  try {
    const q = new URLSearchParams(location.search).get("dev");
    if (q === "1" || q === "0") localStorage.setItem(DEV_KEY, q);
    devMode = localStorage.getItem(DEV_KEY) === "1";
  } catch (e) { devMode = false; }
  $("dev-btn").hidden = !devMode;
  let taps = [];
  $("stat-day").addEventListener("click", () => {
    const now = Date.now();
    taps = [...taps.filter(x => now - x < 3000), now];
    if (taps.length < 5) return;
    taps = [];
    devMode = !devMode;
    try { localStorage.setItem(DEV_KEY, devMode ? "1" : "0"); } catch (e) {}
    $("dev-btn").hidden = !devMode;
    toast(t(devMode ? "devOn" : "devOff"));
  });
  $("dev-btn").addEventListener("click", () => { if (state && devMode && !busyNow()) showDev(); });
}
// a step as one line: its number, day, local time, action, coins after it, and what happened
function devTime(iso) {
  const d = new Date(iso), p = n => String(n).padStart(2, "0");
  return isNaN(d) ? "" : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function devDetails(l) {
  const { day, time, action, coins, ...rest } = l;
  return Object.entries(rest).filter(([, v]) => v !== "" && v !== null && v !== undefined)
    .map(([k, v]) => k + "=" + (typeof v === "object" ? JSON.stringify(v) : v)).join("; ");
}
function devLine(l, i) {
  const more = devDetails(l);
  return `${i + 1}. D${l.day} ${devTime(l.time).slice(11)} ${l.action}${l.coins !== undefined ? " · " + l.coins + "¢" : ""}${more ? " · " + more : ""}`;
}
function devJson() {
  const { log, ...st } = state;
  return JSON.stringify({ game: "Weirdo Kitchen", exportedAt: new Date().toISOString(), lang: isZh() ? "zh" : "en",
    day: state.day, coins: state.coins, over: !!state.over, recipes: knownInPool() + "/" + state.poolRecipes.length,
    steps: log, save: { v: SAVE_VERSION, savedAt: Date.now(), nextId, state: st } }, saveReplacer, 1);
}
function devCsv(log = state.log) {
  const cell = v => { const s = v === undefined || v === null ? "" : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [["#", "day", "time", "time_utc", "action", "coins", "details"]];
  log.forEach((l, i) => rows.push([i + 1, l.day, devTime(l.time), l.time, l.action, l.coins, devDetails(l)]));
  return "﻿" + rows.map(r => r.map(cell).join(",")).join("\r\n");
}
function devFileName(ext) {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `weirdo-kitchen-day${state.day}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${ext}`;
}
function devDownload(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = el("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(t("devDownloaded", { name }));
}
// copy: the text into the box, selected, copied; where the page may not copy, the box stays for copying by hand
function devCopy(text, box) {
  box.hidden = false;
  box.value = text;
  box.focus();
  box.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  if (ok) return toast(t("devCopied"));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast(t("devCopied")), () => toast(t("devCopyFail"), true));
  else toast(t("devCopyFail"), true);
}
function showDev() {
  showModal({ cardClass: "tool-card dev-card", custom: done => {
    const f = document.createDocumentFragment(), log = state.log || [];
    f.appendChild(el("h1", "tc-title", t("devTitle")));
    f.appendChild(el("p", "tc-line dev-sum", t("devSummary", { day: state.day, coins: state.coins, found: knownInPool(), total: state.poolRecipes.length,
      served: state.servedToday, per: CUSTOMERS_PER_DAY, n: log.length }) + (state.over ? " · " + t("devOver") : "")));
    f.appendChild(el("p", "tc-step", t("devStepsHead", { n: Math.min(log.length, 300) })));
    const list = el("pre", "dev-steps", log.length ? log.slice(-300).map((l, i) => devLine(l, log.length - Math.min(log.length, 300) + i)).join("\n") : t("devNoSteps"));
    f.appendChild(list);
    const box = el("textarea", "dev-box");
    box.readOnly = true;
    box.hidden = true;
    const row1 = cardButtons([[t("devJson"), "red", () => devDownload(devFileName("json"), devJson(), "application/json")],
      [t("devCsv"), "gold", () => devDownload(devFileName("csv"), devCsv(), "text/csv;charset=utf-8")],
      [t("devCopy"), "cream", () => devCopy(devJson(), box)]]);
    const row2 = cardButtons([[t("devImport"), "cream", () => { done(); showDevImport(); }],
      [t("devTurnOff"), "cream", () => { done(); devMode = false; try { localStorage.setItem(DEV_KEY, "0"); } catch (e) {} $("dev-btn").hidden = true; toast(t("devOff")); }],
      [t("devClose"), "red", done]]);
    row1.classList.add("dev-btns");
    row2.classList.add("dev-btns");
    f.append(row1, box, el("p", "tc-note", t("devNote")), row2);
    setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0);
    return f;
  } });
}
function showDevImport() {
  showModal({ cardClass: "tool-card dev-card", custom: done => {
    const f = document.createDocumentFragment();
    f.appendChild(el("h1", "tc-title", t("devImportTitle")));
    f.appendChild(el("p", "tc-note dev-import-note", t("devImportHint")));
    const box = el("textarea", "dev-box dev-paste");
    box.placeholder = "{ … }";
    const file = el("input");
    file.type = "file";
    file.accept = ".json,application/json,text/plain";
    file.hidden = true;
    file.onchange = () => {
      const x = file.files && file.files[0];
      if (!x) return;
      const r = new FileReader();
      r.onload = () => { box.value = String(r.result || ""); };
      r.readAsText(x);
    };
    f.append(box, file);
    f.appendChild(cardButtons([[t("devImportFile"), "cream", () => file.click()], [t("devBack"), "cream", () => { done(); showDev(); }],
      [t("devImportGo"), "red", () => { const lost = /"over":\s*true/.test(box.value), day = devImport(box.value);
        if (day === null) toast(t("devImportBad"), true); else toast(t(lost ? "devImportedLost" : "devImported", { day })); }]]));
    return f;
  } });
}
// a JSON from 下载 JSON / 复制 JSON (or a plain save) -> that game, played on from where it was; null: not one of ours
function devImport(text) {
  let data;
  try { data = JSON.parse(text, saveReviver); } catch (e) { return null; }
  const src = data && typeof data === "object" && data.save && typeof data.save === "object" ? data.save : data;
  if (!src || typeof src !== "object" || !src.state || typeof src.state !== "object") return null;
  const st = { ...src.state }, save = { ...src, state: st };
  st.log = Array.isArray(st.log) ? st.log.slice() : Array.isArray(data.steps) ? data.steps.slice() : [];
  const lost = !!st.over;
  if (lost) { // a game that had ended: back to the moment before its end (a won one can't be played on)
    const end = [...st.log].reverse().find(l => l && l.action === "game_end");
    if (end && end.kind === "win") return null;
    st.over = false;
    while (st.log.length && st.log[st.log.length - 1] && st.log[st.log.length - 1].action === "game_end") st.log.pop();
  }
  if (!Number.isFinite(save.savedAt)) save.savedAt = Date.now();
  if (!saveFits(save)) return null;
  modalQueue.length = 0;
  $("modal").classList.add("hidden");
  hideDishTip();
  stuckFollow = null;
  if (!saveOn) leaveTitle();
  devHoldCheck = lost;
  try { loadGame(save); } finally { devHoldCheck = false; }
  logAction("dev_import", { exportedAt: (data && data.exportedAt) || "", lost });
  lastSave = null;
  saveGame();
  return state.day;
}

function initStaticText() {
  document.title = t("title");
  document.documentElement.lang = isZh() ? "zh-CN" : "en";
  $("pantry-title").textContent = t("pantry");
  $("pot-hint").textContent = t("potHint");
  $("cook-btn").textContent = t("cook");
  $("recipe-btn").title = t("recipeBookHint");
  $("price-list-btn").textContent = t("priceListBtn");
  $("price-list-btn").title = t("priceListHint");
  $("rotate-text").textContent = t("rotateHint");
  $("rotate-anyway").textContent = t("rotateAnyway");
  $("home-label").textContent = t("homeBtn");
  $("home-btn").title = t("homeTitle");
  $("tray-title").textContent = t("trayTitle");
  $("tray-hint").textContent = t("trayHint");
  $("shop-title").textContent = t("shop");
  drawTitle();
  $("stat-day").title = t("statDay");
  $("stat-left").title = t("statLeft");
  $("coin-stat").title = t("statCoins");
  $("help-btn").setAttribute("aria-label", t("helpLabel"));
  $("help-btn").title = t("helpLabel");
  $("dev-btn").title = t("devBtnTitle");
  for (const b of [$("sound-btn"), $("title-sound-btn")]) { b.setAttribute("aria-label", t("soundLabel")); b.title = t("soundLabel"); }
  for (const b of [$("lang-btn"), $("title-lang-btn")]) {
    b.textContent = t("langButton");
    b.setAttribute("aria-label", t("langLabel"));
    b.title = t("langLabel");
  }
  setArt($("coin-icon"), D.ui.coin);
  setArt($("wok-img"), D.ui.wokSide || D.ui.wok);
  setArt($("flame-img"), D.ui.flame);
  document.querySelectorAll("#steam img").forEach(img => setArt(img, D.ui.steam));
  setArt($("awning-img"), D.ui.awning);
}

function init() {
  initStaticText();
  // Wok spots: drop a food in, click to send it back to the pantry.
  document.querySelectorAll(".pot-slot").forEach(slotNode => {
    const slot = +slotNode.dataset.slot;
    makeDropTarget(slotNode,
      d => d.kind === "stack",
      d => { const item = onHand().find(i => i.type === d.type && i.q === d.q); if (item) putInPot(item.id, slot); });
    slotNode.addEventListener("click", () => removeFromPot(slot));
  });
  $("cook-btn").addEventListener("click", cook);
  $("recook-btn").addEventListener("click", recook);
  $("wok").addEventListener("click", e => { if (cookAnim && !e.target.closest(".pot-slot")) cookAnim.finish(); });
  $("recipe-btn").addEventListener("click", () => showRecipeBook());
  // the God of Food's shrine (12/15): on the page with something new (12/16, the user: "红点应该直接跳转"), else where it
  // was last left (showShrine)
  for (const id of ["shrine-btn", "shrine-spot"]) if ($(id)) $(id).addEventListener("click", () => {
    if (busyNow() || !state || state.over) return;
    showShrine();
  });
  $("price-list-btn").addEventListener("click", () => showPriceList());
  $("home-btn").addEventListener("click", goHome);
  $("rotate-anyway").addEventListener("click", () => { rotateDismissed = true; document.body.classList.remove("sideways"); });
  $("tray-more").addEventListener("click", scrollTray);
  $("tray").addEventListener("scroll", () => { hideDishTip(); requestAnimationFrame(updateTrayMore); }, { passive: true });
  $("tray").addEventListener("wheel", e => { // a mouse wheel scrolls the strip sideways
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $("tray").scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  $("help-btn").addEventListener("click", showHowTo); // (the same 怎么玩 as the cover's, since 12/12 night: "改，也打开它")
  $("roll-btn").addEventListener("click", () => rollForCustomer());
  for (const b of [$("lang-btn"), $("title-lang-btn")]) b.addEventListener("click", () => setLang(isZh() ? "en" : "zh"));
  const soundBtns = [$("sound-btn"), $("title-sound-btn")]; // (the game's and the cover's, always alike)
  for (const b of soundBtns) {
    b.classList.toggle("muted", sfx.muted);
    b.addEventListener("click", () => { const m = sfx.toggle(); for (const x of soundBtns) x.classList.toggle("muted", m); });
  }
  $("start-btn").addEventListener("click", startClicked);
  devInit();
  $("new-btn").addEventListener("click", askNewGame);
  $("howto-btn").addEventListener("click", showHowTo);
  $("clears-btn").addEventListener("click", showClears);
  window.addEventListener("resize", () => { fitStage(); if (tipActive) nextTipReposition(); });
  if (window.visualViewport) visualViewport.addEventListener("resize", () => { fitStage(); if (tipActive) nextTipReposition(); });
  document.addEventListener("click", e => { // the tap a browser may send at the end of a finger drag
    if (Date.now() < swallowClickUntil) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  // a finger held on a picture would open the phone's own menu (save the picture...): not in the game
  $("stage").addEventListener("contextmenu", e => { if (NO_HOVER || touchDrag) e.preventDefault(); });
  for (const b of document.querySelectorAll("#bottom-tabs .bottom-tab")) b.addEventListener("click", () => setBottomTab(b.dataset.tab));
  // closing or hiding the page: save now
  const saveNow = () => saveGame();
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNow(); });
  fitStage();
  loadSceneArt();
  applyPanelArt();
  drawRail();
  drawCover();
  if (document.fonts) document.fonts.ready.then(() => { if (state) { renderCounter(); refreshOrders(); fitPantry(true); } }); // (names and the pantry fitted in the real font)
  newGame(); // a fresh game waits behind the title screen (not saved until the player leaves it)
}

// ---------- the cover (the user's reference pictures, 12/17) ----------
// The counter scene's own room (ui.coverBg), the title logo (ui.titleLogo; "Weirdo Kitchen" in the display font if it is not
// set or does not load) and the kitchen's wok on the counter (ui.coverWok) with the bun God of Food (ui.shrineGod) rising out
// of it (the user: "锅子出来的可以是包子神"; no classmates, no foods): the wok is drawn twice, the bun between, the front copy cut
// to the bowl below its rim, so he sits in the wok. A golden glow and swirl behind him, steam and sparkles round him; one fair
// lantern at the top left on a phone. Still (no bob, steam or twinkle) with reduced motion or __noFx. (The classmates
// around the round table, the mystery dish and Jay riding past a window were the cover until 12/17.)
function drawCover() {
  const cover = $("cover"), pot = $("cover-pot");
  cover.classList.toggle("still", !fxOn() || reducedMotion());
  setArt($("cover-bg"), D.ui.coverBg || D.ui.sceneBg);
  setArt($("cover-lantern"), D.ui.coverLantern || "ui_fair_lantern.png");
  pot.innerHTML = "";
  const steam = el("div", "cover-steam");
  for (let i = 0; i < 3; i++) steam.appendChild(uiImg(D.ui.steam || "ui_steam.png", "s" + i));
  const wok = D.ui.coverWok || D.ui.wokSide || "ui_wok_side.png";
  const god = uiImg(D.ui.shrineGod || "ui_shrine_god.png", "cv-god");
  god.alt = "";
  pot.append(el("i", "cv-glow"), el("i", "cv-swirl"), el("b", "cv-q", "?"), steam, uiImg(wok, "cv-pan"), god, uiImg(wok, "cv-pan front"));
  for (let i = 0; i < 5; i++) pot.appendChild(el("span", "cover-spark k" + i));
  const title = $("cover-title");
  title.textContent = "Weirdo Kitchen";
  title.classList.remove("has-logo"); // (not "logo": the phone layout hides the top bar's .logo)
  if (D.ui.titleLogo) {
    const logo = uiImg(D.ui.titleLogo);
    logo.alt = "Weirdo Kitchen";
    logo.onload = () => { title.textContent = ""; title.appendChild(logo); title.classList.add("has-logo"); };
  }
}

// ---------- title screen (the user, 12/12 night) ----------
// 开始营业 with no game saved, else 继续营业 with the real progress under it ("第25天 · 菜谱70/88"); under them 怎么玩 |
// 通关记录, and 新游戏 while a game is saved (it asks before replacing that game; the clear records stay). Language and
// sound at the top right; at the foot, what is kept where.
function saveProgress(st) {
  return { n: st.day, found: st.knownRecipes.filter(id => st.poolRecipes.includes(id)).length, total: st.poolRecipes.length };
}
function drawTitle() {
  const save = readSave();
  $("start-btn").textContent = t(save ? "continueShop" : "startShop");
  $("title-progress").textContent = save ? t("titleProgress", saveProgress(save.state)) : "";
  $("new-btn").classList.toggle("hidden", !save);
  $("new-btn").textContent = t("newGame");
  $("howto-btn").textContent = t("howToPlay");
  $("clears-btn").textContent = t("clearsBtn");
  $("save-note").textContent = storageWorks() ? t("titleSaveNote") : "";
}
function startClicked() {
  const save = readSave();
  leaveTitle();
  if (save) loadGame(save); else newGame();
}
// 新游戏 over a saved game: say what it replaces, start only on yes
function askNewGame() {
  const save = readSave();
  if (!save) return startClicked();
  goModal({ cardClass: "ask-card", custom: () => {
    const f = document.createDocumentFragment(), row = el("div", "ask-row");
    const no = el("button", "btn cream", t("cancel")), yes = el("button", "btn red", t("newYes"));
    no.type = yes.type = "button";
    no.onclick = () => closeModal();
    yes.onclick = () => { closeModal(); leaveTitle(); newGame(); };
    row.append(no, yes);
    f.append(el("h1", "", t("newTitle")), el("p", "ask-line", t("newLine", saveProgress(save.state))), row);
    return f;
  } });
}
// 怎么玩 (from the cover): the goal and the moves of this version in a few lines; OK goes back to the cover
// 怎么玩 (the user's four reference pictures, 12/12 night): the title; four tabs down the left (开始营业 | 做菜探索 |
// 接待顾客 | 调味与打烊), the chosen one on a beige pill with a red bar; on the right that page's heading and three or four
// rows, each a picture from the game's own art (the user: "根据已有的素材来制作就好"), a bold title and two lines; then
// 返回游戏. The page area keeps one size, so changing tabs never moves the card; only the page scrolls. A short screen
// draws the card smaller (fitCardU); on a phone the tabs sit in two rows over the page.
let howPage = 0;
function showHowTo() {
  howPage = 0;
  showModal({ cardClass: "how-card", custom: () => buildHowTo(), fit: fitHowTo }); // (from the cover and from the game's "?")
}
function fitHowTo() {
  const card = $("modal-card");
  if (!card.classList.contains("how-card")) return;
  const page = card.querySelector(".how-page"), hint = () => page && page.dispatchEvent(new Event("scroll")); // (its "more" hint)
  if ($("stage").classList.contains("portrait")) { card.style.removeProperty("--u"); return hint(); } // (the page scrolls there)
  card.style.maxHeight = "none"; // (measured at its full size)
  fitCardU("how-card", 48);
  card.style.maxHeight = "";
  hint();
}
function buildHowTo() {
  const pages = S.howPages || LANGS.en.howPages;
  const all = document.createDocumentFragment(), wrap = el("div", "how-wrap"), tabs = el("div", "how-tabs"), page = el("div", "how-page");
  tabs.setAttribute("role", "tablist");
  // when the page runs on below the card's foot (a small phone), its foot fades and says so (12/13 playtest at 320x568:
  // the words were cut off above 返回游戏, with nothing to say there was more)
  const more = el("p", "how-more", t("howMore"));
  more.setAttribute("aria-hidden", "true");
  const hint = () => page.classList.toggle("more", page.scrollTop + page.clientHeight < page.scrollHeight - 6);
  page.addEventListener("scroll", hint, { passive: true });
  const draw = () => {
    tabs.innerHTML = "";
    pages.forEach((pg, i) => {
      const b = el("button", "how-tab" + (i === howPage ? " on" : ""), pg.tab);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", i === howPage ? "true" : "false");
      b.onclick = () => { if (howPage !== i) { howPage = i; draw(); } };
      tabs.appendChild(b);
    });
    const pg = pages[howPage];
    page.innerHTML = "";
    page.scrollTop = 0;
    page.classList.toggle("hero", !!pg.head);
    // (the shrine's page, the user's reference picture of 12/16: its picture and a big red title over a line, no heading)
    const fill = s => String(s).replaceAll("{day}", econ("FAIR_FIRST_DAY", 5)).replaceAll("{figs}", figAll().length);
    if (pg.head) {
      const hero = el("div", "how-hero"), top = el("div", "how-hero-top"), sub = el("p", "how-hero-sub");
      top.append(howIcon(pg.head.icon), el("h2", "how-hero-title", pg.head.title));
      boldParts(sub, fill(pg.head.sub));
      hero.append(top, sub);
      page.appendChild(hero);
    } else page.appendChild(el("h2", "how-head", pg.tab));
    for (const it of pg.items) {
      const row = el("div", "how-row"), words = el("div", "how-words");
      words.appendChild(el("h3", "how-title", it.title));
      for (const line of it.lines) {
        const p = el("p", "how-text" + (line.c ? " " + line.c : ""));
        boldParts(p, fill(line.t ?? line));
        words.appendChild(p);
      }
      row.append(howIcon(it.icon), words);
      page.appendChild(row);
    }
    page.appendChild(more);
    requestAnimationFrame(hint);
  };
  draw();
  wrap.append(tabs, page);
  const back = el("button", "btn red how-back", t("howBack"));
  back.type = "button";
  back.onclick = () => closeModal();
  all.append(el("h1", "how-main", t("howToPlay")), wrap, back);
  return all;
}
// "**88**" in the words: a bold 88; "==福袋==" gold and "!!红点!!" red (the shrine's page, 12/16); a "★" is drawn as the
// slips' star (the user, 12/12 night)
function boldParts(node, text) {
  String(text).split(/(\*\*.+?\*\*|==.+?==|!!.+?!!)/).forEach(part => {
    if (!part) return;
    const m = part.match(/^(\*\*|==|!!)(.+)\1$/);
    if (!m) { starred(node, part, "how-pen-star"); return; }
    node.appendChild(starred(m[1] === "**" ? el("b") : el("span", m[1] === "==" ? "how-gold" : "how-red"), m[2], "how-pen-star"));
  });
}
// Words with every "★" drawn as the slips' pen star, the game's own star (the user, 12/12 night: "星星的那个黑字用我们游戏里
// 的星星标记", then the unlock pop-up's "送你 1 份 1★ 海苔"): pop-ups and tips write stars the way the game draws them.
function starred(node, text, cls = "pen-star") {
  String(text).split("★").forEach((w, i) => {
    if (i) node.appendChild(sprite("penStar", cls));
    if (w) node.appendChild(document.createTextNode(w));
  });
  return node;
}
// A row's picture, made of the game's own art: its icons, the wok and flame, the order slip and coin, a food and a dish
// (with the game's 2★ stars), its die, its bell, its type stamp and a little sign like the day summary's.
function howIcon(kind) {
  const box = el("div", "how-icon " + kind);
  const pic = (file, cls = "") => { const i = uiImg(file, cls); i.alt = ""; i.onerror = () => i.remove(); return i; };
  const icon = key => pic((D.ui.sumIcons || {})[key] || "");
  const twoToOne = (a, b) => { // two of a thing -> one with a star more
    const pair = el("span", "how-pair");
    pair.append(a(0), a(0));
    const arrow = el("span", "how-arrow");
    arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9.2h10V4.5L21.5 12l-9 7.5v-4.7h-10z"/></svg>'; // (gold, outlined like the bell)
    const one = b(1);
    one.classList.add("how-one");
    box.append(pair, arrow, one);
  };
  if (kind === "goal" || kind === "book") box.appendChild(icon("newDish"));
  // (12/16, the shrine's page: the shrine, a coin for the offerings, the lucky bag, the fair's steamer)
  else if (kind === "shrine") box.appendChild(pic(D.ui.shrine));
  else if (kind === "offer") box.appendChild(pic(D.ui.coin));
  else if (kind === "bag") box.appendChild(pic(D.ui.luckyBag));
  else if (kind === "fair") box.appendChild(pic((D.ui.blindBox || {}).closed || ""));
  else if (kind === "market" || kind === "keep") box.appendChild(icon("restock"));
  else if (kind === "serve") box.appendChild(icon("served"));
  else if (kind === "swap") box.appendChild(icon("swap"));
  else if (kind === "season") box.appendChild(icon("seasonOk"));
  else if (kind === "wok") box.append(pic(D.ui.flame, "how-flame"), pic(D.ui.wok, "how-wok"));
  else if (kind === "slip") box.append(pic(D.ui.orderSlip, "how-slip"), pic(D.ui.coin, "how-coin"));
  else if (kind === "critic") { // the Food Critic's own picture and three of the slips' stars, no frame (the user, 12/12 night)
    const stars = el("span", "how-stars");
    for (let i = 0; i < 3; i++) stars.appendChild(sprite("penStar", "how-pen-star"));
    box.append(pic((D.customerTypes.critic || {}).art || "customer_critic.png", "how-critic"), stars);
  } else if (kind === "bell") { // the bell of the game's "按铃迎客" button, in gold
    box.innerHTML = BELL_SVG;
  } else if (kind === "dice") {
    const a = el("div", "die how-die a"), b = el("div", "die how-die b");
    drawDie(a, 5); drawDie(b, 2);
    box.append(a, b);
  } else if (kind === "closing") { // a small version of the day summary's hanging sign
    const sign = el("span", "how-sign");
    sign.append(el("i", "how-nail"), el("b", "", t("howSign")));
    box.appendChild(sign);
  } else if (kind === "mergeFood") {
    const food = D.ingredients.strawberry ? "strawberry" : Object.keys(D.ingredients)[0];
    twoToOne(q => ingredientArt(food, q), q => ingredientArt(food, q));
  } else if (kind === "mergeDish") {
    const r = recipeById("garlic_strawberry_jam") || D.recipes[0];
    twoToOne(q => dishArt(r, q), q => dishArt(r, q));
  }
  return box;
}
// 首页 (the user's reference picture, 12/13): save the game and go back to the cover, where 继续营业 picks it up again
// (from this save). A stir-fry, a new recipe still to pop up, a customer walking in, a seasoning roll or a sale's payment
// is let finish first, so its result is in the save; popups still queued are dropped (the save has their outcome). Where
// the browser keeps no save, the game stays open (leaving would lose it).
let homeWait = 0;
function busyNow() { return !!cookAnim || cookPending > 0 || customerRolling || seasoning || payingNow > 0; }
function goHome() {
  if (homeWait || !saveOn || !state) return;
  const btn = $("home-btn");
  const go = () => {
    if (busyNow()) { btn.classList.add("waiting"); return; }
    clearInterval(homeWait);
    homeWait = 0;
    btn.classList.remove("waiting");
    saveGame();
    if (!state.over && !readSave()) return toast(t("homeNoSave"), true);
    saveOn = false; // the game behind the cover is not saved again until it is picked up
    modalQueue.length = 0;
    $("modal").classList.add("hidden");
    hideDishTip();
    drawTitle();
    $("title-screen").classList.remove("gone");
  };
  homeWait = setInterval(go, 100);
  go();
}
// The shrine's pictures (the fair's stall, the figurines, the class photos, the tools and rewards) fetched and decoded while
// the game is idle, a while after it starts (12/17 night, the user: "庙会和手办收藏这俩页面加载很卡": opened the first time,
// those pages had some 2.4 MB / 1.2 MB of pictures to download). Only with the smaller copies (ART_SMALL, about 300 KB in
// all); never the originals.
let shrineArtFetched = false;
function prefetchShrineArt() {
  if (shrineArtFetched || !artSmallOn) return;
  shrineArtFetched = true;
  const files = [];
  const walk = v => { if (typeof v === "string") files.push(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  walk([D.ui.shrine, D.ui.shrineGod, D.ui.classPhotos, D.ui.luckyBag, D.ui.mysteryStew, D.ui.blindBox, D.ui.toolArt, D.ui.itemArt]);
  for (const [k, v] of Object.entries(D.ui)) if (/^fair/i.test(k)) walk(v);
  figAll().forEach(f => walk(f.art));
  // (all at once: the downloads and the decoding are the browser's own work, off the game's thread)
  for (const f of new Set(files)) if (ART_SMALL[f] && !smallFailed.has(f)) {
    const im = new Image();
    im.decoding = "async";
    im.onerror = () => smallLost(im.src); // (then the page itself takes the original)
    im.onload = () => smallSeen(im.getAttribute("src"));
    im.src = artPath(f);
    if (im.decode) im.decode().catch(() => {});
  }
}
function leaveTitle() {
  saveOn = true;
  sfx.unlock();
  sfx.bell();
  $("title-screen").classList.add("gone");
  setTimeout(prefetchShrineArt, 4000);
  setTimeout(() => {
    showTip("welcome", "#scene-panel", "center");
    showTip("buy", BUY_TIP_AT);
    showTip("bell", "#roll-btn", "right");
    showTip("cook", "#wok-area", "right");
  }, 500);
}
// Switch English <-> Chinese mid-game: redraw every text on screen, keep the game as it is.
function setLang(next) {
  if (!LANGS[next] || next === lang) return;
  lang = next;
  S = LANGS[lang];
  try { localStorage.setItem("wk_lang", lang); } catch (e) {}
  initStaticText();
  for (const [id, node] of guestNodes) {
    const c = state.counter.find(x => x && x.id === id);
    if (c) { if (slipNodes.has(id)) fillSlip(slipNodes.get(id), c); fitGuest(node, c); }
  }
  drawRollCaption();
  render();
  drawTip();
}
function nextTipReposition() {
  const tip = document.querySelector(".tip");
  if (tip && tipActive) { const [target, side] = tipTarget(tipActive); placeTip(tip, target, side); }
}

artFormat(init); // (once the smaller pictures are known to show: see artFormat)
