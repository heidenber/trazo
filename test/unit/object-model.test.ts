// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildObject, objectSchema } from "../../src/model/object.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = objectSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, objectSchema) };
  return buildObject(parsed.data);
}

// The approved design example (odd/trazo/t5-object-design.md section 3).
const base = {
  type: "object",
  title: "Order in progress",
  description: "A customer with one open order of two lines.",
  objects: [
    { id: "ana", class: "Customer", slots: ["name = Ana Pérez", "points = 120"] },
    { id: "order1", class: "Order", slots: ["status = PLACED", "total = 59.90"] },
    { id: "line1", class: "OrderLine", slots: ["quantity = 2", "unitPrice = 19.95"] },
    { id: "line2", class: "OrderLine", slots: ["quantity = 1", "unitPrice = 19.99"] },
  ],
  links: ["ana buyer -- orders order1 : places", "order1 -- line1", "order1 -- line2"],
};

const o = (id: string, slots?: string[]) => ({ id, class: "C", ...(slots ? { slots } : {}) });
const withObjects = (objects: unknown[], rest: Record<string, unknown> = {}) => ({
  type: "object",
  title: "T",
  objects,
  ...rest,
});

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

const LINK_HINT =
  'write "order1 -- line1 : has"; for inheritance or multiplicities use a class diagram';
const SLOT_HINT = 'write "status = PLACED"';

describe("object: valid input", () => {
  it("accepts the full design example and normalizes it", () => {
    const { diagram, issues } = run(base);
    expect(diagram).toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "object",
      title: "Order in progress",
      description: "A customer with one open order of two lines.",
      theme: "light",
      objects: [
        {
          id: "ana",
          class: "Customer",
          slots: [
            { name: "name", value: "Ana Pérez" },
            { name: "points", value: "120" },
          ],
        },
        {
          id: "order1",
          class: "Order",
          slots: [
            { name: "status", value: "PLACED" },
            { name: "total", value: "59.90" },
          ],
        },
        {
          id: "line1",
          class: "OrderLine",
          slots: [
            { name: "quantity", value: "2" },
            { name: "unitPrice", value: "19.95" },
          ],
        },
        {
          id: "line2",
          class: "OrderLine",
          slots: [
            { name: "quantity", value: "1" },
            { name: "unitPrice", value: "19.99" },
          ],
        },
      ],
      links: [
        { from: "ana", to: "order1", fromRole: "buyer", toRole: "orders", label: "places" },
        { from: "order1", to: "line1" },
        { from: "order1", to: "line2" },
      ],
    });
  });

  it("applies defaults and keeps note, detail, source and theme", () => {
    const { diagram, issues } = run({
      ...withObjects([o("a"), { id: "b", class: "C", note: "n", detail: "d", source: "b.ts" }]),
      theme: "dark",
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "object",
      title: "T",
      theme: "dark",
      objects: [
        { id: "a", class: "C", slots: [] },
        { id: "b", class: "C", slots: [], note: "n", detail: "d", source: "b.ts" },
      ],
      links: [],
    });
  });

  it("splits a slot on the first '=' only and keeps the value verbatim", () => {
    const { diagram, issues } = run(withObjects([o("a", ["expr = x = y", "  name   =   Ana  "])]));
    expect(issues).toEqual([]);
    expect(diagram).toMatchObject({
      objects: [
        {
          slots: [
            { name: "expr", value: "x = y" },
            { name: "name", value: "Ana" },
          ],
        },
      ],
    });
  });

  it("allows a self-link and a link with a role on one end only", () => {
    const { diagram, issues } = run(
      withObjects([o("a"), o("b")], { links: ["a -- a", "a boss -- b", "a -- sub b : team"] }),
    );
    expect(issues).toEqual([]);
    expect(diagram).toMatchObject({
      links: [
        { from: "a", to: "a" },
        { from: "a", to: "b", fromRole: "boss" },
        { from: "a", to: "b", toRole: "sub", label: "team" },
      ],
    });
  });

  it("keeps everything after the first ':' as the label", () => {
    const { diagram } = run(withObjects([o("a"), o("b")], { links: ["a -- b : at 10:30"] }));
    expect(diagram).toMatchObject({ links: [{ from: "a", to: "b", label: "at 10:30" }] });
  });
});

