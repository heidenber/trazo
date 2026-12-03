// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ThemeRoles } from "../index.js";
import { THEMES, type ThemeName } from "../model/common.js";
import { resolveRoles } from "../render/roles.js";
import { didYouMean } from "../validate/issues.js";
import { UsageError } from "./usage.js";

export const CONFIG_FILE = ".trazo.json";
const KEYS = ["theme", "themes"];

export interface Config {
  theme?: ThemeName;
  roles?: ThemeRoles;
}

const fail = (path: string, message: string): never => {
  throw new UsageError(`${CONFIG_FILE}: ${path ? `${path}: ` : ""}${message}`);
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads `.trazo.json` from the current directory only (no walk-up). Absent means no config. */
export function loadConfig(cwd: string = process.cwd()): Config {
  let text: string;
  try {
    text = readFileSync(resolve(cwd, CONFIG_FILE), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    return fail("", `cannot read (${(err as NodeJS.ErrnoException).code ?? "error"})`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return fail("", `invalid JSON (${err instanceof Error ? err.message : String(err)})`);
  }
  if (!isObject(raw)) return fail("", "must be a JSON object");
  for (const key of Object.keys(raw)) {
    if (!KEYS.includes(key)) {
      const guess = didYouMean(key, KEYS);
      fail("", `unknown key "${key}"${guess ? ` (${guess.replace(/\.$/, "")})` : ""}`);
    }
  }
  const config: Config = {};
  if (raw["theme"] !== undefined) {
    const theme = THEMES.find((t) => t === raw["theme"]);
    if (theme === undefined)
      fail(
        "theme",
        `invalid ${JSON.stringify(raw["theme"])} (use ${THEMES.slice(0, -1).join(", ")} or ${THEMES.at(-1)})`,
      );
    else config.theme = theme;
  }
  if (raw["themes"] !== undefined) {
    const themes = raw["themes"];
    if (!isObject(themes)) return fail("themes", "must be an object");
    for (const [name, roles] of Object.entries(themes))
      if (!isObject(roles)) fail(`themes.${name}`, "must be an object of roles");
    const resolved = resolveRoles(themes as ThemeRoles);
    if ("issues" in resolved) {
      const issue = resolved.issues[0]!;
      return fail(issue.path.replace(/^roles\./, "themes."), issue.message);
    }
    config.roles = themes as ThemeRoles;
  }
  return config;
}
