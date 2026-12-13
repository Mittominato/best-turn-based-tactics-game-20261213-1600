// Lantern Cartographers — make.fun entry build.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the vendored buildDossier. Paths resolve from this
// file (import.meta.url), never from the process working directory,
// and the copy order is sorted so repeat runs are byte-identical.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function copyTreeSorted(src: string, dst: string): number {
  mkdirSync(dst, { recursive: true });
  let files = 0;
  for (const entry of readdirSync(src, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    if (entry.name.startsWith(".")) continue;
    const from = join(src, entry.name), to = join(dst, entry.name);
    if (entry.isDirectory()) files += copyTreeSorted(from, to);
    else if (entry.isFile()) { cpSync(from, to); files++; }
  }
  return files;
}

function main(): void {
  // Fresh output each run: no stale files can leak into the dossier.
  rmSync(join(out, "game"), { recursive: true, force: true });
  rmSync(join(out, "screenshots"), { recursive: true, force: true });
  rmSync(join(out, "dossier.json"), { force: true });
  mkdirSync(out, { recursive: true });

  const gameFiles = copyTreeSorted(join(root, "game"), join(out, "game"));
  const shots = copyTreeSorted(join(root, "screenshots"), join(out, "screenshots"));

  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(
    `Lantern Cartographers: copied ${gameFiles} game files, ${shots} screenshots, ` +
    `dossier.json ${dossier.byteLength} bytes -> ${out}`);
}

main();
