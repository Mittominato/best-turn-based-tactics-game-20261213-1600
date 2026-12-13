// Lantern Cartographers — game loop, input, enemy phase, campaign.
// Rules live in logic.js, art in render.js, data in data.js, sound in audio.js.
import { W, H, TERRAIN, CLASSES, MAPS, HERO_NAMES, FOE_NAMES, SIDE_STYLE, TIPS } from "./data.js";
import { key, manhattan, terrainAt, makeUnit, reachable, pathTo, attackTiles,
         inRange, forecast, dealDamage, upkeep, initiative, planEnemy,
         battleOutcome, makeRng } from "./logic.js";
import { drawBoard, TILE } from "./render.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const $ = id => document.getElementById(id);
const canvas = $("board"), ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");
const sleep = ms => new Promise(r => setTimeout(r, SHOT ? 0 : ms));

let progress = { unlocked: 1, stars: {} };
try { progress = { ...progress, ...JSON.parse(localStorage.getItem("lantern-cartographers") || "{}") }; } catch {}
const saveProgress = () => { try { localStorage.setItem("lantern-cartographers", JSON.stringify(progress)); } catch {} };

const state = {
  mapIdx: 0, map: MAPS[0], units: [], round: 1, phase: "hero",
  selectedId: null, mode: "idle", reach: null, hover: null, targetId: null,
  cursor: { x: 2, y: 4 }, undo: null, over: false, busy: false,
  positions: new Map(), effects: [], logLines: [],
};
const unitById = id => state.units.find(u => u.id === id);
const unitAt = (x, y) => state.units.find(u => u.alive && u.x === x && u.y === y);
const selected = () => unitById(state.selectedId);
const heroesAlive = () => state.units.filter(u => u.alive && u.side === "hero");
const foesAlive = () => state.units.filter(u => u.alive && u.side === "foe");

function log(text, cls = "") {
  state.logLines.push({ text, cls });
  if (state.logLines.length > 80) state.logLines.shift();
  $("log").innerHTML = state.logLines.map(l => `<div class="${l.cls}">${l.text}</div>`).join("");
  $("log").scrollTop = $("log").scrollHeight;
}

function fx(kind, x, y, color, text = "") {
  state.effects.push({ kind, x: x * TILE + 32, y: y * TILE + 26, color, text,
                       born: performance.now(), life: kind === "text" ? 1150 : 650, seed: Math.random() * 6 });
}

function newBattle(mapIdx) {
  state.mapIdx = mapIdx; state.map = MAPS[mapIdx];
  state.round = 1; state.phase = "hero"; state.over = false; state.busy = false;
  state.selectedId = null; state.mode = "idle"; state.reach = null;
  state.targetId = null; state.undo = null; state.effects = []; state.positions.clear();
  let hi = 0, fi = 0;
  state.units = state.map.units.map(([cls, x, y, side], i) =>
    makeUnit(i + 1, cls, side, x, y, side === "hero" ? HERO_NAMES[hi++] : FOE_NAMES[fi++], mapIdx + 1));
  $("mission-title").textContent = state.map.title;
  $("mission-sub").textContent = `${state.map.objective} · par ${state.map.par} rounds`;
  $("log").innerHTML = ""; state.logLines = [];
  log(`✦ ${state.map.title} — ${state.map.sub}.`, "sys");
  log(`Objective: ${state.map.objective}.`, "sys");
  hideOverlay();
  select(heroesAlive()[0]);
  refresh();
}

function select(unit) {
  state.selectedId = unit ? unit.id : null;
  state.mode = "idle"; state.targetId = null;
  state.reach = unit && unit.side === "hero" && !unit.acted && state.phase === "hero" && !unit.moved
    ? reachable(state.map, state.units, unit) : null;
  if (unit) state.cursor = { x: unit.x, y: unit.y };
  refresh();
}

// ---------------------------------------------------------------- panels
function refresh() {
  const label = $("phase-label");
  label.textContent = state.over ? "Battle over"
    : state.phase === "hero" ? `☀ Your turn · Round ${state.round}`
    : `☾ Surveyors move · Round ${state.round}`;
  label.classList.toggle("enemy", state.phase === "foe");
  $("btn-endturn").disabled = state.phase !== "hero" || state.over || state.busy;

  $("ribbon").innerHTML = initiative(state.units).map(u => {
    const cls = ["chip", u.side === "foe" ? "foe" : "", u.acted ? "done" : ""].join(" ");
    return `<div class="${cls}" title="${u.name} — ${CLASSES[u.cls].name}">${u.side === "hero" ? "✦" : "☾"} ${u.name}<br><span class="spd">spd ${CLASSES[u.cls].spd} · ${u.hp}hp</span></div>`;
  }).join("");
  renderInspector(); renderForecast(); renderActions();
}

