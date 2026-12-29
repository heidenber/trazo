// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DIAGRAM_TYPES } from "../../src/model/index.js";
import { REFERENCE } from "../../src/cli/reference.js";

const BIN = resolve("dist/cli/main.js");
const USAGE_TAIL = 'run "trazo --help" for usage\n';

const valid = {
  type: "architecture",
  title: "Tiny",
  nodes: [{ id: "a" }, { id: "b" }],
  edges: ["a -> b"],
};
const withWarning = { ...valid, edges: ["a -> b", "a -> b"] };
const invalid = { ...valid, edges: ["a -> zz"] };
const INVALID_STDERR = 'error  edges[0].to: unknown node "zz"\n';
const WARNING_LINE = "warn   edges[1]: same as edges[0]\n";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "trazo-cli-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function run(args: string[], input?: string | Buffer) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd: dir,
    encoding: "utf8",
    ...(input === undefined ? {} : { input }),
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function write(name: string, value: unknown): string {
  const path = join(dir, name);
  writeFileSync(
    path,
    typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value),
  );
  return path;
}

const usageError = (message: string) => `error: ${message}\n${USAGE_TAIL}`;

describe("make", () => {
  it("writes html next to the input and prints the absolute path", () => {
    write("d.json", valid);
    const r = run(["make", "d.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "d.html")}\n`, stderr: "" });
    expect(readFileSync(join(dir, "d.html"), "utf8").startsWith("<!doctype html>")).toBe(true);
  });

  it("keeps the input's directory for the default output", () => {
    mkdirSync(join(dir, "sub"));
    write("sub/checkout.json", valid);
    const r = run(["make", "sub/checkout.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "sub", "checkout.html")}\n`, stderr: "" });
    expect(existsSync(join(dir, "sub", "checkout.html"))).toBe(true);
  });

  it("honours -o and --out", () => {
    write("d.json", valid);
    expect(run(["make", "d.json", "-o", "x.html"])).toEqual({
      code: 0,
      stdout: `${join(dir, "x.html")}\n`,
      stderr: "",
    });
    expect(run(["make", "d.json", "--out", "y.html"]).stdout).toBe(`${join(dir, "y.html")}\n`);
    expect(existsSync(join(dir, "d.html"))).toBe(false);
    expect(existsSync(join(dir, "y.html"))).toBe(true);
  });

  it("writes html to stdout with -o -", () => {
    write("d.json", valid);
    const r = run(["make", "d.json", "-o", "-"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout.startsWith("<!doctype html>")).toBe(true);
    expect(existsSync(join(dir, "d.html"))).toBe(false);
  });

  it.each(["light", "dark", "lagoon", "dusk"])("applies --theme %s", (theme) => {
    write("d.json", valid);
    const r = run(["make", "d.json", "--theme", theme]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(readFileSync(join(dir, "d.html"), "utf8")).toContain(`data-theme="${theme}"`);
  });

  it("lists the four themes in the help text", () => {
    const r = run(["--help"]);
    expect(r.stdout).toContain("[--theme light|dark|lagoon|dusk]");
    expect(r.stdout).toContain("light, dark, lagoon or dusk; overrides the diagram's theme");
  });

  it("reads stdin and writes html to stdout", () => {
    const r = run(["make", "-"], JSON.stringify(valid));
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout.startsWith("<!doctype html>")).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("reports an output that cannot be written and leaves no temp file", () => {
    write("d.json", valid);
    write("blocker", "i am a file");
    const r = run(["make", "d.json", "-o", "blocker/x.html"]);
    // mkdir under a regular file fails with EEXIST on Windows and ENOTDIR elsewhere
    const cause = /\((E[A-Z]+)\)/.exec(r.stderr)?.[1];
    expect(["EEXIST", "ENOTDIR"]).toContain(cause);
    expect(r).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError(`cannot write "blocker/x.html" (${cause})`),
    });
    expect(readdirSync(dir).filter((f) => f.includes(".tmp-"))).toEqual([]);
  });

  it("reads stdin and honours -o", () => {
    const r = run(["make", "-", "-o", "s.html"], JSON.stringify(valid));
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "s.html")}\n`, stderr: "" });
    expect(existsSync(join(dir, "s.html"))).toBe(true);
  });

  it("prints warnings to stderr and still succeeds", () => {
    write("d.json", withWarning);
    const r = run(["make", "d.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "d.html")}\n`, stderr: WARNING_LINE });
  });

  it("rejects an invalid diagram without creating the output", () => {
    write("d.json", invalid);
    const r = run(["make", "d.json"]);
    expect(r).toEqual({ code: 1, stdout: "", stderr: INVALID_STDERR });
    expect(existsSync(join(dir, "d.html"))).toBe(false);
  });

  it("leaves an existing output byte-identical on invalid input", () => {
    write("d.json", invalid);
    const out = write("d.html", "previous contents");
    const r = run(["make", "d.json"]);
    expect(r).toEqual({ code: 1, stdout: "", stderr: INVALID_STDERR });
    expect(readFileSync(out, "utf8")).toBe("previous contents");
  });

  it("reports invalid JSON with line and column", () => {
    write("d.json", '{"type": }');
    const r = run(["make", "d.json"]);
    expect(r).toEqual({
      code: 1,
      stdout: "",
      stderr:
        "error  $: invalid JSON at line 1, column 10 → look for a trailing comma, a missing quote or an unescaped character there\n",
    });
  });

  it("prints a json success line", () => {
    write("d.json", valid);
    const r = run(["make", "d.json", "--json"]);
    expect(r).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ ok: true, output: join(dir, "d.html"), issues: [] })}\n`,
      stderr: "",
    });
  });

  it("includes warnings in the json success line", () => {
    write("d.json", withWarning);
    const r = run(["make", "d.json", "--json"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    const line = JSON.parse(r.stdout) as { ok: boolean; issues: { code: string }[] };
    expect(line.ok).toBe(true);
    expect(line.issues.map((i) => i.code)).toEqual(["edge/duplicate"]);
  });

  it("prints a json failure line", () => {
    write("d.json", invalid);
    const r = run(["make", "d.json", "--json"]);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("");
    expect(r.stdout.endsWith("\n")).toBe(true);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      issues: [
        {
          severity: "error",
          code: "ref/unknown-node",
          path: "edges[0].to",
          message: 'unknown node "zz"',
        },
      ],
    });
    expect(existsSync(join(dir, "d.html"))).toBe(false);
  });

  it("rejects --json when html goes to stdout", () => {
    write("d.json", valid);
    expect(run(["make", "d.json", "-o", "-", "--json"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError("--json cannot be combined with html on stdout"),
    });
  });
});

const utf16le = (text: string) =>
  Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
const utf16be = (text: string) =>
  Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, "utf16le").swap16()]);
const utf8bom = (text: string) =>
  Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text, "utf8")]);

describe("check", () => {
  const ok = { code: 0, stdout: "ok\n", stderr: "" };
  const text = JSON.stringify(valid);

  it.each([
    ["UTF-16LE", utf16le],
    ["UTF-16BE", utf16be],
    ["UTF-8", utf8bom],
  ])("reads a %s file with a BOM", (_name, encode) => {
    write("d.json", encode(text));
    expect(run(["check", "d.json"])).toEqual(ok);
  });

  it("reads UTF-16LE with a BOM from stdin", () => {
    expect(run(["check", "-"], utf16le(text))).toEqual(ok);
  });

  it("make gives the same html for a UTF-16LE input as for UTF-8", () => {
    write("a.json", text);
    write("b.json", utf16le(text));
    expect(run(["make", "a.json", "-o", "a.html"]).code).toBe(0);
    expect(run(["make", "b.json", "-o", "b.html"]).code).toBe(0);
    expect(readFileSync(join(dir, "b.html")).equals(readFileSync(join(dir, "a.html")))).toBe(true);
  });

  it("prints ok and writes nothing", () => {
    write("d.json", valid);
    expect(run(["check", "d.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(existsSync(join(dir, "d.html"))).toBe(false);
  });

  it("reads stdin", () => {
    expect(run(["check", "-"], JSON.stringify(valid))).toEqual({
      code: 0,
      stdout: "ok\n",
      stderr: "",
    });
  });

  it("prints warnings to stderr", () => {
    write("d.json", withWarning);
    expect(run(["check", "d.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: WARNING_LINE });
  });

  it("reports an invalid diagram", () => {
    write("d.json", invalid);
    expect(run(["check", "d.json"])).toEqual({ code: 1, stdout: "", stderr: INVALID_STDERR });
  });

  it("prints json shapes", () => {
    write("ok.json", valid);
    write("bad.json", invalid);
    expect(run(["check", "ok.json", "--json"])).toEqual({
      code: 0,
      stdout: '{"ok":true,"issues":[]}\n',
      stderr: "",
    });
    const bad = run(["check", "bad.json", "--json"]);
    expect(bad.code).toBe(1);
    expect(bad.stderr).toBe("");
    expect((JSON.parse(bad.stdout) as { ok: boolean }).ok).toBe(false);
  });

  it("adds data to size/large in json and leaves plain text unchanged", () => {
    const big = {
      ...valid,
      nodes: Array.from({ length: 61 }, (_, i) => ({ id: `n${i}` })),
      edges: [],
    };
    write("big.json", big);
    const hint = "diagrams read best under 60 nodes; consider splitting by area";
    expect(run(["check", "big.json", "--json"])).toEqual({
      code: 0,
      stdout: `${JSON.stringify({
        ok: true,
        issues: [
          {
            severity: "warning",
            code: "size/large",
            path: "nodes",
            message: "61 nodes",
            hint,
            data: { metric: "nodes", actual: 61, limit: 60 },
          },
        ],
      })}\n`,
      stderr: "",
    });
    expect(run(["check", "big.json"])).toEqual({
      code: 0,
      stdout: "ok\n",
      stderr: `warn   nodes: 61 nodes → ${hint}\n`,
    });
  });
});

describe("usage errors", () => {
  it("suggests a command", () => {
    expect(run(["mkae", "d.json"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown command "mkae" (did you mean "make"?)'),
    });
  });

  it("reports an unknown command without a suggestion", () => {
    expect(run(["zzzzzz"]).stderr).toBe(usageError('unknown command "zzzzzz"'));
  });

  it("reports a missing input", () => {
    expect(run(["make"])).toEqual({ code: 2, stdout: "", stderr: usageError("missing <input>") });
    expect(run([])).toEqual({ code: 2, stdout: "", stderr: usageError("missing command") });
  });

  it("reports an unknown option", () => {
    const r = run(["make", "d.json", "--bogus"]);
    expect(r.code).toBe(2);
    expect(r.stdout).toBe("");
    expect(r.stderr).toBe(usageError('unknown option "--bogus"'));
  });

  it("suggests the closest long option", () => {
    expect(run(["make", "d.json", "--output", "x.html"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown option "--output" (did you mean "--out"?)'),
    });
  });

  it("suggests make when the first argument looks like a file", () => {
    for (const name of ["x.json", "X.JSON", "dir/x", "dir\\x"]) {
      expect(run([name])).toEqual({
        code: 2,
        stdout: "",
        stderr: usageError(`unknown command "${name}" (did you mean "trazo make ${name}"?)`),
      });
    }
  });

  it("reports a bad theme", () => {
    write("d.json", valid);
    expect(run(["make", "d.json", "--theme", "blue"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('invalid --theme "blue" (use light, dark, lagoon or dusk)'),
    });
  });

  it("reports a missing file", () => {
    expect(run(["make", "nope.json"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('cannot read "nope.json"'),
    });
  });
});

describe("--help and --version", () => {
  it("prints usage for --help and -h", () => {
    for (const flag of ["--help", "-h"]) {
      const r = run([flag]);
      expect(r.code).toBe(0);
      expect(r.stderr).toBe("");
      for (const word of ["trazo make", "trazo check", "--out", "--theme", "--json", "--version"]) {
        expect(r.stdout).toContain(word);
      }
      expect(
        r.stdout.endsWith(
          "\nFind trazo useful? Star it on GitHub: https://github.com/heidenber/trazo\n",
        ),
      ).toBe(true);
    }
  });

  it("prints the version from package.json", () => {
    const { version } = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as {
      version: string;
    };
    for (const flag of ["--version", "-v"]) {
      expect(run([flag])).toEqual({ code: 0, stdout: `${version}\n`, stderr: "" });
    }
  });
});

describe("workflow diagrams", () => {
  const flow = {
    type: "workflow",
    title: "Tiny flow",
    steps: [
      { id: "a", kind: "start" },
      { id: "b", label: "Ok?", kind: "decision" },
      { id: "c", kind: "end" },
    ],
    edges: ["a -> b", "b -> c: yes"],
  };

  it("makes html for a workflow", () => {
    write("f.json", {
      ...flow,
      steps: [...flow.steps, { id: "d", kind: "end" }],
      edges: ["a -> b", "b -> c: yes", "b -> d: no"],
    });
    const r = run(["make", "f.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "f.html")}\n`, stderr: "" });
    expect(readFileSync(join(dir, "f.html"), "utf8")).toContain("t-shape-diamond");
  });

  it("rejects a decision with one outgoing edge", () => {
    write("f.json", flow);
    const r = run(["make", "f.json"]);
    expect(r).toEqual({
      code: 1,
      stdout: "",
      stderr: "error  steps[1]: decision needs at least 2 outgoing edges (has 1)\n",
    });
    expect(existsSync(join(dir, "f.html"))).toBe(false);
  });

  it("suggests workflow for a misspelt type", () => {
    write("f.json", { ...flow, type: "workflwo" });
    const r = run(["make", "f.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('"workflow"');
    expect(existsSync(join(dir, "f.html"))).toBe(false);
  });
});

