// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { execSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DIAGRAM_TYPES } from "../../src/model/index.js";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");
const script = join(root, "scripts/gen-skill.mjs");

function split(source: string) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source);
  if (!m) throw new Error("no frontmatter");
  const fields = Object.fromEntries(
    m[1]!.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]),
  );
  return { fields, body: m[2]!.trim() };
}

const skill = split(read("skill/SKILL.md"));

describe("skill/SKILL.md", () => {
  it("has name, a one-line description and license", () => {
    expect(skill.fields.name).toBe("trazo");
    expect(skill.fields.description).toBeTruthy();
    expect(skill.fields.description!.length).toBeLessThanOrEqual(300);
    expect(skill.fields.license).toBe("Apache-2.0");
  });

  it("keeps the body within the token budget", () => {
    expect(skill.body.length).toBeLessThanOrEqual(2000);
    expect(Math.ceil(skill.body.length / 4)).toBeLessThanOrEqual(500);
  });

  it("names the four commands of the workflow", () => {
    for (const c of ["trazo example", "trazo schema", "trazo check", "trazo make"]) {
      expect(skill.body).toContain(c);
    }
  });

  it("starts from the example file and keeps work in the current directory", () => {
    expect(skill.body).toContain("`trazo example <type> > diagram.json`");
    expect(skill.body).toContain("current directory");
    expect(skill.body).toContain("`trazo make <file>`");
  });

  it("tells the agent to draw only what it found in the code, with sources and one level of detail", () => {
    expect(skill.body).toContain("read it first and draw only what you found");
    expect(skill.body).toContain("`source`");
    expect(skill.body).toContain("one level of detail");
    expect(skill.body).toContain("ask the user");
    expect(skill.body).toContain("docs/diagrams/");
  });

  it("only mentions real commands", () => {
    const found = [...skill.body.matchAll(/\btrazo ([a-z]+)/g)].map((m) => m[1]);
    expect(found.length).toBeGreaterThan(0);
    const main = read("src/cli/main.ts");
    const commands = [
      .../const COMMANDS = \[([^\]]*)\]/.exec(main)![1]!.matchAll(/"([a-z]+)"/g),
    ].map((m) => m[1]);
    for (const c of found) {
      expect(commands, `skill/SKILL.md names "trazo ${c}", which src/cli/main.ts lacks`).toContain(
        c,
      );
    }
  });

  it("claims no fixed node threshold and only names issue codes that exist in src", () => {
    expect(skill.body).not.toMatch(/\b\d+ (?:nodes|steps|tables)\b/);
    const src = execSync("git ls-files src", { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f.endsWith(".ts"))
      .map((f) => read(f))
      .join("\n");
    const named = [...skill.body.matchAll(/`([a-z]+\/[a-z-]+)`/g)].map((m) => m[1]!);
    expect(named).toContain("size/large");
    for (const c of named) expect(src, `src lacks issue code ${c}`).toContain(`"${c}"`);
  });

  it("mentions entity-relationship and Chen in the description", () => {
    expect(skill.fields.description).toMatch(/entity-relationship/i);
    expect(skill.fields.description).toMatch(/chen/i);
  });

  it("only names geometry codes that exist", () => {
    const geometry = read("src/check/geometry.ts");
    const codes = [
      "text-overflow",
      "label-overlap",
      "edge-through-node",
      "node-overlap",
      "outside-canvas",
      "outside-group",
    ];
    for (const c of codes) expect(geometry).toContain(`"${c}"`);
    const named =
      skill.body.match(
        /\b(?:text-overflow|label-overlap|edge-through-node|node-overlap|outside-[a-z]+)\b/g,
      ) ?? [];
    expect(named.length).toBeGreaterThan(0);
    for (const c of named) expect(codes).toContain(c);
  });
});

// D9: the skill names the families of the README table and leaves the type list to the CLI, so it
// stops growing with every type. (Replaces the old "skill lists every type" test of docs-type-sync.)
// Only the "Diagram types" table: the README has other tables.
const section = (text: string) => {
  const rest = text.slice(text.search(/\n## (Diagram types|Tipos de diagrama)\n/) + 1);
  return rest.slice(0, rest.indexOf("\n## ", 1));
};
const families = (file: string) => [
  ...new Set(
    section(read(file))
      .split("\n")
      .filter((r) => r.startsWith("| ") && !r.startsWith("| Family") && !r.startsWith("| Familia"))
      .map((r) => r.split("|")[1]!.trim())
      .filter(Boolean),
  ),
];
const named = (text: string) => DIAGRAM_TYPES.filter((t) => new RegExp(`\\b${t}\\b`).test(text));

describe("skill/SKILL.md names families, not types (D9)", () => {
  it("names every family of the README table, Hierarchies included", () => {
    const list = families("README.md");
    expect(list).toContain("Hierarchies");
    for (const family of list)
      expect(skill.body.toLowerCase(), `skill lacks family "${family}"`).toContain(
        family.toLowerCase(),
      );
  });

  it("does not list each type name: fewer than half appear in the body", () => {
    expect(named(skill.body).length).toBeLessThan(DIAGRAM_TYPES.length / 2);
  });

  it("does not put new type names in the description", () => {
    expect(skill.fields.description).not.toMatch(/module-graph|org-chart/);
    expect(skill.fields.description).toMatch(/hierarch/i);
  });

  it("points to the CLI for the type list", () => {
    expect(skill.body).toMatch(/`trazo schema`(?! <type>)/);
  });
});

describe("skill/AGENTS.md", () => {
  it("is wrapped in markers and carries the description and body", () => {
    const agents = read("skill/AGENTS.md");
    expect(
      agents.startsWith(
        "<!-- Generated by scripts/gen-skill.mjs from skill/SKILL.md. Do not edit. -->\n<!-- trazo:start -->\n## trazo\n",
      ),
    ).toBe(true);
    expect(agents.endsWith("<!-- trazo:end -->\n")).toBe(true);
    expect(agents).toContain(skill.fields.description!);
    expect(agents).toContain(skill.body);
    expect(agents).not.toContain("license:");
  });

  function sandbox() {
    const dir = mkdtempSync(join(tmpdir(), "trazo-skill-"));
    mkdirSync(join(dir, "skill"));
    cpSync(join(root, "skill/SKILL.md"), join(dir, "skill/SKILL.md"));
    return dir;
  }
  const run = (cwd: string, ...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });

  it("matches what gen-skill produces", () => {
    const dir = sandbox();
    expect(run(dir).status).toBe(0);
    expect(readFileSync(join(dir, "skill/AGENTS.md"), "utf8").replace(/\r\n/g, "\n")).toBe(
      read("skill/AGENTS.md"),
    );
    const check = run(dir, "--check");
    expect(check.status).toBe(0);
    expect(check.stderr).toBe("");
  });

  it("--check fails with a clear message when the file is stale", () => {
    const dir = sandbox();
    run(dir);
    writeFileSync(join(dir, "skill/AGENTS.md"), "stale\n");
    const check = run(dir, "--check");
    expect(check.status).toBe(1);
    expect(check.stderr).toContain("skill/AGENTS.md is out of date; run npm run gen");
  });

  it("rejects a SKILL.md without frontmatter", () => {
    const dir = sandbox();
    writeFileSync(join(dir, "skill/SKILL.md"), "no frontmatter\n");
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("error: skill/SKILL.md has no frontmatter");
  });
});
