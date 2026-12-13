// Canvas board rendering: parchment sky-islands, terrain detail, unit
// silhouettes per class, highlights, path preview and floating effects.
import { W, H, TERRAIN, CLASSES, SIDE_STYLE } from "./data.js";
import { hash2, key } from "./logic.js";

export const TILE = 64;
export const BOARD_W = W * TILE, BOARD_H = H * TILE;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawTerrain(ctx, map, time) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = map.rows[y][x], t = TERRAIN[g], px = x * TILE, py = y * TILE, h = hash2(x, y);
    ctx.fillStyle = t.base; ctx.fillRect(px, py, TILE, TILE);
    // subtle checker + speckle so flat tiles still read as painted ground
    if ((x + y) % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(px, py, TILE, TILE); }
    ctx.fillStyle = t.dark;
    for (let i = 0; i < 3; i++) {
      const sx = px + 6 + hash2(x * 7 + i, y * 3) * 50, sy = py + 6 + hash2(x, y * 11 + i) * 50;
      ctx.globalAlpha = 0.25; ctx.fillRect(sx, sy, 4, 2); ctx.globalAlpha = 1;
    }
    if (g === "~" || g === "S") { // sky-sea waves drifting
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = py + 18 + i * 26 + Math.sin(time / 700 + x + i) * 2;
        ctx.beginPath(); ctx.moveTo(px + 8, wy);
        ctx.quadraticCurveTo(px + 22, wy - 5, px + 36, wy);
        ctx.quadraticCurveTo(px + 48, wy + 5, px + 58, wy); ctx.stroke();
      }
      if (g === "~" && h > 0.72) { // drifting cloud puff under the isle edge
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.ellipse(px + 32, py + 52, 20, 8, 0, 0, 7); ctx.fill();
      }
    }
    if (g === "T") for (let i = 0; i < 3; i++) { // pine trees
      const tx = px + 14 + i * 18 + (h - 0.5) * 6, ty = py + 44 - (i % 2) * 10;
      ctx.fillStyle = "#5a4030"; ctx.fillRect(tx - 2, ty, 4, 8);
      ctx.fillStyle = i % 2 ? "#2f5d33" : "#386b3a";
      for (let s = 0; s < 3; s++) {
        const wdt = 22 - s * 6, yy = ty - s * 11;
        ctx.beginPath(); ctx.moveTo(tx - wdt / 2, yy); ctx.lineTo(tx + wdt / 2, yy); ctx.lineTo(tx, yy - 15); ctx.closePath(); ctx.fill();
      }
    }
    if (g === "^") { // snow-capped peak
      ctx.fillStyle = "#767a90";
      ctx.beginPath(); ctx.moveTo(px + 6, py + 54); ctx.lineTo(px + 32, py + 8); ctx.lineTo(px + 58, py + 54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#5d6076";
      ctx.beginPath(); ctx.moveTo(px + 32, py + 8); ctx.lineTo(px + 58, py + 54); ctx.lineTo(px + 32, py + 54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#f4f6fb";
      ctx.beginPath(); ctx.moveTo(px + 24, py + 22); ctx.lineTo(px + 32, py + 8); ctx.lineTo(px + 40, py + 22);
      ctx.lineTo(px + 35, py + 19); ctx.lineTo(px + 32, py + 24); ctx.lineTo(px + 29, py + 19); ctx.closePath(); ctx.fill();
    }
    if (g === "B") { // plank bridge with rails
      ctx.fillStyle = "#8a623c"; ctx.fillRect(px, py + 10, TILE, 44);
      ctx.fillStyle = "#a97c50";
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 16, py + 13, 12, 38);
      ctx.fillStyle = "#6e4c2c"; ctx.fillRect(px, py + 8, TILE, 5); ctx.fillRect(px, py + 51, TILE, 5);
    }
    if (g === "F") { // lantern fort: stone ring + glowing lantern
      ctx.fillStyle = "#9c8c6e"; rr(ctx, px + 7, py + 7, 50, 50, 8); ctx.fill();
      ctx.fillStyle = "#b8a888"; rr(ctx, px + 12, py + 12, 40, 40, 6); ctx.fill();
      ctx.strokeStyle = "#7d6f55"; ctx.lineWidth = 2; rr(ctx, px + 7, py + 7, 50, 50, 8); ctx.stroke();
      const glow = 0.65 + Math.sin(time / 350 + x) * 0.2;
      const grad = ctx.createRadialGradient(px + 32, py + 30, 2, px + 32, py + 30, 26);
      grad.addColorStop(0, `rgba(255,214,110,${glow})`); grad.addColorStop(1, "rgba(255,214,110,0)");
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(px + 32, py + 30, 26, 0, 7); ctx.fill();
      ctx.fillStyle = "#4a3b28"; ctx.fillRect(px + 29, py + 14, 6, 10);
      ctx.fillStyle = "#ffd97a"; rr(ctx, px + 25, py + 23, 14, 16, 3); ctx.fill();
      ctx.strokeStyle = "#4a3b28"; ctx.lineWidth = 2; rr(ctx, px + 25, py + 23, 14, 16, 3); ctx.stroke();
    }
    if (g === "*") { // ember vent cracks
      ctx.strokeStyle = "#ff8a3d"; ctx.lineWidth = 3; ctx.lineCap = "round";
      const pulse = 0.6 + Math.sin(time / 280 + x * 2 + y) * 0.35;
      ctx.globalAlpha = pulse;
      ctx.beginPath(); ctx.moveTo(px + 10, py + 44); ctx.lineTo(px + 26, py + 30); ctx.lineTo(px + 34, py + 40); ctx.lineTo(px + 52, py + 22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 18, py + 54); ctx.lineTo(px + 34, py + 40); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = "#ffb35c";
      ctx.beginPath(); ctx.arc(px + 34, py + 40, 4, 0, 7); ctx.fill();
    }
    if (g === "=") { // road stones
      ctx.fillStyle = "rgba(120,96,60,0.5)";
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(px + 12 + hash2(x + i, y) * 42, py + 12 + hash2(x, y + i) * 42, 5, 3, 0, 0, 7); ctx.fill(); }
    }
    if (g === "." && h > 0.55) { // meadow flowers / grass tufts
      ctx.strokeStyle = "#5d8f43"; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const gx = px + 12 + hash2(x * 3 + i, y) * 40, gy = py + 46;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9); ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 10); ctx.stroke();
      }
      if (h > 0.8) { ctx.fillStyle = "#f2d06b"; ctx.beginPath(); ctx.arc(px + 44, py + 18, 3, 0, 7); ctx.fill(); }
    }
  }
  // grid lines, soft ink
  ctx.strokeStyle = "rgba(43,36,24,0.22)"; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x++) { ctx.beginPath(); ctx.moveTo(x * TILE + 0.5, 0); ctx.lineTo(x * TILE + 0.5, BOARD_H); ctx.stroke(); }
  for (let y = 0; y <= H; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE + 0.5); ctx.lineTo(BOARD_W, y * TILE + 0.5); ctx.stroke(); }
}

