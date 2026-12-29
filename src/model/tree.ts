// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

// Checks shared by the hierarchy types, whose input is one nested `root`.

import { warning } from "./common.js";
import { sizeWarning, type Issue } from "../validate/issues.js";
import { IdRegistry } from "../validate/refs.js";

export interface TreeNode {
  id: string;
  children?: readonly TreeNode[];
}

export interface WalkedNode<T extends TreeNode> {
  node: T;
  path: string;
  parent?: T;
  depth: number;
}

const MAX_LEVELS = 8;

/**
 * Lists the nodes in pre-order and reports duplicate ids, a tree deeper than
 * 8 levels (once) and more than `limit` nodes. Child arrays must hold `T`.
 */
export function walkTree<T extends TreeNode>(
  root: T,
  issues: Issue[],
  { limit, advice }: { limit: number; advice: string },
): WalkedNode<T>[] {
  const ids = new IdRegistry(issues, { noun: "node", code: "ref/unknown-node" });
  const out: WalkedNode<T>[] = [];
  let deep = false;
  const visit = (node: T, path: string, depth: number, parent?: T): void => {
    ids.claim(node.id, path);
    if (depth >= MAX_LEVELS && !deep) {
      deep = true;
      issues.push(
        warning(
          "tree/deep",
          path,
          `the tree is more than ${MAX_LEVELS} levels deep`,
          "split it into smaller diagrams or merge levels",
        ),
      );
    }
    out.push(parent === undefined ? { node, path, depth } : { node, path, parent, depth });
    (node.children ?? []).forEach((child, i) =>
      visit(child as T, `${path}.children[${i}]`, depth + 1, node),
    );
  };
  visit(root, "root", 0);
  if (out.length > limit) issues.push(sizeWarning("root", "nodes", out.length, limit, advice));
  return out;
}
