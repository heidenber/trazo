// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const BIN = resolve("dist/cli/main.js");
const TAIL = 'run "trazo --help" for usage\n';
const SKILL = readFileSync(resolve("skill/SKILL.md"), "utf8");

let cwd: string;
let home: string;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "trazo-doctor-cwd-"));
  home = mkdtempSync(join(tmpdir(), "trazo-doctor-home-"));
});
afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
});

function run(args: string[]) {
  const r = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const put = (base: string, rel: string[], text: string) => {
  const file = join(base, ...rel, "trazo", "SKILL.md");
  mkdirSync(join(base, ...rel, "trazo"), { recursive: true });
  writeFileSync(file, text);
  return file;
};
const nodeLine = `ok    node: ${process.versions.node}`;

describe("trazo doctor", () => {
  it("clean setup: every check ok, exit 0", () => {
    expect(run(["doctor"])).toEqual({
      code: 0,
      stdout: `${nodeLine}\nok    config: none\nok    themes: light, dark, lagoon, dusk meet WCAG AA\nok    skill: none installed\n`,
      stderr: "",
    });
  });

  it("valid config is ok and its roles are checked", () => {
    writeFileSync(join(cwd, ".trazo.json"), '{"theme":"dusk"}');
    expect(run(["doctor"]).stdout).toContain("ok    config: .trazo.json (theme dusk)\n");
  });

  it("broken config: fail, exit 1, themes still checked", () => {
    writeFileSync(join(cwd, ".trazo.json"), '{"colour":1}');
    const r = run(["doctor"]);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain('fail  config: .trazo.json: unknown key "colour"');
    expect(r.stdout).toContain("ok    themes:");
  });

  it("current skill is ok; stale skill warns with the fix and still exits 0", () => {
    put(home, [".claude", "skills"], SKILL);
    expect(run(["doctor"]).stdout).toContain("ok    skill: 1 installed, up to date\n");
    const stale = put(cwd, [".cursor", "skills"], "old");
    const r = run(["doctor"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain(
      `warn  skill: stale copy at ${stale} → run "trazo skill install --agent cursor --scope project"\n`,
    );
  });

  it("--json prints one line; fail makes ok false", () => {
    const good = run(["doctor", "--json"]);
    expect(good.code).toBe(0);
    expect(JSON.parse(good.stdout)).toEqual({
      ok: true,
      checks: [
        { id: "node", status: "ok", message: process.versions.node },
        { id: "config", status: "ok", message: "none" },
        { id: "themes", status: "ok", message: "light, dark, lagoon, dusk meet WCAG AA" },
        { id: "skill", status: "ok", message: "none installed" },
      ],
    });
    expect(good.stdout.trim().split("\n")).toHaveLength(1);
    writeFileSync(join(cwd, ".trazo.json"), "{");
    const bad = run(["doctor", "--json"]);
    expect(bad.code).toBe(1);
    expect(JSON.parse(bad.stdout).ok).toBe(false);
  });

  it.each([
    [["doctor", "x"], 'unexpected argument "x"'],
    [["doctor", "--out", "a"], 'option "--out" only applies to make'],
    [["doctor", "--theme", "dark"], 'option "--theme" only applies to make'],
    [["doctor", "--agent", "claude"], 'option "--agent" only applies to skill install'],
    [["doctor", "--scope", "user"], 'option "--scope" only applies to skill install'],
  ])("usage error %j", (args, message) => {
    expect(run(args)).toEqual({ code: 2, stdout: "", stderr: `error: ${message}\n${TAIL}` });
  });

  it("suggests doctor for a typo; existing typos still resolve", () => {
    expect(run(["docter"]).stderr).toBe(
      `error: unknown command "docter" (did you mean "doctor"?)\n${TAIL}`,
    );
    expect(run(["mak"]).stderr).toBe(
      `error: unknown command "mak" (did you mean "make"?)\n${TAIL}`,
    );
  });
});
