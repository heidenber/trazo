// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { THEMES, error_, type ThemeName } from "../model/common.js";
import { didYouMean, type Issue } from "../validate/issues.js";
import { checkPalette } from "./contrast.js";
import { PALETTES, type Palette } from "./palettes.js";

/** The closed set of colors a project may override, per built-in theme. */
export const ROLES = ["accent", "bg", "surface", "text", "muted"] as const;
export type Role = (typeof ROLES)[number];
export type ThemeRoles = Partial<Record<ThemeName, Partial<Record<Role, string>>>>;

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Validates `roles` and returns the palettes with them applied, or the errors (nothing renders). */
export function resolveRoles(
  roles: ThemeRoles,
): { palettes: Record<ThemeName, Palette> } | { issues: Issue[] } {
  const issues: Issue[] = [];
  const palettes = { ...PALETTES };
  for (const [theme, overrides] of Object.entries(roles)) {
    if (!(THEMES as readonly string[]).includes(theme)) {
      const dym = didYouMean(theme, THEMES);
      issues.push(
        error_(
          "theme/role-unknown",
          `roles.${theme}`,
          `unknown theme "${theme}"`,
          `${dym ? `${dym} ` : ""}Themes: ${THEMES.join(", ")}`,
        ),
      );
      continue;
    }
    const name = theme as ThemeName;
    const base = { ...PALETTES[name].base };
    const set: string[] = [];
    let bad = false;
    for (const [role, value] of Object.entries(overrides ?? {})) {
      const path = `roles.${theme}.${role}`;
      if (!(ROLES as readonly string[]).includes(role)) {
        const dym = didYouMean(role, ROLES);
        issues.push(
          error_(
            "theme/role-unknown",
            path,
            `unknown role "${role}"`,
            `${dym ? `${dym} ` : ""}Roles: ${ROLES.join(", ")}`,
          ),
        );
        bad = true;
      } else if (typeof value !== "string" || !HEX.test(value)) {
        issues.push(
          error_(
            "theme/color-format",
            path,
            `invalid color "${String(value)}"`,
            "use a hex color such as #4457e8",
          ),
        );
        bad = true;
      } else {
        base[role] = value.toLowerCase();
        set.push(role);
      }
    }
    if (bad || set.length === 0) continue;
    const palette = { ...PALETTES[name], base };
    palettes[name] = palette;
    for (const issue of checkPalette(palette, theme)) {
      // Blame an overridden role: the failing foreground if it is one, else the first one set.
      const fg = issue.path.split(".")[2]!;
      issues.push(set.includes(fg) ? issue : { ...issue, path: `roles.${theme}.${set[0]}` });
    }
  }
  return issues.length > 0 ? { issues } : { palettes };
}