function inspectorUnit() {
  if (state.hover) { const u = unitAt(state.hover.x, state.hover.y); if (u) return u; }
  return selected();
}

function renderInspector() {
  const u = inspectorUnit(), el = $("inspector");
  if (!u) {
    const t = state.hover ? terrainAt(state.map, state.hover.x, state.hover.y) : null;
    el.innerHTML = `<h3>Chart</h3><p><b>${state.map.title}</b><br>${state.map.objective}.<br>
      Cartographers ${heroesAlive().length} · Surveyors ${foesAlive().length}</p>
      ${t ? `<div class="terrain-line"><b>${t.name}</b> — move cost ${t.cost >= 99 ? "impassable" : t.cost}, cover +${t.cover}, height ${t.height}${t.hazard ? `, burns ${t.hazard}` : ""}</div>` : ""}
      <p style="margin-top:8px;font-style:italic">💡 ${TIPS[state.round % TIPS.length]}</p>`;
    return;
  }
  const c = CLASSES[u.cls], t = terrainAt(state.map, u.x, u.y);
  const frac = Math.max(0, u.hp / u.maxHp * 100);
  const status = [u.burn ? `♨ Burning ${u.burn}` : "", u.root ? "✿ Rooted" : "",
                  u.shield ? `🛡 Shield ${u.shield}` : "", u.acted ? "✓ Acted" : ""].filter(Boolean).join(" · ");
  el.innerHTML = `
    <div class="unit-head"><span class="unit-name">${u.name}</span>
      <span class="unit-class">${c.name}${c.fly ? " · flies" : ""}</span>
      <span class="side-tag ${u.side}">${SIDE_STYLE[u.side].label}</span></div>
    <div class="hpbar"><div class="hpfill ${frac < 28 ? "crit" : frac < 55 ? "low" : ""}" style="width:${frac}%"></div>
      ${u.shield ? `<div class="shieldfill" style="width:${Math.min(100, u.shield / u.maxHp * 100)}%"></div>` : ""}</div>
    <div style="font-size:13px">HP <b>${u.hp}/${u.maxHp}</b>${u.shield ? ` + ${u.shield} shield` : ""}</div>
    <div class="stat-grid">
      <div><span>Attack</span><b>${c.atk}</b></div><div><span>Defence</span><b>${c.def}</b></div>
      <div><span>Move</span><b>${u.root ? 0 : c.move}</b></div><div><span>Range</span><b>${c.rng[0]}–${c.rng[1]}</b></div>
    </div>
    <div class="terrain-line">Standing on <b>${t.name}</b> — cover +${t.cover}, height ${t.height}${t.hazard ? `, burns ${t.hazard}/turn` : ""}</div>
    ${status ? `<div class="status-line">${status}</div>` : ""}
    <div class="ability-line">✦ <b>${c.ability.name}</b> ${u.cd ? `(ready in ${u.cd})` : "(ready)"} — ${c.ability.desc}</div>`;
}

function forecastPair() {
  const sel = selected();
  if (!sel || sel.side !== "hero" || sel.acted || state.phase !== "hero") return null;
  const target = unitById(state.targetId) ||
    (state.hover ? unitAt(state.hover.x, state.hover.y) : null);
  if (!target || target.side !== "foe" || !inRange(sel, target)) return null;
  return { sel, target };
}

function renderForecast() {
  const el = $("forecast"), pair = forecastPair();
  if (!pair) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  const { sel, target } = pair;
  const ability = state.mode === "ability";
  const opts = ability
    ? { power: CLASSES[sel.cls].atk + (sel.cls === "bombard" ? 4 : 1), ignoreCover: sel.cls === "bombard", noCounter: true }
    : {};
  const f = forecast(state.map, sel, target, opts);
  el.classList.remove("hidden");
  el.innerHTML = `<h3>${ability ? "✦ " + CLASSES[sel.cls].ability.name : "⚔ Attack forecast"}</h3>
    <div class="vs"><span><b>${sel.name}</b> → <b>${target.name}</b></span><span class="big">−${f.dmg}</span></div>
    <div class="rows">
      ${target.name}: ${target.hp} → <b>${f.defenderHpAfter} HP</b>${f.lethal ? ' <span class="lethal">☠ lethal!</span>' : ""}
      ${target.shield ? `<br>Shield absorbs ${Math.min(target.shield, f.dmg)}` : ""}
      ${f.cover ? `<br>Cover −${f.cover} (${terrainAt(state.map, target.x, target.y).name})` : ""}
      ${f.heightEdge ? `<br>High ground +${f.heightEdge}` : ""}
      <br>${f.counter ? `Counterattack: <b>−${f.counter}</b> to ${sel.name}` : "No counterattack"}
      <br><i>Click ${target.name} to ${ability ? "unleash" : "strike"}.</i>
    </div>`;
}

