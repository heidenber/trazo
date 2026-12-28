// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { walkTree, type TreeNode } from "../../src/model/tree.js";
import type { Issue } from "../../src/validate/issues.js";

const chain = (n: number, prefix = "n"): TreeNode => {
  let node: TreeNode = { id: `${prefix}${n - 1}` };
  for (let i = n - 2; i >= 0; i--) node = { id: `${prefix}${i}`, children: [node] };
  return node;
};

const walk = (root: TreeNode, limit = 40) => {
  const issues: Issue[] = [];
  const nodes = walkTree(root, issues, { limit, advice: "split the tree" });
  return { nodes, issues };
};

describe("walkTree", () => {
  it("returns the nodes in pre-order with their path, parent and depth", () => {
    const root = { id: "a", children: [{ id: "b", children: [{ id: "c" }] }, { id: "d" }] };
    const { nodes, issues } = walk(root);
    expect(issues).toEqual([]);
    expect(nodes.map((n) => [n.node.id, n.path, n.parent?.id, n.depth])).toEqual([
      ["a", "root", undefined, 0],
      ["b", "root.children[0]", "a", 1],
      ["c", "root.children[0].children[0]", "b", 2],
      ["d", "root.children[1]", "a", 1],
    ]);
  });

  it("reports a duplicate id at its second use", () => {
    const { issues } = walk({ id: "a", children: [{ id: "b" }, { id: "b" }] });
    expect(issues).toEqual([
      {
        severity: "error",
        code: "ref/duplicate-id",
        path: "root.children[1]",
        message: 'duplicate id "b"',
        hint: "first used at root.children[0]",
      },
    ]);
  });

  it("allows 8 levels and warns once at the first node of a 9th", () => {
    expect(walk(chain(8)).issues).toEqual([]);
    const { issues } = walk({ id: "top", children: [chain(9, "a"), chain(10, "b")] });
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "tree/deep",
        path: "root.children[0]" + ".children[0]".repeat(7),
        message: "the tree is more than 8 levels deep",
        hint: "split it into smaller diagrams or merge levels",
      },
    ]);
  });

  it("warns size/large above the node limit only", () => {
    const wide = (n: number): TreeNode => ({
      id: "root",
      children: Array.from({ length: n - 1 }, (_, i) => ({ id: `c${i}` })),
    });
    expect(walk(wide(5), 5).issues).toEqual([]);
    expect(walk(wide(6), 5).issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "6 nodes",
        hint: "split the tree",
        data: { metric: "nodes", actual: 6, limit: 5 },
      },
    ]);
  });
});
