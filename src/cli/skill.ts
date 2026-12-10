// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { suggest } from "../validate/issues.js";
import { writeAtomic, writeError } from "./io.js";
import { UsageError } from "./usage.js";

/** Documented skill locations per agent, relative to the home directory (user) or the cwd (project). */
export const LOCATIONS = {
  claude: { user: [".claude", "skills"], project: [".claude", "skills"] },
  pi: { user: [".pi", "agent", "skills"], project: [".pi", "skills"] },
  codex: { user: [".agents", "skills"], project: [".agents", "skills"] },
  cursor: { user: [".cursor", "skills"], project: [".cursor", "skills"] },
  cline: { user: [".cline", "skills"], project: [".cline", "skills"] },
  copilot: { user: [".copilot", "skills"], project: [".github", "skills"] },
  gemini: { user: [".gemini", "skills"], project: [".gemini", "skills"] },
  opencode: { user: [".config", "opencode", "skills"], project: [".opencode", "skills"] },
} as const;

const AGENTS = Object.keys(LOCATIONS);
const SCOPES = ["user", "project"];
const ACTIONS = ["install"];

/** `trazo skill install --agent <agent> [--scope user|project]`: copy SKILL.md, overwriting an older copy. */
export function skill(args: string[], agent: string | undefined, scope: string = "user"): string {
  const [action, ...extra] = args;
  if (action === undefined) throw new UsageError(`missing <action> (use ${ACTIONS.join(", ")})`);
  if (!ACTIONS.includes(action)) {
    const guess = suggest(action, ACTIONS);
    throw new UsageError(
      `unknown skill action "${action}"${guess ? ` (did you mean "${guess}"?)` : ""}`,
    );
  }
  if (extra.length > 0) throw new UsageError(`unexpected argument "${extra[0]}"`);
  if (agent === undefined)
    throw new UsageError(`missing --agent (use one of: ${AGENTS.join(", ")})`);
  if (!AGENTS.includes(agent)) {
    const guess = suggest(agent, AGENTS);
    throw new UsageError(
      `unknown agent "${agent}" ${guess ? `(did you mean "${guess}"?)` : `(use one of: ${AGENTS.join(", ")})`}`,
    );
  }
  if (!SCOPES.includes(scope)) {
    const guess = suggest(scope, SCOPES);
    throw new UsageError(
      `unknown scope "${scope}" ${guess ? `(did you mean "${guess}"?)` : `(use one of: ${SCOPES.join(", ")})`}`,
    );
  }

  const base = scope === "project" ? process.cwd() : homedir();
  const dirs = LOCATIONS[agent as keyof typeof LOCATIONS][scope as "user" | "project"];
  const target = join(base, ...dirs, "trazo", "SKILL.md");
  const source = fileURLToPath(new URL("../../skill/SKILL.md", import.meta.url));
  let content: string;
  try {
    content = readFileSync(source, "utf8");
  } catch (err) {
    // A broken install, not a usage mistake: stays an internal error, but says what to do.
    const code = (err as { code?: unknown }).code;
    throw new Error(
      `cannot read the bundled skill "${source}"${typeof code === "string" ? ` (${code})` : ""}; reinstall @heidenber/trazo`,
    );
  }
  const existed = existsSync(target);
  try {
    writeAtomic(target, content);
  } catch (err) {
    throw writeError(err, target);
  }
  return `${existed ? "updated" : "installed"} ${target}\n`;
}