function renderActions() {
  const el = $("actions"), sel = selected();
  const mine = sel && sel.side === "hero" && !sel.acted && state.phase === "hero" && !state.over && !state.busy;
  if (!mine) {
    el.innerHTML = `<div class="hint">${state.phase === "foe" ? "The Ashen Surveyors are moving…" :
      state.over ? "Battle over." : "Select a cartographer who has not acted."}</div>`;
    return;
  }
  const c = CLASSES[sel.cls];
  const foesInRange = foesAlive().filter(f => inRange(sel, f)).length;
  el.innerHTML = `
    <div class="row">
      <button id="act-ability" class="${state.mode === "ability" ? "armed" : "primary"}" ${sel.cd ? "disabled" : ""}>
        ✦ ${c.ability.name}${sel.cd ? ` (${sel.cd})` : ""}</button>
      <button id="act-wait">⏳ Wait (W)</button>
    </div>
    <div class="row">
      <button id="act-undo" ${state.undo && state.undo.id === sel.id ? "" : "disabled"}>↩ Undo move (U)</button>
      <button id="act-next">Next unit (Tab)</button>
    </div>
    <div class="hint">${state.mode === "ability" ? "Choose a highlighted target — Esc cancels."
      : foesInRange ? `${foesInRange} Surveyor${foesInRange > 1 ? "s" : ""} in range — hover for forecast, click to strike.`
      : sel.moved ? "Moved. Attack, use an ability, or wait." : "Blue tiles: move. Then attack or use an ability."}</div>`;
  $("act-ability").onclick = () => armAbility();
  $("act-wait").onclick = () => waitUnit(sel);
  $("act-undo").onclick = () => undoMove();
  $("act-next").onclick = () => nextUnit();
}

// ---------------------------------------------------------------- overlays
function showOverlay(html) { const o = $("overlay"); o.innerHTML = `<div class="sheet">${html}</div>`; o.classList.remove("hidden"); }
function hideOverlay() { $("overlay").classList.add("hidden"); $("overlay").innerHTML = ""; }
let bannerTimer = null;
function banner(text) {
  const b = $("banner"); b.innerHTML = `<span>${text}</span>`; b.classList.remove("hidden");
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.add("hidden"), SHOT ? 99999 : 1250);
}

function showCampaign() {
  const cards = MAPS.map((m, i) => {
    const locked = i >= progress.unlocked, stars = progress.stars[m.id] || 0;
    return `<div class="chart-card ${locked ? "locked" : ""}" data-map="${i}">
      <div class="num">${["I", "II", "III"][i]}</div>
      <div class="meta"><b>${m.title}</b><div>${m.sub} — ${m.objective} · par ${m.par}</div></div>
      <div class="stars">${locked ? "🔒" : "★".repeat(stars) + "☆".repeat(3 - stars)}</div></div>`;
  }).join("");
  showOverlay(`<h1>✦ Lantern Cartographers</h1>
    <p>The Ashen Surveyors are inking the sky-islands black. Chart each isle,
    relight its lanterns, and drive them off — one careful turn at a time.</p>
    <div class="chart-list">${cards}</div>
    <div class="btnrow"><button id="ov-close" class="primary">▶ Back to battle</button>
    <button id="ov-help">How to play</button></div>`);
  document.querySelectorAll(".chart-card:not(.locked)").forEach(card =>
    card.onclick = () => { sfx.click(); newBattle(Number(card.dataset.map)); });
  $("ov-close").onclick = () => { sfx.click(); hideOverlay(); };
  $("ov-help").onclick = () => showHelp();
}

