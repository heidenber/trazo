// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Renders the landing page examples with the built trazo CLI and assembles
// site/dist, the folder GitHub Pages serves. Run `npm run build` first.
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
for (const file of ["index.html", "styles.css", "main.js"])
  cpSync(join(site, file), join(out, file));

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
console.log(`site:build: wrote ${out}`);
