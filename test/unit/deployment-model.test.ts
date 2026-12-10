// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { describe, expect, it } from "vitest";
import { buildDeployment, deploymentSchema } from "../../src/model/deployment.js";
import { fromZod } from "../../src/model/common.js";
import type { Issue } from "../../src/validate/issues.js";

function run(raw: unknown) {
  const parsed = deploymentSchema.safeParse(raw, { reportInput: true });
  if (!parsed.success) return { issues: fromZod(parsed.error, deploymentSchema) };
  return buildDeployment(parsed.data);
}

const base = {
  type: "deployment",
  title: "Order platform",
  nodes: [
    { id: "phone", kind: "device" },
    { id: "app", kind: "device", children: ["tomcat"] },
    { id: "tomcat", kind: "executionEnvironment", artifacts: ["shop.war"] },
  ],
  links: ["phone -> app: HTTPS"],
};

function only(raw: unknown): Issue {
  const found = run(raw).issues;
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe("deployment: valid input", () => {
  it("applies defaults", () => {
    const { diagram, issues } = run({
      type: "deployment",
      title: "T",
      nodes: [
        { id: "a", kind: "device" },
        { id: "b", label: "B", kind: "executionEnvironment", note: "n", source: "x.tf:1" },
      ],
    });
    expect(issues).toEqual([]);
    expect(diagram).toEqual({
      type: "deployment",
      title: "T",
      theme: "light",
      direction: "down",
      nodes: [
        { id: "a", label: "a", kind: "device", children: [], artifacts: [] },
        {
          id: "b",
          label: "B",
          kind: "executionEnvironment",
          children: [],
          artifacts: [],
          note: "n",
          source: "x.tf:1",
        },
      ],
      links: [],
    });
  });

  it("keeps nesting, artifacts, direction and link labels", () => {
    const { diagram, issues } = run({ ...base, direction: "right", description: "d" });
    expect(issues).toEqual([]);
    expect(diagram?.direction).toBe("right");
    expect(diagram?.description).toBe("d");
    expect(diagram?.nodes[1]?.children).toEqual(["tomcat"]);
    expect(diagram?.nodes[2]?.artifacts).toEqual(["shop.war"]);
    expect(diagram?.links).toEqual([{ from: "phone", to: "app", label: "HTTPS", style: "sync" }]);
  });

  it("allows links to containers", () => {
    expect(run({ ...base, links: ["phone -> app", "phone -> tomcat"] }).issues).toEqual([]);
  });

  it("lets a device hold a device and an environment hold an environment", () => {
    const { issues } = run({
      ...base,
      nodes: [
        { id: "rack", kind: "device", children: ["host"] },
        { id: "host", kind: "device", children: ["docker"] },
        { id: "docker", kind: "executionEnvironment", children: ["jvm"] },
        { id: "jvm", kind: "executionEnvironment" },
      ],
      links: [],
    });
    expect(issues).toEqual([]);
  });
});

describe("deployment: schema", () => {
  it("requires a kind", () => {
    expect(run({ ...base, nodes: [{ id: "a" }] }).issues[0]?.path).toBe("nodes[0].kind");
  });

  it("rejects an unknown kind", () => {
    expect(run({ ...base, nodes: [{ id: "a", kind: "cloud" }] }).diagram).toBeUndefined();
  });

  it("rejects an unknown direction", () => {
    expect(run({ ...base, direction: "up" }).diagram).toBeUndefined();
  });

  it("rejects empty children and artifacts lists", () => {
    expect(run({ ...base, nodes: [{ id: "a", kind: "device", children: [] }] }).diagram).toBe(
      undefined,
    );
    expect(run({ ...base, nodes: [{ id: "a", kind: "device", artifacts: [] }] }).diagram).toBe(
      undefined,
    );
  });
});

describe("deployment: rules", () => {
  it("rejects artifacts on a container", () => {
    const issue = only({
      ...base,
      nodes: [
        { id: "app", kind: "device", children: ["tomcat"], artifacts: ["a.war"] },
        { id: "tomcat", kind: "executionEnvironment" },
      ],
      links: [],
    });
    expect(issue).toMatchObject({
      code: "deployment/artifact-on-container",
      severity: "error",
      path: "nodes[0].artifacts",
    });
  });

  it("rejects a device inside an execution environment", () => {
    const issue = only({
      ...base,
      nodes: [
        { id: "jvm", kind: "executionEnvironment", children: ["box"] },
        { id: "box", kind: "device" },
      ],
      links: [],
    });
    expect(issue).toMatchObject({
      code: "deployment/kind-nesting",
      severity: "error",
      path: "nodes[0].children[0]",
    });
  });

  it("rejects a node inside two containers", () => {
    const issue = only({
      ...base,
      nodes: [
        { id: "a", kind: "device", children: ["c"] },
        { id: "b", kind: "device", children: ["c"] },
        { id: "c", kind: "executionEnvironment" },
      ],
      links: [],
    });
    expect(issue).toMatchObject({
      code: "group/multiple-parents",
      path: "nodes[1].children[0]",
      message: '"c" is already inside node "a"',
    });
  });

  it("rejects a nesting cycle", () => {
    const issue = only({
      ...base,
      nodes: [
        { id: "a", kind: "device", children: ["b"] },
        { id: "b", kind: "device", children: ["a"] },
      ],
      links: [],
    });
    expect(issue).toMatchObject({ code: "group/cycle", path: "nodes[1].children[0]" });
  });

  it("rejects unknown children and link ends", () => {
    const issues = run({
      ...base,
      nodes: [{ id: "a", kind: "device", children: ["ghost"] }],
      links: ["a -> nowhere"],
    }).issues;
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["ref/unknown-node", "nodes[0].children[0]"],
      ["ref/unknown-node", "links[0].to"],
    ]);
  });

  it("rejects duplicate ids", () => {
    const issue = only({ ...base, nodes: [...base.nodes, { id: "app", kind: "device" }] });
    expect(issue).toMatchObject({ code: "ref/duplicate-id", path: "nodes[3].id" });
  });

  it("warns on a duplicate link", () => {
    const { diagram, issues } = run({ ...base, links: ["phone -> app", "phone -> app"] });
    expect(diagram).toBeDefined();
    expect(issues).toMatchObject([{ code: "edge/duplicate", path: "links[1]" }]);
  });

  it("warns on a large diagram", () => {
    const nodes = Array.from({ length: 61 }, (_, i) => ({ id: `n${i}`, kind: "device" }));
    const { diagram, issues } = run({ type: "deployment", title: "T", nodes });
    expect(diagram).toBeDefined();
    expect(issues).toMatchObject([{ code: "size/large", severity: "warning" }]);
  });
});