function showHelp() {
  const legend = Object.entries(TERRAIN).map(([, t]) =>
    `<div><span class="swatch" style="background:${t.base}"></span><b>${t.name}</b> — cost ${t.cost >= 99 ? "✕" : t.cost}, cover +${t.cover}${t.height ? `, height ${t.height}` : ""}${t.hazard ? `, burns ${t.hazard}` : ""}</div>`).join("");
  const classes = Object.values(CLASSES).map(c =>
    `<div><b>${c.name}</b> — move ${c.move}, range ${c.rng[0]}–${c.rng[1]}; ✦ ${c.ability.name}</div>`).join("");
  showOverlay(`<h2>How to play</h2>
    <p>Each round, move every cartographer (blue), then the Surveyors (red) answer.
    Select a unit to see its <b>blue movement range</b> and path; move, then click a
    Surveyor in range — the forecast counts cover, height, shields and counters.
    Every class has a signature ability (✦). Win by routing the Surveyors;
    on Chart III you must also end with a hero on the summit fort.</p>
    <h3 style="text-align:left">Terrain</h3><div class="legend">${legend}</div>
    <h3 style="text-align:left">Classes (both sides field all six)</h3><div class="legend">${classes}</div>
    <p>Keys: arrows move the cursor, Enter confirms / ends turn, Tab next unit,
    U undo move, W wait, Esc cancel, H help, C charts, M mute. Touch works too.</p>
    <div class="btnrow"><button id="ov-close" class="primary">▶ To battle</button></div>`);
  $("ov-close").onclick = () => { sfx.click(); hideOverlay(); };
}

// ---------------------------------------------------------------- actions
async function animateMove(unit, path) {
  if (!path || path.length < 2 || SHOT) { unit.x = path.at(-1).x; unit.y = path.at(-1).y; return; }
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i], t0 = performance.now(), dur = 130;
    await new Promise(done => {
      const step = now => {
        const t = Math.min(1, (now - t0) / dur);
        state.positions.set(unit.id, {
          x: (from.x + (to.x - from.x) * t) * TILE + 32,
          y: (from.y + (to.y - from.y) * t) * TILE + 32 - Math.sin(t * Math.PI) * 7,
        });
        t < 1 ? requestAnimationFrame(step) : done();
      };
      requestAnimationFrame(step);
    });
    unit.x = to.x; unit.y = to.y;
  }
  state.positions.delete(unit.id);
}

async function moveUnit(unit, x, y, isPlayer) {
  const reach = reachable(state.map, state.units, unit);
  const path = pathTo(reach, unit, x, y);
  if (!path) return false;
  if (isPlayer) state.undo = { id: unit.id, x: unit.x, y: unit.y };
  await animateMove(unit, path);
  unit.moved = true;
  const t = terrainAt(state.map, x, y);
  log(`${unit.name} moves to ${t.name.toLowerCase()} ground.`, unit.side === "hero" ? "" : "bad");
  return true;
}

function strike(attacker, defender, opts = {}) {
  const f = forecast(state.map, attacker, defender, opts);
  const ranged = manhattan(attacker, defender) > 1;
  if (opts.ability && (attacker.cls === "embermage" || attacker.cls === "bombard")) sfx.fire();
  else if (ranged) sfx.bow(); else sfx.attack();
  fx(ranged ? "burst" : "slash", defender.x, defender.y, attacker.side === "hero" ? "#ffd97a" : "#ff8a6a");
  const lost = dealDamage(defender, f.dmg);
  fx("text", defender.x, defender.y, "#ff5030", `−${lost}${f.dmg > lost ? " 🛡" : ""}`);
  log(`${attacker.name} ${opts.ability ? "✦ " + CLASSES[attacker.cls].ability.name + " on" : "hits"} ${defender.name} for ${f.dmg}${f.cover ? ` (cover −${f.cover})` : ""}${f.heightEdge ? ` (height +${f.heightEdge})` : ""}.`,
      attacker.side === "hero" ? "good" : "bad");
  if (!defender.alive) {
    sfx.death(); fx("burst", defender.x, defender.y, "#2b2418");
    log(`☠ ${defender.name} (${CLASSES[defender.cls].name}) is driven off the chart!`,
        defender.side === "foe" ? "good" : "bad");
  } else if (f.counter > 0 && attacker.alive) {
    const cl = dealDamage(attacker, f.counter);
    fx("slash", attacker.x, attacker.y, "#c9d6e3");
    fx("text", attacker.x, attacker.y, "#ff9a3d", `−${cl}`);
    log(`${defender.name} counters ${attacker.name} for ${f.counter}.`, defender.side === "hero" ? "good" : "bad");
    if (!attacker.alive) { sfx.death(); log(`☠ ${attacker.name} falls to the counterattack!`, attacker.side === "foe" ? "good" : "bad"); }
  }
  return f;
}

function finishAction(unit) {
  unit.acted = true; state.mode = "idle"; state.targetId = null; state.undo = null;
  if (checkEnd()) { refresh(); return; }
  if (unit.side === "hero") {
    const next = heroesAlive().find(u => !u.acted);
    if (next) select(next); else { state.selectedId = null; state.reach = null; refresh(); }
  } else refresh();
}

