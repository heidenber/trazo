// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { THEMES } from "../model/common.js";
import { checkPalette } from "../render/contrast.js";
import { PALETTES } from "../render/palettes.js";
import { resolveRoles } from "../render/roles.js";
import { loadConfig, type Config } from "./config.js";
import { LOCATIONS } from "./skill.js";

interface Check {
  id: "node" | "config" | "themes" | "skill";
  status: "ok" | "warn" | "fail";
  message: string;
  hint?: string;
}

const LABEL = { ok: "ok   ", warn: "warn ", fail: "fail " } as const;

function nodeCheck(): Check {
  const pkg = JSON.parse(
    readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8"),
  );
  const need = Number(/(\d+)/.exec(String(pkg.engines?.node ?? ""))?.[1] ?? 0);
  const have = process.versions.node;
  return Number(have.split(".")[0]) >= need
    ? { id: "node", status: "ok", message: have }
    : { id: "node", status: "fail", message: `${have}, needs >=${need}` };
}

function themesCheck(config: Config): Check {
  const resolved = resolveRoles(config.roles ?? {});
  const palettes = "palettes" in resolved ? resolved.palettes : PALETTES;
  const issues = THEMES.flatMap((t) => checkPalette(palettes[t], t));
  return issues.length === 0
    ? { id: "themes", status: "ok", message: `${THEMES.join(", ")} meet WCAG AA` }
    : { id: "themes", status: "fail", message: `${issues[0]!.path}: ${issues[0]!.message}` };
}

function skillChecks(): Check[] {
  let bundled: string;
  try {
    bundled = readFileSync(fileURLToPath(new URL("../../skill/SKILL.md", import.meta.url)), "utf8");
  } catch {
    return [
      {
        id: "skill",
        status: "fail",
        message: "cannot read the bundled skill",
        hint: "reinstall @heidenber/trazo",
      },
    ];
  }
  const out: Check[] = [];
  let installed = 0;
  for (const [agent, scopes] of Object.entries(LOCATIONS))
    for (const scope of ["user", "project"] as const) {
      const path = join(
        scope === "user" ? homedir() : process.cwd(),
        ...scopes[scope],
        "trazo",
        "SKILL.md",
      );
      if (!existsSync(path)) continue;
      installed++;
      let same = false;
      try {
        same = readFileSync(path, "utf8") === bundled;
      } catch {
        // unreadable counts as stale
      }
      if (!same)
        out.push({
          id: "skill",
          status: "warn",
          message: `stale copy at ${path}`,
          hint: `run "trazo skill install --agent ${agent}${scope === "project" ? " --scope project" : ""}"`,
        });
    }
  if (out.length === 0)
    out.push({
      id: "skill",
      status: "ok",
      message: installed === 0 ? "none installed" : `${installed} installed, up to date`,
    });
  return out;
}

/** `trazo doctor`: read-only local checks. Exit 1 only when a check fails. */
export function doctor(json: boolean): { code: number; out: string } {
  const checks: Check[] = [nodeCheck()];
  let config: Config = {};
  try {
    config = loadConfig();
    const theme = config.theme ? ` (theme ${config.theme})` : "";
    checks.push({
      id: "config",
      status: "ok",
      message: existsSync(join(process.cwd(), ".trazo.json")) ? `.trazo.json${theme}` : "none",
    });
  } catch (err) {
    checks.push({
      id: "config",
      status: "fail",
      message: err instanceof Error ? err.message : String(err),
    });
  }
  checks.push(themesCheck(config), ...skillChecks());
  const ok = !checks.some((c) => c.status === "fail");
  const out = json
    ? `${JSON.stringify({ ok, checks: checks.map(({ hint: _h, ...c }) => (_h ? { ...c, message: `${c.message} → ${_h}` } : c)) })}\n`
    : checks
        .map((c) => `${LABEL[c.status]} ${c.id}: ${c.message}${c.hint ? ` → ${c.hint}` : ""}\n`)
        .join("");
  return { code: ok ? 0 : 1, out };
}