describe("erd diagrams", () => {
  const schema = {
    type: "erd",
    title: "Tiny schema",
    tables: [
      { id: "users", columns: ["id uuid pk"] },
      { id: "orders", columns: ["id uuid pk", "user_id uuid fk users.id"] },
    ],
  };

  it("makes html for an erd", () => {
    write("s.json", schema);
    const r = run(["make", "s.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "s.html")}\n`, stderr: "" });
    const html = readFileSync(join(dir, "s.html"), "utf8");
    expect(html).toContain("t-shape-table");
    expect(html).toContain("url(#t-end-zero-or-many)");
  });

  it("rejects an fk to an unknown column with a suggestion", () => {
    write("s.json", {
      ...schema,
      tables: [
        schema.tables[0],
        { id: "orders", columns: ["id uuid pk", "user_id uuid fk users.idd"] },
      ],
    });
    const r = run(["make", "s.json"]);
    expect(r).toEqual({
      code: 1,
      stdout: "",
      stderr:
        'error  tables[1].columns[1]: unknown column "users.idd" → did you mean "users.id"?\n',
    });
    expect(existsSync(join(dir, "s.html"))).toBe(false);
  });
});

describe("sequence diagrams", () => {
  const talk = {
    type: "sequence",
    title: "Tiny talk",
    participants: [{ id: "api" }, { id: "pg", kind: "database" }],
    messages: ["api -> pg: SELECT", "pg --> api: rows"],
  };

  it("makes html for a sequence", () => {
    write("q.json", talk);
    const r = run(["make", "q.json"]);
    expect(r).toEqual({ code: 0, stdout: `${join(dir, "q.html")}\n`, stderr: "" });
    const html = readFileSync(join(dir, "q.html"), "utf8");
    expect(html).toContain("t-lifeline");
    expect(html).toContain("url(#t-arrowhead-open-");
  });

  it("rejects a message to an unknown participant with a suggestion", () => {
    write("q.json", { ...talk, messages: ["api -> pgg: SELECT"] });
    const r = run(["make", "q.json"]);
    expect(r).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  messages[0]: unknown participant "pgg" \u2192 did you mean "pg"?\n',
    });
    expect(existsSync(join(dir, "q.html"))).toBe(false);
  });
});

