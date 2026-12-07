// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildUseCase, useCaseSchema } from "../../src/model/use-case.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = useCaseSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, useCaseSchema) };
  return buildUseCase(parsed.data);
}

const base = {
  type: "use-case",
  title: "Shop",
  actors: [
    { id: "customer", uses: ["browse", "checkout"] },
    { id: "member", parent: "customer", uses: ["browse"] },
  ],
  useCases: [
    { id: "browse" },
    { id: "checkout", includes: ["pay"] },
    { id: "pay" },
    { id: "coupon", extends: ["checkout"] },
  ],
};

function only(raw: unknown): Issue {
  const found = run(raw).issues.filter((i) => i.severity === "error");
  expect(found).toHaveLength(1);
  return found[0]!;
}

const withCases = (useCases: unknown[], actors: unknown[] = base.actors) => ({
  ...base,
  actors,
  useCases,
});

describe("use-case: valid input", () => {
  it("applies defaults", () => {
    const { diagram, issues } = run({
      type: "use-case",
      title: "T",
      actors: [{ id: "a", uses: ["u"] }],
      useCases: [{ id: "u" }],
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "use-case",
      title: "T",
      theme: "light",
      actors: [{ id: "a", label: "a", uses: ["u"], side: "left" }],
      useCases: [{ id: "u", label: "u", includes: [], extends: [] }],
    });
  });

  it("keeps labels, system, side, parents and notes", () => {
    const { diagram, issues } = run({
      ...base,
      system: "Shop",
      description: "d",
      actors: [
        { id: "customer", label: "Customer", side: "right", uses: ["browse"], note: "n" },
        { id: "member", parent: "customer", source: "x:1" },
      ],
      useCases: [
        { id: "browse", label: "Browse" },
        { id: "sub", parent: "browse" },
      ],
    });
    expect(issues).toEqual([]);
    expect(diagram).toMatchObject({ system: "Shop", description: "d" });
    expect(diagram?.actors[0]).toMatchObject({ label: "Customer", side: "right", note: "n" });
    expect(diagram?.actors[1]).toMatchObject({ parent: "customer", source: "x:1", uses: [] });
    expect(diagram?.useCases[1]?.parent).toBe("browse");
  });

  it("accepts the base example", () => {
    expect(run(base).issues).toEqual([]);
  });
});

describe("use-case: schema", () => {
  it("requires actors and use cases", () => {
    expect(run({ ...base, actors: [] }).diagram).toBeUndefined();
    expect(run({ ...base, useCases: [] }).diagram).toBeUndefined();
  });

  it("rejects empty uses, bad side and unknown fields", () => {
    expect(run(withCases(base.useCases, [{ id: "a", uses: [] }])).diagram).toBeUndefined();
    expect(run(withCases(base.useCases, [{ id: "a", side: "top" }])).diagram).toBeUndefined();
    expect(run({ ...base, links: [] }).diagram).toBeUndefined();
  });
});

describe("use-case: references", () => {
  it("rejects duplicate ids across actors and use cases", () => {
    const issue = only(withCases([...base.useCases, { id: "member" }]));
    expect(issue).toMatchObject({
      code: "ref/duplicate-id",
      severity: "error",
      path: "useCases[4].id",
      message: 'duplicate id "member"',
      hint: "first used at actors[1].id",
    });
  });

  it("rejects unknown use cases with a hint", () => {
    const issues = run(
      withCases(
        [{ id: "pay", includes: ["brwose"], extends: ["pya"], parent: "paay" }, { id: "browse" }],
        [{ id: "a", uses: ["brwose"] }],
      ),
    ).issues.filter((i) => i.severity === "error");
    expect(issues.map((i) => [i.code, i.path, i.message, i.hint])).toEqual([
      [
        "ref/unknown-node",
        "actors[0].uses[0]",
        'unknown use case "brwose"',
        'did you mean "browse"?',
      ],
      [
        "ref/unknown-node",
        "useCases[0].includes[0]",
        'unknown use case "brwose"',
        'did you mean "browse"?',
      ],
      [
        "ref/unknown-node",
        "useCases[0].extends[0]",
        'unknown use case "pya"',
        'did you mean "pay"?',
      ],
      ["ref/unknown-node", "useCases[0].parent", 'unknown use case "paay"', 'did you mean "pay"?'],
    ]);
  });

  it("rejects an actor parent that is not an actor", () => {
    const issue = only(withCases(base.useCases, [{ id: "a", parent: "browse", uses: ["browse"] }]));
    expect(issue).toMatchObject({
      code: "ref/unknown-node",
      path: "actors[0].parent",
      message: 'unknown actor "browse"',
    });
  });

  it("rejects an actor id in uses", () => {
    const issue = only(
      withCases(base.useCases, [{ id: "a", uses: ["customer"] }, { id: "customer" }]),
    );
    expect(issue).toMatchObject({
      code: "ref/unknown-node",
      message: 'unknown use case "customer"',
    });
  });
});

