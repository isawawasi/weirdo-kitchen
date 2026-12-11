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
const THRESHOLDS = [];
for (let i = 1; i <= POOL_SIZE - START.length; i++) THRESHOLDS.push(econ("UNLOCK_THRESHOLD_" + String(i).padStart(2, "0"), Infinity));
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
//   <KEY>_DYNAMIC_BUDGET_ENABLED = 1 (Students) gets MAX(<KEY>_BUDGET_MINIMUM, M + 0 or 1) instead, where M is
//   the cheapest 1★ price of a dish that fills the whole order with unlocked ingredients (discovered or not,
//   whatever today's market has).
// All of it is drawn once when the customer walks in and kept (CUSTOMER_ORDER_FIXED_AT_ARRIVAL).
const BUDGET_SPREAD = econ("CUSTOMER_BUDGET_SPREAD", D.budgetSpread ?? 0);
function typeKey(type) { return D.customerTypes[type].key; }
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
  const add = Math.random() < econ(k + "_BUDGET_RANDOM_PLUS_ONE_PROBABILITY", 0.5)
    ? econ(k + "_BUDGET_RANDOM_MAX", 1) : econ(k + "_BUDGET_RANDOM_MIN", 0);
  return Math.max(econ(k + "_BUDGET_MINIMUM", 1), m + add);
}
// The most a customer of this type who would take a dish of star index q could have now (for the budget
// cap note), or null if none would take it.
function maxBudgetOf(type, q) {
  const tiers = Object.keys(starOdds(type)).map(Number).filter(n => q >= n - 1);
  if (!tiers.length) return null;
  if (!dynamicBudget(type)) return Math.max(...tiers.map(n => Math.round(budgetOf(type, n) * (1 + spreadOf(type)))));
  const k = typeKey(type);
  return Math.max(econ(k + "_BUDGET_MINIMUM", 1), Math.max(0, ...unlockedRecipes().map(r => r.basePrice)) + econ(k + "_BUDGET_RANDOM_MAX", 1));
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
function artPath(file) {
  if (window.EMBEDDED_ART && window.EMBEDDED_ART[file]) return window.EMBEDDED_ART[file];
  return "art/" + file.split("/").map(encodeURIComponent).join("/");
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
    // 2★ and 3★ show that many gold stars on the same image.
    if (qualityIdx > 0) box.appendChild(el("div", "star", "★".repeat(qualityIdx + 1)));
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
    img.src = artPath(file);
    img.alt = label;
    img.draggable = false;
    img.onerror = () => { missingArt.add(file); showPlaceholder(); };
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
  img.src = artPath(file); img.alt = ""; img.draggable = false;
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
// the title (a first sale: "New dish, first sale!"), the dish, each part of the payment on its own line (the dish,
// the taste tip, the liked food, the discovery reward for a first sale, when the recipe book glows once), then the
// total, which counts up; its coins fly to the coin counter, which counts up too, and the card goes. About 2.5 s; a
// click anywhere skips it. Every number is what serve() added; nothing new is paid here.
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
const PAY_CARD_W = 420;
function showPayment(at, head, recipe, dish, p, cust, done) {
  const stage = $("stage"), scene = $("scene");
  const sr = scene.getBoundingClientRect(), st = stage.getBoundingClientRect();
  const sx = (sr.left - st.left) / stageScale, sy = (sr.top - st.top) / stageScale;
  const line = scene.clientHeight * (D.ui.counterTopY ?? 66) / 100; // the countertop
  const card = el("div", "pay-card" + (p.discovery ? " first" : ""));
  card.appendChild(el("div", "pay-title", t(p.discovery ? "payTitleFirst" : "payTitle")));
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
  row("p-price", t(p.match ? "payDish" : "payDishHalf"), p.pay);
  if (p.tip) row("p-tip", t("payTip"), p.tip);
  if (p.wantBonus) row("p-want", t("payWant", { name: ingName(cust.want) }), p.wantBonus);
  if (p.discovery) {
    row("p-first", t("payFirst"), p.discovery);
    const book = $("recipe-btn");
    book.classList.remove("glow-once"); void book.offsetWidth; book.classList.add("glow-once");
  }
  card.appendChild(later(el("div", "pay-rule")));
  delay -= 120;
  const total = el("div", "pay-total"), amt = el("span", "pay-amt"), num = el("b", "", "0"), coin = uiImg(D.ui.coin);
  amt.append(num, coin);
  total.append(el("span", "pay-label", t("payTotal")), amt);
  const countAt = delay + 120;
  card.appendChild(later(total));
  if (p.discovery) card.appendChild(later(el("div", "pay-banner", t("payFirstNote"))));
  stage.appendChild(card);
  // centred on the customer, inside the scene; its top just below the countertop (so even the shortest classmate's
  // face shows above it), and all of it on the stage
  card.style.left = Math.round(Math.max(sx + 10, Math.min(sx + scene.clientWidth - PAY_CARD_W - 10, sx + at.x - PAY_CARD_W / 2))) + "px";
  card.style.top = Math.round(Math.min(sy + line + 6, stage.clientHeight - card.offsetHeight - 6)) + "px";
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
  // This game's ingredient pool: the starting ingredients + a random draw from the rest.
  const extra = shuffle(Object.keys(D.ingredients).filter(k => !D.ingredients[k].start))
    .slice(0, Math.max(0, POOL_SIZE - START.length));
  const pool = [...START, ...extra];
  resetTable();
  state = freshState(pool);
  loadedSavedAt = 0;
  upcomingUnlocks();
  for (const type of START) {
    for (let i = 0; i < econ("INITIAL_INGREDIENT_UNITS", 2); i++) addIngredient(type, 0);
  }
  makeMarket();
  logAction("game_start", { pool: pool.join("|"), poolRecipes: state.poolRecipes.length });
  render();
}

// A new game's state for an ingredient pool (also the defaults under a loaded save).
function freshState(pool) {
  return {
    gameId: newGameId(),        // tells this game from another one saved in the player's account
    day: 1,
    coins: econ("STARTING_COINS", 4),
    earnedTotal: 0,             // Total Sales Earned: drives unlocks, never reduced by purchases
    inventory: [],              // { id, type, q }
    pot: [null, null],          // ingredient objects
    dishes: [],                 // { id, recipeId, q, cost, qualityBonus, price, seasonUsed, seasonBonus }
    counter: new Array(COUNTER_SLOTS).fill(null), // see makeCustomer
    shopOpen: false,            // false = morning market (regular prices) until the first bell of the day
    spawnedToday: 0,
    servedToday: 0,
    coinsToday: 0,
    pool,
    poolRecipes: D.recipes.filter(r => r.ingredients.every(i => pool.includes(i))).map(r => r.id),
    unlocked: [...START],
    unlockOrder: [],            // new ingredients in the order they unlocked
    nextUnlock: null,           // drawn ahead of time so the road can show it (= upcoming[0])
    upcoming: [],               // the next few unlocks in order, drawn ahead for the road's silhouettes
    market: [],                 // today's offer: { type, stock, anchor, fresh }
    marketAnchor: null,         // the known recipe whose two ingredients today's market guarantees
    everOffered: [],            // ingredients that have been in the market at least once
    refreshesToday: 0,          // customers swapped today (each swap costs more)
    stuckHinted: false,         // the "swap a customer" hint was shown today
    openCustomers: Object.keys(D.customerTypes).filter(k => D.customerTypes[k].openAtStart),
    knownRecipes: D.recipes.filter(r => r.knownAtStart).map(r => r.id),
    soldRecipes: [],            // recipes whose first-sale (discovery) reward was paid
    failedPairs: [],            // pairs already cooked with no recipe, e.g. "coffee+garlic"
    over: false,
    log: []                     // playtest log
  };
}

// Clear the table for a new or loaded game: popups, customers, Jay's trips, dice.
function resetTable() {
  modalQueue.length = 0;
  roadHold = 0; // an unlock celebration that was open is gone with its popup
  roadSnap = null;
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
  $("season-overlay").classList.add("hidden");
  setRollCaption(null);
  drawDie($("season-die"), 6);
}

// ---------- saving (playtest 12/9: "can progress be saved?") ----------
// The game saves itself after every move, and the title screen offers to continue. One saved game; a
// game that has ended is not kept. It is saved in this browser (localStorage) and, on the claude.ai
// link, also in the player's own Claude account (see "account save" below), so it can be continued on
// another computer. Where the browser keeps no storage and there is no account, nothing is saved (the
// title screen then says nothing about saving).
const SAVE_KEY = "wk_save", SAVE_VERSION = 1;
let saveOn = false;      // off until the player leaves the title screen, so the game behind it never overwrites a save
let lastSave = null;     // the newest save: { savedAt, json, stateJson } or "over" once the game has ended
let loadedSavedAt = 0;   // savedAt of the save this game was continued from (0 = a new game)
const saveReplacer = (k, v) => v === Infinity ? "Infinity" : v; // market stock can be Infinity (no market limit)
const saveReviver = (k, v) => v === "Infinity" ? Infinity : v;
function storageWorks() {
  try { localStorage.setItem("wk_probe", "1"); localStorage.removeItem("wk_probe"); return true; } catch (e) { return false; }
}
function newGameId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function saveGame() {
  if (!saveOn || !state) return;
  if (state.over) {
    if (lastSave === "over") return;
    lastSave = "over";
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    return queueCloudSave(true); // the account save goes too
  }
  const stateJson = JSON.stringify(state, saveReplacer);
  if (lastSave && lastSave !== "over" && lastSave.stateJson === stateJson) return; // nothing changed
  const savedAt = Date.now();
  const json = `{"v":${SAVE_VERSION},"savedAt":${savedAt},"nextId":${nextId},"state":${stateJson}}`;
  lastSave = { savedAt, json, stateJson };
  try { localStorage.setItem(SAVE_KEY, json); } catch (e) {}
  queueCloudSave();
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
// The save the title screen offers: the newer of the browser's and the account's.
function bestSave() {
  const local = readSave(), remote = cloud.save;
  if (!remote || !local) return remote || local;
  return remote.savedAt > local.savedAt ? remote : local;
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
    && list(st.counter, c => c === null || (obj(c) && cust(c.type) && taste(c.taste) && (!c.want || ing(c.want)) && (!c.dislike || ing(c.dislike))))
    && [st.pool, st.unlocked, st.unlockOrder, st.everOffered].every(a => list(a, ing))
    && [st.poolRecipes, st.knownRecipes, st.soldRecipes].every(a => list(a, rec))
    && list(st.openCustomers, cust) && (st.nextUnlock === null || ing(st.nextUnlock))
    && (st.upcoming === undefined || list(st.upcoming, ing))
    && (!st.marketAnchor || rec(st.marketAnchor));
}
// Continue a saved game where it was left. Food Jay was still bringing is in the pantry; a customer
// roll or seasoning roll that was under way had not counted yet.
function loadGame(save) {
  resetTable();
  state = Object.assign(freshState(save.state.pool), save.state);
  if (!state.gameId) state.gameId = newGameId();
  // Food Critics open at an earlier unlock since the 12/10 evening sheet (4th -> 2nd): saves past it get them now
  if (state.unlockOrder.length >= econ("FOOD_CRITIC_UNLOCK_STAGE", 1) && !state.openCustomers.includes(D.stageCustomer)) {
    state.openCustomers.push(D.stageCustomer);
  }
  const waiting = state.counter.filter(Boolean).slice(0, COUNTER_SLOTS); // fit the counter to this version's spots
  state.counter = Array.from({ length: COUNTER_SLOTS }, (_, i) => waiting[i] || null);
  // today's arrivals = served + waiting (saves made before 12/9 also counted swaps; a roll under way had not come)
  state.spawnedToday = Math.min(MAX_ARRIVALS, state.servedToday + waiting.length);
  const ids = [...state.inventory, ...state.pot.filter(Boolean), ...state.dishes, ...waiting].map(x => x.id || 0);
  nextId = Math.max(save.nextId || 1, ...ids.map(id => id + 1));
  loadedSavedAt = save.savedAt || 0;
  logAction("game_resume", { savedAt: new Date(save.savedAt || Date.now()).toISOString() });
  setSwapNudge(false);
  render();
  if (state.servedToday >= CUSTOMERS_PER_DAY) showDaySummary(); // it was left on the day's summary
  else checkStuck();
}

// ---------- account save (the claude.ai link only) ----------
// On the claude.ai link the page's db capability keeps one document per player at
// data/users/<their id>/save, which only that player can read or write (not even the artifact's owner;
// rules in the artifact's declaration). It holds the same save as the browser, gzip-compressed (a
// document can be at most 256 KiB). The game reads it once when the page opens, never writes before
// that read has answered, then writes after a pause in play (at most every few seconds) and when the
// page closes. People the share menu gives view-only access cannot write there (nor read it): for them
// the first write is refused and the game quietly keeps the browser save only. So the game only says
// "saved in your account" once it is known to work: a save was found there, or a write went through
// (then a toast says so once). Outside claude.ai (the single file, index.html) there is no account save.
const CLOUD_PAUSE_MS = 3000, CLOUD_MAX_WAIT_MS = 15000, CLOUD_READ_MS = 10000, CLOUD_MAX_CHARS = 240000;
const cloud = {
  status: "off",   // "off" (not on claude.ai) | "loading" | "ready" | "failed"
  doc: null,       // this player's save document
  save: null,      // the save found in the account when the page opened (checked like a browser save)
  answered: false, // the first definitive read came back: only then may the game write
  confirmed: false, // the account save is known to work for this player (a save was there, or a write went through)
  hold: false,     // waiting for the player to choose between the account's game and this one
  writing: false, dirty: false, timer: 0, firstDirtyAt: 0
};
function startCloud() {
  if (!window.claude || typeof window.claude.use !== "function") return;
  cloud.status = "loading";
  drawTitle();
  const slow = setTimeout(() => { if (cloud.status === "loading") { cloud.status = "failed"; drawTitle(); } }, CLOUD_READ_MS);
  (async () => {
    try {
      const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
      const id = db && user ? await user.id() : null;
      if (!id) throw new Error("no account here");
      cloud.doc = db.collection("data/users/" + id).doc("save");
      const snap = await firstAnswer(cloud.doc);
      cloud.save = snap.exists ? await unpackCloud(snap.data()) : null;
      cloud.confirmed = snap.exists;
      cloud.answered = true;
      cloud.status = "ready";
      if (saveOn) reconcileCloud(); // the player left the title screen before the account answered
      queueCloudSave();
    } catch (e) {
      cloud.status = "failed";
    }
    clearTimeout(slow);
    drawTitle();
  })();
}
// The first snapshot the store has confirmed (a copy cached on an earlier visit may come first).
function firstAnswer(doc) {
  return new Promise((resolve, reject) => {
    let stop = null, done = false;
    const finish = () => { done = true; if (stop) stop(); };
    stop = doc.onSnapshot(snap => {
      if (done || (snap.metadata && snap.metadata.fromCache)) return;
      finish();
      resolve(snap);
    }, err => { if (!done) { finish(); reject(err); } });
    if (done) stop();
  });
}
// The account held a different game, or a newer save of this one (played on another computer), and
// the player had already started: ask which to keep. Nothing is written to the account until they choose.
function reconcileCloud() {
  const remote = cloud.save;
  if (!remote || !state || state.over) return;
  if (remote.state.gameId === state.gameId && remote.savedAt <= loadedSavedAt) return;
  const st = remote.state;
  cloud.hold = true;
  showModal({
    title: t("cloudFoundTitle"),
    lines: [t("cloudFoundLine", { n: st.day, coins: st.coins, found: st.knownRecipes.filter(id => st.poolRecipes.includes(id)).length,
      total: st.poolRecipes.length }), t("cloudKeepNote")],
    button: t("cloudUseIt"),
    onClick: () => { cloud.hold = false; loadGame(remote); queueCloudSave(); },
    cancel: t("cloudKeepThis"),
    onCancel: () => { cloud.hold = false; lastSave = null; saveGame(); }
  });
}
function queueCloudSave(now = false) {
  if (cloud.status !== "ready" || !cloud.answered || cloud.hold || !saveOn || !lastSave) return;
  cloud.dirty = true;
  if (!cloud.firstDirtyAt) cloud.firstDirtyAt = Date.now();
  clearTimeout(cloud.timer);
  const wait = now ? 0 : Math.max(0, Math.min(CLOUD_PAUSE_MS, cloud.firstDirtyAt + CLOUD_MAX_WAIT_MS - Date.now()));
  cloud.timer = setTimeout(flushCloud, wait);
}
// One write at a time: a change made during a write is written right after it.
async function flushCloud() {
  if (cloud.writing || !cloud.dirty || cloud.status !== "ready" || cloud.hold) return;
  cloud.dirty = false;
  cloud.firstDirtyAt = 0;
  cloud.writing = true;
  try {
    if (lastSave === "over") {
      await cloud.doc.delete();
    } else if (lastSave) {
      const body = await packCloud(lastSave);
      if (body) {
        await cloud.doc.set(body);
        if (!cloud.confirmed) { cloud.confirmed = true; toast(t("cloudOn")); }
      }
    }
  } catch (e) {
    const code = e && e.code;
    if (code === "unavailable" || code === "resource_exhausted") { // try again a little later
      cloud.dirty = true;
      setTimeout(() => queueCloudSave(), code === "unavailable" ? 3000 + Math.random() * 3000 : 30000);
    } else { // no write access here (view-only), the account is full, or the store went away
      if (cloud.confirmed) toast(t("cloudOff"), true); // it had worked: say it stopped (otherwise it was never promised)
      cloud.status = "failed";
    }
  }
  cloud.writing = false;
  if (cloud.dirty) queueCloudSave();
}
async function packCloud(save) {
  let data = save.json, z = "";
  if (window.CompressionStream) { data = await gzip64(save.json); z = "gzip"; }
  if (data.length > CLOUD_MAX_CHARS) return null; // too big for one document: the browser save only
  return { v: SAVE_VERSION, savedAt: save.savedAt, z, data };
}
async function unpackCloud(body) {
  try {
    if (!body || body.v !== SAVE_VERSION || typeof body.data !== "string") return null;
    return parseSave(body.z === "gzip" ? await gunzip64(body.data) : body.data);
  } catch (e) { return null; }
}
async function gzip64(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function gunzip64(b64) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

function logAction(action, details = {}) {
  state.log.push({ day: state.day, time: new Date().toISOString(), action, ...details });
}

function addIngredient(type, q) {
  const item = { id: newId(), type, q };
  state.inventory.push(item);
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
function openShop() {
  state.shopOpen = true;
  logAction("open_shop", { coins: state.coins });
  if (DAYTIME_MARKUP > 0) toast(t("shopOpened", { pct: MARKUP_PCT }));
  setRollCaption(null);
  render();
}

function buy(type) {
  const offer = state.market.find(m => m.type === type);
  const price = marketPrice(type);
  if (!offer || offer.stock <= 0 || state.coins < price) return;
  state.coins -= price;
  offer.stock--;
  const item = addIngredient(type, 0);
  logAction("buy", { ingredient: type, price, daytime: state.shopOpen, stockLeft: offer.stock });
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
  if (state.log.filter(l => l.action === "buy").length === 1) showTip("merge", "#pantry-panel", "right");
  checkStuck();
}

// ---------- delivery: Jay brings every order on his scooter ----------
// Bought food belongs to the player at once (state.inventory, so the game's checks count it). Since the
// UI brief of 12/10 it drops from its crate into the pantry right away (dropIntoPantry), and Jay rides by
// with the order: in from the right, a wave by the door, off to the left (one trip at a time).
// The parcel code below (deliver / parcels) is kept for a version where he carries the food again.
const RIDE_IN_MS = 1100, DROP_MS = 650, RIDE_OUT_MS = 900;
const JAY_STOP_X = 21;       // % across the counter scene where Jay stops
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
    const h = $("scene").clientHeight, line = h * (D.ui.counterTopY ?? 66) / 100;
    const tall = 290 * (img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.914);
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
  const to = pile ? stageXY(pile) : (() => { const p = stageXY(pantry); return { x: p.x - 150, y: p.y - 150 }; })();
  const f = uiImg(D.ingredients[type].art, "fly-food");
  f.style.left = from.x + "px"; f.style.top = from.y + "px";
  $("fx").appendChild(f);
  f.animate([{ transform: "translate(0,0) scale(.8)", opacity: 1 },
             { transform: `translate(${(to.x - from.x) * .5}px, ${Math.min(0, to.y - from.y) - 40}px) scale(1.05)`, opacity: 1, offset: .35 },
             { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(.85)`, opacity: .9 }],
            { duration: 520, easing: "cubic-bezier(.45,0,.75,1)" }).onfinish = () => { f.remove(); done(); };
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
// extra star, priced like a dish cooked from higher-star ingredients. Seasoning bonuses carry over.
function isTwin(a, b) { return a !== b && a.recipeId === b.recipeId && a.q === b.q && a.q < QUALITY_COUNT - 1; }
function mergeDishes(aId, bId) {
  const a = state.dishes.find(d => d.id === aId), b = state.dishes.find(d => d.id === bId);
  if (!a || !b || state.over) return;
  if (!isTwin(a, b)) return toast(t(a.q >= QUALITY_COUNT - 1 && a.recipeId === b.recipeId && a.q === b.q ? "mergeTop" : "dishMergeNeedTwin"), true);
  const r = recipeById(a.recipeId);
  const q = a.q + 1;
  const bonus = qualityBonus(q, a.cost);
  const seasonBonus = a.seasonBonus + b.seasonBonus;
  const merged = { id: newId(), recipeId: a.recipeId, q, cost: a.cost, qualityBonus: bonus,
    price: r.basePrice + bonus + seasonBonus, seasonUsed: Math.max(a.seasonUsed, b.seasonUsed), seasonBonus };
  state.dishes.splice(state.dishes.indexOf(b), 1, merged);
  state.dishes = state.dishes.filter(d => d !== a);
  logAction("merge_dish", { dish: r.id, toQuality: qName(q), price: merged.price });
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
    const pic = ingredientArt(item.type, item.q);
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
  state.pot = [null, null]; // both ingredients are ALWAYS consumed
  const wok = $("wok-pan");
  if (!recipe) {
    const key = pairKey(a.type, b.type);
    const repeat = state.failedPairs.includes(key);
    if (!repeat) state.failedPairs.push(key);
    logAction("cook", { a: a.type, b: b.type, result: "miss", repeatMiss: repeat });
    toast(t(repeat ? "noRecipeAgain" : "noRecipe", { a: ingName(a.type), b: ingName(b.type) }), true);
    const p = stageXY(wok);
    if (animated) smokePuff(p.x - 40, p.y - 20); else puff(p.x - 40, p.y);
    setTimeout(() => sfx.miss(), animated ? 60 : 350);
    render();
    return checkStuck();
  }
  const q = Math.min(a.q, b.q); // a dish has the lower star tier of its two ingredients
  const cost = costOf(recipe);
  const bonus = qualityBonus(q, cost);
  const dish = { id: newId(), recipeId: recipe.id, q, cost, qualityBonus: bonus,
    price: recipe.basePrice + bonus, seasonUsed: 0, seasonBonus: 0 };
  state.dishes.push(dish);
  const isNew = !state.knownRecipes.includes(recipe.id);
  if (isNew) state.knownRecipes.push(recipe.id);
  logAction("cook", { a: a.type, b: b.type, aQuality: qName(a.q), bQuality: qName(b.q),
    result: "hit", dish: recipe.id, quality: qName(q), price: dish.price, newRecipe: isNew });
  if (isNew) {
    setTimeout(() => sfx.fanfare(), 300);
    // the new-recipe card flips once the dish has popped out of the wok
    setTimeout(() => showModal({
      title: t("newRecipeTitle"),
      body: flipCard(recipe, q),
      lines: [t("recipeLine", { a: ingName(a.type), b: ingName(b.type), n: recipe.basePrice,
        tastes: recipeTastes(recipe).map(tasteName).join(" · ") }),
        t("firstSaleHint", { n: econ("DISCOVERY_BONUS", 0) }), t("newRecipeSaved")]
    }), animated ? 650 : 0);
    // the Recipes button next to the wok glows for a moment: that's where the new dish went
    const book = $("recipe-btn");
    book.classList.remove("fresh"); void book.offsetWidth; book.classList.add("fresh");
    clearTimeout(cook.bookTimer);
    cook.bookTimer = setTimeout(() => book.classList.remove("fresh"), 6000);
  } else {
    toast(t("cooked", { name: dishName(recipe) }));
  }
  render(null, dish.id);
  if (animated) dishPopsOut(recipe, q, dish.id);
  if (state.log.filter(l => l.action === "cook" && l.result === "hit").length === 1) {
    showTip("discover", "#wok-area", "right");
    showTip("serve", "#tray-area", "above");
  }
  if (isNew && hasWon()) return endGame("win");
  checkStuck();
}
// The new dish pops out of the wok with a sparkle and drops onto its plate in the tray.
function dishPopsOut(recipe, q, dishId) {
  const from = stageXY($("wok-pan")), plate = document.querySelector(`.tray-dish[data-id="${dishId}"]`);
  const to = plate ? stageXY(plate) : from;
  sparkle(from.x - 40, from.y - 40, 14, 110);
  const pic = dishArt(recipe, q);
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

// The card that flips over when a new recipe is discovered.
function flipCard(recipe, q) {
  const wrap = el("div", "flip"), inner = el("div", "flip-inner");
  const back = el("div", "flip-face flip-back");
  back.style.backgroundImage = `url("${artPath(D.ui.cardBack)}")`;
  const front = el("div", "flip-face flip-front");
  const chips = el("div", "chips");
  recipeTastes(recipe).forEach(x => chips.appendChild(tasteChip(x)));
  front.append(el("div", "flip-tag", t("newRecipeTag")), dishArt(recipe, q), el("div", "flip-name", dishName(recipe)), chips);
  inner.append(back, front);
  wrap.appendChild(inner);
  return wrap;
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
// "customer_yuchen_wang.png" -> "Yuchen Wang"
function lookName(file) {
  const base = file.split("/").pop().replace(/\.[a-z]+$/i, "").replace(/^customer_/i, "");
  if (Object.values(D.customerTypes).some(ct => ct.art === file)) return null;
  return base.split(/[_\s-]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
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
  const use = file => { img.src = artPath(file); node.style.setProperty("--pic", `url("${artPath(file)}")`); };
  img.onerror = () => { img.onerror = null; use(c.look); };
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
// 做出来的"): both ingredients are in the pantry or the wok, or still on sale at today's market, or the dish
// is already on the tray; discovered or not. A customer's order with a liked / disliked ingredient is built
// around one, so it can be met in full the day they come (at the time they come: the market can still sell
// out). Only if no such dish exists does it fall back to any dish of unlocked ingredients (the sheet's rule:
// "a valid unlocked recipe supports the order, but may be undiscovered or unavailable today").
function obtainableNow() {
  const have = new Set(state.inventory.map(x => x.type));
  state.pot.forEach(x => { if (x) have.add(x.type); });
  state.market.forEach(m => { if (m.stock > 0) have.add(m.type); });
  return have;
}
function dishesToday(taste) {
  const now = obtainableNow();
  return unlockedRecipes().filter(r => recipeTastes(r).includes(taste) &&
    (r.ingredients.every(i => now.has(i)) || state.dishes.some(d => d.recipeId === r.id)));
}
function pickOrderDish(taste) {
  const today = dishesToday(taste);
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
  // an order naming an ingredient takes a taste that has a dish the player can make today (see pickOrderDish)
  if (demands >= 2 && choices.some(x => dishesToday(x).length)) choices = choices.filter(x => dishesToday(x).length);
  const taste = pick(choices);
  const order = demands >= 2 ? pickOrderDish(taste) : null;
  const wants = order ? order.ingredients.filter(i => i !== notWant) : []; // a dish has two different foods
  const want = wants.length ? pick(wants) : null;
  let dislike = null;
  if (demands >= 3 && order) {
    const others = state.unlocked.filter(k => !order.ingredients.includes(k));
    if (others.length) dislike = pick(others);
  }
  const minQ = pickWeighted(starOdds(type)) - 1;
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
    const price = el("span", "swap-cost", cost === 0 ? t("swapFree") : t("swapCostN", { n: cost }));
    if (cost > 0) price.appendChild(uiImg(D.ui.coin));
    b.append(curl, price);
    b.disabled = !ok;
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
  const at = swap ? targetSlot : state.counter.indexOf(null);
  state.counter[at] = c;
  if (!swap) state.spawnedToday++; // a swapped-in customer takes the place of the one who left
  logAction("customer_arrives", { roll, customer: type, minStars: qName(c.minQ), budget: c.budget, demands: c.demands,
    taste: c.taste, want: c.want || "", dislike: c.dislike || "", look: c.look, rerolled: rerolls.join("|"), swap });
  render();
  if (type === D.stageCustomer && !state.log.some(l => l.action === "customer_arrives" && l.customer === type && l !== state.log[state.log.length - 1])) {
    showTip("critic", "#scene-panel", "center");
  }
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

// Tumble through random faces, land on the real roll, then call onDone(roll).
function animateRoll(node, onDone) {
  const roll = rollD6();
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

function season(dishId) {
  const dish = state.dishes.find(d => d.id === dishId);
  if (seasoning || !dish || dish.seasonUsed >= SEASON_MAX) return;
  seasoning = true;
  const r = recipeById(dish.recipeId);
  const overlay = $("season-overlay");
  $("season-dish").innerHTML = "";
  $("season-dish").appendChild(dishArt(r, dish.q));
  $("season-caption").textContent = t("seasonRolling", { name: dishName(r) });
  $("season-caption").className = "";
  overlay.classList.remove("hidden");
  const game = state;
  animateRoll($("season-die"), roll => {
    if (state !== game) return; // another game was loaded meanwhile
    dish.seasonUsed++;
    const ok = roll >= SEASON_MIN_ROLL;
    const bonus = seasonBonusFor(dish.seasonUsed, dish.price);
    if (ok) {
      dish.seasonBonus += bonus;
      dish.price += bonus;
    } else {
      state.dishes = state.dishes.filter(d => d !== dish);
    }
    logAction("season", { dish: r.id, attempt: dish.seasonUsed, roll, result: ok ? "success" : "ruined",
      priceAfter: ok ? dish.price : 0, lostPrice: ok ? 0 : dish.price });
    saveGame(); // the roll counts now, before the result is shown (closing the page can't undo it)
    $("season-caption").textContent = ok
      ? t("seasonOk", { n: roll, bonus, price: dish.price })
      : t("seasonFail", { n: roll });
    $("season-caption").className = ok ? "ok" : "bad";
    const p = stageXY($("season-dish"));
    if (ok) { sfx.success(); sparkle(p.x, p.y, 16, 130); } else { sfx.fail(); puff(p.x, p.y, 9); faceAll("disgust", FACE_MS); }
    setTimeout(() => {
      overlay.classList.add("hidden");
      seasoning = false;
      render(null, ok ? dish.id : null);
      if (!ok) checkStuck();
    }, SEASON_RESULT_MS);
  });
}

// UI brief v7 (15.2): the customers at the counter see a dish ruined: their disgusted face for a moment
function faceAll(mood, ms) {
  for (const c of state.counter) {
    const node = c && guestNodes.get(c.id);
    if (!node) continue;
    setFace(node, c, mood);
    setTimeout(() => { if (guestNodes.get(c.id) === node && !node.classList.contains("leaving")) setFace(node, c, "wait"); }, ms);
  }
}
// The most any customer who would accept this dish could pay: customers at the
// counter if any accept it, otherwise the best a customer of an open type could have.
function topBudgetFor(dish) {
  const here = state.counter.filter(c => c && dish.q >= c.minQ).map(c => c.budget);
  if (here.length) return { n: Math.max(...here), atCounter: true };
  const open = state.openCustomers.map(type => maxBudgetOf(type, dish.q)).filter(n => n !== null);
  return open.length ? { n: Math.max(...open), atCounter: false } : null;
}

// What a customer would pay for a dish, split into its parts.
// Matching taste: min(price, budget) + taste tip. Wrong taste, or an ingredient they won't eat
// (playtest rule): discounted (MISMATCH_MULTIPLIER), no tip.
// Plus the one-time first-sale (discovery) reward. Rewards sit outside the budget cap.
function paymentFor(dish, cust) {
  const r = recipeById(dish.recipeId);
  const budget = cust.budget ?? budgetOf(cust.type, cust.minQ + 1);
  const tasteOk = recipeTastes(r).includes(cust.taste);
  const wantOk = !!cust.want && r.ingredients.includes(cust.want);
  const disliked = !!cust.dislike && r.ingredients.includes(cust.dislike);
  // INGREDIENT_REQUIRED_FOR_FULL_PRICE = 1 (Economy sheet): full price only with the taste AND the
  // ingredient. Default 0: the taste decides the price, the ingredient adds INGREDIENT_MATCH_BONUS
  // (default: the same as TASTE_TIP). The sheet has both since 12/10 (0, and 1 = TASTE_TIP).
  const match = tasteOk && !disliked && (econ("INGREDIENT_REQUIRED_FOR_FULL_PRICE", 0) !== 1 || !cust.want || wantOk);
  let pay;
  if (match) {
    pay = Math.min(dish.price, budget);
  } else {
    const mult = econ("MISMATCH_MULTIPLIER", 1);
    const round = v => econ("MISMATCH_ROUND_DOWN", 1) === 1 ? Math.floor(v) : v;
    pay = econ("MISMATCH_BEFORE_BUDGET_CAP", 0) === 1
      ? Math.min(round(dish.price * mult), budget)
      : round(Math.min(dish.price, budget) * mult);
  }
  const tip = match && econ("TASTE_TIPS_PER_DISH", 1) > 0 ? econ("TASTE_TIP", 0) : 0;
  const firstSale = !state.soldRecipes.includes(r.id) && (econ("DISCOVERY_INCLUDE_STARTERS", 1) === 1 || !r.knownAtStart);
  const discovery = firstSale ? econ("DISCOVERY_BONUS", 0) : 0;
  const wantBonus = wantOk ? econ("INGREDIENT_MATCH_BONUS", econ("TASTE_TIP", 1)) : 0;
  const extras = tip + wantBonus + discovery;
  const total = econ("REWARDS_OUTSIDE_BUDGET", 1) === 1 ? pay + extras : Math.min(pay + extras, budget);
  return { match, tasteOk, wantOk, disliked, pay, tip, wantBonus, discovery, total };
}

function serve(dishId, slot) {
  const dish = state.dishes.find(d => d.id === dishId);
  const cust = state.counter[slot];
  if (state.over || !dish || !cust) return;
  const recipe = recipeById(dish.recipeId);
  const node = guestNodes.get(cust.id);
  if (dish.q < cust.minQ) {
    logAction("refusal", { customer: cust.type, dish: recipe.id, quality: qName(dish.q), needs: qName(cust.minQ) });
    toast(t("refused", { customer: guestName(cust), q: qName(cust.minQ) }), true);
    sfx.refuse();
    for (const n of [node, slipNodes.get(cust.id)]) {
      if (n) { n.classList.remove("refuse"); void n.offsetWidth; n.classList.add("refuse"); }
    }
    return;
  }
  const p = paymentFor(dish, cust);
  const show = !!node && fxOn() && !reducedMotion();
  if (show && coinShown === null) coinShown = state.coins; // the counter counts up when the coins arrive (14.14)
  state.coins += p.total;
  if (econ("REWARDS_COUNT_AS_SALES", 1) === 1) state.earnedTotal += p.total;
  else state.earnedTotal += p.pay;
  state.coinsToday += p.total;
  if (p.discovery > 0) state.soldRecipes.push(recipe.id);
  state.servedToday++;
  state.dishes = state.dishes.filter(d => d !== dish);
  state.counter[slot] = null;
  logAction("serve", { customer: cust.type, minStars: qName(cust.minQ), budget: cust.budget, taste: cust.taste,
    want: cust.want || "", dislike: cust.dislike || "", dish: recipe.id, quality: qName(dish.q),
    price: dish.price, match: p.match, wantOk: p.wantOk, disliked: p.disliked, paid: p.pay, tip: p.tip,
    wantBonus: p.wantBonus, discovery: p.discovery, total: p.total });
  // UI brief v6 (14.14): no message or window; what they paid shows above them (showPayment). UI brief v7 (15.2,
  // 15.3): no speech bubble either: the customer's face is the reaction, happy when the dish met every demand
  // (the picker's green), disgusted when not
  const allMet = p.tasteOk && (!cust.want || p.wantOk) && !p.disliked;
  leaveText.set(cust.id, { mood: p.match ? "happy" : "meh", kind: "served", n: p.total,
    face: allMet ? "happy" : "disgust", cust });
  const first = state.log.filter(l => l.action === "serve").length === 1, dayDone = state.servedToday >= CUSTOMERS_PER_DAY;
  const after = () => { // what used to follow at once: an unlock, the first-sale tip, the end of the day
    checkUnlocks();
    render();
    if (first) showTip("sales", "#road", "below");
    if (dayDone) endDay();
    else checkStuck();
  };
  if (show) {
    const at = sceneXY(node);
    render();
    showPayment(at, +node.dataset.head || at.y, recipe, dish, p, cust, after);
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
  const opts = modalQueue[0];
  if (!opts) return $("modal").classList.add("hidden");
  const card = $("modal-card");
  card.innerHTML = "";
  card.className = "modal-card" + (opts.celebrate ? " celebrate" : "") + (opts.compact ? " compact" : "") + (opts.picker ? " picker" : "");
  card.appendChild(el("h1", "", opts.title));
  if (opts.art) {
    const wrap = el("div", "big-art");
    wrap.appendChild(opts.art);
    card.appendChild(wrap);
  }
  if (opts.sub) card.appendChild(el("p", "sub", opts.sub));
  if (opts.body) card.appendChild(opts.body);
  for (const line of opts.lines || []) card.appendChild(el("p", "", line));
  if (opts.list) {
    const ul = el("ul", "lines");
    for (const line of opts.list) ul.appendChild(el("li", "", line));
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

// Called whenever Total Sales Earned goes up. Each threshold unlocks the next ingredient.
function checkUnlocks() {
  while (state.unlockOrder.length < THRESHOLDS.length && state.earnedTotal >= THRESHOLDS[state.unlockOrder.length]) {
    const type = state.nextUnlock && !state.unlocked.includes(state.nextUnlock) ? state.nextUnlock : drawNextUnlock();
    if (!type) break;
    const taste = D.ingredients[type].taste;
    const newTaste = !openTastes().includes(taste); // customers may now ask for it
    if (!roadHold) roadSnap = roadView(); // the road waits until the celebration is closed, then moves on
    roadSnap.progress = 1;
    roadHold++;
    state.unlocked.push(type);
    state.unlockOrder.push(type);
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
    let opened = "";
    if (state.unlockOrder.length >= econ("FOOD_CRITIC_UNLOCK_STAGE", 1) && !state.openCustomers.includes(D.stageCustomer)) {
      state.openCustomers.push(D.stageCustomer);
      opened = D.stageCustomer;
      lines.push(t("unlockCustomer", { name: typeName(D.stageCustomer) }));
    }
    logAction("unlock", { ingredient: type, stage: state.unlockOrder.length, earnedTotal: state.earnedTotal,
      inMarket: filled, opensCustomer: opened, opensTaste: newTaste ? taste : "" });
    setTimeout(() => sfx.fanfare(), 200);
    showModal({ title: t("unlockTitle"), art: ingredientArt(type), sub: ingName(type), lines, celebrate: true,
      onClick: releaseRoad });
    if (state.unlockOrder.length === 1) showTip("season", "#tray-area", "above");
  }
}

// Totals from the log for a filter (today, or the whole game).
function tally(entries) {
  const serves = entries.filter(l => l.action === "serve");
  const seasons = entries.filter(l => l.action === "season");
  return {
    served: serves.length,
    tips: serves.reduce((s, l) => s + l.tip, 0),
    wants: serves.reduce((s, l) => s + (l.wantBonus || 0), 0),
    discovery: serves.reduce((s, l) => s + l.discovery, 0),
    mismatches: serves.filter(l => !l.match).length,
    seasonOk: seasons.filter(l => l.result === "success").length,
    seasonBad: seasons.filter(l => l.result === "ruined").length,
    merges: entries.filter(l => l.action === "merge" || l.action === "merge_dish").length,
    misses: entries.filter(l => l.action === "cook" && l.result === "miss").length
  };
}

function endDay() {
  // Customers still waiting go home; the counter is empty for tomorrow.
  state.counter.forEach((c, i) => { if (c) { leaveText.set(c.id, { mood: "", kind: "closed" }); state.counter[i] = null; } });
  render();
  logAction("day_end", { coinsToday: state.coinsToday, served: state.servedToday });
  saveGame();
  showDaySummary();
}

// The day's summary; "Next day" starts tomorrow (also shown again when a save left here is continued).
function showDaySummary() {
  const today = state.log.filter(l => l.day === state.day);
  const x = tally(today);
  const newRecipes = today.filter(l => l.action === "cook" && l.newRecipe).map(l => dishName(recipeById(l.dish)));
  const unlocks = today.filter(l => l.action === "unlock").map(l => ingName(l.ingredient));
  const swaps = today.filter(l => l.action === "refresh_customer");
  const last = TEST_DAYS > 0 && state.day >= TEST_DAYS;
  showModal({
    title: t("summaryTitle", { n: state.day }),
    list: [
      t("sumCoins", { n: state.coinsToday }),
      t("sumServed", { n: x.served }),
      t("sumRewards", { tips: x.tips, wants: x.wants, discovery: x.discovery, mismatches: x.mismatches }),
      t("sumSeason", { ok: x.seasonOk, bad: x.seasonBad }),
      t("sumNewRecipes", { list: listJoin(newRecipes) || t("none") }),
      t("sumUnlocks", { list: listJoin(unlocks) || t("none") }),
      ...(swaps.length ? [t("sumRefresh", { n: swaps.length, fees: swaps.reduce((s, l) => s + l.cost, 0) })] : []),
      ...(last ? [] : [t("sumMarket")])
    ],
    button: last ? t("seeResults") : t("nextDay"),
    onClick: last ? () => endGame("days") : startNextDay
  });
}

// Everything carries over except the market (new offer, new stock) and today's customers.
function startNextDay() {
  state.day++;
  state.spawnedToday = 0;
  state.servedToday = 0;
  state.coinsToday = 0;
  if (econ("CUSTOMER_REFRESH_RESETS_DAILY", 1) === 1) state.refreshesToday = 0;
  state.stuckHinted = false;
  state.shopOpen = false; // morning market: regular prices until the first bell
  setSwapNudge(false);
  logAction("day_start");
  makeMarket();
  setRollCaption(null);
  render();
  // Show that the market restocked: the new foods pop onto the shelf. (No message listing them and today's known
  // recipe any more: the shelf shows both. The user, 12/11: "每日新开业的时候 不要弹窗显示会做的菜和食材了 因为市场里都看得到")
  if (fxOn()) document.querySelectorAll("#shop .crate").forEach((c, i) => c.animate(
    [{ transform: "translateY(-24px) scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 420, delay: 200 + i * 90, easing: "cubic-bezier(.3,1.5,.5,1)", fill: "backwards" }));
  checkStuck();
}

// Can the player still make some dish of at least `minQ` stars from what they own plus
// today's market, with the coins they have, at today's price? An n-star unit takes 2^(n-1) one-star
// units of the same food (merged), so the missing ones are bought at 1★.
function canMakeDish(minQ) {
  const owned = [...state.inventory, ...state.pot.filter(Boolean)];
  const costFor = (type, q) => {
    if (owned.some(i => i.type === type && i.q >= q)) return 0;
    const have = owned.filter(i => i.type === type).reduce((n, i) => n + 2 ** i.q, 0); // in 1★ units
    const missing = 2 ** q - have;
    if (missing <= 0) return 0;
    const offer = state.market.find(m => m.type === type);
    return offer && offer.stock >= missing ? missing * marketPrice(type) : Infinity;
  };
  const costOf = (r, q) => r.ingredients.reduce((s, i) => s + costFor(i, q), 0);
  const makeable = r => state.poolRecipes.includes(r.id) && r.ingredients.every(i => state.unlocked.includes(i));
  if (D.recipes.some(r => makeable(r) && costOf(r, minQ) <= state.coins)) return true;
  // or cook a second copy of a ready dish that is one star short, and merge the two
  return minQ > 0 && state.dishes.some(d => d.q === minQ - 1 && costOf(recipeById(d.recipeId), d.q) <= state.coins);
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
  toast(t("swapHint"), true);
  showTip("swap", "#order-rail .slip.arrived .swap-corner", "right");
}

// The highest star tier the ready dishes reach, counting merges of identical dishes (2 x 1★ -> 2★).
function bestDishQ() {
  let best = -1;
  const counts = new Map(); // recipe -> dishes per star tier
  for (const d of state.dishes) {
    if (!counts.has(d.recipeId)) counts.set(d.recipeId, new Array(QUALITY_COUNT).fill(0));
    counts.get(d.recipeId)[d.q]++;
  }
  for (const c of counts.values()) {
    for (let q = 0; q < QUALITY_COUNT; q++) {
      if (q + 1 < QUALITY_COUNT) c[q + 1] += Math.floor(c[q] / 2);
      if (c[q] > 0) best = Math.max(best, q);
    }
  }
  return best;
}

// Stuck = no dish anyone at the counter will accept, no free spot for a customer who might
// accept one, and no dish that could still be made for the customers who can come. If swapping a
// customer could still help, the player is told to; otherwise the game ends (there is no closing
// early, so the day cannot end without its sales).
function checkStuck() {
  if (state.over || seasoning || customerRolling) return; // a customer on the way is checked when they arrive
  setSwapNudge(false);
  const top = bestDishQ(); // ready dishes, merged where possible
  const waiting = state.counter.filter(Boolean);
  if (waiting.some(c => top >= c.minQ)) return;
  const canRollMore = canArrive(); // one of today's customers can still come
  if (!canRollMore && !waiting.length) return; // nobody left to sell to today (the day ends with the last sale)
  if (state.dishes.length && canRollMore) return; // the next customer may accept a ready dish
  // Star tier needed: the easiest customer waiting, or 1★ if another customer can still come.
  const need = canRollMore ? 0 : Math.min(...waiting.map(c => c.minQ));
  if (canMakeDish(need)) return;
  // No free rescue (the user, 12/10: "免费兜底机制不要保留"): the sheet's FREE_FALLBACK_UNITS is not read.
  // A swapped-in customer may take a dish you have or can make (students take 1★).
  if (waiting.length && refreshAffordable() && (state.dishes.length || canMakeDish(0))) return hintSwap();
  const broke = state.market.some(m => m.stock > 0 && state.coins < marketPrice(m.type));
  endGame("stuck", state.dishes.length || need > 0 ? "stuckPicky" : broke ? "stuckBroke" : "stuckSoldOut");
}

function endGame(kind, reasonKey) {
  if (state.over) return;
  state.over = true;
  const x = tally(state.log);
  logAction("game_end", { kind, reason: reasonKey || "", days: state.day, discovered: state.knownRecipes.length,
    poolRecipes: state.poolRecipes.length, earned: state.earnedTotal });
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
      t("sumRewards", { tips: x.tips, wants: x.wants, discovery: x.discovery, mismatches: x.mismatches }),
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

// 0 for starting ingredients, otherwise its position in the unlock order (later = higher).
function unlockRank(type) {
  if (D.ingredients[type].start) return 0;
  const i = state.unlockOrder.indexOf(type);
  return i < 0 ? 99 : i + 1;
}

// The recipe book has a tab per taste (playtest 12/9): customers order a taste, so you can look up
// the dishes you know of that taste. A dish of two tastes is under both. The open tab is remembered
// while the page is open.
// Under the tabs, the unlocked foods of that taste (all of them on "All"): pick one to see only its dishes and what
// it goes with (the user, 12/11: "甜的里面细化到具体哪几个食材 … 然后可以搭配什么").
let bookTab = "all", bookFood = null;
function showRecipeBook() {
  const pool = D.recipes.filter(r => state.poolRecipes.includes(r.id));
  const known = pool.filter(r => state.knownRecipes.includes(r.id));
  const tabs = el("div", "book-tabs"), foods = el("div", "book-foods"), page = el("div", "book");
  const order = Object.keys(D.ingredients);
  const draw = () => {
    const ofTab = state.unlocked.filter(k => bookTab === "all" || D.ingredients[k].taste === bookTab)
      .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    if (bookFood && !ofTab.includes(bookFood)) bookFood = null;
    foods.innerHTML = "";
    foods.appendChild(el("span", "book-foods-label", t("bookFoods")));
    for (const k of [null, ...ofTab]) {
      const chip = el("button", "food-chip" + (k ? "" : " all") + (k === bookFood ? " on" : ""));
      chip.type = "button";
      if (k) { chip.append(ingredientArt(k), el("span", "", ingName(k))); chip.title = t("bookFoodTip", { name: ingName(k) }); }
      else chip.append(el("span", "", t("bookFoodAll")));
      chip.setAttribute("aria-pressed", k === bookFood ? "true" : "false");
      chip.onclick = () => { bookFood = k; draw(); };
      foods.appendChild(chip);
    }
    tabs.innerHTML = "";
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
    drawBookPage(page, pool, bookTab, bookFood);
  };
  draw();
  const body = el("div", "book-wrap");
  body.append(tabs, foods, page);
  showModal({
    title: t("recipeBookTitle", { n: known.length, total: pool.length }),
    body,
    lines: known.length === pool.length ? [t("allDiscovered")] : []
  });
}

// One tab of the recipe book: "all" or a taste id; with a food picked, that food's page.
function drawBookPage(page, pool, tab, food) {
  page.innerHTML = "";
  page.scrollTop = 0;
  if (food) { drawFoodPage(page, pool, tab, food); return; }
  const dishes = pool.filter(r => tab === "all" || recipeTastes(r).includes(tab));
  const known = dishes.filter(r => state.knownRecipes.includes(r.id));
  if (known.length) {
    const list = el("div", "recipe-list");
    for (const r of known) list.appendChild(knownDishRow(r));
    page.appendChild(list);
  } else if (tab !== "all") {
    page.appendChild(el("p", "book-empty", t("bookNoneYet", { taste: tasteName(tab) })));
  }

  // Hints: undiscovered dishes the player could already cook show only their newer
  // ingredient ("??? = Avocado + ???"). Dishes needing a locked ingredient are only counted.
  // The hidden one is always unlocked (a starter, or unlocked before the one shown) but may not be in
  // the pantry; a note under the title says so (12/10: the user asked whether ??? could be locked).
  const undiscovered = dishes.filter(r => !state.knownRecipes.includes(r.id));
  const makeable = undiscovered.filter(r => r.ingredients.every(i => state.unlocked.includes(i)));
  const lockedCount = undiscovered.length - makeable.length;
  if (makeable.length > 0) {
    const hints = el("div", "hints");
    hints.appendChild(el("h3", "", t("hintTitle", { n: makeable.length })));
    hints.appendChild(el("p", "hint-note", t("hintNote")));
    const chips = el("div", "hint-chips");
    for (const r of makeable) {
      const reveal = [...r.ingredients].sort((x, y) => unlockRank(y) - unlockRank(x))[0];
      const chip = el("span", "hint-chip");
      chip.append(ingredientArt(reveal), el("span", "", t("hintChip", { a: ingName(reveal) })));
      chips.appendChild(chip);
    }
    hints.appendChild(chips);
    page.appendChild(hints);
  }
  if (lockedCount > 0) page.appendChild(el("p", "locked-note", t("lockedMore", { n: lockedCount })));

  // Pairs already tried with no result, so the player doesn't waste food on them again (no taste: "all" only).
  if (tab === "all" && state.failedPairs.length > 0) {
    const tried = el("div", "tried");
    tried.appendChild(el("h3", "", t("triedTitle")));
    const chips = el("div", "tried-chips");
    for (const key of state.failedPairs) {
      const [a, b] = key.split("+").map(ingName);
      chips.appendChild(el("span", "tried-chip", a + " + " + b));
    }
    tried.appendChild(chips);
    page.appendChild(tried);
  }
}

// One food in the recipe book: the dishes you know with it (of the open tab's taste), then every unlocked food it
// could go with: ✓ a dish you know (shown), ? not tried yet, ✗ tried with no dish. Nothing about an undiscovered dish
// is given away beyond how many are left, as the hints already say.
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
function drawFoodPage(page, pool, tab, food) {
  const name = ingName(food);
  const withIt = pool.filter(r => r.ingredients.includes(food));
  const known = withIt.filter(r => state.knownRecipes.includes(r.id) && (tab === "all" || recipeTastes(r).includes(tab)));
  page.appendChild(el("h3", "book-sub", t("bookFoodTitle", { name })));
  if (known.length) {
    const list = el("div", "recipe-list");
    known.forEach(r => list.appendChild(knownDishRow(r)));
    page.appendChild(list);
  } else page.appendChild(el("p", "book-empty", t("bookFoodNone", { name })));
  const order = Object.keys(D.ingredients);
  const pairs = el("div", "pairs");
  pairs.append(el("h3", "", t("bookPairsTitle", { name })), el("p", "hint-note", t("bookPairsNote")));
  const grid = el("div", "pair-chips");
  const rank = { ok: 0, new: 1, no: 2 };
  const partners = state.unlocked.filter(k => k !== food).map(p => {
    const dish = withIt.find(r => r.ingredients.includes(p) && state.knownRecipes.includes(r.id));
    const status = dish ? "ok" : state.failedPairs.includes(pairKey(food, p)) ? "no" : "new";
    return { p, dish, status };
  }).sort((x, y) => rank[x.status] - rank[y.status] || order.indexOf(x.p) - order.indexOf(y.p));
  for (const { p, dish, status } of partners) {
    const chip = el("span", "pair-chip " + status);
    chip.append(ingredientArt(p), el("span", "pair-name", ingName(p)));
    if (dish) {
      chip.append(el("span", "pair-mark", "="), dishArt(dish));
      chip.title = t("pairKnown", { a: name, b: ingName(p), dish: dishName(dish) });
    } else {
      chip.appendChild(el("span", "pair-mark", status === "no" ? "✗" : "?"));
      chip.title = t(status === "no" ? "pairFailed" : "pairUntried", { a: name, b: ingName(p) });
    }
    grid.appendChild(chip);
  }
  pairs.appendChild(grid);
  page.appendChild(pairs);
  const left = withIt.filter(r => !state.knownRecipes.includes(r.id));
  const open = left.filter(r => r.ingredients.every(i => state.unlocked.includes(i))).length;
  if (open) page.appendChild(el("p", "locked-note", t("bookFoodLeft", { n: open, name })));
  if (left.length > open) page.appendChild(el("p", "locked-note", t("bookFoodLocked", { n: left.length - open, name })));
}

// ---------- first-time tips ----------
// Each tip appears once, next to the thing it explains, when its moment comes (the order of
// the onboarding script). "Got it" closes it and shows the next one; "?" lists them all.
const TIP_ORDER = ["welcome", "buy", "bell", "cook", "discover", "serve", "sales", "merge", "dishMerge", "season", "critic", "swap"];
let tipsSeen = new Set();
try { tipsSeen = new Set(JSON.parse(localStorage.getItem("wk_tips_seen") || "[]")); } catch (e) {}
const tipQueue = [];
let tipActive = null;

// A tip in the current language (English if the Chinese file has no such tip).
function tipFor(key) {
  const tip = (S.tips && S.tips[key]) || LANGS.en.tips[key];
  // {s2} / {s3}: the total sales from which customers want 2★ / 3★ (the user, 12/10: the tutorial should say
  // they don't come early)
  return { title: tip.title, text: tip.text.replaceAll("{pct}", MARKUP_PCT).replaceAll("{n}", CUSTOMERS_PER_DAY)
    .replaceAll("{s2}", econ("CUSTOMER_GROWTH_TRANSITION_SALES", 53)).replaceAll("{s3}", econ("CUSTOMER_GROWTH_LATE_SALES", 120)) };
}
function showTip(key, targetSel, side) {
  if (tipsSeen.has(key) || tipQueue.some(q => q.key === key) || (tipActive && tipActive.key === key)) return;
  tipQueue.push({ key, targetSel, side });
  if (!tipActive) nextTip();
}
function nextTip() {
  tipActive = tipQueue.shift() || null;
  drawTip();
}
// Draws the current tip (again after a language switch).
function drawTip() {
  $("tips").innerHTML = "";
  document.querySelectorAll(".tip-focus").forEach(n => n.classList.remove("tip-focus"));
  if (!tipActive) return;
  const { key, targetSel, side } = tipActive;
  const target = document.querySelector(targetSel);
  const tip = el("div", "tip");
  const data = tipFor(key);
  tip.append(el("div", "tip-title", data.title), el("div", "", data.text));
  const ok = el("button", "btn gold", t("gotIt"));
  ok.onclick = () => {
    tipsSeen.add(key);
    try { localStorage.setItem("wk_tips_seen", JSON.stringify([...tipsSeen])); } catch (e) {}
    nextTip();
  };
  tip.appendChild(ok);
  $("tips").appendChild(tip);
  if (target) target.classList.add("tip-focus");
  placeTip(tip, target, side);
}
function placeTip(tip, target, side) {
  const W = 340, H = tip.offsetHeight, pad = 16;
  let x = 960 - W / 2, y = 400, arrow = "";
  if (target && side !== "center") {
    const r = target.getBoundingClientRect(), s = $("stage").getBoundingClientRect();
    const tl = { x: (r.left - s.left) / stageScale, y: (r.top - s.top) / stageScale, w: r.width / stageScale, h: r.height / stageScale };
    if (side === "right") { x = tl.x + tl.w + pad; y = tl.y + Math.min(tl.h / 2, 120) - 32; arrow = "arrow-left"; }
    if (side === "left") { x = tl.x - W - pad; y = tl.y + Math.min(tl.h / 2, 120) - 32; arrow = "arrow-right"; }
    if (side === "below") { x = tl.x + Math.min(tl.w / 2, 300) - 40; y = tl.y + tl.h + pad; arrow = "arrow-up"; }
    if (side === "above") { x = tl.x + 40; y = tl.y - H - pad; arrow = "arrow-down"; }
  }
  const cx = Math.max(pad, Math.min(1920 - W - pad, x)), cy = Math.max(pad, Math.min(1080 - H - pad, y));
  tip.style.left = cx + "px"; tip.style.top = cy + "px";
  if (arrow) tip.classList.add(arrow);
  tip.style.setProperty("--ax", Math.max(24, Math.min(W - 40, x + 40 - cx)) + "px");
}
function showHelp() {
  const list = el("div", "help-list");
  for (const key of TIP_ORDER) {
    const row = el("div");
    row.append(el("b", "", tipFor(key).title), document.createTextNode(tipFor(key).text));
    list.appendChild(row);
  }
  showModal({ title: t("helpTitle"), body: list });
}

// ---------- drag and drop ----------
// Payloads: { kind: "stack", type, q } from the pantry, { kind: "dish", id } from the tray.
let dragging = null; // kept here because dataTransfer is unreadable during dragover

function makeDraggable(node, payload, artNode) {
  node.draggable = true;
  node.addEventListener("dragstart", e => {
    dragging = payload;
    e.dataTransfer.setData("text/plain", payload.kind);
    e.dataTransfer.effectAllowed = "move";
    // A slightly bigger copy of the picture follows the pointer, with a soft shadow.
    if (artNode && e.dataTransfer.setDragImage) {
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

// accepts(drag) decides whether to highlight; onDrop(drag) performs the action.
function makeDropTarget(node, accepts, onDrop, onOver) {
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
}

// ---------- rendering ----------

function render(popStack = null, popDish = null) {
  renderTopBar();
  renderPantry(popStack);
  renderPot();
  renderTray(popDish);
  renderCounter();
  renderRollArea();
  renderShop();
  renderToday();
  fitPantry(); // after the market: the pantry gets the rest of the column
  updateRefreshButtons();
  refreshOrders();
  saveGame(); // every move ends in a render
}

function renderTopBar() {
  $("day-num").textContent = TEST_DAYS > 0 ? t("dayOf", { n: state.day, max: TEST_DAYS }) : state.day;
  $("left-num").textContent = Math.max(0, CUSTOMERS_PER_DAY - state.servedToday);
  $("coin-num").textContent = coinShown ?? state.coins;
  const found = state.knownRecipes.filter(id => state.poolRecipes.includes(id)).length;
  $("recipe-label").textContent = t("recipeBook", { n: found, total: state.poolRecipes.length });

  if (roadHold) drawRoad(roadSnap); else drawRoad(roadView());
}

// The unlock road (UI brief 12/10): where you are (the last food unlocked), the stretch you're on (filled as
// far as your Total Sales go), the next food in colour, the 3 after it as dark silhouettes, then "+N" for the
// rest. After an unlock's celebration the road moves on one stop (releaseRoad).
let roadHold = 0, roadSnap = null;
function roadView() {
  const stage = state.unlockOrder.length;
  const left = Math.max(0, Math.min(THRESHOLDS.length - stage, state.pool.length - state.unlocked.length));
  const queue = left ? upcomingUnlocks().slice(0, Math.min(ROAD_SHOW, left)) : [];
  const from = stage > 0 ? THRESHOLDS[stage - 1] : 0, goal = THRESHOLDS[stage];
  const progress = left ? Math.max(0, Math.min(1, (state.earnedTotal - from) / (goal - from))) : 1;
  return { stage, last: state.unlockOrder[stage - 1] || null, queue, more: Math.max(0, left - queue.length), goal, progress };
}
function drawRoad(v, moveOn = false) {
  $("road-label").innerHTML = v.queue.length
    ? t("road", { n: state.earnedTotal, goal: v.goal, name: esc(ingName(v.queue[0])) })
    : t("roadAll", { n: state.earnedTotal });
  const track = $("road-track");
  track.innerHTML = "";
  const row = el("div", "road-row");
  const here = el("div", "road-node done" + (v.last ? "" : " start"));
  if (v.last) { here.appendChild(ingredientArt(v.last)); here.title = ingName(v.last); }
  else here.title = t("roadStart");
  row.appendChild(here);
  v.queue.forEach((k, i) => {
    const seg = el("div", "road-seg" + (i === 0 ? " now" : ""));
    if (i === 0) { const fill = el("div", "road-fill"); fill.style.width = (v.progress * 100) + "%"; seg.appendChild(fill); }
    row.appendChild(seg);
    const node = el("div", "road-node " + (i === 0 ? "next" : "soon"));
    node.appendChild(ingredientArt(k));
    node.title = i === 0 ? `${ingName(k)} · ${v.goal}` : t("roadSoon", { n: THRESHOLDS[v.stage + i] });
    row.appendChild(node);
  });
  if (v.more) {
    row.appendChild(el("div", "road-seg"));
    const more = el("div", "road-more", "+" + v.more);
    more.title = t("roadMore", { n: v.more });
    row.appendChild(more);
  }
  track.appendChild(row);
  if (moveOn && row.children.length > 2) { // slide in from one stop to the right: the road moved on
    const step = row.children[2].offsetLeft - row.children[0].offsetLeft;
    row.animate([{ transform: `translateX(${step}px)` }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.3, .8, .3, 1)" });
  }
}
function releaseRoad() {
  if (roadHold > 0) roadHold--;
  if (roadHold === 0) drawRoad(roadView(), true);
}

// Pantry: one pile per food + star tier, with a count. Click a pile to put one in the wok;
// drop a pile on itself (or double-click it) to merge two into one with an extra star.
function renderPantry(popStack) {
  const grid = $("pantry");
  grid.innerHTML = "";
  const order = Object.keys(D.ingredients);
  const piles = new Map();
  for (const i of onHand()) {
    const k = stackKey(i.type, i.q);
    if (!piles.has(k)) piles.set(k, { type: i.type, q: i.q, items: [] });
    piles.get(k).items.push(i);
  }
  const list = [...piles.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || b.q - a.q);
  if (!list.length) grid.appendChild(el("div", "empty-note", "…"));
  const inWok = state.pot.filter(Boolean);
  const partner = inWok.length === 1 ? inWok[0].type : null;
  for (const pile of list) {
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
    if (tried) node.appendChild(el("div", "tried-mark", t("triedMark")));
    if (knownDish) node.appendChild(el("div", "known-mark", t("knownMark")));
    node.appendChild(el("div", "label", ingName(pile.type)));
    node.title = `${ingName(pile.type)} ${qName(pile.q)} · ${tasteName(D.ingredients[pile.type].taste)}` +
      (tried ? " · " + t("triedWith", { name: ingName(partner) }) : "") +
      (knownDish ? " · " + t("knownWith", { name: ingName(partner), dish: dishName(knownDish) }) : "");
    makeDraggable(node, { kind: "stack", type: pile.type, q: pile.q }, art);
    makeDropTarget(node,
      d => d.kind === "stack",
      d => (d.type === pile.type && d.q === pile.q) ? mergeStack(pile.type, pile.q)
        : toast(t(d.type === pile.type ? "mergeNeedTwo" : "mergeDiffType"), true));
    // single click = into the wok; double click = merge (the single click waits a moment)
    let clickTimer = null;
    node.addEventListener("click", () => {
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        const item = onHand().find(i => i.type === pile.type && i.q === pile.q);
        if (item) putInPot(item.id);
      }, 230);
    });
    node.addEventListener("dblclick", () => { clearTimeout(clickTimer); mergeStack(pile.type, pile.q); });
    grid.appendChild(node);
  }
}

// UI brief v6 (14.5, 14.9): the pantry never scrolls. The foods stand right on the panel (no cubby frames), 76px, 5 a
// row, 16px apart, with the name always under each (two lines for a long English name while there is room, else one
// line cut short, the whole name in the tooltip). With many piles they get smaller and more fit a row, down to 56px;
// if even that does not fit, the market's foods are drawn smaller (2 steps) so the market panel gets shorter; only
// then (some 30 piles) the foods go below 56px.
const CUBBY = { max: 84, min: 56, last: 36, gap: 16, rowGap: 8, label: 19, label2: 34, cols: 5, edge: 8 }; // edge: room for the badges
function fitPantry() {
  const grid = $("pantry"), shop = $("shop");
  if (!$("stage").classList.contains("framed")) return;
  const n = grid.querySelectorAll(".stack").length;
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
  const steps = [[CUBBY.label, ""], [CUBBY.label, "short"], [CUBBY.label, "shorter"]];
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
  const triedBefore = !!(a && b && state.failedPairs.includes(pairKey(a.type, b.type)));
  const recipe = a && b && a.type !== b.type ? findRecipe(a.type, b.type) : null;
  const known = !!(recipe && state.knownRecipes.includes(recipe.id));
  $("pot-hint").textContent = triedBefore ? t("potTried") : known ? t("potKnown", { dish: dishName(recipe) }) : t("potHint");
  $("pot-hint").classList.toggle("warn", triedBefore);
  $("pot-hint").classList.toggle("known", known);
  $("wok").classList.toggle("tried", triedBefore && !cookAnim);
  $("wok").classList.toggle("known", known && !cookAnim);
  const stamp = $("wok-stamp");
  stamp.innerHTML = "";
  stamp.title = "";
  if (known) {
    stamp.append(dishArt(recipe), el("span", "", t("knownStamp")));
    stamp.title = t("potKnown", { dish: dishName(recipe) });
  } else stamp.textContent = t("triedStamp");
}

// The dish tray (UI brief v2, 12/10), right next to the wok: each ready dish is its picture on a plate with a
// star badge. Its name, ingredients, price, tastes and seasoning show in a tooltip (hover) and, for the dish
// tapped (selected), in the line under the tray, with its Season button. Drag a dish onto its twin (same dish,
// same ★) to merge, or onto a customer to serve (a shortcut for the order card's Serve button). While a dish is
// dragged or selected, the customers who would take it glow: green = a full match, yellow = half price.
// More than fit: the strip scrolls; a "+N" chip at its end says how many are out of view.
let selectedDish = null; // id of the dish tapped in the tray
function selectedDishObj() { return state.dishes.find(d => d.id === selectedDish) || null; }
function selectDish(id) { selectedDish = id; hideDishTip(); renderTray(); glowAcceptors(selectedDishObj()); }
function renderTray(popDish) {
  const tray = $("tray");
  tray.innerHTML = "";
  if (selectedDish !== null && !selectedDishObj()) selectedDish = null;
  $("tray-empty").textContent = state.dishes.length ? "" : t("noDishes");
  for (const dish of state.dishes) {
    const r = recipeById(dish.recipeId);
    const twin = state.dishes.some(d => isTwin(d, dish));
    const node = el("div", "tray-dish" + (dish.id === popDish ? " pop" : "") + (twin ? " can-merge" : "")
      + (dish.id === selectedDish ? " selected" : ""));
    node.dataset.id = dish.id;
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.setAttribute("aria-pressed", dish.id === selectedDish ? "true" : "false");
    node.setAttribute("aria-label", `${dishName(r)} · ${qName(dish.q)} · ${t("price")} ${dish.price}`);
    const art = dishArt(r, 0);
    node.append(el("span", "plate"), art, el("span", `dish-stars q${dish.q + 1}`, "★".repeat(dish.q + 1)));
    node.onclick = () => selectDish(dish.id === selectedDish ? null : dish.id);
    node.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); node.click(); } };
    node.addEventListener("mouseenter", () => showDishTip(dish, node));
    node.addEventListener("mouseleave", hideDishTip);
    node.addEventListener("dragstart", () => { hideDishTip(); glowAcceptors(dish); });
    node.addEventListener("dragend", () => glowAcceptors(selectedDishObj()));
    makeDraggable(node, { kind: "dish", id: dish.id }, art);
    // drop an identical dish (same dish, same ★) on this one to merge the two
    makeDropTarget(node, d => d.kind === "dish" && d.id !== dish.id && isTwin(state.dishes.find(x => x.id === d.id), dish),
      d => mergeDishes(d.id, dish.id));
    tray.appendChild(node);
  }
  renderDishDetail();
  requestAnimationFrame(updateTrayMore);
  if (state.dishes.some(a => state.dishes.some(b => isTwin(a, b)))) showTip("dishMerge", "#tray-area", "above");
}
// What the tooltip and the selected-dish line say about a dish: its two ingredients, stars and price, tastes,
// bonuses, how many seasoning rolls it has had, and a warning once its price is at the top budget.
function dishFacts(dish) {
  const r = recipeById(dish.recipeId);
  const box = el("div", "dish-facts");
  const head = el("div", "facts-head");
  head.append(el("span", "dname", dishName(r)));
  const ings = el("span", "facts-ings");
  r.ingredients.forEach((i, k) => { if (k) ings.append(el("span", "", "+")); ings.append(ingredientArt(i)); });
  head.append(ings);
  const price = el("div", "price-line");
  price.innerHTML = `${esc(qName(dish.q))} · ${esc(t("price"))} <b>${esc(dish.price)}</b>`;
  const chips = el("span", "chips");
  recipeTastes(r).forEach(x => chips.appendChild(tasteChip(x)));
  price.appendChild(chips);
  box.append(head, price);
  const extras = [];
  if (dish.qualityBonus > 0) extras.push(t("starBonus", { n: dish.qualityBonus }));
  if (dish.seasonBonus > 0) extras.push(t("seasonBonus", { n: dish.seasonBonus }));
  if (!state.soldRecipes.includes(r.id) && econ("DISCOVERY_BONUS", 0) > 0) extras.push(t("firstSaleTag", { n: econ("DISCOVERY_BONUS", 0) }));
  extras.push(t("seasonStatus", { used: dish.seasonUsed, max: SEASON_MAX }));
  box.appendChild(el("div", "bonus", extras.join(" · ")));
  // Budget cap: seasoning past the top budget earns nothing extra.
  const top = topBudgetFor(dish);
  if (top && dish.price >= top.n && dish.seasonUsed < SEASON_MAX) box.appendChild(el("div", "budget-warn", t("atCap")));
  return box;
}
// The line under the tray: the selected dish and its Season button (same rules and numbers as before).
function renderDishDetail() {
  const box = $("tray-detail");
  box.innerHTML = "";
  const dish = selectedDishObj();
  box.classList.toggle("empty", !dish);
  if (!dish) { if (state.dishes.length) box.appendChild(el("p", "hint", t("trayPick"))); return; }
  const btn = el("button", "btn red season-btn", dish.seasonUsed >= SEASON_MAX
    ? t("seasonMaxed", { max: SEASON_MAX })
    : t("seasonBtn", { bonus: seasonBonusFor(dish.seasonUsed + 1, dish.price), used: dish.seasonUsed, max: SEASON_MAX }));
  btn.disabled = dish.seasonUsed >= SEASON_MAX || state.over || seasoning;
  btn.onclick = () => season(dish.id);
  box.append(dishFacts(dish), btn);
}
function showDishTip(dish, node) {
  if (dragging) return;
  const tip = $("dish-tip");
  tip.innerHTML = "";
  tip.appendChild(dishFacts(dish));
  tip.classList.remove("hidden");
  const c = stageXY(node), half = node.offsetHeight / 2;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.round(Math.max(8, Math.min(1920 - w - 8, c.x - w / 2))) + "px";
  tip.style.top = Math.round(c.y - half - h - 12) + "px";
}
function hideDishTip() { $("dish-tip").classList.add("hidden"); }
// Customers who would take this dish glow (dragged or selected): green = a full match, yellow = half price.
function glowAcceptors(dish) {
  state.counter.forEach(c => {
    if (!c) return;
    const p = dish && dish.q >= c.minQ ? paymentFor(dish, c) : null;
    for (const node of [guestNodes.get(c.id), slipNodes.get(c.id)]) {
      if (!node) continue;
      node.classList.toggle("glow-good", !!p && p.match);
      node.classList.toggle("glow-half", !!p && !p.match);
    }
  });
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
//   no ready dish has the stars they need: no button;
//   some do, but none matches (wrong taste or a food they won't eat, so paid at the mismatch rate): yellow;
//   one matches: green, with the bonus shown if a matching dish also has the food they'd like.
// Pressing it never picks a dish for you: one dish they'd take -> a confirmation with what they'd pay;
// several -> a picker, best paying first. Identical dishes (same dish, stars, price and seasoning) are one
// choice, listed once with "×n" (two of the same are no real decision). Dragging a dish onto the customer
// still works the same.
function serveOptions(c) {
  return state.dishes.filter(d => d.q >= c.minQ).map(d => ({ dish: d, p: paymentFor(d, c) }))
    .sort((a, b) => b.p.total - a.p.total || b.p.match - a.p.match || a.dish.id - b.dish.id);
}
function updateServeButtons() {
  for (const c of state.counter) {
    const slip = c && slipNodes.get(c.id);
    const b = slip && slip.querySelector(".serve-stamp");
    if (!b) continue;
    const opts = serveOptions(c), good = opts.filter(o => o.p.match);
    const kind = !opts.length ? "none" : good.length ? "good" : "half";
    b.className = "serve-stamp " + kind;
    const text = b.querySelector(".stamp-text");
    text.innerHTML = "";
    if (kind === "good") {
      text.append(el("span", "", t("serveGood")));
      const bonus = Math.max(0, ...good.map(o => o.p.wantBonus));
      if (bonus) text.append(el("span", "serve-bonus", "+" + bonus));
    } else if (kind === "half") text.append(el("span", "", t("serveHalf")));
    b.disabled = kind === "none" || state.over;
    b.title = kind === "none" ? "" : t(kind === "good" ? "serveGoodTitle" : "serveHalfTitle", { name: guestName(c) });
  }
}
// UI brief v6 (14.13), v7 (14.16) and the user's reference picture (12/11, "上菜界面参考这个图"): the question as the
// title, the customer's request (taste, foods, budget), then one paper ticket per dish they would take, best paying
// first, then Cancel. Each ticket: the dish, its name and stars, ✓ / ✗ for each thing they asked for, then ink tags:
// full or half price, the taste tip, the liked-food bonus, a new discovery (the first-sale reward); on the right the
// price this customer pays for the dish and a Serve stamp, green when every demand is met, else yellow. The ticket's
// outline: green (all met), yellow (some), brown (none). Every tag comes from paymentFor, which also pays the coins:
// the tip is the taste tip, so a dish of their taste without the food they'd like still gets it.
function pickRow(g, c, onServe) {
  const { dish, p } = g, r = recipeById(dish.recipeId);
  const reqs = [p.tasteOk];
  if (c.want) reqs.push(p.wantOk);
  if (c.dislike) reqs.push(!p.disliked);
  const met = reqs.filter(Boolean).length, level = met === reqs.length ? "good" : met ? "part" : "none";
  const row = el("div", "pick-row " + level + (g.ids.includes(selectedDish) ? " selected" : ""));
  const info = el("div", "pick-info");
  info.appendChild(el("div", "pick-name", `${dishName(r)} · ${qName(dish.q)}${g.ids.length > 1 ? " ×" + g.ids.length : ""}`));
  const checks = el("div", "pick-checks");
  const check = (ok, text) => {
    const n = el("span", "pick-check " + (ok ? "ok" : "no"));
    n.append(el("b", "", ok ? "✓" : "✗"), el("span", "", text));
    checks.appendChild(n);
  };
  check(p.tasteOk, tasteName(c.taste));
  if (c.want) check(p.wantOk, ingName(c.want));
  if (c.dislike) check(!p.disliked, t(p.disliked ? "pickWith" : "pickWithout", { name: ingName(c.dislike) }));
  info.appendChild(checks);
  const tags = el("div", "pick-tags");
  tags.appendChild(el("span", "pick-tag " + (p.match ? "tag-full" : "tag-half"), t(p.match ? "pickFull" : "pickHalf")));
  if (p.tip) tags.appendChild(el("span", "pick-tag tag-tip", t("pickTip", { n: p.tip })));
  if (p.wantBonus) tags.appendChild(el("span", "pick-tag tag-want", t("pickWant", { n: p.wantBonus })));
  if (p.discovery) tags.appendChild(el("span", "pick-tag tag-first", t("pickFirst", { n: p.discovery })));
  info.appendChild(tags);
  const price = el("div", "pick-price");
  const num = el("div", "pick-num");
  num.append(uiImg(D.ui.coin), el("b", "", p.pay));
  price.append(num, el("small", "", t("pickPrice")));
  const btn = el("button", "pick-btn " + (level === "good" ? "good" : "part"), t("pickServe"));
  btn.type = "button";
  btn.onclick = onServe;
  row.append(dishArt(r, dish.q), info, price, btn);
  return row;
}
// the customer's request at the top of the picker: their taste, the food they'd like, the food they won't eat, the
// budget (the most they pay for a dish)
function pickRequest(c) {
  const box = el("div", "pick-request");
  const head = el("div", "pick-req-head");
  const budget = el("span", "pick-budget");
  budget.append(uiImg(D.ui.coin), el("span", "", t("pickBudget", { n: c.budget })));
  head.append(el("span", "pick-req-title", t("pickRequest")), budget);
  const wants = el("div", "pick-req-wants");
  const taste = el("span", "pick-req-taste", tasteName(c.taste));
  taste.style.color = (D.tasteColors && D.tasteColors[c.taste]) || "";
  wants.appendChild(taste);
  if (c.want) {
    const like = el("span", "pick-req-food");
    like.append(fitArt(ingredientArt(c.want)), el("span", "", ingName(c.want)));
    wants.appendChild(like);
  }
  if (c.dislike) {
    const no = el("span", "pick-req-food no");
    const food = el("span", "no-food");
    food.appendChild(fitArt(ingredientArt(c.dislike)));
    no.append(food, el("span", "", t("pickWithout", { name: ingName(c.dislike) })));
    wants.appendChild(no);
  }
  box.append(head, wants);
  return box;
}
function closeModal() { modalQueue.shift(); openNextModal(); }
function serveClicked(custId) {
  const c = state.counter.find(x => x && x.id === custId);
  if (!c || state.over || seasoning) return;
  const opts = serveOptions(c);
  if (!opts.length) return;
  hideDishTip();
  const groups = [];
  for (const o of opts) {
    const g = groups.find(x => x.dish.recipeId === o.dish.recipeId && x.dish.q === o.dish.q && x.dish.price === o.dish.price
      && x.dish.seasonUsed === o.dish.seasonUsed);
    if (g) g.ids.push(o.dish.id); else groups.push({ ...o, ids: [o.dish.id] });
  }
  // the customer's spot is looked up again when the player answers; of identical dishes, the selected one goes
  const go = g => {
    const slot = state.counter.findIndex(x => x && x.id === custId);
    if (slot >= 0) serve(g.ids.includes(selectedDish) ? selectedDish : g.ids[0], slot);
  };
  const body = el("div", "pick-body");
  const list = el("div", "pick-list");
  for (const g of groups) list.appendChild(pickRow(g, c, () => { closeModal(); go(g); }));
  body.append(pickRequest(c), list);
  showModal({ title: t("pickTitle", { name: guestName(c) }), body, compact: true, picker: true,
    button: t("cancel"), buttonClass: "gold" });
}
// After every move: the order cards' buttons, the glow for the selected dish, and the cards' fit in the scene.
function refreshOrders() {
  sizeSlips();
  updateServeButtons();
  glowAcceptors(selectedDishObj());
  for (const [id, node] of guestNodes) {
    const c = state.counter.find(x => x && x.id === id);
    if (c) { fitGuest(node, c); fitSlip(slipNodes.get(id)); }
  }
}

// "Today" in the kitchen row (UI brief 12/10): coins earned today and customers still to serve, plus a
// shortcut to the recipe book. Light on purpose.
function renderToday() {
  $("today-title").textContent = t("chalkDay", { n: state.day });
  const stats = $("today-stats");
  stats.innerHTML = "";
  const coins = el("span", "today-stat");
  coins.append(el("span", "", t("chalkCoins")), uiImg(D.ui.coin), el("b", "", state.coinsToday));
  coins.title = t("todayCoins");
  const left = el("span", "today-stat", t("chalkLeft", { n: Math.max(0, CUSTOMERS_PER_DAY - state.servedToday) }));
  left.title = t("statLeft");
  stats.append(coins, left);
}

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
  return DOOR_AREA + (slot + 0.5) / COUNTER_SLOTS * (end - DOOR_AREA);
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
  node.style.setProperty("--pic", `url("${artPath(c.look)}")`); // for the counter's shadow on them (style.css)
  placeGuest(node, c);
  const body = el("div", "body");
  body.appendChild(artEl(c.look, typeName(c.type), ct.color, 0, !lookName(c.look)));
  node.append(body);
  setFace(node, c, "wait"); // UI brief v7 (15.2): the waiting face; the others are loaded now so they swap at once
  for (const mood of ["happy", "disgust"]) { const pre = new Image(); pre.src = artPath(faceFile(c.look, mood)); }
  makeDropTarget(node, d => d.kind === "dish", d => serve(d.id, slot), d => markMatch(slipNodes.get(c.id), c, d));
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
  return { backgroundImage: `url("${artPath(D.ui[s.sheet])}")`, backgroundRepeat: "no-repeat",
    backgroundSize: `${W / w * 100}% ${H / h * 100}%`,
    backgroundPosition: `${w < W ? x / (W - w) * 100 : 0}% ${h < H ? y / (H - h) * 100 : 0}%` };
}
function sprite(name, cls) {
  const n = el("span", "sprite " + (cls || ""));
  Object.assign(n.style, spriteStyle(name));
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
  makeDropTarget(slip, d => d.kind === "dish", d => serve(d.id, slot), d => markMatch(slip, c, d));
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
    // the food they'd like and what it adds (+1: a bonus; "Must have" if the Economy sheet makes it needed for full
    // price)
    if (c.want) {
      const must = econ("INGREDIENT_REQUIRED_FOR_FULL_PRICE", 0) === 1;
      const bonus = econ("INGREDIENT_MATCH_BONUS", econ("TASTE_TIP", 1));
      const like = el("span", "slip-like match m-want");
      like.title = must ? t("wantNeedTitle", { name: ingName(c.want) }) : t("wantBonusTitle", { name: ingName(c.want), n: bonus });
      like.append(el("span", "slip-label", t(must ? "slipMust" : "slipLikes")), fitArt(ingredientArt(c.want)));
      if (bonus > 0) like.appendChild(el("span", "slip-bonus", "+" + bonus)); // a little gold coin with what it adds
      foods.appendChild(like);
    }
    // the food they won't eat, faded, one red pen line through it
    if (c.dislike) {
      const no = el("span", "slip-no food-no match m-dislike");
      no.title = t("dislikeTitle", { name: ingName(c.dislike) });
      const food = el("span", "no-food");
      food.appendChild(fitArt(ingredientArt(c.dislike)));
      no.append(el("span", "slip-label", t("slipNo")), food);
      foods.appendChild(no);
    }
    rows.appendChild(foods);
  }
  const needs = el("div", "slip-needs");
  // the minimum stars as the number + a hand-drawn star + "+" ("2★+": at least 2 stars), then the budget
  const stars = el("span", `slip-stars q${c.minQ + 1} match m-stars`);
  stars.title = t("minQuality", { q: qName(c.minQ) });
  stars.append(el("span", "stars-n", c.minQ + 1), sprite("penStar", "pen-star"), el("span", "stars-plus", "+"));
  const budget = el("span", "slip-budget");
  budget.title = t("budgetTitle", { n: c.budget });
  budget.append(uiImg(D.ui.coin), el("span", "", c.budget));
  needs.append(stars, el("span", "needs-dot", "·"), budget);
  rows.appendChild(needs);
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
  const line = h * (D.ui.counterTopY ?? 66) / 100;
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
  // the writing sits in the middle of the slip (the user, 12/11 night: "不要太靠左 居中一点"), its lines starting at one
  // left edge; the Serve stamp starts there too when it has room before the swap price
  const rows = slip.querySelector(".slip-rows"), slot = slip.querySelector(".serve-slot");
  if (!rows || !slot) return;
  const stampW = slot.offsetWidth, pad = 27;
  const swap = slip.querySelector(".swap-corner"), cost = swap && swap.querySelector(".swap-cost");
  const limit = cost ? swap.offsetLeft + cost.offsetLeft - 10 : slip.offsetWidth - pad;
  slot.style.left = Math.round(Math.max(pad, Math.min(rows.offsetLeft, limit - stampW))) + "px";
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
  set(".m-taste", recipeTastes(r).includes(c.taste));
  set(".m-want", !!c.want && r.ingredients.includes(c.want));
  set(".m-dislike", !(c.dislike && r.ingredients.includes(c.dislike)));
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
    }, WALK_MS);
  }, delay + 30);
}

function walkOut(node, leave) {
  // UI brief v7 (15.3): no lines or speech bubbles; a served customer reacts with their face (15.2: happy when the
  // dish met every demand, disgusted when not) for about 1.2 s, with the coins above them, then walks off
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
function guestSize(c) { return lookSize(c.look) * (behindCounter() ? (D.ui.customerScale || 1) : 1); }
function placeGuest(node, c) {
  if (!behindCounter()) { // on the floor in front of the counter, as before
    node.style.setProperty("--size", lookSize(c.look));
    node.style.bottom = "";
    delete node.dataset.head;
    return;
  }
  const h = $("scene").clientHeight || 676, line = h * (D.ui.counterTopY ?? 66) / 100, f = figureOf(c);
  const tall = 340 * guestSize(c);
  node.style.setProperty("--size", tall / 340);
  node.style.setProperty("--cut", Math.round(f.waist * tall) + "px"); // the counter's edge, from the picture's top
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
      n.style.backgroundSize = D.ui.sceneBgSize || "cover";
      n.style.backgroundPosition = `center ${D.ui.sceneBgY}`;
    }
    const top = D.ui.counterTopY ?? 66, left = D.ui.counterLeftX ?? 2, right = D.ui.counterRightX ?? 98;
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
  bg.onerror = loadCoverWall;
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
    const crate = el("button", "crate" + (soldOut ? " sold-out" : ""));
    crate.dataset.type = offer.type;
    crate.title = `${ingName(offer.type)} · ${tasteName(info.taste)}`;
    // the food on the board, with how many are left
    const pic = el("div", "crate-pic");
    pic.appendChild(fitArt(ingredientArt(offer.type)));
    if (offer.stock !== Infinity && !soldOut) {
      pic.appendChild(el("div", "crate-count" + (offer.stock === 1 ? " low" : ""), "×" + offer.stock));
    }
    // its price tag: the name, then the coin and the price (the morning price crossed out once the shop is open)
    const tag = el("div", "price-tag");
    tag.appendChild(el("div", "tag-name", ingName(offer.type)));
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
    crate.disabled = state.over || soldOut || state.coins < now;
    crate.classList.toggle("poor", !soldOut && state.coins < now);
    crate.onclick = () => buy(offer.type);
    if (pair && offer.anchor) pair.appendChild(crate); else items.push({ node: crate, span: 1 });
  }
  // UI brief v6: the shelf has 2 boards, SHELF_ROW foods a board; a market of more than 8 (late in the game) puts 5
  // smaller ones on a board, so it stays 2 boards high
  const places = items.reduce((n, it) => n + it.span, 0), perRow = places > 2 * SHELF_ROW ? SHELF_ROW + 1 : SHELF_ROW;
  shop.classList.toggle("tight", perRow > SHELF_ROW);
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

function toast(msg, bad = false) {
  const n = el("div", "toast" + (bad ? " bad" : ""), msg);
  $("toasts").appendChild(n);
  setTimeout(() => n.remove(), 2600);
}

// ---------- setup ----------

// Scale the 1920x1080 stage to fit the window, centered.
function fitStage() {
  const stage = $("stage");
  stageScale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  stage.style.transform = `scale(${stageScale})`;
  stage.style.left = (window.innerWidth - 1920 * stageScale) / 2 + "px";
  stage.style.top = (window.innerHeight - 1080 * stageScale) / 2 + "px";
}

// UI brief v6: the panels are things in the restaurant. Their pictures go into CSS variables (style.css uses
// them), so the one-file version can carry them inside the page like every other picture.
function applyPanelArt() {
  const style = $("stage").style;
  for (const [name, key] of [["--panel-frame", "panelFrame"], ["--tray-art", "dishTray"],
    ["--chalkboard", "chalkboard"], ["--price-tag", "priceTag"], ["--order-slip", "orderSlip"], ["--menu-paper", "menuPaper"]]) {
    if (D.ui[key]) style.setProperty(name, `url("${artPath(D.ui[key])}")`);
  }
  if (D.ui.stove) $("stove-img").src = artPath(D.ui.stove);
  $("stage").classList.toggle("framed", !!D.ui.panelFrame);
  $("stage").classList.toggle("tag-art", !!D.ui.priceTag);
}
function initStaticText() {
  document.title = t("title");
  document.documentElement.lang = isZh() ? "zh-CN" : "en";
  $("pantry-title").textContent = t("pantry");
  $("pot-hint").textContent = t("potHint");
  $("cook-btn").textContent = t("cook");
  $("recipe-btn").title = t("recipeBookHint");
  $("tray-title").textContent = t("trayTitle");
  $("tray-hint").textContent = t("trayHint");
  $("shop-title").textContent = t("shop");
  drawTitle();
  $("stat-day").title = t("statDay");
  $("stat-left").title = t("statLeft");
  $("coin-stat").title = t("statCoins");
  $("help-btn").setAttribute("aria-label", t("helpLabel"));
  $("help-btn").title = t("helpLabel");
  $("sound-btn").setAttribute("aria-label", t("soundLabel"));
  $("sound-btn").title = t("soundLabel");
  for (const b of [$("lang-btn"), $("title-lang-btn")]) {
    b.textContent = t("langButton");
    b.setAttribute("aria-label", t("langLabel"));
    b.title = t("langLabel");
  }
  $("coin-icon").src = artPath(D.ui.coin);
  $("wok-img").src = artPath(D.ui.wokSide || D.ui.wok);
  $("flame-img").src = artPath(D.ui.flame);
  document.querySelectorAll("#steam img").forEach(img => { img.src = artPath(D.ui.steam); });
  $("awning-img").src = artPath(D.ui.awning);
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
  $("wok").addEventListener("click", e => { if (cookAnim && !e.target.closest(".pot-slot")) cookAnim.finish(); });
  $("recipe-btn").addEventListener("click", showRecipeBook);
  $("tray-more").addEventListener("click", scrollTray);
  $("tray").addEventListener("scroll", () => { hideDishTip(); requestAnimationFrame(updateTrayMore); }, { passive: true });
  $("tray").addEventListener("wheel", e => { // a mouse wheel scrolls the strip sideways
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $("tray").scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  $("help-btn").addEventListener("click", showHelp);
  $("roll-btn").addEventListener("click", () => rollForCustomer());
  for (const b of [$("lang-btn"), $("title-lang-btn")]) b.addEventListener("click", () => setLang(isZh() ? "en" : "zh"));
  const soundBtn = $("sound-btn");
  soundBtn.classList.toggle("muted", sfx.muted);
  soundBtn.addEventListener("click", () => soundBtn.classList.toggle("muted", sfx.toggle()));
  $("start-btn").addEventListener("click", startClicked);
  $("continue-btn").addEventListener("click", () => {
    const save = bestSave();
    leaveTitle();
    if (save) loadGame(save); else newGame();
  });
  window.addEventListener("resize", () => { fitStage(); if (tipActive) nextTipReposition(); });
  // closing or hiding the page: save now (the account save may not finish if the page is closing)
  const saveNow = () => { saveGame(); if (cloud.dirty) flushCloud(); };
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNow(); });
  fitStage();
  loadSceneArt();
  applyPanelArt();
  drawRail();
  drawCover();
  if (document.fonts) document.fonts.ready.then(() => { if (state) { renderCounter(); refreshOrders(); } }); // (names fitted in the real font)
  newGame(); // a fresh game waits behind the title screen (not saved until the player leaves it)
  startCloud(); // on the claude.ai link: look for a save in the player's account
}

// ---------- the cover, in layers (UI brief 12/10), so the team can arrange it in data/game_data.js ----------
// ui.cover fills the screen. Each coverLayout row puts a classmate with their feet at (x%, y%), drawn
// coverPersonHeight% of the screen tall x scale x their own height (classmateSizes); a higher z is in front.
// The title is ui.titleLogo if it is set (and loads), else "Weirdo Kitchen" in the display font. Jay
// (ui.coverJay) rides past a back window now and then.
// UI brief v7 (15.1): the pictures are the classmates' reaction poses (ui.coverArt; their customer picture if one
// is missing). The cover moves a little: steam from the dish, twinkling sparkles (coverDish), everyone bobbing
// on their own beat, and a hop for the classmate under the mouse. Still with reduced motion or __noFx.
function drawCover() {
  $("cover-bg").src = artPath(D.ui.cover);
  const cover = $("cover"), people = $("cover-people");
  people.innerHTML = "";
  cover.classList.toggle("still", !fxOn() || reducedMotion());
  const base = D.coverPersonHeight || 46;
  for (const row of D.coverLayout || []) {
    const look = `customer_${row.name}.png`;
    const pose = D.ui.coverArt ? D.ui.coverArt.replace("{name}", artShortName(row.name)) : look;
    // the poses are all drawn the same height, so the row's scale alone sets the size (the depth reads at once:
    // back 0.7, middle 0.85, front 1); the older customer pictures use the classmates' own heights
    const h = base * (row.scale ?? 1) * (D.ui.coverArt ? 1 : lookSize(look));
    const fig = el("div", "cover-person");
    Object.assign(fig.style, { height: h + "%", left: row.x + "%", top: (row.y - h) + "%", zIndex: row.z ?? 1 });
    fig.style.setProperty("--bob", (2 + Math.random() * 2).toFixed(2) + "s"); // 2-4 s, each out of step
    fig.style.setProperty("--bob-at", (-Math.random() * 4).toFixed(2) + "s");
    const img = uiImg(pose, row.flip ? "flip" : "");
    img.alt = lookName(look) || "";
    img.onerror = () => { // no pose: their customer picture; neither: they are left out
      if (img.dataset.plain) return fig.remove();
      img.dataset.plain = "1"; img.src = artPath(look);
    };
    img.onload = () => coverMask(img);
    fig.appendChild(img);
    people.appendChild(fig);
  }
  const dish = D.coverDish;
  if (dish) { // under everyone
    const fx = el("div", "cover-fx");
    const steam = el("div", "cover-steam");
    Object.assign(steam.style, { left: dish.x + "%", top: dish.y + "%" });
    for (let i = 0; i < 3; i++) steam.appendChild(uiImg(D.ui.steam || "ui_steam.png", "s" + i));
    fx.appendChild(steam);
    for (const [x, y] of dish.sparkles || []) {
      const spark = el("span", "cover-spark");
      Object.assign(spark.style, { left: x + "%", top: y + "%" });
      spark.style.setProperty("--tw", (1.6 + Math.random() * 1.2).toFixed(2) + "s");
      spark.style.setProperty("--tw-at", (-Math.random() * 3).toFixed(2) + "s");
      fx.appendChild(spark);
    }
    people.prepend(fx);
  }
  if (!coverHover.on) { // the classmate under the mouse hops (only on what they are drawn, not their picture's box)
    coverHover.on = true;
    $("title-screen").addEventListener("pointermove", e => {
      const fig = e.target.closest("button") ? null : coverPersonAt(e.clientX, e.clientY);
      if (fig === coverHover.fig) return;
      coverHover.fig = fig;
      if (!fig || cover.classList.contains("still")) return;
      const img = fig.querySelector("img");
      img.classList.remove("hop"); void img.offsetWidth; img.classList.add("hop");
    });
    $("title-screen").addEventListener("animationend", e => e.target.classList.remove("hop"));
  }
  const title = $("cover-title");
  title.textContent = "Weirdo Kitchen";
  if (D.ui.titleLogo) {
    const logo = uiImg(D.ui.titleLogo);
    logo.alt = "Weirdo Kitchen";
    logo.onload = () => { title.textContent = ""; title.appendChild(logo); title.classList.add("logo"); };
  }
  const jay = D.coverJay;
  if (jay && jay.window && D.ui.delivery) {
    const [l, tp, r, b] = jay.window;
    const win = el("div", "cover-window");
    Object.assign(win.style, { left: l + "%", top: tp + "%", width: (r - l) + "%", height: (b - tp) + "%" });
    win.style.setProperty("--every", (jay.every || 12) + "s");
    win.appendChild(uiImg(D.ui.delivery));
    people.appendChild(win);
  }
}

const coverHover = { on: false, fig: null };
const coverMasks = new WeakMap(); // cover picture -> where it is drawn (a small alpha map)
function coverMask(img) {
  try {
    const w = 48, h = Math.max(1, Math.round(48 * img.naturalHeight / img.naturalWidth));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
    coverMasks.set(img, { w, h, a });
  } catch (e) { /* a picture the page can't read back: its whole box counts */ }
}
function coverPersonAt(x, y) { // the front-most classmate drawn at this point of the screen
  const figs = [...$("cover-people").querySelectorAll(".cover-person")]
    .map((fig, i) => ({ fig, z: +fig.style.zIndex || 0, i })).sort((p, q) => q.z - p.z || q.i - p.i);
  for (const { fig } of figs) {
    const img = fig.querySelector("img"), r = img.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const m = coverMasks.get(img);
    if (!m) return fig;
    let u = (x - r.left) / r.width;
    if (img.classList.contains("flip")) u = 1 - u;
    const px = Math.min(m.w - 1, Math.floor(u * m.w)), py = Math.min(m.h - 1, Math.floor((y - r.top) / r.height * m.h));
    if (m.a[py * m.w + px] > 100) return fig;
  }
  return null;
}

// ---------- title screen: Start, or Continue a saved game + New game ----------
let confirmNew = 0; // set while "New game" waits for its second click (it would replace the saved game)
function drawTitle() {
  const save = bestSave();
  const cont = $("continue-btn"), start = $("start-btn"), note = $("save-note");
  const account = cloud.status === "ready" && cloud.confirmed;
  cont.classList.toggle("hidden", !save);
  start.className = "btn big " + (save ? "gold" : "red");
  note.classList.toggle("warn", !!(save && confirmNew));
  let text;
  if (save) {
    const st = save.state;
    const found = st.knownRecipes.filter(id => st.poolRecipes.includes(id)).length;
    cont.textContent = t("continueGame", { n: st.day });
    start.textContent = t(confirmNew ? "newGameConfirm" : "newGame");
    text = confirmNew ? t("newGameWarn", { n: st.day })
      : t("savedGame", { n: st.day, coins: st.coins, found, total: st.poolRecipes.length, where: t(account ? "whereAccount" : "whereBrowser") });
  } else {
    start.textContent = t("start");
    text = storageWorks() ? t("autoSaveNote") : "";
  }
  if (cloud.status === "loading" && !confirmNew) text = (text ? text + " · " : "") + t("cloudLoading");
  note.textContent = text;
}
function startClicked() {
  if (bestSave() && !confirmNew) { // over a saved game, "New game" asks for a second click
    confirmNew = setTimeout(() => { confirmNew = 0; drawTitle(); }, 4000);
    return drawTitle();
  }
  clearTimeout(confirmNew);
  confirmNew = 0;
  leaveTitle();
  newGame();
}
function leaveTitle() {
  saveOn = true;
  sfx.unlock();
  sfx.bell();
  $("title-screen").classList.add("gone");
  setTimeout(() => {
    showTip("welcome", "#scene-panel", "center");
    showTip("buy", "#market-panel", "right");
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
  if (tip && tipActive) placeTip(tip, document.querySelector(tipActive.targetSel), tipActive.side);
}

init();
