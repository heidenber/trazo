// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { check } from "../../src/index.js";

const ids = (n: number, p = "n") => Array.from({ length: n }, (_, i) => ({ id: `${p}${i}` }));
const sizeIssues = (input: unknown) => check(input).issues.filter((i) => i.code === "size/large");

const arch = (n: number) => ({ type: "architecture", title: "T", nodes: ids(n), edges: [] });
const erd = (tables: number, columns: number) => ({
  type: "erd",
  title: "T",
  tables: Array.from({ length: tables }, (_, t) => ({
    id: `t${t}`,
    columns: Array.from({ length: columns }, (_, c) => ({
      name: `c${c}`,
      type: "int",
      pk: c === 0,
    })),
  })),
});
const seq = (participants: number, messages: number) => ({
  type: "sequence",
  title: "T",
  participants: ids(participants, "p"),
  messages: Array.from({ length: messages }, () => "p0 -> p1: x"),
});
const flow = (steps: number) => ({
  type: "workflow",
  title: "T",
  steps: ids(steps, "s"),
  edges: [],
});

describe("size/large structured data", () => {
  it("architecture nodes", () => {
    expect(sizeIssues(arch(60))).toEqual([]);
    expect(sizeIssues(arch(61))).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "nodes",
        message: "61 nodes",
        hint: "diagrams read best under 60 nodes; consider splitting by area",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });

  it("erd tables and columns", () => {
    expect(sizeIssues(erd(40, 30))).toEqual([]);
    const issues = sizeIssues(erd(41, 31));
    expect(issues.map((i) => [i.path, i.data])).toEqual([
      ["tables[0].columns", { metric: "columns", actual: 31, limit: 30 }],
      ["tables[1].columns", { metric: "columns", actual: 31, limit: 30 }],
      ...Array.from({ length: 39 }, (_, k) => [
        `tables[${k + 2}].columns`,
        { metric: "columns", actual: 31, limit: 30 },
      ]),
      ["tables", { metric: "tables", actual: 41, limit: 40 }],
    ]);
  });

  it("sequence messages and participants", () => {
    expect(sizeIssues(seq(8, 60))).toEqual([]);
    expect(sizeIssues(seq(9, 61)).map((i) => [i.path, i.message, i.data])).toEqual([
      ["messages", "61 messages", { metric: "messages", actual: 61, limit: 60 }],
      ["participants", "9 participants", { metric: "participants", actual: 9, limit: 8 }],
    ]);
  });

  it("workflow steps", () => {
    expect(sizeIssues(flow(40))).toEqual([]);
    expect(sizeIssues(flow(41)).map((i) => i.data)).toEqual([
      { metric: "steps", actual: 41, limit: 40 },
    ]);
  });

  it("other warnings carry no data", () => {
    const dup = { ...arch(2), edges: ["n0 -> n1", "n0 -> n1"] };
    expect(check(dup).issues).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "edges[1]",
        message: "same as edges[0]",
      },
    ]);
  });
});
