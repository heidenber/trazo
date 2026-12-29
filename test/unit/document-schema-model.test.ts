// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromZod } from "../../src/model/common.js";
import { buildDocumentSchema, documentSchemaSchema } from "../../src/model/document-schema.js";
import type { Issue } from "../../src/validate/issues.js";

// Contract (proposed):
// - a node is an object (or array item) of a document: `id`, `name`, `fields` (scalar or reference
//   fields: `name`, `type`, `required?`, `ref?`), `note`, `children`. A child names the parent field
//   that holds it in `field`. Defaults: theme light, direction right, fields [] and children [].
// - errors: document-schema/field-required (a child without `field`), /field-unknown (`field` is not
//   a field of the parent), /field-on-root, /field-taken (two children on one parent field),
//   /duplicate-field (same field name twice in a node), /ref-self (a field refs its own node),
//   ref/unknown-node (`ref` names no node id), ref/duplicate-id, from walkTree.
// - warnings from walkTree: tree/deep, size/large (limit 60 NODES; fields do not count).
function run(raw: unknown) {
  const parsed = documentSchemaSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, documentSchemaSchema) };
  return buildDocumentSchema(parsed.data) as { diagram?: any; issues: Issue[] };
}

const example = JSON.parse(
  readFileSync(new URL("../../examples/document-schema.json", import.meta.url), "utf8"),
);

const f = (name: string, rest: Record<string, unknown> = {}) => ({ name, type: "string", ...rest });
const n = (
  id: string,
  fields: unknown[] | undefined,
  children?: unknown[],
  rest: Record<string, unknown> = {},
) => ({ id, name: id.toUpperCase(), fields, ...rest, children });
const doc = (root: unknown, rest: Record<string, unknown> = {}) => ({
  type: "document-schema",
  title: "T",
  root,
  ...rest,
});

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

describe("document-schema: valid input", () => {
  it("accepts the example with no issues", () => {
    const { diagram, issues } = run(example);
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.type).toBe("document-schema");
    expect(diagram.root.fields.map((x: any) => x.name)).toEqual([
      "_id",
      "status",
      "placedAt",
      "shippingTo",
      "couponCode",
      "customer",
      "items",
      "payment",
    ]);
    expect(diagram.root.children.map((c: any) => [c.id, c.field])).toEqual([
      ["customer", "customer"],
      ["item", "items"],
      ["payment", "payment"],
    ]);
    expect(diagram.root.fields[3]).toEqual({ name: "shippingTo", type: "string", ref: "address" });
  });

  it("applies defaults: light theme, direction right, empty fields and children", () => {
    const { diagram, issues } = run(doc({ id: "a", name: "A" }));
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "document-schema",
      title: "T",
      theme: "light",
      direction: "right",
      root: { id: "a", name: "A", fields: [], children: [] },
    });
  });

  it("keeps description, direction, note, field and field attributes as written", () => {
    const { diagram, issues } = run(
      doc(
        n(
          "a",
          [f("x", { required: true }), f("y", { required: false }), f("h", { ref: "b" })],
          [n("b", [f("k")], undefined, { field: "h", note: "N" })],
        ),
        { description: "d", direction: "down" },
      ),
    );
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
    expect(diagram.description).toBe("d");
    expect(diagram.direction).toBe("down");
    expect(diagram.root.fields).toEqual([
      { name: "x", type: "string", required: true },
      { name: "y", type: "string", required: false },
      { name: "h", type: "string", ref: "b" },
    ]);
    expect(diagram.root.children[0]).toEqual({
      id: "b",
      name: "B",
      fields: [{ name: "k", type: "string" }],
      field: "h",
      note: "N",
      children: [],
    });
    expect(diagram.root).not.toHaveProperty("field");
  });

  it("accepts a ref to an ancestor, a descendant and a node in another branch", () => {
    const { diagram, issues } = run(
      doc(
        n(
          "a",
          [f("h1"), f("h2"), f("toB", { ref: "b" })],
          [
            n(
              "b",
              [f("up", { ref: "a" }), f("down", { ref: "d" })],
              [n("d", [f("x")], undefined, { field: "down" })],
              {
                field: "h1",
              },
            ),
            n("c", [f("side", { ref: "d" })], undefined, { field: "h2" }),
          ],
        ),
      ),
    );
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
  });
});