async function attackUnit(attacker, defender) {
  if (state.busy) return;
  state.busy = true; refresh();
  strike(attacker, defender);
  await sleep(430);
  state.busy = false;
  finishAction(attacker);
}

function armAbility() {
  const sel = selected();
  if (!sel || sel.cd > 0 || sel.acted) { sfx.error(); return; }
  if (sel.cls === "warden") { // instant self-centred shield
    sel.cd = CLASSES.warden.ability.cd;
    const allies = state.units.filter(u => u.alive && u.side === sel.side && manhattan(u, sel) <= 1);
    allies.forEach(u => { u.shield += 6; fx("burst", u.x, u.y, "#8ec9ff"); fx("text", u.x, u.y, "#2e7fb8", "+6 🛡"); });
    sfx.shield();
    log(`✦ ${sel.name}'s Aegis Flare shields ${allies.map(u => u.name).join(", ")}.`, "good");
    finishAction(sel); return;
  }
  state.mode = state.mode === "ability" ? "idle" : "ability";
  sfx.select(); refresh();
}

function abilityTilesFor(unit) {
  const out = [];
  const range = unit.cls === "mender" ? 3 : CLASSES[unit.cls].rng[1];
  const min = unit.cls === "mender" ? 0 : CLASSES[unit.cls].rng[0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= min && d <= range) out.push({ x, y });
  }
  return out;
}

async function useAbility(unit, target) {
  if (state.busy) return;
  state.busy = true; refresh();
  unit.cd = CLASSES[unit.cls].ability.cd;
  const cls = unit.cls;
  if (cls === "mender") {
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed; target.burn = 0; target.root = 0;
    sfx.heal(); fx("burst", target.x, target.y, "#7ec850");
    fx("text", target.x, target.y, "#2f8d1e", `+${healed} ✚`);
    log(`✦ ${unit.name} mends ${target.name} for ${healed} and cleanses status.`, unit.side === "hero" ? "good" : "bad");
  } else if (cls === "longbow") {
    strike(unit, target, { power: CLASSES.longbow.atk + 1, noCounter: true, ability: true });
    if (target.alive) { target.root = 2; fx("text", target.x, target.y, "#4e8d3a", "✿ rooted"); }
    log(`✿ ${target.name} is pinned and cannot move next turn.`, unit.side === "hero" ? "good" : "bad");
  } else if (cls === "skyrider") {
    strike(unit, target, { power: CLASSES.skyrider.atk + 1, noCounter: true, ability: true });
    if (target.alive) { // shove away from the rider if the tile is free
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const nx = target.x + dx, ny = target.y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && !unitAt(nx, ny) && terrainAt(state.map, nx, ny).cost < 99) {
        target.x = nx; target.y = ny;
        log(`🌬 ${target.name} is shoved onto ${terrainAt(state.map, nx, ny).name.toLowerCase()} ground.`, unit.side === "hero" ? "good" : "bad");
      }
    }
  } else { // embermage Inkfire / bombard Lantern Shell: splash around target
    strike(unit, target, { power: CLASSES[cls].atk + (cls === "bombard" ? 4 : 1),
                           ignoreCover: cls === "bombard", noCounter: true, ability: true });
    fx("burst", target.x, target.y, "#ff8a3d");
    for (const u of state.units.filter(u => u.alive && u.id !== target.id && u.side !== unit.side && manhattan(u, target) <= 1)) {
      const lost = dealDamage(u, 5);
      fx("text", u.x, u.y, "#ff8a3d", `−${lost} ♨`);
      log(`♨ Splash catches ${u.name} for ${lost}.`, unit.side === "hero" ? "good" : "bad");
      if (!u.alive) log(`☠ ${u.name} is driven off the chart!`, u.side === "foe" ? "good" : "bad");
    }
    if (cls === "embermage" && target.alive) { target.burn = 2; log(`♨ ${target.name} is burning.`, unit.side === "hero" ? "good" : "bad"); }
  }
  await sleep(480);
  state.busy = false;
  finishAction(unit);
}

function waitUnit(unit) { log(`${unit.name} waits, lantern raised.`, "sys"); sfx.click(); finishAction(unit); }

function undoMove() {
  const sel = selected();
  if (!sel || !state.undo || state.undo.id !== sel.id || sel.acted) { sfx.error(); return; }
  sel.x = state.undo.x; sel.y = state.undo.y; sel.moved = false; state.undo = null;
  sfx.click(); log(`${sel.name} retraces their steps.`, "sys");
  select(sel);
}

function nextUnit() {
  const ready = heroesAlive().filter(u => !u.acted);
  if (!ready.length) { sfx.error(); return; }
  const i = ready.findIndex(u => u.id === state.selectedId);
  sfx.select(); select(ready[(i + 1) % ready.length]);
}

