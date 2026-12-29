// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DIAGRAM_TYPES } from "../../src/model/index.js";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

// Per language: README file, type-page suffix, "Diagram types" heading, the two sections that must
// not enumerate types, and the README link back from a page.
const langs = [
  {
    readme: "README.md",
    suffix: "",
    twin: ".es",
    heading: "## Diagram types",
    quick: "## Quick start",
    commands: "## Commands",
  },
  {
    readme: "README_ES.md",
    suffix: ".es",
    twin: "",
    heading: "## Tipos de diagrama",
    quick: "## Inicio rápido",
    commands: "## Comandos",
  },
] as const;

const section = (text: string, heading: string) => {
  const start = text.indexOf(`\n${heading}\n`);
  if (start < 0) return "";
  const rest = text.slice(start + heading.length + 2);
  const end = rest.search(/\n## /);
  return end < 0 ? rest : rest.slice(0, end);
};

// A type is "enumerated" when its name appears as an inline code span, like `workflow`.
const enumerated = (text: string) => DIAGRAM_TYPES.filter((t) => text.includes(`\`${t}\``));

describe("README keeps a short table, one row per diagram type", () => {
  for (const l of langs) {
    const text = read(l.readme);
    const types = section(text, l.heading);
    const rows = types.split("\n").filter((r) => r.startsWith("|"));

    it.each(DIAGRAM_TYPES)(`${l.readme} has a table row linking the page of %s`, (type) => {
      const link = `docs/types/${type}${l.suffix}.md`;
      const row = rows.filter((r) => r.includes(`(${link})`));
      expect(row, `${l.readme} "${l.heading}" has no table row linking ${link}`).toHaveLength(1);
      expect(row[0], `row for "${type}" does not name the type`).toMatch(
        new RegExp(`\\b${type}\\b`),
      );
    });

    it(`${l.readme} points to trazo schema and trazo example in the table section`, () => {
      expect(types).toContain("trazo schema <type>");
      expect(types).toContain("trazo example <type>");
    });

    it(`${l.readme} keeps the "${l.heading}" section free of images and long bullets`, () => {
      expect(types).not.toMatch(/<img|!\[/);
      expect(types.split("\n").filter((r) => r.startsWith("- "))).toEqual([]);
    });

    it.each([l.quick, l.commands])(`${l.readme} does not enumerate the types in %s`, (h) => {
      const body = section(text, h);
      expect(body, `${l.readme} has no "${h}" section`).not.toBe("");
      const found = enumerated(body);
      expect(found.length, `${l.readme} "${h}" lists types: ${found.join(", ")}`).toBeLessThan(2);
    });
  }

  it("README.md and README_ES.md keep their Diagram types anchors linked", () => {
    expect(read("README.md")).toContain("(#diagram-types)");
    expect(read("README_ES.md")).toContain("(#tipos-de-diagrama)");
  });
});

describe("README features one image: the architecture example", () => {
  for (const l of langs) {
    const text = read(l.readme);
    const images = [...text.matchAll(/docs\/([a-z-]+-light\.png)/g)].map((m) => m[1]!);
    it(`${l.readme} shows only the demo and architecture images, no gallery`, () => {
      expect([...new Set(images)].sort()).toEqual(["architecture-light.png", "demo-light.png"]);
    });
    it(`${l.readme} shows the architecture image before Quick start`, () => {
      const at = text.indexOf("architecture-light.png");
      expect(at, `${l.readme} has no architecture image`).toBeGreaterThan(-1);
      expect(at).toBeLessThan(text.indexOf(`\n${l.quick}\n`));
    });
  }
});

// A type sits under a family when its row comes after the row that names the family and before the next one.
describe("README family Hierarchies", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/org-chart.md"],
    ["README_ES.md", "Jerarquías", "docs/types/org-chart.es.md"],
  ] as const) {
    it(`${file} lists org-chart under "${family}"`, () => {
      const rows = read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "));
      let current = "";
      const familyOf = new Map<string, string>();
      for (const r of rows) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        familyOf.set(cells[2] ?? "", current);
      }
      const row = [...familyOf.keys()].find((c) => c.includes(`(${link})`));
      expect(row, `${file} has no row linking ${link}`).toBeDefined();
      expect(familyOf.get(row!)).toBe(family);
    });
  }
});

