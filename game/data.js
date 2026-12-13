// Lantern Cartographers — static game data: terrain, classes, maps.
// Original sky-island tactics: chart the drifting isles, relight their
// lanterns, and drive off the Ashen Surveyors who ink the sky black.

export const W = 14, H = 10;

// Terrain: move cost (99 = impassable on foot), cover = defence bonus,
// height feeds ranged damage, glyph shown in the legend / inspector.
export const TERRAIN = {
  ".": { name: "Meadow",   cost: 1,  cover: 0, height: 0, base: "#7fae56", dark: "#67954452" },
  "=": { name: "Road",     cost: 1,  cover: 0, height: 0, base: "#c9b183", dark: "#b39a6b" },
  "T": { name: "Pinewood", cost: 2,  cover: 2, height: 0, base: "#4e7d46", dark: "#3c6538" },
  "^": { name: "Peak",     cost: 3,  cover: 1, height: 2, base: "#8d8fa3", dark: "#6f7186" },
  "~": { name: "Sky-sea",  cost: 99, cover: 0, height: 0, base: "#3d7ea6", dark: "#2f6487" },
  "B": { name: "Bridge",   cost: 1,  cover: 0, height: 0, base: "#a97c50", dark: "#8a623c" },
  "F": { name: "Lantern fort", cost: 2, cover: 3, height: 1, base: "#b8a888", dark: "#97876a" },
  "*": { name: "Ember vent",   cost: 2, cover: 0, height: 0, base: "#6b4a3f", dark: "#53372e", hazard: 3 },
  "S": { name: "Shallows", cost: 2,  cover: 0, height: 0, base: "#79b5c4", dark: "#5f9dab" },
};

// Six classes per side. move = movement points, rng = [min,max] attack
// range, spd = initiative, ability = the signature skill (cooldown turns).
export const CLASSES = {
  warden:    { name: "Lantern Warden", icon: "sword",  hp: 34, atk: 11, def: 5, move: 5, rng: [1, 1], spd: 6,
               ability: { name: "Aegis Flare", cd: 3, desc: "Shield self + adjacent allies (+6 shield)." } },
  longbow:   { name: "Kite Longbow",   icon: "bow",    hp: 24, atk: 10, def: 2, move: 5, rng: [2, 3], spd: 8,
               ability: { name: "Pinning Shot", cd: 3, desc: "Damage + Root: target cannot move next turn." } },
  embermage: { name: "Ember Cartographer", icon: "staff", hp: 22, atk: 13, def: 1, move: 4, rng: [1, 2], spd: 5,
               ability: { name: "Inkfire", cd: 2, desc: "Splash fire: burns target and neighbours." } },
  skyrider:  { name: "Skyrider",       icon: "wing",   hp: 26, atk: 9,  def: 3, move: 7, rng: [1, 1], spd: 10, fly: true,
               ability: { name: "Diving Gust", cd: 3, desc: "Strike and shove the target 1 tile back." } },
  mender:    { name: "Mender of Maps", icon: "cross",  hp: 24, atk: 6,  def: 2, move: 5, rng: [1, 2], spd: 7,
               ability: { name: "Mend Chart", cd: 2, desc: "Heal an ally in range 3 for 12 and cleanse." } },
  bombard:   { name: "Bombardier",     icon: "mortar", hp: 28, atk: 12, def: 3, move: 4, rng: [2, 4], spd: 4,
               ability: { name: "Lantern Shell", cd: 3, desc: "Lob a shell: heavy splash, ignores cover." } },
};

export const HERO_NAMES = ["Sella", "Bram", "Ivo", "Nara", "Tomas", "Pell"];
export const FOE_NAMES  = ["Vex", "Morra", "Cinder", "Hask", "Umbra", "Gloam", "Rook", "Sable"];

export const SIDE_STYLE = {
  hero: { main: "#2e7fb8", dark: "#1d5a85", trim: "#ffd97a", label: "Cartographers" },
  foe:  { main: "#b84a3a", dark: "#843226", trim: "#2b2b33", label: "Ashen Surveyors" },
};

