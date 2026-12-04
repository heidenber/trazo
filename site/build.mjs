// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Renders the landing page examples with the built trazo CLI and assembles
// site/dist, the folder GitHub Pages serves. Run `npm run build` first.
import { execFile, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const out = join(site, "dist");
const cli = join(root, "dist", "cli", "main.js");
const examples = ["architecture", "workflow", "erd"];
const themes = ["light", "dark"];
// English renders use the CLI examples; Spanish ones are translated copies kept for the site.
const sources = { en: join(root, "examples"), es: join(site, "examples-es") };

function fail(message) {
  console.error(`site:build: ${message}`);
  process.exit(1);
}

if (!existsSync(cli)) fail("dist/cli/main.js not found. Run `npm run build` first.");

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "examples"), { recursive: true });
cpSync(join(site, "assets"), join(out, "assets"), { recursive: true });
for (const file of ["styles.css", "main.js"]) cpSync(join(site, file), join(out, file));

await Promise.all(
  examples.flatMap((name) =>
    Object.entries(sources).flatMap(([lang, dir]) =>
      themes.map(async (theme) => {
        const target = join(out, "examples", `${name}-${lang}-${theme}.html`);
        const args = [cli, "make", join(dir, `${name}.json`), "-o", target, "--theme", theme];
        try {
          await run(process.execPath, args);
        } catch (error) {
          fail(`rendering ${name} (${lang}, ${theme}) failed:
${error.stderr || error.message}`);
        }
      }),
    ),
  ),
);
// Real `trazo check` output for the "checked first" section, so it cannot drift from the CLI.
const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function check(file) {
  const result = spawnSync(process.execPath, [cli, "check", file], { encoding: "utf8" });
  const text = (result.stdout + result.stderr).trim();
  if (!text) fail(`trazo check printed nothing for ${file}`);
  return { text, ok: result.status === 0 };
}
const scratch = mkdtempSync(join(tmpdir(), "trazo-site-"));
const typo = join(scratch, "typo.json");
const diagram = JSON.parse(readFileSync(join(root, "examples", "architecture.json"), "utf8"));
writeFileSync(typo, JSON.stringify({ ...diagram, edges: ["customer -> storefrnt: browses"] }));
const valid = check(join(root, "examples", "architecture.json"));
const broken = check(typo);
rmSync(scratch, { recursive: true, force: true });
if (!valid.ok || broken.ok) fail("trazo check did not accept the example and reject the typo.");

const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const { DIAGRAM_TYPES } = await import(pathToFileURL(join(root, "dist", "model", "index.js")).href);
const page = readFileSync(join(site, "index.html"), "utf8")
  .replaceAll("%%VERSION%%", version)
  .replaceAll("%%TYPE_COUNT%%", String(DIAGRAM_TYPES.length))
  .replace("<!--CHECK_OK-->", escapeHtml(valid.text))
  .replace("<!--CHECK_ERROR-->", escapeHtml(broken.text));
writeFileSync(join(out, "index.html"), page);

console.log(`site:build: wrote ${out}`);
