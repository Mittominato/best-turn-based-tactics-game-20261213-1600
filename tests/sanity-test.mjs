// Sanity tests for Lantern Cartographers' pure logic (game/logic.js).
// Run: node tests/sanity-test.mjs
import assert from "node:assert/strict";
import { MAPS, CLASSES, TERRAIN, W, H } from "../game/data.js";
import { makeUnit, reachable, pathTo, attackTiles, inRange, forecast,
         dealDamage, upkeep, initiative, planEnemy, battleOutcome, key, makeRng }
  from "../game/logic.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("ok -", name); };

check("all maps are 14x10 with known terrain and legal placements", () => {
  for (const map of MAPS) {
    assert.equal(map.rows.length, H, map.id);
    for (const row of map.rows) {
      assert.equal(row.length, W, `${map.id} row "${row}"`);
      for (const g of row) assert.ok(TERRAIN[g], `unknown glyph ${g}`);
    }
    const seen = new Set();
    for (const [cls, x, y, side] of map.units) {
      assert.ok(CLASSES[cls], cls);
      assert.ok(x >= 0 && x < W && y >= 0 && y < H);
      assert.ok(!seen.has(key(x, y)), `stacked units on ${map.id}`);
      seen.add(key(x, y));
      if (!CLASSES[cls].fly) assert.ok(TERRAIN[map.rows[y][x]].cost < 99,
        `${cls} starts on impassable terrain on ${map.id}`);
      assert.ok(side === "hero" || side === "foe");
    }
    assert.ok(map.units.some(u => u[3] === "hero") && map.units.some(u => u[3] === "foe"));
  }
});

check("six classes, each with an ability and sane stats", () => {
  assert.equal(Object.keys(CLASSES).length, 6);
  for (const c of Object.values(CLASSES)) {
    assert.ok(c.hp > 0 && c.atk > 0 && c.move >= 4 && c.rng[0] <= c.rng[1]);
    assert.ok(c.ability.name && c.ability.cd >= 2 && c.ability.desc);
  }
});

check("movement respects terrain cost, water, and enemy blocking", () => {
  const map = MAPS[0];
  const warden = makeUnit(1, "warden", "hero", 5, 4, "Sella");
  const foe = makeUnit(2, "warden", "foe", 6, 4, "Vex");
  const reach = reachable(map, [warden, foe], warden);
  assert.ok(reach.dist.has(key(5, 4)), "start tile reachable");
  assert.ok(!reach.dist.has(key(6, 4)), "cannot stop on enemy");
  assert.ok(![...reach.dist.keys()].some(k => {
    const [x, y] = k.split(",").map(Number); return map.rows[y][x] === "~";
  }), "foot unit never enters sky-sea");
  const path = pathTo(reach, warden, 5, 3);
  assert.ok(path && path[0].x === 5 && path.at(-1).y === 3);
  // Flyer crosses water at cost 1.
  const rider = makeUnit(3, "skyrider", "hero", 6, 4, "Nara");
  const flyReach = reachable(map, [rider], rider);
  assert.ok(flyReach.dist.has(key(8, 4)), "skyrider crosses the sky-sea");
  // Rooted unit cannot move.
  const rooted = makeUnit(4, "warden", "hero", 5, 4, "Rooted"); rooted.root = 1;
  assert.equal(reachable(map, [rooted], rooted).dist.size, 1);
});

check("attack ranges and forecast maths (cover, height, shield, counter)", () => {
  const map = MAPS[0];
  const bow = makeUnit(1, "longbow", "hero", 5, 3, "Bram");       // range 2-3
  const foe = makeUnit(2, "skyrider", "foe", 8, 3, "Hask");
  assert.ok(inRange(bow, foe));
  assert.ok(!inRange(bow, { x: 6, y: 3 }), "longbow cannot shoot adjacent");
  assert.ok(attackTiles(bow).length > 8);
  const f = forecast(map, bow, foe);
  assert.equal(f.dmg, Math.max(1, CLASSES.longbow.atk - CLASSES.skyrider.def - f.cover + f.heightEdge));
  assert.equal(f.counter, 0, "skyrider cannot counter at range 3");
  // Shield absorbs first; lethal detection accounts for it.
  foe.shield = 50;
  assert.equal(forecast(map, bow, foe).throughShield, 0);
  foe.shield = 0; foe.hp = 1;
  assert.ok(forecast(map, bow, foe).lethal);
  // Melee defender counters.
  const w1 = makeUnit(3, "warden", "hero", 5, 4, "Sella");
  const w2 = makeUnit(4, "warden", "foe", 6, 4, "Vex");
  assert.ok(forecast(map, w1, w2).counter > 0);
  // dealDamage goes through shield, then hp, then death.
  const u = makeUnit(5, "mender", "hero", 0, 0, "Tomas"); u.shield = 4;
  assert.equal(dealDamage(u, 10), 6); assert.equal(u.shield, 0);
  dealDamage(u, 999); assert.equal(u.alive, false); assert.equal(u.hp, 0);
});