// ---------------------------------------------------------------- end / AI
function checkEnd() {
  const outcome = battleOutcome(state.map, state.units);
  if (outcome === "hold-fort") {
    if (!state._fortHinted) { state._fortHinted = true; log("The Surveyors are routed — now hold the summit fort: end with a hero on a lantern fort.", "sys"); banner("Hold the summit fort!"); }
    return false;
  }
  if (!outcome) return false;
  state.over = true;
  if (outcome === "victory") {
    const heroesLeft = heroesAlive().length, total = state.map.units.filter(u => u[3] === "hero").length;
    let stars = 1 + (state.round <= state.map.par ? 1 : 0) + (heroesLeft === total ? 1 : 0);
    progress.stars[state.map.id] = Math.max(progress.stars[state.map.id] || 0, stars);
    progress.unlocked = Math.max(progress.unlocked, Math.min(MAPS.length, state.mapIdx + 2));
    saveProgress(); sfx.victory(); banner("✦ Chart relit! ✦");
    const next = state.mapIdx + 1 < MAPS.length;
    setTimeout(() => showOverlay(`<h1>✦ Victory ✦</h1>
      <div class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</div>
      <p><b>${state.map.title}</b> is charted and its lanterns burn again.<br>
      Rounds used: <b>${state.round}</b> (par ${state.map.par}) · Cartographers standing: <b>${heroesLeft}/${total}</b></p>
      <div class="btnrow">${next ? `<button id="ov-next" class="primary">▶ Next chart</button>` : ""}
      <button id="ov-replay">↻ Replay</button><button id="ov-charts">🗺 All charts</button></div>`), SHOT ? 0 : 900);
    setTimeout(() => {
      const n = $("ov-next"); if (n) n.onclick = () => newBattle(state.mapIdx + 1);
      $("ov-replay").onclick = () => newBattle(state.mapIdx);
      $("ov-charts").onclick = () => showCampaign();
    }, SHOT ? 0 : 950);
  } else {
    sfx.defeat(); banner("☾ The ink wins…");
    setTimeout(() => showOverlay(`<h1>☾ Defeat</h1>
      <p>The Ashen Surveyors ink <b>${state.map.title}</b> black — for now.
      Use pinewood and fort cover, keep the Mender behind the Warden,
      and check the forecast before striking.</p>
      <div class="btnrow"><button id="ov-replay" class="primary">↻ Try again</button>
      <button id="ov-charts">🗺 All charts</button></div>`), SHOT ? 0 : 900);
    setTimeout(() => { $("ov-replay").onclick = () => newBattle(state.mapIdx);
                       $("ov-charts").onclick = () => showCampaign(); }, SHOT ? 0 : 950);
  }
  return true;
}

async function endTurn() {
  if (state.phase !== "hero" || state.over || state.busy) return;
  state.phase = "foe"; state.selectedId = null; state.reach = null; state.mode = "idle";
  sfx.enemy(); banner("☾ Surveyors' turn");
  upkeep(state.map, state.units, "foe").forEach(l => log(l, "bad"));
  refresh();
  if (checkEnd()) { refresh(); return; }
  await sleep(650);
  const rng = makeRng(state.round * 7919 + state.mapIdx * 131);
  for (const foe of initiative(state.units).filter(u => u.side === "foe")) {
    if (!foe.alive || state.over) continue;
    select(foe); // inspector follows the acting Surveyor
    const plan = planEnemy(state.map, state.units, foe, rng);
    await sleep(330);
    if (plan.type !== "wait" && (plan.x !== foe.x || plan.y !== foe.y))
      await moveUnit(foe, plan.x, plan.y, false);
    const target = unitById(plan.targetId);
    if (plan.type === "attack" && target?.alive) { strike(foe, target); await sleep(480); }
    else if (plan.type === "ability" && target?.alive) {
      if (foe.cls === "mender") await useAbility(foe, target);
      else await useAbility(foe, target);
    } else log(`${foe.name} holds position.`, "sys");
    foe.acted = true; state.undo = null;
    refresh();
    if (checkEnd()) { refresh(); return; }
    await sleep(200);
  }
  state.round++;
  state.phase = "hero";
  upkeep(state.map, state.units, "hero").forEach(l => log(l, "bad"));
  if (checkEnd()) { refresh(); return; }
  sfx.turn(); banner(`☀ Round ${state.round}`);
  log(`— Round ${state.round}: your move. —`, "sys");
  const first = heroesAlive().find(u => !u.acted);
  if (first) select(first); else refresh();
}

