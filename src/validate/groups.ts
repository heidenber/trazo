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
): void {
  const groupIds = new Set(groups.map((g) => g.id));
  const parentOf = new Map<string, string>();
  groups.forEach((group, g) => {
    group.children.forEach((child, c) => {
      const path = `groups[${g}].children[${c}]`;
      if (ids.unknown(child, path)) return;
      const existing = parentOf.get(child);
      if (existing !== undefined) {
        issues.push(
          error_(
            "group/multiple-parents",
            path,
            `"${child}" is already inside group "${existing}"`,
            "a node belongs to one group; nest groups instead",
          ),
        );
        return;
      }
      if (groupIds.has(child)) {
        for (let up: string | undefined = group.id; up !== undefined; up = parentOf.get(up)) {
          if (up === child) {
            issues.push(error_("group/cycle", path, `group "${child}" would end up inside itself`));
            return;
          }
        }
      }
      parentOf.set(child, group.id);
    });
  });
}