// Three campaign charts. rows: 14x10 terrain glyphs. units: [class,x,y,side].
// Objective text is shown on the HUD; "rout" = defeat every Surveyor,
// "fort" = also hold the lantern fort (a hero ends a turn on F).
export const MAPS = [
  {
    id: "chart1", title: "Chart I — The Drowned Causeway", sub: "Relight the causeway lanterns",
    objective: "Rout the Ashen Surveyors", goal: "rout", par: 7,
    rows: [
      "....TT..~~.^^.",
      "..=..T..~~.^T.",
      ".==.....~~....",
      "...TT.BBBB.TT.",
      ".F..T.B~~B..F.",
      "....=.B~~B....",
      "..TT=.B~~B.TT.",
      ".==...BBBB....",
      "..=..T..~~.^^.",
      "....TT..~~.^^.",
    ],
    units: [
      ["warden",2,4,"hero"],["longbow",1,3,"hero"],["embermage",1,6,"hero"],
      ["skyrider",3,5,"hero"],["mender",1,5,"hero"],["bombard",0,4,"hero"],
      ["warden",11,4,"foe"],["longbow",12,3,"foe"],["embermage",12,6,"foe"],
      ["skyrider",10,5,"foe"],["mender",12,5,"foe"],["bombard",13,4,"foe"],
    ],
  },
  {
    id: "chart2", title: "Chart II — Ember Terraces", sub: "Vents breathe fire; mind your footing",
    objective: "Rout the Surveyors — ember vents burn for 3", goal: "rout", par: 8,
    rows: [
      "^^..TT....TT..",
      "^...T..**...T.",
      "..==....**..=.",
      ".T.==.TT....T.",
      "...=.*..F.*...",
      ".F.=....**..F.",
      "..T.==.TT...T.",
      "....==....==..",
      ".TT...**..TT..",
      "..^^..**..^^..",
    ],
    units: [
      ["warden",2,5,"hero"],["longbow",1,4,"hero"],["embermage",1,7,"hero"],
      ["skyrider",3,6,"hero"],["mender",0,5,"hero"],["bombard",1,2,"hero"],
      ["warden",11,4,"foe"],["longbow",12,6,"foe"],["embermage",12,2,"foe"],
      ["skyrider",10,3,"foe"],["mender",13,5,"foe"],["bombard",12,8,"foe"],["warden",11,7,"foe"],
    ],
  },
  {
    id: "chart3", title: "Chart III — The Inkblack Summit", sub: "Take the summit lantern and hold it",
    objective: "Rout the Surveyors and hold the summit fort", goal: "fort", par: 9,
    rows: [
      "....^^FF^^....",
      "..T.^^FFFF^^..",
      "...^^.FFFF.^^.",
      ".TT..^....^..T",
      "..==......==..",
      ".T.==.TT.==.T.",
      "....=.TT.=....",
      "..SS......SS..",
      ".SSS..==..SSS.",
      "....TT==TT....",
    ],
    units: [
      ["warden",6,8,"hero"],["longbow",4,9,"hero"],["embermage",8,9,"hero"],
      ["skyrider",5,7,"hero"],["mender",7,9,"hero"],["bombard",6,9,"hero"],
      ["warden",6,1,"foe"],["longbow",4,0,"foe"],["embermage",9,0,"foe"],
      ["skyrider",10,3,"foe"],["mender",7,0,"foe"],["bombard",3,1,"foe"],["warden",8,2,"foe"],
    ],
  },
];

export const TIPS = [
  "Pinewood gives +2 cover; a lantern fort gives +3 and height.",
  "High ground adds damage to ranged attacks. Peaks are slow to climb.",
  "Skyriders fly over the sky-sea — everyone else needs a bridge.",
  "Ember vents burn whoever ends a turn on them. Shove foes in!",
  "Rooted units cannot move, but can still attack and use abilities.",
  "Check the forecast: it counts cover, height, shield and counterattacks.",
];
