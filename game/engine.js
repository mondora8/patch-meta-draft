/* Rules engine for the solo season. No screen code here.
   Season feed is a port of patch_meta_sim.py (feed-1): same seed, same season. */
(function (root) {
"use strict";
const VERSION = "feed-1";
const P = { cap: 100000, weeks: 10, patchWeeks: [1, 4, 7, 9], captain: 2, bannedCaptain: 1.25, banOther: 0.2,
  counterHit: 25, counterPartial: 10, counterFail: -8, subArmband: 1.5, win: 6, upsetSlope: 1.25, upsetCap: 0.5,
  feedFrom: 7, feedPen: -2, slumpRatio: 0.5, slump: [0, -5, -10], coachWin: 8, coachObj: 0.5, coachMeta: 3,
  formMove: 0.05, formSpan: 0.5, ownMove: 0.03, moveCap: 0.08, floor: 4000, ceil: 30000, ownMean: 0.1,
  tax: [0.05, 0.05, 0.1], taxMid: 0.15, windowMax: 3, stipend: 500, stake: 1500, pays: 2.2,
  scoutBonus: 0.1, scoutMax: 20, seedEdge: 10 };
const ROLES = ["Vanguard", "Roamer", "Caster", "Carry", "Support"], SLOTS = [...ROLES, "Coach", "Bench"];
const STYLES = ["Dive", "Siege", "Skirmish", "Scaling", "Utility"];
const BASE = { Vanguard: [3, 4.6, 6, 1.5], Roamer: [3.9, 4, 6.4, 1.7], Caster: [5, 3.6, 5, 1], Carry: [5.6, 3.5, 4.2, 1.3], Support: [1.4, 4.4, 9.4, 1.1] };
const PTS = { Vanguard: [3, -1, 1.5, 4], Roamer: [2.5, -1, 1.25, 3], Caster: [3, -1, 1, 3], Carry: [2.5, -1, 1, 3], Support: [3, -1, 1.5, 3] };
const SYSTEMS = { "Dash cooldowns": [1, -.2, .5, -.3, 0], "Tower armor": [-.3, -1, 0, .6, .2], "Jungle bounties": [.3, 0, 1, -.4, 0],
  "Late-game items": [-.3, .2, -.4, 1, 0], "Shield strength": [-.4, 0, -.2, .3, 1], "Long-range damage": [-.3, 1, 0, .2, -.2],
  "Vision tools": [-.5, .2, .3, 0, .8], "Respawn timers": [.6, .4, 0, -.6, -.2] };
const SIZES = { minor: .2, moderate: .35, major: .55 };
const TEAMS = [["Copper Vultures", "Aurelia"], ["Lantern Row", "Aurelia"], ["Ninefold", "Aurelia"], ["Kessar Ironworks", "Kessar"],
  ["Quiet Storm Club", "Kessar"], ["Redline Abbey", "Kessar"], ["Marsh Lights", "Sunmarsh"], ["Tin Crocodiles", "Sunmarsh"],
  ["Delta Foragers", "Sunmarsh"], ["Pell Harbor", "Pell Isles"], ["Saltglass", "Pell Isles"], ["Gull & Anchor", "Pell Isles"]];
const REGION = { Aurelia: .35, Kessar: .25, Sunmarsh: -.25, "Pell Isles": -.35 }, UNDERDOG = ["Sunmarsh", "Pell Isles"];
const H1 = ["Bram", "Vex", "Oro", "Kite", "Mur", "Sable", "Tol", "Fenn", "Jux", "Rill", "Dax", "Wren"], H2 = ["ix", "low", "ette", "ado", "een"];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const best = (a, f) => a.reduce((m, x) => f(x) > f(m) ? x : m), rnd = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

function sha256(str) {
  const b = new TextEncoder().encode(str), K = sha256.K || (sha256.K = (() => {
    const pr = []; for (let n = 2; pr.length < 64; n++) if (pr.every(p => n % p)) pr.push(n);
    const fr = x => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
    return { k: pr.map(p => fr(Math.cbrt(p))), h: pr.slice(0, 8).map(p => fr(Math.sqrt(p))) };
  })());
  const n = b.length, len = ((n + 8 >> 6) + 1) * 64, m = new Uint8Array(len); m.set(b); m[n] = 128;
  const dv = new DataView(m.buffer); dv.setUint32(len - 4, n * 8); dv.setUint32(len - 8, Math.floor(n / 536870912));
  const H = K.h.slice(), w = new Uint32Array(64), ro = (x, k) => x >>> k | x << 32 - k;
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + (ro(x, 7) ^ ro(x, 18) ^ x >>> 3) + w[i - 7] + (ro(y, 17) ^ ro(y, 19) ^ y >>> 10); }
    let [a, c, d, e, f, g, h, j] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = j + (ro(f, 6) ^ ro(f, 11) ^ ro(f, 25)) + (f & g ^ ~f & h) + K.k[i] + w[i] | 0, t2 = (ro(a, 2) ^ ro(a, 13) ^ ro(a, 22)) + (a & c ^ a & d ^ c & d) | 0;
      j = h; h = g; g = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0;
    }
    [a, c, d, e, f, g, h, j].forEach((v, i) => { H[i] = H[i] + v >>> 0; });
  }
  return H.map(x => x.toString(16).padStart(8, "0")).join("");
}
/* mulberry32, one named stream per purpose */
class Rng {
  constructor(...k) { this.a = parseInt(sha256(k.join("|")).slice(0, 8), 16); }
  u() { this.a = this.a + 0x6D2B79F5 >>> 0; let t = this.a; t = Math.imul(t ^ t >>> 15, t | 1) >>> 0; t = (t ^ t + (Math.imul(t ^ t >>> 7, t | 61) >>> 0)) >>> 0; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  n(m = 0, sd = 1) { const a = this.u(), b = this.u(); return m + sd * Math.sqrt(-2 * Math.log(1 - a)) * Math.cos(2 * Math.PI * b); }
  pois(l) { const L = Math.exp(-l); let k = 0, p = this.u(); while (p > L) { k++; p *= this.u(); } return k; }
  pick(x) { return x[Math.floor(this.u() * x.length)]; }
  shuffle(x) { x = [...x]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(this.u() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
}
const par = (a, price) => a.role === "Coach" ? -3 + 2.4 * price / 1000 : 1.5 + 3.25 * price / 1000;

function makeFeed(seed) {
  const r = new Rng(VERSION, seed, "world"), assets = [];
  TEAMS.forEach(([, region], t) => {
    const ts = REGION[region] + r.n(0, .3);
    ROLES.forEach((role, i) => { const skill = ts * .8 + r.n(0, .5); assets.push({ id: assets.length, name: H1[t] + H2[i], role, team: t, region, style: r.pick(STYLES), skill }); });
    assets.push({ id: assets.length, name: "Coach " + H1[(t + 5) % 12] + "a", role: "Coach", team: t, region, style: r.pick(STYLES), skill: ts });
  });
  for (const a of assets) { const z = a.skill + r.n(0, .22); a.price = Math.round((a.role === "Coach" ? clamp(8500 + 2600 * z, 5000, 13000) : clamp(13500 + 5600 * z, 5000, 26000)) / 100) * 100; }
  const patches = P.patchWeeks.map((week, k) => {
    const q = new Rng(VERSION, seed, "patch", k), eff = [0, 0, 0, 0, 0], seen = [0, 0, 0, 0, 0];
    const lines = q.shuffle(Object.keys(SYSTEMS)).slice(0, 5).map((system, i) => {
      const size = ["major", "major", "moderate", "moderate", "minor"][i], d = q.u() < .5 ? 1 : -1, hid = q.u() + .5;
      SYSTEMS[system].forEach((c, j) => { eff[j] += d * SIZES[size] * c * hid; seen[j] += d * SIZES[size] * c; });
      return { system, direction: d > 0 ? "buff" : "nerf", size };
    });
    const m = sum(eff) / 5, ms = sum(seen) / 5;
    return { name: "1." + k, week, lines, effect: eff.map(x => rnd(x - m, 4)), public: seen.map(x => rnd(x - ms, 4)) };
  });
  const teams = TEAMS.map((_, t) => assets.slice(t * 6, t * 6 + 6)), weeks = [];
  for (let w = 1; w <= P.weeks; w++) {
    const pt = patchAt(patches, w), q = new Rng(VERSION, seed, "week", w);
    const absent = assets.filter(a => a.role !== "Coach" && q.u() < .03).map(a => a.id);
    const e = assets.map(a => a.skill + pt.effect[STYLES.indexOf(a.style)] + q.n(0, .3)), o = q.shuffle(TEAMS.map((_, i) => i)), pairs = [];
    for (let i = 0; i < 12; i += 2) pairs.push([o[i], o[i + 1]]);
    for (let i = 0; i < 12; i += 2) pairs.push([o[i], o[(i + 3) % 12]]);
    weeks.push({ week: w, absent, matches: pairs.map(([A, B]) => {
      const pub = T => sum(teams[T].map(a => a.skill)) / 6, tru = T => sum(teams[T].map(a => e[a.id])) / 6;
      const pA = rnd(1 / (1 + Math.exp(-2.1 * (pub(A) - pub(B)))), 3), win = q.u() < 1 / (1 + Math.exp(-2.1 * (tru(A) - tru(B)))), stats = {};
      for (const [T, won] of [[A, win], [B, !win]]) for (const a of teams[T]) {
        if (a.role === "Coach" || absent.includes(a.id)) continue;
        const [k, d, s, ob] = BASE[a.role], x = e[a.id];
        stats[a.id] = [q.pois(k * Math.exp(.3 * x) * (won ? 1.18 : .82)), q.pois(d * Math.exp(-.2 * x) * (won ? .82 : 1.18)),
          q.pois(s * Math.exp(.22 * x) * (won ? 1.18 : .82)), q.pois(ob * Math.exp(.25 * x) * (won ? 1.35 : .65))];
      }
      return { a: A, b: B, pA, winner: win ? A : B, stats };
    }) });
  }
  return { version: VERSION, seed: String(seed), assets, patches, weeks };
}
const patchAt = (patches, w) => patches.filter(p => p.week <= w).at(-1);
const upset = p => 1 + Math.min(P.upsetCap, Math.max(0, .5 - p) * P.upsetSlope);
function matchPoints(role, s, won, p) {
  let x = sum(s.map((v, i) => v * PTS[role][i])) + P.feedPen * Math.max(0, s[1] - P.feedFrom);
  if (won) x += P.win;
  return won && x > 0 ? x * upset(p) : x;
}
/* base points for every asset this week; strikes is changed in place */
function scoreWeek(feed, wk, price, strikes) {
  const A = feed.assets, pts = A.map(() => 0), slump = {}, out = new Set(wk.absent);
  for (const m of wk.matches) for (const [T, p] of [[m.a, m.pA], [m.b, 1 - m.pA]]) {
    const won = m.winner === T; let ob = 0;
    for (const a of A.slice(T * 6, T * 6 + 5)) { const s = m.stats[a.id]; if (s) { ob += s[3]; pts[a.id] += matchPoints(a.role, s, won, p); } }
    pts[T * 6 + 5] += (won ? P.coachWin * upset(p) : 0) + P.coachObj * ob;
  }
  const ratio = {};
  for (const s of STYLES) { const v = A.filter(a => a.role !== "Coach" && a.style === s && !out.has(a.id)).map(a => pts[a.id] / par(a, price[a.id])); if (v.length) ratio[s] = mean(v); }
  const top = Object.keys(ratio).sort((x, y) => ratio[y] - ratio[x]).slice(0, 2);
  for (const a of A) {
    const i = a.id;
    if (a.role === "Coach") { if (top.includes(a.style)) pts[i] += 2 * P.coachMeta; }
    else if (!out.has(i)) {
      strikes[i] = pts[i] < P.slumpRatio * par(a, price[i]) ? strikes[i] + 1 : 0;
      if (strikes[i]) { const s = P.slump[Math.min(strikes[i], 3) - 1]; if (s) { slump[i] = s; pts[i] += s; } }
    }
  }
  return { pts, ratio, top, slump };
}
function priceMove(form, pa, own, prev) {
  return clamp(P.formMove * clamp((form / pa - 1) / P.formSpan, -1, 1) + P.ownMove * clamp(.5 * (own - P.ownMean) / .2 + .5 * (own - prev) / .1, -1, 1), -P.moveCap, P.moveCap);
}

/* Computer managers. patch/form = trust in notes/recent scores, thr = points gain needed before trading */
const BOTS = {
  reader: { name: "Ines Varga", known: "Studies every patch line", patch: 1, form: .35, thr: 3.5, calls: "read" },
  chaser: { name: "Teo Marsh", known: "Buys whoever scored last week", patch: 0, form: .8, thr: 3.5, calls: "none" },
  balanced: { name: "Sunny Okafor", known: "Patient, rarely wrong twice", patch: .5, form: .4, thr: 4, calls: "read" },
  churner: { name: "Pax Lindqvist", known: "Trades every single week", patch: .5, form: .8, thr: .5, mid: true, calls: "none" },
  stars: { name: "Remy Castellan", known: "Two superstars and change", patch: .5, form: .4, thr: 4, calls: "none", conc: .06 },
  dogs: { name: "Noor Beckett", known: "Loves the underdog regions", patch: .5, form: .4, thr: 4, calls: "none", dog: 2.5 },
  casual: { name: "Jules Amari", known: "Goes with the gut", patch: .1, form: .3, thr: 5, calls: "random", noise: 4 }
};
const ME = 0;
function newSeason(seed, name, autopilot) {
  const feed = makeFeed(seed), A = feed.assets, r = new Rng("solo-1", seed, "managers"), keys = r.shuffle(Object.keys(BOTS));
  const mk = (bot, nm, known) => { const own = new Rng("solo-1", seed, "taste", bot || "human"); return { bot, name: nm, known, bank: P.cap, sq: null, shown: null, lp: 0, tot: 0, wk: [], wild: false, tax: 0, trades: 0, callNet: 0, w: 0, l: 0, d: 0, banHits: 0, bansTaken: 0, moves: 0,
    taste: bot ? A.map(() => own.n(0, BOTS[bot].noise || 1.5)) : null }; };
  const G = { seed: String(seed), feed, week: 1, price: A.map(a => a.price), prevPrice: A.map(a => a.price), own: A.map(() => P.ownMean), prevOwn: A.map(() => P.ownMean), strikes: A.map(() => 0),
    hist: A.map(() => []), priceLog: A.map(a => [a.price]), styleHist: {}, calls: [], settled: [], log: [], M: [mk(autopilot || null, name || "You", "You"), ...keys.map(k => mk(k, BOTS[k].name, BOTS[k].known))], seats: null, finalists: null, over: false };
  const c = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]); G.rounds = [];
  for (let k = 0, x = c; k < 7; k++) { G.rounds.push([0, 1, 2, 3].map(i => [x[i], x[7 - i]])); x = [x[0], x[7], ...x.slice(1, 7)]; }
  G.median = findMedian(G); G.pairs = pairsFor(G);
  return G;
}
const isWindow = G => P.patchWeeks.includes(G.week);
const patchNow = G => patchAt(G.feed.patches, G.week);
const value = (G, m) => m.bank + (m.sq ? sum(SLOTS.map(s => G.price[m.sq[s]])) : 0);
const table = G => G.M.map((_, i) => i).sort((x, y) => G.M[y].lp - G.M[x].lp || G.M[y].tot - G.M[x].tot || x - y);
const scouted = (G, i) => G.week > 1 && table(G).indexOf(i) >= 5;
/* Frozen at the start of each week, so nobody's trades move another manager's Wildcard budget */
const medianValue = G => G.median;
const findMedian = G => { const v = G.M.map(m => value(G, m)).sort((a, b) => a - b); return Math.ceil((v[3] + v[4]) / 2); };
const rivalOf = (G, i) => { const p = G.pairs.find(p => p.includes(i)); return p[0] === i ? p[1] : p[0]; };
function pairsFor(G) {
  const w = G.week, t = table(G);
  if (w <= 7) return G.rounds[w - 1];
  if (w === 8) return [0, 2, 4, 6].map(i => [t[i], t[i + 1]]);
  if (w === 9) { const form = i => sum(G.M[i].wk.slice(4, 8)), seat = best(t.slice(3), form), S = [...t.slice(0, 3), seat], o = t.filter(i => !S.includes(i)); G.seats = S; return [[S[0], S[3]], [S[1], S[2]], [o[0], o[3]], [o[1], o[2]]]; }
  const last = G.log.at(-1).results, win = k => last[k].winner, lose = k => last[k].pair.find(i => i !== last[k].winner);
  return [[win(0), win(1)], [lose(0), lose(1)], [win(2), win(3)], [lose(2), lose(3)]];
}
/* A plan is what a manager wants this week: {sq, cap, move:{type,target}, king, bust, wild}. check() prices it. */
function check(G, i, plan) {
  const m = G.M[i], A = G.feed.assets, ids = SLOTS.map(s => plan.sq?.[s]), errs = [], first = !m.sq, win = isWindow(G);
  SLOTS.forEach((s, k) => { const a = A[ids[k]]; if (!a) errs.push("Fill the " + s + " slot"); else if (s === "Bench" ? a.role === "Coach" : a.role !== s) errs.push(a.name + " cannot play " + s); });
  if (new Set(ids.filter(x => x != null)).size < ids.filter(x => x != null).length) errs.push("A player can fill only one slot");
  const cost = l => sum(l.map(x => G.price[x] || 0)), have = ids.filter(x => x != null);
  const stake = win ? P.stake * ((plan.king ? 1 : 0) + (plan.bust ? 1 : 0)) : 0;
  let start = m.bank, tax = 0, sold = [], bought = [], limit = win ? P.windowMax : 1;
  if (first) start -= cost(have);
  else if (plan.wild) {
    if (m.wild) errs.push("Your Wildcard is already used"); if (!win) errs.push("The Wildcard only works in a patch window");
    start = Math.max(value(G, m), medianValue(G)) - cost(have);
  } else {
    const old = SLOTS.map(s => m.sq[s]); sold = old.filter(x => !have.includes(x)); bought = have.filter(x => !old.includes(x));
    if (G.week === 1 && bought.length) errs.push("The draft is locked");
    else if (bought.length > limit) errs.push(win ? "Only 3 transfers in a patch window" : "Only 1 emergency transfer outside a patch window");
    const s = sold.map(x => G.price[x]).sort((a, b) => b - a); /* the 10% rate falls on the cheapest sale */
    tax = sum(s.map((v, k) => Math.ceil(rnd(v * (win ? P.tax[Math.min(k, 2)] : P.taxMid), 6))));
    start += sum(s) - tax - cost(bought);
  }
  const bank = start - stake;
  if (bank < 0) errs.push("Over budget by " + Math.ceil(-bank).toLocaleString("en-US") + " coins");
  return { ok: !errs.length, errs, bank, tax, sold, bought, limit, stake };
}
const starters = sq => ROLES.map(r => sq[r]);
/* what a rival may see: last week's roster, or the opening draft in week 1 */
const visible = (G, i) => G.M[i].shown || G.M[i].sq;

function ev(G, m, a) {
  const b = BOTS[m.bot], h = G.hist[a.id].slice(-3); let x = par(a, G.price[a.id]);
  if (h.length) x += b.form * (mean(h) - x) * h.length / (h.length + 1.5);
  x += b.patch * (a.role === "Coach" ? 4 : 12) * patchNow(G).public[STYLES.indexOf(a.style)];
  if (UNDERDOG.includes(a.region)) x += b.dog || 0;
  return x + m.taste[a.id];
}
function buildSquad(G, E, budget, conc) {
  const A = G.feed.assets, pr = a => G.price[a.id] / 1000; let out = null, lo = 0, hi = 6;
  for (let k = 0; k < 18; k++) {
    const l = (lo + hi) / 2, sq = {};
    for (const q of [...ROLES, "Coach"]) sq[q] = best(A.filter(a => a.role === q), a => E[a.id] - l * pr(a) + conc * Math.max(0, pr(a) - 17) ** 2).id;
    const used = Object.values(sq); sq.Bench = best(A.filter(a => a.role !== "Coach" && !used.includes(a.id)), a => .25 * E[a.id] - l * pr(a)).id;
    if (sum(SLOTS.map(s => G.price[sq[s]])) <= budget) { out = sq; hi = l; } else lo = l;
  }
  return out;
}
/* A plain draft that ignores the patch, offered to new players */
const suggestDraft = (G, budget) => buildSquad(G, G.feed.assets.map(a => par(a, G.price[a.id])+ (a.id * 7919 % 13) / 10), budget, 0);
function botSquad(G, i, tb, r) {
  const m = G.M[i], b = BOTS[m.bot], A = G.feed.assets, E = A.map(a => ev(G, m, a)), plan = { sq: { ...m.sq } };
  if (G.week === 1) plan.sq = buildSquad(G, E, P.cap - (b.calls !== "none" ? 3000 : 1000), b.conc || 0);
  else if (!m.wild && (G.week === 7 || G.week === 4 && tb.indexOf(i) >= 5)) { plan.wild = true; plan.sq = buildSquad(G, E, Math.max(value(G, m), medianValue(G)) - 3000, b.conc || 0); }
  else if (isWindow(G) || b.mid) for (let n = 0; n < (isWindow(G) ? 3 : 1); n++) {
    let bg = b.thr, pick = null; const used = Object.values(plan.sq);
    for (const s of SLOTS) for (const a of A) {
      if (s === "Bench" ? a.role === "Coach" : a.role !== s) continue;
      if (used.includes(a.id)) continue;
      const g = (E[a.id] - E[plan.sq[s]]) * (s === "Bench" ? .25 : 1);
      if (g > bg && check(G, i, { sq: { ...plan.sq, [s]: a.id } }).ok) { bg = g; pick = { ...plan.sq, [s]: a.id }; }
    }
    if (!pick) break; plan.sq = pick;
  }
  if (isWindow(G) && b.calls !== "none") {
    const v = patchNow(G).public, rd = b.calls === "read";
    const k = rd ? STYLES[v.indexOf(Math.max(...v))] : r.pick(STYLES), u = rd ? STYLES[v.indexOf(Math.min(...v))] : r.pick(STYLES);
    if (check(G, i, { ...plan, king: k }).ok) plan.king = k; if (check(G, i, { ...plan, bust: u }).ok) plan.bust = u;
  }
  return plan;
}
function botSeal(G, i, plan, r) {
  const m = G.M[i], A = G.feed.assets, e = id => ev(G, m, A[id]), mine = starters(plan.sq).sort((x, y) => e(y) - e(x));
  plan.cap = r.u() < .6 ? mine[0] : mine[1];
  const v = visible(G, rivalOf(G, i)), g = starters(v).sort((x, y) => e(y) - e(x)), t = r.u() < .6 ? g[0] : g[1], own = plan.sq[A[t].role];
  plan.move = { type: !starters(v).includes(own) && e(own) > e(t) ? "counter" : "ban", target: t };
}
function commit(G, i, plan) {
  const m = G.M[i], c = check(G, i, plan); if (!c.ok) throw new Error(c.errs.join("; "));
  m.bank = c.bank; m.tax += c.tax; m.trades += c.bought.length; if (plan.wild) m.wild = true; m.sq = { ...plan.sq };
  if (isWindow(G)) for (const k of ["king", "bust"]) if (plan[k]) { G.calls.push({ i, kind: k, style: plan[k], week: G.week }); m.callNet -= P.stake; }
  return c;
}
/* Week 1 only: everybody drafts first, then the drafts are public while captains and sealed moves are chosen. */
function draftBots(G) {
  if (G.drafted) return; G.drafted = [];
  const tb = table(G);
  G.M.forEach((m, i) => { if (m.bot) { const p = botSquad(G, i, tb, new Rng("solo-1", G.seed, "bot", i, 1)); commit(G, i, p); G.drafted[i] = p; } });
}
function confirmDraft(G, sq) {
  if (G.week !== 1 || G.M[ME].sq) throw new Error("The draft is already locked");
  commit(G, ME, { sq }); draftBots(G);
}
function teamScore(G, i, plans, res, tb) {
  const A = G.feed.assets, plan = plans[i], sq = plan.sq, out = new Set(G.feed.weeks[G.week - 1].absent), ri = rivalOf(G, i), an = plans[ri].move, st = starters(sq), pts = res.pts;
  let cap = plan.cap, mult = P.captain, dog = 0, sub = false; const lines = [];
  if (out.has(cap)) { const al = st.filter(z => !out.has(z)); cap = al.length ? best(al, z => G.price[z]) : null; mult = P.subArmband; }
  const banned = an?.type === "ban" && an.target === plan.cap; if (banned) mult = Math.min(mult, P.bannedCaptain);
  ROLES.forEach(slot => {
    const z = sq[slot], L = { slot, id: z, base: pts[z], pts: 0, tags: [] };
    if (out.has(z)) {
      if (!sub && !out.has(sq.Bench)) { sub = true; L.subId = sq.Bench; L.base = L.pts = pts[sq.Bench]; L.tags.push("Absent: " + A[sq.Bench].name + " came in"); }
      else { L.base = 0; L.tags.push("Absent, no cover"); }
    } else {
      let v = pts[z];
      if (an?.type === "ban" && an.target === z && !banned) { v *= 1 - P.banOther; L.tags.push("Banned: −20%"); }
      if (z === cap) { v *= mult; L.captain = true; L.tags.push((z === plan.cap ? "Captain " : "Stand-in captain ") + mult + "x" + (banned ? ", banned" : "")); }
      if (res.slump[z]) L.tags.push("Slump " + res.slump[z]);
      L.pts = v;
    }
    if (UNDERDOG.includes(A[L.subId ?? z].region)) dog += L.pts;
    lines.push(L);
  });
  lines.push({ slot: "Coach", id: sq.Coach, base: pts[sq.Coach], pts: pts[sq.Coach], tags: res.top.includes(A[sq.Coach].style) ? ["On-meta style"] : [] });
  const extras = [];
  if (G.week > 1 && tb.indexOf(i) >= 5) extras.push({ name: "Scouting Bonus", pts: Math.min(P.scoutMax, P.scoutBonus * Math.max(0, dog)) });
  const mv = plan.move, hit = !!mv && mv.target === plans[ri].cap; let verdict = null;
  if (mv) {
    const on = starters(plans[ri].sq).includes(mv.target), nm = A[mv.target].name;
    if (!on) verdict = { hit: false, text: nm + " was not in the lineup. Nothing happens." };
    else if (mv.type === "ban") verdict = { hit, text: hit ? nm + " was the captain. Multiplier cut." : nm + " was not the captain. They lose 20%." };
    else {
      const own = sq[A[mv.target].role], won = pts[own] > pts[mv.target] && !starters(plans[ri].sq).includes(own), x = won ? hit ? P.counterHit : P.counterPartial : P.counterFail;
      extras.push({ name: "Counter-Pick", pts: x }); verdict = { hit, text: A[own].name + (won ? " beat " : " did not beat ") + nm + (hit ? ", the captain." : ", who was not the captain.") };
    }
  }
  return { lines, extras, verdict, total: sum(lines.map(l => l.pts)) + sum(extras.map(x => x.pts)) };
}
/* Lock the week. plan = the human's plan (or null when a computer plays every seat). */
function lockWeek(G, plan) {
  if (G.over) throw new Error("Season is over");
  const tb = table(G), plans = [], w = G.week, wk = G.feed.weeks[w - 1];
  const human = !G.M[ME].bot, before = human ? G.M[ME].bank : 0;
  if (human && w === 1 && !G.M[ME].sq) confirmDraft(G, plan.sq);
  if (human) { const c = check(G, ME, plan); if (!c.ok) throw new Error(c.errs.join("; ")); }
  if (human && !starters(plan.sq).includes(plan.cap)) throw new Error("Name a captain from your starters");
  if (w === 1) draftBots(G);
  const sq = G.M.map((m, i) => m.bot ? w === 1 ? G.drafted[i] : botSquad(G, i, tb, new Rng("solo-1", G.seed, "bot", i, w)) : plan);
  G.M.forEach((m, i) => { if (m.bot) { botSeal(G, i, sq[i], new Rng("solo-1", G.seed, "seal", i, w)); } });
  let mine = null;
  G.M.forEach((m, i) => { plans[i] = sq[i]; if (w === 1 && m.bot) return; const c = commit(G, i, sq[i]); if (i === ME) mine = c; });
  const res = scoreWeek(G.feed, wk, G.price, G.strikes), teams = G.M.map((_, i) => teamScore(G, i, plans, res, tb)), pairs = G.pairs;
  const results = pairs.map((pair, k) => {
    const s = pair.map(i => teams[i].total), po = w >= 9 && (k === 0 || w === 9 && k === 1); let edge = null;
    if (po) { edge = G.seats.indexOf(pair[0]) < G.seats.indexOf(pair[1]) ? 0 : 1; s[edge] += P.seedEdge; }
    const draw = w <= 8 && Math.abs(s[0] - s[1]) < 1, winner = draw ? null : s[0] >= s[1] ? pair[0] : pair[1];
    if (w <= 8) { if (draw) pair.forEach(i => { G.M[i].lp++; G.M[i].d++; }); else G.M[winner].lp += 3; }
    if (!draw) pair.forEach(i => { G.M[i][i === winner ? "w" : "l"]++; });
    return { pair, score: s, winner, edge: edge === null ? null : pair[edge], label: w < 8 ? "League" : w === 8 ? "Rivalry Week" : w === 9 ? (k < 2 ? "Semi-final" : "Placement") : ["Grand Final", "3rd place match", "5th place match", "7th place match"][k] };
  });
  const topHalf = w <= 8 ? teams.map((t, i) => i).sort((x, y) => teams[y].total - teams[x].total).slice(0, 4) : []; topHalf.forEach(i => G.M[i].lp++);
  G.M.forEach((m, i) => {
    m.tot += teams[i].total; m.wk.push(teams[i].total); m.shown = { ...m.sq }; m.moves += plans[i].move ? 1 : 0;
    if (teams[i].verdict?.hit) { m.banHits++; G.M[rivalOf(G, i)].bansTaken++; }
  });
  /* prices: form and ownership, where ownership is 90% a seeded crowd and 10% this league */
  const A = G.feed.assets, out = new Set(wk.absent), vec = patchNow(G).public, nu = []; G.prevPrice = [...G.price]; G.prevOwn = [...G.own];
  for (const a of A) if (!out.has(a.id)) G.hist[a.id].push(res.pts[a.id]);
  for (const q of [...ROLES, "Coach"]) {
    const g = A.filter(a => a.role === q), z = g.map(a => { const h = G.hist[a.id].slice(-3); return Math.exp(clamp(((h.length ? mean(h) : 0) - par(a, G.price[a.id])) / 12 + 1.2 * vec[STYLES.indexOf(a.style)], -3, 3)); }), T = sum(z);
    g.forEach((a, k) => { const lg = G.M.filter(m => SLOTS.some(s => m.sq[s] === a.id)).length / 8; nu[a.id] = .9 * (.6 * G.own[a.id] + .44 * z[k] / T) + .1 * lg; });
  }
  for (const a of A) {
    const i = a.id, h = G.hist[i].slice(-3);
    if (h.length) { const f = form(G, i), np = G.price[i] * (1 + priceMove(f, par(a, G.price[i]), nu[i], G.own[i])); G.price[i] = clamp(Math.round(np / 100) * 100, P.floor, P.ceil); }
    G.own[i] = nu[i]; G.priceLog[i].push(G.price[i]);
  }
  for (const s in res.ratio) (G.styleHist[s] ||= []).push(res.ratio[s]);
  const rec = { week: w, pairs, plans, teams, results, pts: res.pts, top: res.top, topHalf, trade: mine, before, ranks: null, settled: null };
  G.log.push(rec);
  if (w === P.weeks) {
    rec.settled = settle(G); rec.ranks = table(G); G.over = true;
    G.place = results.flatMap(x => [x.winner, x.pair.find(i => i !== x.winner)]); G.champion = G.place[0];
  } else {
    G.week++; rec.ranks = table(G); G.M.forEach(m => { m.bank += P.stipend; });
    if (isWindow(G)) rec.settled = settle(G);
    G.median = findMedian(G); G.pairs = pairsFor(G);
  }
  return rec;
}
function form(G, i) { const h = G.hist[i].slice(-3), w = [.2, .3, .5].slice(-h.length); return h.length ? sum(h.map((x, k) => x * w[k])) / sum(w) : null; }
function settle(G) {
  const av = Object.fromEntries(Object.entries(G.styleHist).map(([s, v]) => [s, mean(v)])), ks = Object.keys(av), king = best(ks, s => av[s]), bust = best(ks, s => -av[s]);
  const won = G.calls.map(c => { const hit = c.style === (c.kind === "king" ? king : bust); if (hit) { const x = Math.round(P.stake * P.pays); G.M[c.i].bank += x; G.M[c.i].callNet += x; } return { ...c, hit }; });
  const s = { patch: G.settled.length, king, bust, av, calls: won }; G.settled.push(s); G.calls = []; G.styleHist = {}; return s;
}
/* A save is the seed and the decisions; replaying them rebuilds the season exactly. */
function replay(save) {
  const G = newSeason(save.seed, save.name);
  for (const p of save.plans) { lockWeek(G, p); }
  return G;
}
const feedHash = f => sha256(JSON.stringify(f));
const api = { VERSION, P, ROLES, SLOTS, STYLES, SYSTEMS, SIZES, PTS, TEAMS, UNDERDOG, BOTS, ME, sha256, Rng, makeFeed, feedHash, newSeason, confirmDraft, lockWeek, check, value, table, scouted, medianValue, rivalOf, isWindow, patchNow, visible, starters, par, form, upset, matchPoints, scoreWeek, priceMove, suggestDraft, replay };
if (typeof module !== "undefined") module.exports = api; else root.Engine = api;
})(typeof self !== "undefined" ? self : globalThis);