// ---------------------------------------------------------------- input
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * W);
  const y = Math.floor((e.clientY - r.top) / r.height * H);
  return (x >= 0 && y >= 0 && x < W && y < H) ? { x, y } : null;
}

async function clickTile(t) {
  if (!t || state.busy || state.over || state.phase !== "hero") return;
  state.cursor = t;
  const clicked = unitAt(t.x, t.y), sel = selected();
  if (sel && sel.side === "hero" && !sel.acted) {
    if (state.mode === "ability") {
      const wantSide = sel.cls === "mender" ? "hero" : "foe";
      if (clicked && clicked.side === wantSide && abilityTilesFor(sel).some(a => a.x === t.x && a.y === t.y)) {
        await useAbility(sel, clicked); return;
      }
      state.mode = "idle"; sfx.click(); refresh(); return;
    }
    if (clicked && clicked.side === "foe" && inRange(sel, clicked)) {
      state.targetId = clicked.id; refresh();
      await attackUnit(sel, clicked); return;
    }
    if (!clicked && !sel.moved && state.reach?.dist.has(key(t.x, t.y)) && !(t.x === sel.x && t.y === sel.y)) {
      state.busy = true; refresh();
      await moveUnit(sel, t.x, t.y, true);
      state.busy = false; state.reach = null;
      sfx.select(); refresh(); return;
    }
  }
  if (clicked) { sfx.select(); select(clicked); }
  else { state.selectedId = null; state.reach = null; refresh(); }
}

canvas.addEventListener("pointermove", e => {
  const t = tileFromEvent(e);
  if (JSON.stringify(t) !== JSON.stringify(state.hover)) {
    state.hover = t; renderInspector(); renderForecast();
  }
});
canvas.addEventListener("pointerdown", e => { clickTile(tileFromEvent(e)); });
canvas.addEventListener("pointerleave", () => { state.hover = null; renderInspector(); renderForecast(); });

$("btn-endturn").onclick = () => endTurn();
$("btn-campaign").onclick = () => { sfx.click(); showCampaign(); };
$("btn-help").onclick = () => { sfx.click(); showHelp(); };
$("btn-mute").onclick = () => { setMuted(!isMuted()); $("btn-mute").textContent = isMuted() ? "♪ Muted" : "♪ Sound"; if (!isMuted()) sfx.click(); };

window.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (k === "arrowup") state.cursor.y = Math.max(0, state.cursor.y - 1);
  else if (k === "arrowdown") state.cursor.y = Math.min(H - 1, state.cursor.y + 1);
  else if (k === "arrowleft") state.cursor.x = Math.max(0, state.cursor.x - 1);
  else if (k === "arrowright") state.cursor.x = Math.min(W - 1, state.cursor.x + 1);
  else if (k === "enter") { const u = unitAt(state.cursor.x, state.cursor.y);
    if (u && u.side === "hero" && !u.acted && state.selectedId !== u.id) select(u);
    else if (selected() && !selected().acted && manhattan(selected(), state.cursor) > 0 && state.reach?.dist.has(key(state.cursor.x, state.cursor.y))) clickTile({ ...state.cursor });
    else endTurn(); }
  else if (k === "tab") { e.preventDefault(); nextUnit(); }
  else if (k === "u") undoMove();
  else if (k === "w") { const s = selected(); if (s && s.side === "hero" && !s.acted) waitUnit(s); }
  else if (k === "escape") { state.mode = "idle"; hideOverlay(); refresh(); }
  else if (k === "h") showHelp();
  else if (k === "c") showCampaign();
  else if (k === "m") $("btn-mute").click();
  else return;
  state.hover = { ...state.cursor }; renderInspector(); renderForecast();
});

