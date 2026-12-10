// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { error_ } from "../model/common.js";
import type { Issue } from "./issues.js";
import type { IdRegistry } from "./refs.js";

// A child keeps its first parent; walking up from the new parent tells us
// whether adopting a group would close a loop. `ids` must already hold every
// node and group id.
export function checkGroups(
  groups: readonly { id: string; children: readonly string[] }[],
  ids: IdRegistry,
  issues: Issue[],
  // Types whose containers are not called groups name their own paths and words.
  {
    path = (g: number, c: number) => `groups[${g}].children[${c}]`,
    noun = "group",
    hint = "a node belongs to one group; nest groups instead",
  } = {},
): void {
  const groupIds = new Set(groups.map((g) => g.id));
  const parentOf = new Map<string, string>();
  groups.forEach((group, g) => {
    group.children.forEach((child, c) => {
      const at = path(g, c);
      if (ids.unknown(child, at)) return;
      const existing = parentOf.get(child);
      if (existing !== undefined) {
        issues.push(
          error_(
            "group/multiple-parents",
            at,
            `"${child}" is already inside ${noun} "${existing}"`,
            hint,
          ),
        );
        return;
      }
      if (groupIds.has(child)) {
        for (let up: string | undefined = group.id; up !== undefined; up = parentOf.get(up)) {
          if (up === child) {
            issues.push(error_("group/cycle", at, `${noun} "${child}" would end up inside itself`));
            return;
          }
        }
      }
      parentOf.set(child, group.id);
    });
  });
}
