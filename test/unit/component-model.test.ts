// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildComponent, componentSchema } from "../../src/model/component.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = componentSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, componentSchema) };
  return buildComponent(parsed.data);
}

const base = {
  type: "component",
  title: "Order Module",
  components: [
    { id: "shop", requires: ["OrderAPI"] },
    { id: "orders", provides: ["OrderAPI"], requires: ["StockAPI"] },
    { id: "stock", provides: ["StockAPI"] },
  ],
};

function only(raw: unknown): Issue {
  const found = run(raw).issues;
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe("component: valid input", () => {
  it("applies defaults", () => {
    const { diagram, issues } = run({
      type: "component",
      title: "T",
      components: [
        { id: "a" },
        { id: "b", label: "B", kind: "database", note: "n", source: "x.ts:1" },
      ],
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "component",
      title: "T",
      theme: "light",
      components: [
        { id: "a", label: "a", kind: "component", provides: [], requires: [] },
        {
          id: "b",
          label: "B",
          kind: "database",
          provides: [],
          requires: [],
          note: "n",
          source: "x.ts:1",
        },
      ],
      groups: [],
      links: [],
    });
  });

  it("accepts the interface base, groups and links", () => {
    const { diagram, issues } = run({
      ...base,
      description: "d",
      groups: [{ id: "g", children: ["orders", "stock"] }],
      links: ["orders -> stock: SQL", { from: "shop", to: "g", style: "async" }],
    });
    expect(issues).toEqual([]);
    expect(diagram?.groups).toEqual([{ id: "g", label: "g", children: ["orders", "stock"] }]);
    expect(diagram?.links).toEqual([
      { from: "orders", to: "stock", label: "SQL", style: "sync" },
      { from: "shop", to: "g", style: "async" },
    ]);
  });

  it("rejects a ports field and suggests nothing invented", () => {
    const issue = only({ ...base, components: [{ id: "a", ports: [] }] });
    expect(issue.code).toBe("schema/unknown-field");
    expect(issue.path).toBe("components[0].ports");
  });

  it("rejects the -> arrow variant -->", () => {
    expect(only({ ...base, links: ["shop --> orders"] }).code).toBe("edge/arrow");
  });
});

describe("component: reference errors", () => {
  it("reports an unknown component in links with a suggestion", () => {
    expect(only({ ...base, links: ["shop -> ordres"] })).toEqual({
      severity: "error",
      code: "ref/unknown-component",
      path: "links[0].to",
      message: 'unknown component "ordres"',
      hint: 'did you mean "orders"?',
    });
  });

  it("reports an unknown group child", () => {
    expect(only({ ...base, groups: [{ id: "g", children: ["nope"] }] })).toMatchObject({
      code: "ref/unknown-component",
      path: "groups[0].children[0]",
      message: 'unknown component "nope"',
    });
  });

  it("reports duplicate ids", () => {
    expect(only({ ...base, components: [{ id: "a" }, { id: "a" }] })).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "components[1].id",
      message: 'duplicate id "a"',
      hint: "first used at components[0].id",
    });
  });

  it("reports group parents and cycles", () => {
    expect(
      only({
        ...base,
        groups: [
          { id: "g", children: ["orders"] },
          { id: "h", children: ["orders"] },
        ],
      }),
    ).toEqual({
      severity: "error",
      code: "group/multiple-parents",
      path: "groups[1].children[0]",
      message: '"orders" is already inside group "g"',
      hint: "a node belongs to one group; nest groups instead",
    });
    expect(
      only({
        ...base,
        groups: [
          { id: "g", children: ["h"] },
          { id: "h", children: ["g"] },
        ],
      }),
    ).toMatchObject({ code: "group/cycle", path: "groups[1].children[0]" });
  });
});

describe("component: interface rules", () => {
  it("rejects a duplicate interface in provides", () => {
    expect(only({ ...base, components: [{ id: "a", provides: ["X", "X"] }] })).toEqual({
      severity: "error",
      code: "component/duplicate-interface",
      path: "components[0].provides[1]",
      message: 'interface "X" is listed twice in provides',
      hint: "list each interface once",
    });
  });

  it("rejects a duplicate interface in requires", () => {
    expect(
      run({
        ...base,
        components: [
          { id: "a", requires: ["X", "X"] },
          { id: "b", provides: ["X"] },
        ],
      }).issues,
    ).toEqual([
      {
        severity: "error",
        code: "component/duplicate-interface",
        path: "components[0].requires[1]",
        message: 'interface "X" is listed twice in requires',
        hint: "list each interface once",
      },
    ]);
  });

  it("rejects providing and requiring the same interface", () => {
    expect(
      only({ ...base, components: [{ id: "orders", provides: ["X"], requires: ["X"] }] }),
    ).toEqual({
      severity: "error",
      code: "component/provide-and-require",
      path: "components[0].requires[0]",
      message: '"orders" both provides and requires "X"',
      hint: "a component cannot use its own interface; remove one",
    });
  });

  it("rejects two providers of one interface at the later one", () => {
    expect(
      only({
        ...base,
        components: [
          { id: "orders", provides: ["OrderAPI"] },
          { id: "legacy", provides: ["Other", "OrderAPI"] },
        ],
      }),
    ).toEqual({
      severity: "error",
      code: "component/multiple-providers",
      path: "components[1].provides[1]",
      message: 'interface "OrderAPI" is already provided by "orders"',
      hint: "give each provider its own interface name",
    });
  });

  it("warns, without blocking, when nobody provides a required interface", () => {
    const { diagram, issues } = run({
      ...base,
      components: [{ id: "shop", requires: ["Zzz"] }],
    });
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "component/unprovided-interface",
        path: "components[0].requires[0]",
        message: '"shop" requires "Zzz", but no component provides it',
        hint: "add it to the provides of the component that implements it",
      },
    ]);
  });

  it("suggests the close interface name", () => {
    const { issues } = run({
      ...base,
      components: [
        { id: "shop", requires: ["OrderApi2"] },
        { id: "o", provides: ["OrderApi"] },
      ],
    });
    expect(issues[0]).toMatchObject({
      code: "component/unprovided-interface",
      hint: 'did you mean "OrderApi"?',
    });
  });
});

describe("component: size", () => {
  const many = (n: number) => ({
    type: "component",
    title: "T",
    components: Array.from({ length: n }, (_, i) => ({ id: `c${i}` })),
  });

  it("is quiet at 60 and warns at 61 with data", () => {
    expect(run(many(60)).issues).toEqual([]);
    const { diagram, issues } = run(many(61));
    expect(diagram).toBeDefined();
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "components",
        message: "61 components",
        hint: "diagrams read best under 60 components; consider splitting by area",
        data: { metric: "components", actual: 61, limit: 60 },
      },
    ]);
  });
});