const TYPES = DIAGRAM_TYPES;

describe("schema", () => {
  it.each(TYPES)("prints the reference for %s", (type) => {
    expect(run(["schema", type])).toEqual({ code: 0, stdout: REFERENCE[type], stderr: "" });
  });

  it.each([
    [["schema", "erd", "x"], 'unexpected argument "x"'],
    [["schema", "erd", "--out", "a"], 'option "--out" only applies to make'],
    [["schema", "erd", "--theme", "dark"], 'option "--theme" only applies to make'],
    [["schema", "erd", "--json"], 'option "--json" only applies to make and check'],
    [["schema", "erdd"], 'unknown type "erdd" (did you mean "erd"?)'],
    [["schema", "foo"], `unknown type "foo" (use one of: ${DIAGRAM_TYPES.join(", ")})`],
  ])("rejects %j", (args, message) => {
    expect(run(args)).toEqual({ code: 2, stdout: "", stderr: usageError(message) });
  });
});

describe("example", () => {
  it.each(TYPES)("prints examples/%s.json byte for byte", (type) => {
    const expected = readFileSync(resolve(`examples/${type}.json`), "utf8");
    expect(run(["example", type])).toEqual({ code: 0, stdout: expected, stderr: "" });
  });

  it.each([
    [["example"], "missing <type>"],
    [["example", "erd", "x"], 'unexpected argument "x"'],
    [["example", "erd", "--out", "a"], 'option "--out" only applies to make'],
    [["example", "erd", "--json"], 'option "--json" only applies to make and check'],
    [["example", "foo"], `unknown type "foo" (use one of: ${DIAGRAM_TYPES.join(", ")})`],
  ])("rejects %j", (args, message) => {
    expect(run(args)).toEqual({ code: 2, stdout: "", stderr: usageError(message) });
  });

  it("pipes into make", () => {
    const example = run(["example", "erd"]).stdout;
    const r = run(["make", "-", "-o", "-"], example);
    expect(r.code).toBe(0);
    expect(r.stdout.startsWith("<!doctype html>")).toBe(true);
  });

  it("lists the new commands in help and still suggests for typos", () => {
    const help = run(["--help"]).stdout;
    expect(help).toContain("  trazo schema [<type>]\n");
    expect(help).toContain("  trazo example <type>\n");
    expect(run(["schem"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown command "schem" (did you mean "schema"?)'),
    });
    expect(run(["mkae", "x"]).stderr).toBe(
      usageError('unknown command "mkae" (did you mean "make"?)'),
    );
  });

  it("keeps check behavior unchanged", () => {
    write("w.json", withWarning);
    expect(run(["check", "w.json", "--json"]).stdout.startsWith('{"ok":true')).toBe(true);
    expect(run(["check", "w.json", "--out", "x"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('option "--out" only applies to make'),
    });
    expect(run(["check"])).toEqual({ code: 2, stdout: "", stderr: usageError("missing <input>") });
  });
});

describe("skill install", () => {
  const SKILL = readFileSync(resolve("skill/SKILL.md"), "utf8");
  const TARGETS = {
    claude: [".claude", "skills", "trazo", "SKILL.md"],
    pi: [".pi", "agent", "skills", "trazo", "SKILL.md"],
    codex: [".agents", "skills", "trazo", "SKILL.md"],
    cursor: [".cursor", "skills", "trazo", "SKILL.md"],
    cline: [".cline", "skills", "trazo", "SKILL.md"],
    copilot: [".copilot", "skills", "trazo", "SKILL.md"],
    gemini: [".gemini", "skills", "trazo", "SKILL.md"],
    opencode: [".config", "opencode", "skills", "trazo", "SKILL.md"],
  } as const;
  const PROJECT_TARGETS = {
    claude: [".claude", "skills", "trazo", "SKILL.md"],
    pi: [".pi", "skills", "trazo", "SKILL.md"],
    codex: [".agents", "skills", "trazo", "SKILL.md"],
    cursor: [".cursor", "skills", "trazo", "SKILL.md"],
    cline: [".cline", "skills", "trazo", "SKILL.md"],
    copilot: [".github", "skills", "trazo", "SKILL.md"],
    gemini: [".gemini", "skills", "trazo", "SKILL.md"],
    opencode: [".opencode", "skills", "trazo", "SKILL.md"],
  } as const;

  function runHome(args: string[]) {
    const home = join(dir, "home");
    mkdirSync(home, { recursive: true });
    const result = spawnSync(process.execPath, [BIN, ...args], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, HOME: home, USERPROFILE: home },
    });
    return { home, code: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  it("copies SKILL.md to each agent's location and reports installed", () => {
    for (const [agent, parts] of Object.entries(TARGETS)) {
      const r = runHome(["skill", "install", "--agent", agent]);
      const target = join(r.home, ...parts);
      expect({ code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
        code: 0,
        stdout: `installed ${target}\n`,
        stderr: "",
      });
      expect(readFileSync(target, "utf8")).toBe(SKILL);
    }
  });

  it("--scope project writes under the current directory for every agent", () => {
    for (const [agent, parts] of Object.entries(PROJECT_TARGETS)) {
      const r = runHome(["skill", "install", "--agent", agent, "--scope", "project"]);
      const target = join(dir, ...parts);
      expect({ code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
        code: 0,
        stdout: `installed ${target}\n`,
        stderr: "",
      });
      expect(readFileSync(target, "utf8")).toBe(SKILL);
      expect(readdirSync(r.home)).toEqual([]);
      rmSync(join(dir, parts[0]), { recursive: true });
    }
  });

  it("--scope user is the same as the default", () => {
    const r = runHome(["skill", "install", "--agent", "gemini", "--scope", "user"]);
    expect(r.stdout).toBe(`installed ${join(r.home, ...TARGETS.gemini)}\n`);
  });

  it("reports updated on a second project install", () => {
    const args = ["skill", "install", "--agent", "cursor", "--scope", "project"];
    runHome(args);
    const r = runHome(args);
    expect({ code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
      code: 0,
      stdout: `updated ${join(dir, ...PROJECT_TARGETS.cursor)}\n`,
      stderr: "",
    });
  });

  it("rejects a bad --scope and writes nothing", () => {
    for (const [scope, message] of [
      ["projct", 'unknown scope "projct" (did you mean "project"?)'],
      ["zzzz", 'unknown scope "zzzz" (use one of: user, project)'],
    ] as const) {
      const r = runHome(["skill", "install", "--agent", "pi", "--scope", scope]);
      expect({ code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
        code: 2,
        stdout: "",
        stderr: usageError(message),
      });
      expect(readdirSync(r.home)).toEqual([]);
      expect(existsSync(join(dir, ".pi"))).toBe(false);
    }
  });

  it("rejects --scope outside skill install", () => {
    expect(run(["make", write("in.json", valid), "--scope", "user"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('option "--scope" only applies to skill install'),
    });
  });

  it("overwrites an existing copy and reports updated", () => {
    runHome(["skill", "install", "--agent", "claude"]);
    const target = join(dir, "home", ...TARGETS.claude);
    writeFileSync(target, "old");
    const r = runHome(["skill", "install", "--agent", "claude"]);
    expect({ code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
      code: 0,
      stdout: `updated ${target}\n`,
      stderr: "",
    });
    expect(readFileSync(target, "utf8")).toBe(SKILL);
  });

  it("rejects bad usage and writes nothing", () => {
    const cases: [string[], string][] = [
      [
        ["skill", "install"],
        "missing --agent (use one of: claude, pi, codex, cursor, cline, copilot, gemini, opencode)",
      ],
      [["skill", "install", "--agent", "claud"], 'unknown agent "claud" (did you mean "claude"?)'],
      [
        ["skill", "install", "--agent", "zzzz"],
        'unknown agent "zzzz" (use one of: claude, pi, codex, cursor, cline, copilot, gemini, opencode)',
      ],
      [["skill"], "missing <action> (use install)"],
      [
        ["skill", "instal", "--agent", "pi"],
        'unknown skill action "instal" (did you mean "install"?)',
      ],
      [["skill", "install", "extra", "--agent", "pi"], 'unexpected argument "extra"'],
      [
        ["skill", "install", "--agent", "pi", "--json"],
        'option "--json" only applies to make and check',
      ],
      [["skill", "install", "--agent", "pi", "--out", "x"], 'option "--out" only applies to make'],
      [
        ["skill", "install", "--agent", "pi", "--theme", "dark"],
        'option "--theme" only applies to make',
      ],
    ];
    for (const [args, message] of cases) {
      const r = runHome(args);
      expect({ args, code: r.code, stdout: r.stdout, stderr: r.stderr }).toEqual({
        args,
        code: 2,
        stdout: "",
        stderr: usageError(message),
      });
      expect(readdirSync(r.home)).toEqual([]);
    }
  });

  it("names the path when the skill cannot be written", () => {
    const home = join(dir, "home");
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, ".claude"), "not a directory");
    const r = runHome(["skill", "install", "--agent", "claude"]);
    expect(r.code).toBe(2);
    expect(r.stdout).toBe("");
    const prefix = `error: cannot write "${join(home, ...TARGETS.claude)}" (`;
    expect(r.stderr.startsWith(prefix)).toBe(true);
    expect(r.stderr.slice(prefix.length)).toMatch(/^E[A-Z]+\)\n/);
    expect(r.stderr.endsWith(USAGE_TAIL)).toBe(true);
  });

  it("names the bundled skill when the package lacks it and writes nothing", () => {
    // A copy of the built package without skill/: dist plus the real dependencies.
    const pkg = join(dir, "pkg");
    cpSync(resolve("dist"), join(pkg, "dist"), { recursive: true });
    cpSync(resolve("package.json"), join(pkg, "package.json"));
    const link = join(pkg, "node_modules");
    symlinkSync(resolve("node_modules"), link, "junction");
    const home = join(dir, "home");
    mkdirSync(home, { recursive: true });
    let result;
    try {
      result = spawnSync(
        process.execPath,
        [join(pkg, "dist", "cli", "main.js"), "skill", "install", "--agent", "pi"],
        { cwd: dir, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } },
      );
    } finally {
      unlinkSync(link); // drop the link first so cleanup never reaches the real node_modules
    }
    expect({ code: result.status, stdout: result.stdout, stderr: result.stderr }).toEqual({
      code: 3,
      stdout: "",
      stderr: `error: internal: cannot read the bundled skill "${join(pkg, "skill", "SKILL.md")}" (ENOENT); reinstall @heidenber/trazo\n`,
    });
    expect(readdirSync(home)).toEqual([]);
  });

  it("rejects --agent outside skill install", () => {
    const input = write("in.json", valid);
    for (const args of [
      ["make", input, "--agent", "pi"],
      ["check", input, "--agent", "pi"],
      ["schema", "erd", "--agent", "pi"],
      ["example", "erd", "--agent", "pi"],
    ]) {
      expect(run(args)).toEqual({
        code: 2,
        stdout: "",
        stderr: usageError('option "--agent" only applies to skill install'),
      });
    }
  });

  it("lists skill install in --help", () => {
    expect(run(["--help"]).stdout).toContain(
      "trazo skill install --agent claude|pi|codex|cursor|cline|copilot|gemini|opencode [--scope user|project]",
    );
  });
});