describe("docs/issue-codes.md lists the org-chart codes", () => {
  it.each(["org-chart/dotted-self", "org-chart/dotted-redundant"])("%s", (code) => {
    expect(read("docs/issue-codes.md")).toContain(`| \`${code}\` |`);
  });
});

describe("every diagram type has a page in English and Spanish", () => {
  for (const l of langs) {
    describe(`docs/types/<type>${l.suffix}.md`, () => {
      it.each(DIAGRAM_TYPES)("%s page exists and links back", (type) => {
        const file = `docs/types/${type}${l.suffix}.md`;
        expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
        const page = read(file);
        expect(page, `${file} does not link to ${l.readme}`).toContain(`(../../${l.readme})`);
        expect(page, `${file} does not link to its twin`).toContain(`(${type}${l.twin}.md)`);
        expect(page, `${file} lacks trazo example`).toContain(`trazo example ${type}`);
        expect(page, `${file} lacks trazo schema`).toContain(`trazo schema ${type}`);
      });
    });
  }
});

describe("org-chart pages exist before registration is checked", () => {
  it.each(["docs/types/org-chart.md", "docs/types/org-chart.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example org-chart");
  });
});

describe("README family Hierarchies lists wbs", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/wbs.md"],
    ["README_ES.md", "Jerarquías", "docs/types/wbs.es.md"],
  ] as const) {
    it(`${file} lists wbs under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("wbs pages exist", () => {
  it.each(["docs/types/wbs.md", "docs/types/wbs.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example wbs");
  });
});

describe("README family Hierarchies lists attack-tree", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/attack-tree.md"],
    ["README_ES.md", "Jerarquías", "docs/types/attack-tree.es.md"],
  ] as const) {
    it(`${file} lists attack-tree under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("attack-tree pages exist", () => {
  it.each(["docs/types/attack-tree.md", "docs/types/attack-tree.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example attack-tree");
  });
});

describe("README family Hierarchies lists fault-tree", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/fault-tree.md"],
    ["README_ES.md", "Jerarquías", "docs/types/fault-tree.es.md"],
  ] as const) {
    it(`${file} lists fault-tree under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("fault-tree pages exist", () => {
  it.each(["docs/types/fault-tree.md", "docs/types/fault-tree.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example fault-tree");
  });
});

describe("README family Hierarchies lists decision-tree", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/decision-tree.md"],
    ["README_ES.md", "Jerarquías", "docs/types/decision-tree.es.md"],
  ] as const) {
    it(`${file} lists decision-tree under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("decision-tree pages exist", () => {
  it.each(["docs/types/decision-tree.md", "docs/types/decision-tree.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example decision-tree");
  });
});

describe("README family Hierarchies lists document-schema", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/document-schema.md"],
    ["README_ES.md", "Jerarquías", "docs/types/document-schema.es.md"],
  ] as const) {
    it(`${file} lists document-schema under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("document-schema pages exist", () => {
  it.each(["docs/types/document-schema.md", "docs/types/document-schema.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example document-schema");
  });
});

describe("README family Hierarchies lists mind-map", () => {
  for (const [file, family, link] of [
    ["README.md", "Hierarchies", "docs/types/mind-map.md"],
    ["README_ES.md", "Jerarquías", "docs/types/mind-map.es.md"],
  ] as const) {
    it(`${file} lists mind-map under "${family}"`, () => {
      let current = "";
      let found: string | undefined;
      for (const r of read(file)
        .split("\n")
        .filter((r) => r.startsWith("| "))) {
        const cells = r.split("|").map((c) => c.trim());
        if (cells[1]) current = cells[1];
        if ((cells[2] ?? "").includes(`(${link})`)) found = current;
      }
      expect(found, `${file} has no row linking ${link}`).toBe(family);
    });
  }
});

describe("mind-map pages exist", () => {
  it.each(["docs/types/mind-map.md", "docs/types/mind-map.es.md"])("%s", (file) => {
    expect(existsSync(join(root, file)), `${file} is missing`).toBe(true);
    expect(read(file)).toContain("trazo example mind-map");
  });
});