// Unit token: coloured disc, class silhouette, HP bar, status pips.
// view.positions lets the loop animate a unit between tiles (px coords).
function drawUnit(ctx, u, view, time) {
  const pos = view.positions?.get(u.id);
  const cx = pos ? pos.x : u.x * TILE + TILE / 2;
  const cy = pos ? pos.y : u.y * TILE + TILE / 2;
  const st = SIDE_STYLE[u.side];
  const bob = u.alive && !u.acted && view.phase === u.side ? Math.sin(time / 300 + u.id) * 1.6 : 0;
  const dim = u.acted && u.side === "hero" && view.phase === "hero";
  ctx.save();
  if (dim) ctx.globalAlpha = 0.55;
  // ground shadow + token disc with side ring
  ctx.fillStyle = "rgba(30,25,15,0.3)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 17, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = st.main;
  ctx.beginPath(); ctx.arc(cx, cy + bob, 21, 0, 7); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = st.trim; ctx.stroke();
  ctx.fillStyle = st.dark;
  ctx.beginPath(); ctx.arc(cx, cy + bob, 16.5, 0, 7); ctx.fill();
  drawSilhouette(ctx, u.cls, cx, cy + bob, st);
  ctx.restore();

  // HP bar + shield segment
  const bw = 42, bx = cx - bw / 2, by = cy + 25;
  ctx.fillStyle = "rgba(20,16,8,0.75)"; rr(ctx, bx - 1, by - 1, bw + 2, 8, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#7ec850" : frac > 0.25 ? "#f0b84a" : "#e0523d";
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 3); ctx.fill(); }
  if (u.shield > 0) { ctx.fillStyle = "#bfe3ff"; rr(ctx, bx, by, Math.min(bw, bw * u.shield / u.maxHp), 3, 2); ctx.fill(); }
  // status pips: burn (orange), root (green vine), ability ready (gold dot)
  let pipX = cx - 14;
  const pip = (color, glyph) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(pipX, cy - 24, 7, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 9px Georgia"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(glyph, pipX, cy - 23.5); pipX += 16;
  };
  if (u.burn > 0) pip("#e06a1e", "♨");
  if (u.root > 0) pip("#4e8d3a", "✿");
  if (u.cd === 0 && !u.acted) pip("#c9922e", "✦");
}

