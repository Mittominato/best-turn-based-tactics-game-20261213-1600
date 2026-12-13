// Pure tactics logic — no DOM, no canvas. Imported by the game and by
// tests/sanity-test.mjs, so every rule here is exercised headlessly.
import { W, H, TERRAIN, CLASSES } from "./data.js";

export const key = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const terrainAt = (map, x, y) => TERRAIN[map.rows[y][x]] || TERRAIN["."];

// Deterministic RNG so staged screenshots and replays are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = (h ^ (h >> 13)) >>> 0; return ((h * 1274126177) >>> 0) / 4294967296; };

export function makeUnit(id, cls, side, x, y, name, level = 1) {
  const c = CLASSES[cls];
  const bonus = (level - 1) * 2;
  return { id, cls, side, x, y, name, level, hp: c.hp + bonus, maxHp: c.hp + bonus,
           shield: 0, acted: false, moved: false, cd: 0, burn: 0, root: 0, alive: true };
}

// Dijkstra over terrain costs. Flyers pay 1 everywhere; occupied tiles are
// walls except the mover's own; enemy tiles block, ally tiles are pass-through.
export function reachable(map, units, unit) {
  const cls = CLASSES[unit.cls];
  const budget = unit.root > 0 ? 0 : cls.move;
  const occ = new Map(units.filter(u => u.alive).map(u => [key(u.x, u.y), u]));
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = queue.shift();
    if (d !== dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(map, nx, ny);
      let cost = cls.fly ? 1 : t.cost;
      if (cost >= 99) continue;
      const o = occ.get(key(nx, ny));
      if (o && o.id !== unit.id && o.side !== unit.side) continue; // foe blocks
      const nd = d + cost;
      if (nd > budget) continue;
      if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), nd); prev.set(key(nx, ny), key(x, y));
        queue.push([nd, nx, ny]);
      }
    }
  }
  // Cannot stop on an occupied tile (other than own start).
  for (const [k] of [...dist]) {
    const o = occ.get(k);
    if (o && o.id !== unit.id) dist.delete(k);
  }
  return { dist, prev, budget };
}

export function pathTo(reach, unit, x, y) {
  if (!reach.dist.has(key(x, y))) return null;
  const path = []; let k = key(x, y);
  while (k) { const [px, py] = k.split(",").map(Number); path.unshift({ x: px, y: py }); k = reach.prev.get(k); }
  return path;
}

export function attackTiles(unit) {
  const [lo, hi] = CLASSES[unit.cls].rng, out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= lo && d <= hi) out.push({ x, y });
  }
  return out;
}
export const inRange = (unit, target) => {
  const [lo, hi] = CLASSES[unit.cls].rng, d = manhattan(unit, target);
  return d >= lo && d <= hi;
};

// Damage forecast: attack - defence - cover + height edge, min 1.
// Counterattack only if the defender survives and the attacker is in
// the defender's own range band. Pure: mutates nothing.
export function forecast(map, attacker, defender, opts = {}) {
  const ac = CLASSES[attacker.cls], dc = CLASSES[defender.cls];
  const aT = terrainAt(map, attacker.x, attacker.y);
  const dT = terrainAt(map, defender.x, defender.y);
  const ranged = manhattan(attacker, defender) > 1;
  const heightEdge = ranged ? Math.max(0, aT.height - dT.height) * 2 : 0;
  const cover = opts.ignoreCover ? 0 : dT.cover;
  const power = (opts.power ?? ac.atk) + heightEdge;
  const dmg = Math.max(1, power - dc.def - cover);
  const throughShield = Math.max(0, dmg - (defender.shield || 0));
  const lethal = throughShield >= defender.hp;
  let counter = 0;
  if (!lethal && !opts.noCounter && inRange(defender, attacker)) {
    const cCover = aT.cover;
    const cHeight = manhattan(attacker, defender) > 1 ? Math.max(0, dT.height - aT.height) * 2 : 0;
    counter = Math.max(1, dc.atk + cHeight - ac.def - cCover);
  }
  return { dmg, throughShield, lethal, counter, cover, heightEdge,
           defenderHpAfter: Math.max(0, defender.hp - throughShield) };
}

// Apply damage through shield first. Returns hp actually lost.
export function dealDamage(unit, amount) {
  const absorbed = Math.min(unit.shield || 0, amount);
  unit.shield -= absorbed;
  const hpLoss = Math.min(unit.hp, amount - absorbed);
  unit.hp -= hpLoss;
  if (unit.hp <= 0) { unit.hp = 0; unit.alive = false; }
  return hpLoss;
}

