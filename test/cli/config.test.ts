// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const BIN = resolve("dist/cli/main.js");
const TAIL = 'run "trazo --help" for usage\n';
const diagram = {
  type: "architecture",
  title: "T",
  nodes: [{ id: "a" }, { id: "b" }],
  edges: ["a -> b"],
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "trazo-config-"));
  writeFileSync(join(dir, "d.json"), JSON.stringify(diagram));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const config = (value: unknown) =>
  writeFileSync(
    join(dir, ".trazo.json"),
    typeof value === "string" ? value : JSON.stringify(value),
  );
function run(args: string[]) {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const html = () => readFileSync(join(dir, "d.html"), "utf8");

describe(".trazo.json", () => {
  it("without a file, output is the default light theme", () => {
    expect(run(["make", "d.json"]).code).toBe(0);
    expect(html()).toContain('data-theme="light"');
    expect(run(["check", "d.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
  });

  it("config theme applies", () => {
    config({ theme: "dusk" });
    expect(run(["make", "d.json"]).code).toBe(0);
    expect(html()).toContain('data-theme="dusk"');
  });

  it("the diagram theme beats the config theme", () => {
    config({ theme: "dusk" });
    writeFileSync(join(dir, "d.json"), JSON.stringify({ ...diagram, theme: "lagoon" }));
    run(["make", "d.json"]);
    expect(html()).toContain('data-theme="lagoon"');
  });

  it("--theme beats the diagram and the config", () => {
    config({ theme: "dusk" });
    writeFileSync(join(dir, "d.json"), JSON.stringify({ ...diagram, theme: "lagoon" }));
    run(["make", "d.json", "--theme", "dark"]);
    expect(html()).toContain('data-theme="dark"');
  });

  it("a role override shows in the output", () => {
    config({ themes: { light: { accent: "#123456" } } });
    expect(run(["make", "d.json"]).code).toBe(0);
    expect(html()).toContain("--t-accent: #123456;");
  });

  it("schema, example and --help ignore a broken file", () => {
    config("{ nope");
    expect(run(["schema", "erd"]).code).toBe(0);
    expect(run(["example", "erd"]).code).toBe(0);
    expect(run(["--help"]).code).toBe(0);
  });

  const bad: [string, unknown, string][] = [
    ["bad JSON", "{ nope", `.trazo.json: invalid JSON (`],
    ["not an object", "[]", ".trazo.json: must be a JSON object"],
    ["unknown key", { colour: 1 }, '.trazo.json: unknown key "colour"'],
    [
      "bad theme",
      { theme: "blue" },
      '.trazo.json: theme: invalid "blue" (use light, dark, lagoon or dusk)',
    ],
    [
      "unknown theme",
      { themes: { blue: { accent: "#000000" } } },
      '.trazo.json: themes.blue: unknown theme "blue"',
    ],
    [
      "unknown role",
      { themes: { dusk: { colour: "#000000" } } },
      '.trazo.json: themes.dusk.colour: unknown role "colour"',
    ],
    [
      "bad hex",
      { themes: { dusk: { accent: "red" } } },
      '.trazo.json: themes.dusk.accent: invalid color "red"',
    ],
    [
      "roles not an object",
      { themes: { dusk: "x" } },
      ".trazo.json: themes.dusk: must be an object of roles",
    ],
    [
      "low contrast",
      { themes: { light: { text: "#eeeeee" } } },
      ".trazo.json: themes.light.text: ",
    ],
  ];
  for (const command of ["make", "check"]) {
    for (const [name, value, message] of bad) {
      it(`${command}: ${name} exits 2 and writes nothing`, () => {
        config(value);
        const r = run([command, "d.json"]);
        expect(r.code).toBe(2);
        expect(r.stdout).toBe("");
        expect(r.stderr.startsWith(`error: ${message}`)).toBe(true);
        expect(r.stderr.endsWith(`\n${TAIL}`)).toBe(true);
        expect(r.stderr.split("\n")).toHaveLength(3);
        expect(existsSync(join(dir, "d.html"))).toBe(false);
      });
    }
  }
});