describe("use-case: rules", () => {
  it("rejects self relations", () => {
    const issues = run(
      withCases(
        [{ id: "a", includes: ["a"], extends: ["a"], parent: "a" }, { id: "b" }],
        [{ id: "x", parent: "x", uses: ["a", "b"] }],
      ),
    ).issues;
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["usecase/self-relation", "actors[0].parent"],
      ["usecase/self-relation", "useCases[0].includes[0]"],
      ["usecase/self-relation", "useCases[0].extends[0]"],
      ["usecase/self-relation", "useCases[0].parent"],
    ]);
    expect(issues[0]).toMatchObject({ severity: "error", message: 'actor "x" is its own parent' });
    expect(issues[1]?.message).toBe('use case "a" relates to itself');
  });

  it("reports a use case parent cycle once, on the closing edge", () => {
    const issue = only(
      withCases(
        [
          { id: "a", parent: "b" },
          { id: "b", parent: "c" },
          { id: "c", parent: "a" },
        ],
        [{ id: "x", uses: ["a", "b", "c"] }],
      ),
    );
    expect(issue).toMatchObject({
      code: "usecase/parent-cycle",
      severity: "error",
      path: "useCases[2].parent",
      message: '"c" closes a generalization cycle through "a"',
    });
  });

  it("reports an actor parent cycle", () => {
    const issue = only(
      withCases(base.useCases, [
        { id: "a", parent: "b", uses: ["browse", "checkout", "coupon"] },
        { id: "b", parent: "a" },
      ]),
    );
    expect(issue).toMatchObject({ code: "usecase/parent-cycle", path: "actors[1].parent" });
  });

  it("accepts a parent chain that ends", () => {
    const useCases = [{ id: "a", parent: "b" }, { id: "b", parent: "c" }, { id: "c" }];
    expect(run(withCases(useCases, [{ id: "x", uses: ["a"] }])).issues).toEqual([]);
  });

  it("rejects the same pair both included and extended", () => {
    const actors = [{ id: "x", uses: ["a"] }];
    const same = only(
      withCases([{ id: "a", includes: ["b"], extends: ["b"] }, { id: "b" }], actors),
    );
    expect(same).toMatchObject({
      code: "usecase/both-include-extend",
      severity: "error",
      path: "useCases[0].extends[0]",
      message: '"a" and "b" are related by both include and extend',
    });
    const reverse = only(
      withCases(
        [
          { id: "a", includes: ["b"] },
          { id: "b", extends: ["a"] },
        ],
        actors,
      ),
    );
    expect(reverse).toMatchObject({
      code: "usecase/both-include-extend",
      path: "useCases[1].extends[0]",
    });
  });

  it("warns on a use case no actor and no relation touches", () => {
    const { diagram, issues } = run(withCases([...base.useCases, { id: "lonely" }]));
    expect(diagram).toBeDefined();
    expect(issues).toMatchObject([
      { code: "usecase/unused", severity: "warning", path: "useCases[4]" },
    ]);
  });

  it("does not warn about unused when there is one use case", () => {
    expect(run(withCases([{ id: "only" }], [{ id: "a" }])).issues).toEqual([]);
  });

  it("warns on a repeated id inside one list", () => {
    const { diagram, issues } = run(
      withCases([{ id: "a" }, { id: "b" }], [{ id: "x", uses: ["a", "b", "a"] }]),
    );
    expect(diagram).toBeDefined();
    expect(issues).toMatchObject([
      { code: "edge/duplicate", severity: "warning", path: "actors[0].uses[2]" },
    ]);
  });

  it("warns when there are more than 60 use cases", () => {
    const useCases = Array.from({ length: 61 }, (_, i) => ({ id: `u${i}` }));
    const { diagram, issues } = run(
      withCases(useCases, [{ id: "a", uses: useCases.map((u) => u.id) }]),
    );
    expect(diagram).toBeDefined();
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      code: "size/large",
      data: { metric: "use cases", actual: 61, limit: 60 },
    });
  });

  it("returns no diagram on errors", () => {
    expect(run(withCases([{ id: "a", parent: "a" }])).diagram).toBeUndefined();
  });
});