describe("document-schema: field rules", () => {
  it("requires `field` on a non-root child, at its own path", () => {
    expect(only(doc(n("a", [f("h")], [n("b", [f("x")])])))).toEqual({
      severity: "error",
      code: "document-schema/field-required",
      path: "root.children[0].field",
      message: '"field" is missing',
      hint: 'name the field of "a" that holds this object',
    });
  });

  it("rejects a `field` that the parent does not have, listing the parent's fields", () => {
    expect(
      only(doc(n("a", [f("h"), f("k")], [n("b", [f("x")], undefined, { field: "zzz" })]))),
    ).toEqual({
      severity: "error",
      code: "document-schema/field-unknown",
      path: "root.children[0].field",
      message: '"a" has no field "zzz"',
      hint: "use one of: h, k",
    });
  });

  it("rejects a `field` when the parent has no fields at all", () => {
    expect(only(doc(n("a", undefined, [n("b", [f("x")], undefined, { field: "h" })])))).toEqual({
      severity: "error",
      code: "document-schema/field-unknown",
      path: "root.children[0].field",
      message: '"a" has no field "h"',
      hint: 'add the field to "a", then name it here',
    });
  });

  it("rejects `field` on the root", () => {
    expect(only(doc(n("a", [f("h")], undefined, { field: "h" })))).toEqual({
      severity: "error",
      code: "document-schema/field-on-root",
      path: "root.field",
      message: '"field" on the root',
      hint: "remove it: field names the parent field that holds an object, and the root has no parent",
    });
  });

  it("rejects two children on the same parent field, at the second one", () => {
    expect(
      only(
        doc(
          n(
            "a",
            [f("h")],
            [
              n("b", [f("x")], undefined, { field: "h" }),
              n("c", [f("y")], undefined, { field: "h" }),
            ],
          ),
        ),
      ),
    ).toEqual({
      severity: "error",
      code: "document-schema/field-taken",
      path: "root.children[1].field",
      message: 'field "h" already holds "b"',
      hint: "one object per field: use another field, or merge the two objects",
    });
  });

  it("rejects a duplicate field name at its second use", () => {
    expect(only(doc(n("a", [f("x"), f("y"), f("x", { type: "int" })])))).toEqual({
      severity: "error",
      code: "document-schema/duplicate-field",
      path: "root.fields[2].name",
      message: 'duplicate field "x"',
      hint: "first used at root.fields[0]",
    });
  });

  it("allows the same field name in different nodes", () => {
    const { diagram, issues } = run(
      doc(n("a", [f("h"), f("x")], [n("b", [f("x")], undefined, { field: "h" })])),
    );
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([]);
  });
});

describe("document-schema: ref rules", () => {
  it("rejects a ref to an unknown node, with a suggestion", () => {
    expect(
      only(
        doc(
          n("a", [f("h", { ref: "adress" })], [n("address", [f("x")], undefined, { field: "h" })]),
        ),
      ),
    ).toEqual({
      severity: "error",
      code: "ref/unknown-node",
      path: "root.fields[0].ref",
      message: 'unknown node "adress"',
      hint: 'did you mean "address"?',
    });
  });

  it("rejects a ref to an unknown node with no hint when nothing is close", () => {
    const i = only(doc(n("a", [f("x"), f("h", { ref: "qqqqqqqq" })])));
    expect(i).toMatchObject({
      code: "ref/unknown-node",
      path: "root.fields[1].ref",
      message: 'unknown node "qqqqqqqq"',
    });
    expect(i).not.toHaveProperty("hint");
  });

  it("rejects a ref to its own node", () => {
    expect(only(doc(n("a", [f("x"), f("h", { ref: "a" })])))).toEqual({
      severity: "error",
      code: "document-schema/ref-self",
      path: "root.fields[1].ref",
      message: 'field "h" references its own node',
      hint: "point it at another node, or remove ref",
    });
  });

  it("rejects a self ref in a nested node at that node's path", () => {
    const i = only(
      doc(n("a", [f("h")], [n("b", [f("p", { ref: "b" })], undefined, { field: "h" })])),
    );
    expect(i.code).toBe("document-schema/ref-self");
    expect(i.path).toBe("root.children[0].fields[0].ref");
  });
});

describe("document-schema: reporting", () => {
  it("reports every broken node, in pre-order", () => {
    const { diagram, issues } = run(
      doc(
        n(
          "a",
          [f("h"), f("x"), f("x")],
          [n("b", [f("p", { ref: "nope" })], undefined, { field: "zzz" }), n("c", [f("q")])],
        ),
      ),
    );
    expect(diagram).toBeUndefined();
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["document-schema/duplicate-field", "root.fields[2].name"],
      ["document-schema/field-unknown", "root.children[0].field"],
      ["ref/unknown-node", "root.children[0].fields[0].ref"],
      ["document-schema/field-required", "root.children[1].field"],
    ]);
  });

  it("returns the tree-walk errors alone when ids are duplicated", () => {
    expect(
      only(
        doc(
          n(
            "a",
            [f("h"), f("k")],
            [
              n("b", [f("x")], undefined, { field: "h" }),
              n("b", [f("y")], undefined, { field: "k" }),
            ],
          ),
        ),
      ),
    ).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "root.children[1]",
      message: 'duplicate id "b"',
      hint: "first used at root.children[0]",
    });
  });
});

describe("document-schema: tree rules", () => {
  it("warns tree/deep once for 9 levels and still builds", () => {
    let node: unknown = n("n8", [f("x")], undefined, { field: "h" });
    for (let i = 7; i >= 0; i--) node = n(`n${i}`, [f("h")], [node], i === 0 ? {} : { field: "h" });
    const { diagram, issues } = run(doc(node));
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "tree/deep",
        path: "root" + ".children[0]".repeat(8),
        message: "the tree is more than 8 levels deep",
        hint: "split it into smaller diagrams or merge levels",
      },
    ]);
  });

  it("warns size/large at 61 nodes and not at 60; fields do not count", () => {
    const flat = (count: number) =>
      doc(
        n(
          "all",
          Array.from({ length: count - 1 }, (_, i) => f(`h${i}`)),
          Array.from({ length: count - 1 }, (_, i) =>
            n(`p${i}`, [f("a"), f("b"), f("c")], undefined, { field: `h${i}` }),
          ),
        ),
      );
    expect(run(flat(60)).issues).toEqual([]);
    const { diagram, issues } = run(flat(61));
    expect(diagram, "buildDocumentSchema returned no diagram").toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "root",
        message: "61 nodes",
        hint: "a document schema reads best under 60 nodes; consider one diagram per document",
        data: { metric: "nodes", actual: 61, limit: 60 },
      },
    ]);
  });
});
