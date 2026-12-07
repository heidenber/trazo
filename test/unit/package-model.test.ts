// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildPackage, packageSchema } from "../../src/model/package.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = packageSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, packageSchema) };
  return buildPackage(parsed.data);
}

const base = {
  type: "package",
  title: "Shop modules",
  packages: [
    { id: "shop", children: ["web", "orders"] },
    { id: "web", elements: ["CartPage"], imports: ["orders"] },
    { id: "orders", elements: ["Order"], dependsOn: ["util"] },
    { id: "util" },
  ],
};

const withPackages = (packages: unknown[]) => ({ ...base, packages });

function only(raw: unknown): Issue {
  const { diagram, issues } = run(raw);
  expect(issues).toHaveLength(1);
  expect(diagram).toBeUndefined();
  return issues[0]!;
}

describe("package: valid input", () => {
  it("applies defaults", () => {
    const { diagram, issues } = run({
      type: "package",
      title: "T",
      packages: [{ id: "a" }, { id: "b", label: "B", note: "n", source: "b/index.ts" }],
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "package",
      title: "T",
      theme: "light",
      direction: "down",
      packages: [
        { id: "a", label: "a", children: [], elements: [] },
        { id: "b", label: "B", children: [], elements: [], note: "n", source: "b/index.ts" },
      ],
      dependencies: [],
    });
  });

  it("keeps nesting, elements, direction and description", () => {
    const { diagram, issues } = run({ ...base, direction: "right", description: "d" });
    expect(issues).toEqual([]);
    expect(diagram?.direction).toBe("right");
    expect(diagram?.description).toBe("d");
    expect(diagram?.packages[0]?.children).toEqual(["web", "orders"]);
    expect(diagram?.packages[1]?.elements).toEqual(["CartPage"]);
  });

  it("normalizes the four relation fields into one list in declaration order", () => {
    const { diagram, issues } = run(
      withPackages([
        { id: "a", dependsOn: ["b"], imports: ["c"], accesses: ["d"], merges: ["e"] },
        { id: "b", imports: ["c", "d"] },
        { id: "c" },
        { id: "d" },
        { id: "e" },
      ]),
    );
    expect(issues).toEqual([]);
    expect(diagram?.dependencies).toEqual([
      { from: "a", to: "b", kind: "dependency" },
      { from: "a", to: "c", kind: "import" },
      { from: "a", to: "d", kind: "access" },
      { from: "a", to: "e", kind: "merge" },
      { from: "b", to: "c", kind: "import" },
      { from: "b", to: "d", kind: "import" },
    ]);
  });

  it("allows a dependency between siblings and across branches", () => {
    const { diagram, issues } = run(
      withPackages([
        { id: "x", children: ["x1"] },
        { id: "x1", dependsOn: ["y1"] },
        { id: "y", children: ["y1"] },
        { id: "y1" },
      ]),
    );
    expect(issues).toEqual([]);
    expect(diagram?.dependencies).toEqual([{ from: "x1", to: "y1", kind: "dependency" }]);
  });
});

describe("package: schema", () => {
  it("rejects an unknown field and lists the allowed ones", () => {
    expect(only({ ...base, color: "red" })).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "color",
      message: "unknown field",
      hint: "allowed: type, title, description, theme, direction, packages",
    });
  });

  it("rejects an unknown field on a package and suggests the right one", () => {
    expect(only(withPackages([{ id: "a", import: ["b"] }, { id: "b" }]))).toEqual({
      severity: "error",
      code: "schema/unknown-field",
      path: "packages[0].import",
      message: "unknown field",
      hint: 'did you mean "imports"?',
    });
  });

  it("rejects an unknown direction", () => {
    expect(only({ ...base, direction: "up" })).toEqual({
      severity: "error",
      code: "schema/enum",
      path: "direction",
      message: 'unknown value "up"',
      hint: "use one of: right, down",
    });
  });

  it("rejects an empty package list", () => {
    expect(only({ ...base, packages: [] })).toEqual({
      severity: "error",
      code: "schema/empty",
      path: "packages",
      message: "must not be empty",
    });
  });
});

describe("package: references", () => {
  it("rejects unknown packages in children and in every relation field", () => {
    const { diagram, issues } = run(
      withPackages([
        {
          id: "a",
          children: ["orderz"],
          dependsOn: ["orderz"],
          imports: ["orderz"],
          accesses: ["orderz"],
          merges: ["orderz"],
        },
        { id: "orders" },
      ]),
    );
    expect(diagram).toBeUndefined();
    const at = (path: string): Issue => ({
      severity: "error",
      code: "ref/unknown-node",
      path,
      message: 'unknown package "orderz"',
      hint: 'did you mean "orders"?',
    });
    expect(issues).toEqual([
      at("packages[0].children[0]"),
      at("packages[0].dependsOn[0]"),
      at("packages[0].imports[0]"),
      at("packages[0].accesses[0]"),
      at("packages[0].merges[0]"),
    ]);
  });

  it("rejects duplicate ids", () => {
    expect(only(withPackages([{ id: "a" }, { id: "b" }, { id: "a" }]))).toEqual({
      severity: "error",
      code: "ref/duplicate-id",
      path: "packages[2].id",
      message: 'duplicate id "a"',
      hint: "first used at packages[0].id",
    });
  });
});