// ---------------------------------------------------------------- render loop
function currentView() {
  const sel = selected();
  const view = { phase: state.phase, selectedId: state.selectedId, targetId: null,
                 cursor: state.cursor, positions: state.positions, effects: state.effects };
  if (sel && sel.side === "hero" && !sel.acted && state.phase === "hero") {
    if (state.mode === "ability") view.abilityTiles = abilityTilesFor(sel);
    else {
      if (!sel.moved && state.reach) view.moveTiles = state.reach.dist;
      view.attackTiles = attackTiles(sel).filter(t => { const u = unitAt(t.x, t.y); return u && u.side === "foe"; });
      if (state.hover && state.reach && !sel.moved) {
        const p = pathTo(state.reach, sel, state.hover.x, state.hover.y);
        if (p && p.length > 1) { view.path = p; view.pathCost = state.reach.dist.get(key(state.hover.x, state.hover.y)); }
      }
    }
    const pair = forecastPair();
    if (pair) view.targetId = pair.target.id;
  }
  return view;
}
function frame(now) {
  state.effects = state.effects.filter(e => now - e.born < e.life);
  drawBoard(ctx, state, currentView(), now);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- staged shots
// ?shot=1..4 builds a deterministic mid-battle tableau for screenshots.
function stageShot(n) {
  const place = (name, x, y, hp) => { const u = state.units.find(u => u.name === name); if (u) { u.x = x; u.y = y; if (hp) u.hp = hp; } return u; };
  if (n === 1) { // cover: Chart I mid-battle, Warden selected, path preview
    newBattle(0); state.round = 3;
    place("Sella", 5, 4); place("Bram", 4, 3); place("Ivo", 3, 6); place("Nara", 6, 2, 19);
    place("Tomas", 4, 5); place("Pell", 2, 4);
    place("Vex", 6, 4, 27); place("Morra", 9, 3); place("Cinder", 10, 6, 15);
    place("Hask", 8, 6, 21); place("Umbra", 11, 5); place("Gloam", 12, 4);
    state.units.find(u => u.name === "Cinder").burn = 2;
    log("Sella holds the bridgehead while Bram covers the causeway.", "sys");
    log("Ivo's Inkfire sets Cinder burning ♨.", "good");
    select(state.units.find(u => u.name === "Sella"));
    state.hover = { x: 3, y: 2 }; state.cursor = { x: 3, y: 2 };
    refresh();
  } else if (n === 2) { // attack forecast: Longbow aims at a wounded Skyrider
    newBattle(0); state.round = 4;
    place("Sella", 6, 4, 26); place("Bram", 5, 3); place("Ivo", 4, 6); place("Nara", 7, 5, 18);
    place("Tomas", 4, 5); place("Pell", 3, 4);
    place("Vex", 8, 4, 20); place("Morra", 10, 3); place("Cinder", 9, 6, 12);
    place("Hask", 8, 3, 9); place("Umbra", 11, 5); place("Gloam", 12, 4);
    const bram = state.units.find(u => u.name === "Bram");
    bram.shield = 6;
    log("Bram draws on Hask — check the forecast before loosing.", "sys");
    select(bram);
    state.targetId = state.units.find(u => u.name === "Hask").id;
    state.hover = { x: 8, y: 3 }; state.cursor = { x: 8, y: 3 };
    refresh();
  } else if (n === 3) { // Chart II ember terraces, Surveyors' phase
    newBattle(1); state.round = 5; state.phase = "foe";
    place("Sella", 5, 5, 24); place("Bram", 4, 4); place("Ivo", 4, 7, 16); place("Nara", 6, 3, 20);
    place("Tomas", 3, 5); place("Pell", 2, 2);
    place("Vex", 8, 4, 28); place("Morra", 9, 6); place("Cinder", 8, 2, 14);
    place("Hask", 7, 4, 17); place("Umbra", 11, 5); place("Gloam", 10, 8); place("Rook", 9, 7, 30);
    state.units.find(u => u.name === "Hask").root = 1;
    state.units.filter(u => u.side === "hero").forEach(u => u.acted = true);
    fx("burst", 8, 4, "#ff8a3d"); fx("text", 8, 4, "#ff5030", "−9");
    fx("slash", 5, 5, "#ff8a6a"); fx("text", 5, 5, "#ff5030", "−7");
    // Keep effects mid-flight under headless virtual time.
    state.effects.forEach(e => { e.born += 3200; e.life = 100000; });
    log("☾ The Surveyors answer — Vex strikes across the ember vents.", "bad");
    log("♨ Cinder stands too close to a vent…", "sys");
    select(state.units.find(u => u.name === "Vex"));
    refresh();
  } else if (n === 4) { // victory on Chart III + campaign stars
    progress.unlocked = 3; progress.stars = { chart1: 3, chart2: 2 };
    newBattle(2); state.round = 8;
    place("Sella", 6, 1, 21); place("Bram", 5, 3); place("Ivo", 8, 3, 14); place("Nara", 7, 2, 17);
    place("Tomas", 6, 4); place("Pell", 5, 5);
    state.units.filter(u => u.side === "foe").forEach(u => { u.alive = false; u.hp = 0; });
    log("☠ The last Surveyor is driven off the summit!", "good");
    select(state.units.find(u => u.name === "Sella"));
    checkEnd(); refresh();
  }
}

if (SHOT) stageShot(Number(SHOT));
else { newBattle(Math.min(progress.unlocked - 1, MAPS.length - 1)); if (!localStorage.getItem("lantern-cartographers")) showCampaign(); }
requestAnimationFrame(frame);