describe("component", () => {
  const example = () => JSON.parse(run(["example", "component"]).stdout);

  it("checks and makes the example", () => {
    write("c.json", example());
    expect(run(["check", "c.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "c.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "c.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "c.html"), "utf8")).toContain("t-port-provided");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.links = ["orders -> ordersdbb: SQL"];
    write("c.json", broken);
    expect(run(["make", "c.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  links[0].to: unknown component "ordersdbb" \u2192 did you mean "ordersdb"?\n',
    });
    expect(existsSync(join(dir, "c.html"))).toBe(false);
  });

  it("suggests component for a typo", () => {
    expect(run(["example", "componnet"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown type "componnet" (did you mean "component"?)'),
    });
  });
});

describe("deployment", () => {
  const example = () => JSON.parse(run(["example", "deployment"]).stdout);

  it("checks and makes the example", () => {
    write("d.json", example());
    expect(run(["check", "d.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "d.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "d.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "d.html"), "utf8")).toContain("t-dnode");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.links = ["tomcat -> pgg: JDBC"];
    write("d.json", broken);
    expect(run(["make", "d.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  links[0].to: unknown node "pgg" \u2192 did you mean "pg"?\n',
    });
    expect(existsSync(join(dir, "d.html"))).toBe(false);
  });

  it("prints the reference with trazo schema deployment", () => {
    const r = run(["schema", "deployment"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^deployment: /);
  });
});

describe("use-case", () => {
  const example = () => JSON.parse(run(["example", "use-case"]).stdout);

  it("checks and makes the example", () => {
    write("u.json", example());
    expect(run(["check", "u.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "u.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "u.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "u.html"), "utf8")).toContain("t-usecase");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.actors[0].uses = ["browse", "chekout"];
    write("u.json", broken);
    expect(run(["make", "u.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  actors[0].uses[1]: unknown use case "chekout" → did you mean "checkout"?\n',
    });
    expect(existsSync(join(dir, "u.html"))).toBe(false);
  });

  it("prints the reference with trazo schema use-case", () => {
    const r = run(["schema", "use-case"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^use-case: /);
  });

  it("suggests use-case for a typo", () => {
    expect(run(["example", "usecase"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown type "usecase" (did you mean "use-case"?)'),
    });
  });
});

describe("package", () => {
  const example = () => JSON.parse(run(["example", "package"]).stdout);

  it("checks and makes the example", () => {
    write("p.json", example());
    expect(run(["check", "p.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "p.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "p.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "p.html"), "utf8")).toContain("t-pkg-tab");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.packages[2].dependsOn = ["billng"];
    write("p.json", broken);
    expect(run(["make", "p.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr:
        'error  packages[2].dependsOn[0]: unknown package "billng" → did you mean "billing"?\n',
    });
    expect(existsSync(join(dir, "p.html"))).toBe(false);
  });

  it("prints the reference with trazo schema package", () => {
    const r = run(["schema", "package"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^package: /);
  });

  it("suggests package for a typo", () => {
    expect(run(["example", "pakage"])).toEqual({
      code: 2,
      stdout: "",
      stderr: usageError('unknown type "pakage" (did you mean "package"?)'),
    });
  });
});

describe("dfd", () => {
  const example = () => JSON.parse(run(["example", "dfd"]).stdout);

  it("prints the example with trazo example dfd", () => {
    const r = run(["example", "dfd"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("dfd");
    expect(r.stderr).toBe("");
  });

  it("checks and makes the example", () => {
    write("f.json", example());
    expect(run(["check", "f.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "f.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "f.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "f.html"), "utf8")).toContain("t-dfd-number");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.flows[0] = "customer -> tak: order details";
    write("f.json", broken);
    expect(run(["make", "f.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  flows[0].to: unknown node "tak" \u2192 did you mean "take"?\n',
    });
    expect(existsSync(join(dir, "f.html"))).toBe(false);
  });

  it("prints the reference with trazo schema dfd", () => {
    const r = run(["schema", "dfd"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^dfd: /);
  });
});

describe("activity", () => {
  const example = () => JSON.parse(run(["example", "activity"]).stdout);

  it("prints the example with trazo example activity", () => {
    const r = run(["example", "activity"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("activity");
    expect(r.stderr).toBe("");
  });

  it("checks and makes the example", () => {
    write("a.json", example());
    expect(run(["check", "a.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "a.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "a.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "a.html"), "utf8")).toContain("t-bar");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.flows[1] = "place -> chek: submit";
    write("a.json", broken);
    expect(run(["make", "a.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  flows[1].to: unknown node "chek" \u2192 did you mean "check"?\n',
    });
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });

  it("prints the reference with trazo schema activity", () => {
    const r = run(["schema", "activity"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^activity: /);
  });
});

describe("object", () => {
  const example = () => JSON.parse(run(["example", "object"]).stdout);

  it("prints the example with trazo example object", () => {
    const r = run(["example", "object"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("object");
    expect(r.stderr).toBe("");
  });

  it("checks and makes the example", () => {
    write("o.json", example());
    expect(run(["check", "o.json"])).toEqual({ code: 0, stdout: "ok\n", stderr: "" });
    expect(run(["make", "o.json"])).toEqual({
      code: 0,
      stdout: `${join(dir, "o.html")}
`,
      stderr: "",
    });
    expect(readFileSync(join(dir, "o.html"), "utf8")).toContain("t-class-member");
  });

  it("rejects a broken copy with exit 1 and writes no html", () => {
    const broken = example();
    broken.links[1] = "order1 -- lin1";
    write("o.json", broken);
    expect(run(["make", "o.json"])).toEqual({
      code: 1,
      stdout: "",
      stderr: 'error  links[1].to: unknown object "lin1" → did you mean "line1"?\n',
    });
    expect(existsSync(join(dir, "o.html"))).toBe(false);
  });

  it("prints the reference with trazo schema object", () => {
    const r = run(["schema", "object"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^object: /);
  });
});

describe("module-graph", () => {
  const example = () => JSON.parse(run(["example", "module-graph"]).stdout);

  it("prints the example with trazo example module-graph", () => {
    const r = run(["example", "module-graph"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("module-graph");
    expect(r.stderr).toBe("");
  });

  it("checks the example with the cycle as a warning, and makes it", () => {
    write("m.json", example());
    const c = run(["check", "m.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toContain("warn   modules[1]");
    expect(c.stderr).toContain("modules import each other: orders -> billing -> orders");
    const r = run(["make", "m.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "m.html")}\n`);
    const html = readFileSync(join(dir, "m.html"), "utf8");
    expect(html).toContain("t-cycle");
    expect(html).toContain("Import cycle");
  });

  it("rejects a self-import with exit 1 and writes no html", () => {
    const broken = example();
    broken.modules[3].imports = ["util"];
    write("m.json", broken);
    const r = run(["make", "m.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('module "util" imports itself');
    expect(existsSync(join(dir, "m.html"))).toBe(false);
  });

  it("prints the reference with trazo schema module-graph", () => {
    const r = run(["schema", "module-graph"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^module-graph: /);
  });

  it("names module-graph in --help", () => {
    expect(run(["--help"]).stdout).toContain(
      "<type> is architecture, workflow, erd, sequence, chen, state, class, component, deployment, use-case, package, dfd, activity, object, module-graph, org-chart, wbs, attack-tree, fault-tree, decision-tree, document-schema or mind-map.",
    );
  });
});

describe("org-chart", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/org-chart.json"), "utf8"));

  it("prints the example with trazo example org-chart", () => {
    const r = run(["example", "org-chart"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("org-chart");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema org-chart", () => {
    const r = run(["schema", "org-chart"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^org-chart: /);
  });

  it("makes examples/org-chart.json with exit 0 and writes the html", () => {
    write("o.json", example());
    const c = run(["check", "o.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "o.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "o.html")}\n`);
    const html = readFileSync(join(dir, "o.html"), "utf8");
    expect(html).toContain("t-dotted");
    expect(html).toContain("Luis Gómez");
  });

  it("rejects a dotted line to an unknown person with exit 1 and writes no html", () => {
    const broken = example();
    broken.dotted[0].to = "cfoo";
    write("o.json", broken);
    const r = run(["make", "o.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('unknown person "cfoo"');
    expect(existsSync(join(dir, "o.html"))).toBe(false);
  });
});

// D9: the skill names families and points here; the CLI gives every type with its one-line use.
// OPEN QUESTION for the parent: `trazo schema` with no <type> is the proposed list (no new command).
describe("trazo schema without a type lists the types", () => {
  it("prints one line per type, in DIAGRAM_TYPES order: `<type>: <what it draws>`", () => {
    const r = run(["schema"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    const lines = r.stdout.trimEnd().split("\n");
    expect(lines.map((l) => l.split(":")[0])).toEqual([...DIAGRAM_TYPES]);
    for (const type of DIAGRAM_TYPES)
      expect(lines.find((l) => l.startsWith(`${type}: `))).toBe(REFERENCE[type].split("\n")[0]);
  });
});

describe("wbs", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/wbs.json"), "utf8"));

  it("prints the example with trazo example wbs", () => {
    const r = run(["example", "wbs"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("wbs");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema wbs", () => {
    const r = run(["schema", "wbs"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^wbs: /);
  });

  it("lists wbs in trazo schema without a type, right after org-chart", () => {
    const lines = run(["schema"]).stdout.trimEnd().split("\n");
    const names = lines.map((l) => l.split(":")[0]);
    expect(names).toContain("wbs");
    expect(names.indexOf("wbs")).toBe(names.indexOf("org-chart") + 1);
  });

  it("makes examples/wbs.json with exit 0 and writes the html with the computed codes", () => {
    write("w.json", example());
    const c = run(["check", "w.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "w.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "w.html")}\n`);
    const html = readFileSync(join(dir, "w.html"), "utf8");
    expect(html).toContain("t-wbs-code");
    expect(html).toContain("1.2.3");
  });

  it("rejects a duplicate id with exit 1 and writes no html", () => {
    const broken = example();
    broken.root.children[1].children[2].id = "front";
    write("w.json", broken);
    const r = run(["make", "w.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('duplicate id "front"');
    expect(existsSync(join(dir, "w.html"))).toBe(false);
  });
});

describe("attack-tree", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/attack-tree.json"), "utf8"));

  it("prints the example with trazo example attack-tree", () => {
    const r = run(["example", "attack-tree"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("attack-tree");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema attack-tree", () => {
    const r = run(["schema", "attack-tree"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^attack-tree: /);
  });

  it("lists attack-tree in trazo schema without a type, right after wbs", () => {
    const lines = run(["schema"]).stdout.trimEnd().split("\n");
    const names = lines.map((l) => l.split(":")[0]);
    expect(names).toContain("attack-tree");
    expect(names.indexOf("attack-tree")).toBe(names.indexOf("wbs") + 1);
  });

  it("makes examples/attack-tree.json with exit 0 and writes the html with the AND arcs", () => {
    write("a.json", example());
    const c = run(["check", "a.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "a.html")}\n`);
    const html = readFileSync(join(dir, "a.html"), "utf8");
    expect(html).toContain("t-and-arc");
    expect(html).toContain("cost 5k");
  });

  it("rejects a duplicate id with exit 1 and writes no html", () => {
    const broken = example();
    broken.root.children[1].children[0].id = "phish";
    write("a.json", broken);
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('duplicate id "phish"');
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });
});

describe("fault-tree", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/fault-tree.json"), "utf8"));

  it("prints the example with trazo example fault-tree", () => {
    const r = run(["example", "fault-tree"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("fault-tree");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema fault-tree", () => {
    const r = run(["schema", "fault-tree"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^fault-tree: /);
  });

  it("lists fault-tree in trazo schema without a type, right after attack-tree", () => {
    const lines = run(["schema"]).stdout.trimEnd().split("\n");
    const names = lines.map((l) => l.split(":")[0]);
    expect(names).toContain("fault-tree");
    expect(names.indexOf("fault-tree")).toBe(names.indexOf("attack-tree") + 1);
  });

  it("makes examples/fault-tree.json with exit 0 and writes the html with the gates", () => {
    write("a.json", example());
    const c = run(["check", "a.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "a.html")}\n`);
    const html = readFileSync(join(dir, "a.html"), "utf8");
    expect(html).toContain("t-gate-xor");
    expect(html).toContain("p = 1e-3");
  });

  it("rejects an event with children and no gate with exit 1 and writes no html", () => {
    const broken = example();
    delete broken.root.children[0].gate;
    write("a.json", broken);
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('an event with children needs a "gate"');
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });
});

describe("decision-tree", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/decision-tree.json"), "utf8"));

  it("prints the example with trazo example decision-tree", () => {
    const r = run(["example", "decision-tree"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("decision-tree");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema decision-tree", () => {
    const r = run(["schema", "decision-tree"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^decision-tree: /);
  });

  it("lists decision-tree in trazo schema without a type, right after fault-tree", () => {
    const lines = run(["schema"]).stdout.trimEnd().split("\n");
    const names = lines.map((l) => l.split(":")[0]);
    expect(names).toContain("decision-tree");
    expect(names.indexOf("decision-tree")).toBe(names.indexOf("fault-tree") + 1);
  });

  it("makes examples/decision-tree.json with exit 0 and writes the html with the branches", () => {
    write("a.json", example());
    const c = run(["check", "a.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "a.html")}\n`);
    const html = readFileSync(join(dir, "a.html"), "utf8");
    expect(html).toContain("t-shape-triangle-right");
    expect(html).toContain("p = 0.5");
    expect(html).toContain("+$900k");
  });

  it("rejects a decision with no branches with exit 1 and writes no html", () => {
    const broken = example();
    delete broken.root.children[1].children;
    write("a.json", broken);
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('a "decision" needs branches');
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });
});

describe("document-schema", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/document-schema.json"), "utf8"));

  it("prints the example with trazo example document-schema", () => {
    const r = run(["example", "document-schema"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("document-schema");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema document-schema", () => {
    const r = run(["schema", "document-schema"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^document-schema: /);
  });

  it("lists document-schema in trazo schema without a type, right after decision-tree", () => {
    const lines = run(["schema"]).stdout.trimEnd().split("\n");
    const names = lines.map((l) => l.split(":")[0]);
    expect(names).toContain("document-schema");
    expect(names.indexOf("document-schema")).toBe(names.indexOf("decision-tree") + 1);
  });

  it("makes examples/document-schema.json with exit 0 and writes the html with the rows and the ref", () => {
    write("a.json", example());
    const c = run(["check", "a.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "a.html")}\n`);
    const html = readFileSync(join(dir, "a.html"), "utf8");
    expect(html).toContain("t-shape-table");
    expect(html).toContain("t-col-name");
    expect(html).toContain("shippingTo");
    expect(html).toContain("t-dotted");
  });

  it("rejects a child naming a field its parent lacks with exit 1 and writes no html", () => {
    const broken = example();
    broken.root.children[0].field = "nope";
    write("a.json", broken);
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain('"order" has no field "nope"');
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });
});

describe("mind-map", () => {
  const example = () => JSON.parse(readFileSync(resolve("examples/mind-map.json"), "utf8"));

  it("prints the example with trazo example mind-map", () => {
    const r = run(["example", "mind-map"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).type).toBe("mind-map");
    expect(r.stderr).toBe("");
  });

  it("prints the reference with trazo schema mind-map", () => {
    const r = run(["schema", "mind-map"]);
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n")[0]).toMatch(/^mind-map: /);
  });

  it("lists mind-map in trazo schema without a type, right after document-schema", () => {
    const names = run(["schema"])
      .stdout.trimEnd()
      .split("\n")
      .map((l) => l.split(":")[0]);
    expect(names).toContain("mind-map");
    expect(names.indexOf("mind-map")).toBe(names.indexOf("document-schema") + 1);
  });

  it("makes examples/mind-map.json with exit 0 and writes curved branches and no legend", () => {
    write("a.json", example());
    const c = run(["check", "a.json"]);
    expect(c.code).toBe(0);
    expect(c.stderr).toBe("");
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`${join(dir, "a.html")}\n`);
    const html = readFileSync(join(dir, "a.html"), "utf8");
    expect(html).toContain("t-shape-pill");
    expect(html).toContain("Launch plan");
    expect(html).not.toContain('<g class="t-legend">');
  });

  it("rejects a duplicate topic id with exit 1 and writes no html", () => {
    const broken = example();
    broken.root.children[1].id = broken.root.children[0].id;
    write("a.json", broken);
    const r = run(["make", "a.json"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(`duplicate id "${broken.root.children[0].id}"`);
    expect(existsSync(join(dir, "a.html"))).toBe(false);
  });
});