describe("object: required fields", () => {
  it("rejects an object without id", () => {
    expect(only(withObjects([{ class: "C" }]))).toEqual({
      severity: "error",
      code: "schema/required",
      path: "objects[0].id",
      message: "missing",
    });
  });

  it("rejects an object without class", () => {
    expect(only(withObjects([{ id: "a" }]))).toEqual({
      severity: "error",
      code: "schema/required",
      path: "objects[0].class",
      message: "missing",
    });
  });
});

describe("object: slots", () => {
  it.each(["status: PLACED", "= 3", "x =", "just text", "1a = 2"])(
    "rejects the slot %j with object/slot-syntax",
    (slot) => {
      expect(only(withObjects([o("a", ["ok = 1", slot])]))).toEqual({
        severity: "error",
        code: "object/slot-syntax",
        path: "objects[0].slots[1]",
        message: `cannot read slot ${JSON.stringify(slot)}`,
        hint: SLOT_HINT,
      });
    },
  );

  it("warns about a repeated slot name and still builds the diagram", () => {
    const { diagram, issues } = run(withObjects([o("a", ["x = 1", "y = 2", "x = 3"])]));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "object/duplicate-slot",
        path: "objects[0].slots[2]",
        message: 'slot "x" is set twice in "a"',
        hint: "an instance has one value per attribute; keep one",
      },
    ]);
  });
});

describe("object: links", () => {
  it.each([
    "a b",
    "a -- ",
    "-- b",
    "a --> b",
    "a --|> b",
    "a *-- b",
    "a 1 -- 1..* b",
    "a -- 2 b",
    "a r1 r2 -- b",
    "a x -- y z b",
    "1a -- b",
  ])("rejects the link %j with object/link-syntax", (link) => {
    expect(only(withObjects([o("a"), o("b")], { links: ["a -- b", link] }))).toEqual({
      severity: "error",
      code: "object/link-syntax",
      path: "links[1]",
      message: `cannot read link ${JSON.stringify(link)}`,
      hint: LINK_HINT,
    });
  });

  it("rejects an unknown object with a suggestion, at either end", () => {
    expect(only({ ...base, links: ["ana -- ordr1"] })).toEqual({
      severity: "error",
      code: "ref/unknown-object",
      path: "links[0].to",
      message: 'unknown object "ordr1"',
      hint: 'did you mean "order1"?',
    });
    expect(only({ ...base, links: ["ann -- order1"] })).toMatchObject({
      code: "ref/unknown-object",
      path: "links[0].from",
      message: 'unknown object "ann"',
    });
  });

  it("rejects duplicate ids", () => {
    expect(only(withObjects([o("a"), o("b"), o("a")]))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "objects[2].id",
      message: 'duplicate id "a"',
      hint: "first used at objects[0].id",
    });
  });

  it("warns about the same link twice and keeps both", () => {
    const { diagram, issues } = run(
      withObjects([o("a"), o("b")], { links: ["a x -- b : l", "a x -- b : l", "a -- b : l"] }),
    );
    expect(diagram).toMatchObject({ links: [{}, {}, {}] });
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "links[1]",
        message: "same as links[0]",
      },
    ]);
  });
});

describe("object: warnings", () => {
  it("warns about an object in no link when the diagram has links", () => {
    const { diagram, issues } = run(withObjects([o("a"), o("b"), o("c")], { links: ["a -- b"] }));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "object/unused",
        path: "objects[2]",
        message: '"c" is in no link',
      },
    ]);
  });

  it("does not report unused objects when there are no links", () => {
    const { diagram, issues } = run(withObjects([o("a"), o("b")]));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([]);
  });

  it("does not report unused objects when a reference is broken", () => {
    const { diagram, issues } = run(withObjects([o("a"), o("b"), o("c")], { links: ["a -- zz"] }));
    expect(diagram).toBeUndefined();
    expect(issues.map((i) => i.code)).toEqual(["ref/unknown-object"]);
  });

  it("warns when there are more than 40 objects", () => {
    const objects = Array.from({ length: 41 }, (_, i) => o(`o${i}`));
    const links = objects.slice(1).map((x) => `o0 -- ${x.id}`);
    const { diagram, issues } = run(withObjects(objects, { links }));
    expect(diagram).toMatchObject({ objects: expect.any(Array) });
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "objects",
        message: "41 objects",
        hint: "diagrams read best under 40 objects; consider splitting by area",
        data: { metric: "objects", actual: 41, limit: 40 },
      },
    ]);
  });

  it("does not warn at exactly 40 objects", () => {
    const objects = Array.from({ length: 40 }, (_, i) => o(`o${i}`));
    const { diagram, issues } = run(withObjects(objects));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([]);
  });
});