// Start-of-turn upkeep for one side: burn ticks, cooldowns, root expiry,
// ember-vent hazard. Returns log lines describing what happened.
export function upkeep(map, units, side) {
  const lines = [];
  for (const u of units) {
    if (!u.alive || u.side !== side) continue;
    u.acted = false; u.moved = false;
    if (u.cd > 0) u.cd--;
    if (u.burn > 0) { const lost = dealDamage(u, 3); u.burn--; lines.push(`${u.name} burns for ${lost}.`); }
    if (u.alive && terrainAt(map, u.x, u.y).hazard) {
      const lost = dealDamage(u, terrainAt(map, u.x, u.y).hazard);
      lines.push(`${u.name} stands on an ember vent (−${lost} HP).`);
    }
    if (u.root > 0) u.root--;
  }
  return lines;
}

// Initiative ribbon order: speed, heroes win ties, then name for stability.
export function initiative(units) {
  return units.filter(u => u.alive).slice().sort((a, b) =>
    CLASSES[b.cls].spd - CLASSES[a.cls].spd ||
    (a.side === b.side ? a.name.localeCompare(b.name) : a.side === "hero" ? -1 : 1));
}

// Enemy AI: for one foe, score every reachable tile + every attackable
// hero (plus ability/heal options) and return the best plan. Greedy but
// terrain-aware: prefers kills, cover, height, low counter risk, and
// closing distance when nothing is in range.
export function planEnemy(map, units, foe, rng = Math.random) {
  const heroes = units.filter(u => u.alive && u.side === "hero");
  if (!heroes.length) return { type: "wait" };
  const reach = reachable(map, units, foe);
  let best = null;
  const consider = (score, plan) => { if (!best || score > best.score) best = { score, ...plan }; };

  // Mender: heal the most wounded ally in reach of any stopping tile.
  if (foe.cls === "mender" && foe.cd === 0) {
    const hurt = units.filter(u => u.alive && u.side === "foe" && u.hp < u.maxHp - 4)
                      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) for (const k of reach.dist.keys()) {
      const [x, y] = k.split(",").map(Number);
      if (Math.abs(x - hurt.x) + Math.abs(y - hurt.y) <= 3)
        consider(60 + (hurt.maxHp - hurt.hp), { type: "ability", x, y, targetId: hurt.id });
    }
  }
  for (const k of reach.dist.keys()) {
    const [x, y] = k.split(",").map(Number);
    const ghost = { ...foe, x, y };
    const t = terrainAt(map, x, y);
    const tileBonus = t.cover * 2.2 + t.height * 1.6 - (t.hazard ? 9 : 0);
    for (const hero of heroes) {
      if (!inRange(ghost, hero)) continue;
      const f = forecast(map, ghost, hero);
      let score = 40 + f.throughShield * 3 + tileBonus - f.counter * 1.7 + rng() * 2;
      if (f.lethal) score += 90;
      if (hero.hp <= 12) score += 10;
      consider(score, { type: "attack", x, y, targetId: hero.id });
      // Signature ability when it clearly beats a plain attack.
      if (foe.cd === 0 && ["embermage", "bombard", "longbow", "skyrider"].includes(foe.cls)) {
        const power = CLASSES[foe.cls].atk + (foe.cls === "bombard" ? 4 : 1);
        const af = forecast(map, ghost, hero, { power, ignoreCover: foe.cls === "bombard", noCounter: true });
        consider(score + 14 + (af.lethal ? 40 : 0), { type: "ability", x, y, targetId: hero.id });
      }
    }
    // No attack from here: value closing on the nearest hero + good ground.
    const nearest = Math.min(...heroes.map(h => Math.abs(x - h.x) + Math.abs(y - h.y)));
    consider(20 - nearest * 2.4 + tileBonus + rng() * 1.5, { type: "move", x, y });
  }
  if (best && best.type === "move" && best.x === foe.x && best.y === foe.y) return { type: "wait" };
  return best || { type: "wait" };
}

export function battleOutcome(map, units) {
  const heroes = units.some(u => u.alive && u.side === "hero");
  const foes = units.some(u => u.alive && u.side === "foe");
  if (!heroes) return "defeat";
  if (!foes) {
    if (map.goal === "fort") {
      const held = units.some(u => u.alive && u.side === "hero" && map.rows[u.y][u.x] === "F");
      return held ? "victory" : "hold-fort";
    }
    return "victory";
  }
  return null;
}
