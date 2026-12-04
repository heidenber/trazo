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

function fail(message) {
  console.error(`site:build: ${message}`);
  process.exit(1);
}

if (!existsSync(cli)) fail("dist/cli/main.js not found. Run `npm run build` first.");

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "examples"), { recursive: true });
for (const file of ["index.html", "styles.css", "main.js"])
  cpSync(join(site, file), join(out, file));

await Promise.all(
  examples.flatMap((name) =>
    themes.map(async (theme) => {
      const input = join(root, "examples", `${name}.json`);
      const target = join(out, "examples", `${name}-${theme}.html`);
      try {
        await run(process.execPath, [cli, "make", input, "-o", target, "--theme", theme]);
      } catch (error) {
        fail(`rendering ${name} (${theme}) failed:
${error.stderr || error.message}`);
      }
    }),
  ),
);
console.log(`site:build: wrote ${out}`);