// Distinct white silhouettes per class, drawn with simple shapes.
function drawSilhouette(ctx, cls, cx, cy, st) {
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = "#fdf6e3"; ctx.strokeStyle = "#fdf6e3"; ctx.lineCap = "round";
  const head = (y = -8) => { ctx.beginPath(); ctx.arc(0, y, 4.6, 0, 7); ctx.fill(); };
  const body = (w = 11) => { ctx.beginPath(); ctx.moveTo(-w / 2, 13); ctx.lineTo(-3.4, -3); ctx.lineTo(3.4, -3); ctx.lineTo(w / 2, 13); ctx.closePath(); ctx.fill(); };
  if (cls === "warden") {           // sword + shield
    head(); body(13);
    ctx.fillStyle = st.trim; rr(ctx, -13, -4, 9, 15, 3); ctx.fill();
    ctx.strokeStyle = "#fdf6e3"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, 6); ctx.lineTo(14, -11); ctx.stroke();
    ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(4.5, 1); ctx.lineTo(9.5, 4.5); ctx.stroke();
  } else if (cls === "longbow") {   // bow arc + arrow
    head(); body(10);
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(6, 0, 12, -1.25, 1.25); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(6 + Math.cos(-1.25) * 12, Math.sin(-1.25) * 12);
    ctx.lineTo(6 + Math.cos(1.25) * 12, Math.sin(1.25) * 12); ctx.stroke();
    ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(13, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(9, -3); ctx.lineTo(9, 3); ctx.closePath(); ctx.fill();
  } else if (cls === "embermage") { // pointed hat + staff orb
    body(12);
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -6); ctx.lineTo(1.5, -18); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(10, 13); ctx.lineTo(10, -9); ctx.stroke();
    ctx.fillStyle = "#ffb35c"; ctx.beginPath(); ctx.arc(10, -12, 4.2, 0, 7); ctx.fill();
  } else if (cls === "skyrider") {  // wings spread
    ctx.beginPath(); ctx.moveTo(-3, -2); ctx.quadraticCurveTo(-17, -14, -16, 1); ctx.quadraticCurveTo(-9, -3, -3, 4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(3, -2); ctx.quadraticCurveTo(17, -14, 16, 1); ctx.quadraticCurveTo(9, -3, 3, 4); ctx.closePath(); ctx.fill();
    head(-6); body(9);
  } else if (cls === "mender") {    // cross + satchel
    head(); body(11);
    ctx.fillStyle = "#7ec850"; ctx.fillRect(-2, -1, 4, 11); ctx.fillRect(-5.5, 2.5, 11, 4);
    ctx.fillStyle = st.trim; rr(ctx, 6, 5, 7, 7, 2); ctx.fill();
  } else if (cls === "bombard") {   // mortar tube + shell
    head(-9); body(13);
    ctx.save(); ctx.rotate(-0.6); rr(ctx, 3, -13, 7, 17, 3); ctx.fill(); ctx.restore();
    ctx.fillStyle = "#ffb35c"; ctx.beginPath(); ctx.arc(-10, 9, 4.4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// view: { phase, selectedId, moveTiles:Map, attackTiles:[], path:[],
 //        cursor:{x,y}, targetId, positions:Map, effects:[], abilityTiles:[] }
export function drawBoard(ctx, state, view, time) {
  const { map, units } = state;
  drawTerrain(ctx, map, time);
  const tileFill = (x, y, color) => { ctx.fillStyle = color; rr(ctx, x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4, 7); ctx.fill(); };

  if (view.moveTiles) for (const k of view.moveTiles.keys()) {
    const [x, y] = k.split(",").map(Number);
    tileFill(x, y, "rgba(70,150,230,0.34)");
    ctx.strokeStyle = "rgba(220,240,255,0.8)"; ctx.lineWidth = 1.5;
    rr(ctx, x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4, 7); ctx.stroke();
  }
  if (view.attackTiles) for (const t of view.attackTiles) {
    tileFill(t.x, t.y, "rgba(230,70,50,0.30)");
    ctx.strokeStyle = "rgba(255,200,180,0.85)"; ctx.lineWidth = 1.5;
    rr(ctx, t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4, 7); ctx.stroke();
  }
  if (view.abilityTiles) for (const t of view.abilityTiles) tileFill(t.x, t.y, "rgba(240,190,70,0.38)");

  if (view.path && view.path.length > 1) { // dotted path preview with cost
    ctx.strokeStyle = "#fff3cf"; ctx.lineWidth = 4; ctx.setLineDash([1, 9]); ctx.lineCap = "round";
    ctx.beginPath();
    view.path.forEach((p, i) => { const px = p.x * TILE + 32, py = p.y * TILE + 32; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke(); ctx.setLineDash([]);
    const end = view.path[view.path.length - 1];
    ctx.fillStyle = "#2b2418"; ctx.beginPath(); ctx.arc(end.x * TILE + 50, end.y * TILE + 14, 10, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd97a"; ctx.font = "bold 12px Georgia"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(view.pathCost ?? ""), end.x * TILE + 50, end.y * TILE + 14.5);
  }

  for (const u of units) if (u.alive) drawUnit(ctx, u, view, time);

  const ring = (u, color, width, dash) => {
    if (!u) return;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.arc(u.x * TILE + 32, u.y * TILE + 32, 26, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  };
  ring(units.find(u => u.id === view.selectedId), "#ffd97a", 3.5);
  ring(units.find(u => u.id === view.targetId), "#ff5030", 3.5, [6, 4]);
  if (view.cursor) {
    ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 2.5;
    rr(ctx, view.cursor.x * TILE + 3, view.cursor.y * TILE + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
  }

  // Floating effects: damage numbers, heal sparkles, ability bursts.
  for (const e of view.effects || []) {
    const t = (time - e.born) / e.life;
    if (t < 0 || t > 1) continue;
    ctx.save(); ctx.globalAlpha = 1 - t;
    if (e.kind === "text") {
      ctx.font = "bold 21px Georgia"; ctx.textAlign = "center";
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(30,20,8,0.85)";
      const y = e.y - t * 38;
      ctx.strokeText(e.text, e.x, y); ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, y);
    } else if (e.kind === "burst") {
      ctx.strokeStyle = e.color; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, 8 + t * 34, 0, 7); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + e.seed;
        ctx.fillStyle = e.color;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (10 + t * 36), e.y + Math.sin(a) * (10 + t * 36), 3.2 * (1 - t) + 0.6, 0, 7); ctx.fill();
      }
    } else if (e.kind === "slash") {
      ctx.strokeStyle = e.color; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(e.x, e.y, 24, -0.9 + t * 1.6, 0.5 + t * 1.6); ctx.stroke();
    }
    ctx.restore();
  }
}

export { key };