describe("package: nesting", () => {
  it("rejects a package inside two packages", () => {
    expect(
      only(withPackages([{ id: "a", children: ["c"] }, { id: "b", children: ["c"] }, { id: "c" }])),
    ).toEqual({
      severity: "error",
      code: "group/multiple-parents",
      path: "packages[1].children[0]",
      message: '"c" is already inside package "a"',
      hint: "a package sits inside one package; nest the packages instead",
    });
  });

  it("rejects a nesting cycle", () => {
    expect(
      only(
        withPackages([
          { id: "a", children: ["b"] },
          { id: "b", children: ["a"] },
        ]),
      ),
    ).toEqual({
      severity: "error",
      code: "group/cycle",
      path: "packages[1].children[0]",
      message: 'package "a" would end up inside itself',
    });
  });

  it("rejects elements on a package that holds packages", () => {
    expect(
      only(withPackages([{ id: "a", children: ["b"], elements: ["X"] }, { id: "b" }])),
    ).toEqual({
      severity: "error",
      code: "package/elements-on-container",
      path: "packages[0].elements",
      message: '"a" holds both packages and elements',
      hint: "put the elements in one of the packages inside it",
    });
  });
});

describe("package: dependency rules", () => {
  const nested = (issue: Issue, path: string, from: string, to: string) =>
    expect(issue).toEqual({
      severity: "error",
      code: "package/nested-dependency",
      path,
      message: `"${from}" cannot depend on "${to}": one is inside the other`,
      hint: "relate packages that do not contain each other",
    });

  it("rejects a dependency from a package to its descendant", () => {
    nested(
      only(withPackages([{ id: "shop", children: ["web"], dependsOn: ["web"] }, { id: "web" }])),
      "packages[0].dependsOn[0]",
      "shop",
      "web",
    );
  });

  it("rejects a dependency from a package to its ancestor", () => {
    nested(
      only(
        withPackages([
          { id: "shop", children: ["web"] },
          { id: "web", imports: ["shop"] },
        ]),
      ),
      "packages[1].imports[0]",
      "web",
      "shop",
    );
  });

  it("rejects nested dependencies at any depth", () => {
    nested(
      only(
        withPackages([
          { id: "a", children: ["b"] },
          { id: "b", children: ["c"] },
          { id: "c", accesses: ["a"] },
        ]),
      ),
      "packages[2].accesses[0]",
      "c",
      "a",
    );
    nested(
      only(
        withPackages([
          { id: "a", children: ["b"], merges: ["c"] },
          { id: "b", children: ["c"] },
          { id: "c" },
        ]),
      ),
      "packages[0].merges[0]",
      "a",
      "c",
    );
  });

  it("rejects a package that depends on itself", () => {
    expect(only(withPackages([{ id: "a", accesses: ["a"] }]))).toEqual({
      severity: "error",
      code: "package/self-dependency",
      path: "packages[0].accesses[0]",
      message: 'package "a" depends on itself',
      hint: "remove the reference to itself",
    });
  });

  it("rejects the same pair under two kinds and reports the later one", () => {
    expect(
      only(withPackages([{ id: "a", dependsOn: ["b"], imports: ["b"] }, { id: "b" }])),
    ).toEqual({
      severity: "error",
      code: "package/conflicting-dependency",
      path: "packages[0].imports[0]",
      message: '"a" -> "b" is already declared as dependency',
      hint: "use one kind per pair of packages",
    });
  });

  it("treats opposite directions as different pairs (only a cycle warning)", () => {
    const { diagram, issues } = run(
      withPackages([
        { id: "a", dependsOn: ["b"] },
        { id: "b", imports: ["a"] },
      ]),
    );
    expect(diagram?.dependencies).toHaveLength(2);
    expect(issues.map((i) => i.code)).toEqual(["package/dependency-cycle"]);
  });
});

describe("package: warnings", () => {
  it("warns on a repeated id inside one list and keeps one dependency", () => {
    const { diagram, issues } = run(
      withPackages([{ id: "a", imports: ["b", "c", "b"] }, { id: "b" }, { id: "c" }]),
    );
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "edge/duplicate",
        path: "packages[0].imports[2]",
        message: "same as packages[0].imports[0]",
      },
    ]);
    expect(diagram?.dependencies).toEqual([
      { from: "a", to: "b", kind: "import" },
      { from: "a", to: "c", kind: "import" },
    ]);
  });

  it("warns once on a dependency cycle and still returns the diagram", () => {
    const { diagram, issues } = run(
      withPackages([
        { id: "a", dependsOn: ["b"] },
        { id: "b", imports: ["c"] },
        { id: "c", accesses: ["a"] },
      ]),
    );
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "package/dependency-cycle",
        path: "packages[0]",
        message: "packages depend on each other: a -> b -> c -> a",
        hint: "break the loop or merge the packages",
      },
    ]);
    expect(diagram?.dependencies).toHaveLength(3);
  });

  it("does not warn on an acyclic diamond", () => {
    const { diagram, issues } = run(
      withPackages([
        { id: "a", dependsOn: ["b", "c"] },
        { id: "b", dependsOn: ["d"] },
        { id: "c", dependsOn: ["d"] },
        { id: "d" },
      ]),
    );
    expect(issues).toEqual([]);
    expect(diagram?.dependencies).toHaveLength(4);
  });

  it("warns when there are more than 60 packages", () => {
    const packages = Array.from({ length: 61 }, (_, i) => ({ id: `p${i}` }));
    const { diagram, issues } = run({ type: "package", title: "T", packages });
    expect(diagram?.packages).toHaveLength(61);
    expect(issues).toEqual([
      {
        severity: "warning",
        code: "size/large",
        path: "packages",
        message: "61 packages",
        hint: "diagrams read best under 60 packages; consider splitting by subsystem",
        data: { metric: "packages", actual: 61, limit: 60 },
      },
    ]);
  });
});