check("upkeep ticks burn, vents, cooldowns and resets acted", () => {
  const map = MAPS[1]; // ember terraces: vent at (7,1)
  assert.equal(map.rows[1][7], "*");
  const u = makeUnit(1, "warden", "hero", 7, 1, "Sella");
  u.burn = 1; u.cd = 2; u.acted = true; u.moved = true;
  const before = u.hp;
  const lines = upkeep(map, [u], "hero");
  assert.equal(u.hp, before - 6, "burn 3 + vent 3");
  assert.equal(u.burn, 0); assert.equal(u.cd, 1);
  assert.equal(u.acted, false); assert.equal(u.moved, false);
  assert.ok(lines.length >= 2);
});

check("initiative is speed-ordered and stable", () => {
  const units = MAPS[0].units.map(([cls, x, y, side], i) => makeUnit(i, cls, side, x, y, "U" + i));
  const order = initiative(units);
  for (let i = 1; i < order.length; i++)
    assert.ok(CLASSES[order[i - 1].cls].spd >= CLASSES[order[i].cls].spd);
  assert.equal(order[0].cls, "skyrider", "fastest first");
});

check("enemy AI attacks when able, heals as mender, always returns a plan", () => {
  const map = MAPS[0];
  const foe = makeUnit(1, "warden", "foe", 7, 4, "Vex");
  const hero = makeUnit(2, "mender", "hero", 6, 4, "Tomas"); hero.hp = 5;
  const plan = planEnemy(map, [foe, hero], foe, makeRng(42));
  assert.ok(["attack", "ability"].includes(plan.type), `expected attack, got ${plan.type}`);
  assert.equal(plan.targetId, hero.id);
  const mender = makeUnit(3, "mender", "foe", 11, 5, "Umbra");
  const hurt = makeUnit(4, "warden", "foe", 11, 4, "Vex"); hurt.hp = 8;
  const far = makeUnit(5, "warden", "hero", 1, 4, "Sella");
  const healPlan = planEnemy(map, [mender, hurt, far], mender, makeRng(7));
  assert.equal(healPlan.type, "ability"); assert.equal(healPlan.targetId, hurt.id);
  // Every foe on every map gets a legal plan (no crashes, legal tile).
  for (const m of MAPS) {
    const units = m.units.map(([cls, x, y, side], i) => makeUnit(i, cls, side, x, y, "U" + i));
    for (const f of units.filter(u => u.side === "foe")) {
      const p = planEnemy(m, units, f, makeRng(99));
      assert.ok(p.type);
      if (p.x !== undefined) assert.ok(reachable(m, units, f).dist.has(key(p.x, p.y)),
        `AI plan tile unreachable on ${m.id}`);
    }
  }
});

check("battle outcome: rout, defeat, and the summit-fort hold", () => {
  const mk = (map) => map.units.map(([cls, x, y, side], i) => makeUnit(i, cls, side, x, y, "U" + i));
  let units = mk(MAPS[0]);
  assert.equal(battleOutcome(MAPS[0], units), null);
  units.filter(u => u.side === "foe").forEach(u => u.alive = false);
  assert.equal(battleOutcome(MAPS[0], units), "victory");
  units = mk(MAPS[0]);
  units.filter(u => u.side === "hero").forEach(u => u.alive = false);
  assert.equal(battleOutcome(MAPS[0], units), "defeat");
  units = mk(MAPS[2]);
  units.filter(u => u.side === "foe").forEach(u => u.alive = false);
  assert.equal(battleOutcome(MAPS[2], units), "hold-fort");
  const hero = units.find(u => u.side === "hero"); hero.x = 6; hero.y = 1; // fort tile
  assert.equal(MAPS[2].rows[1][6], "F");
  assert.equal(battleOutcome(MAPS[2], units), "victory");
});

console.log(`\nAll ${passed} sanity checks passed.`);
