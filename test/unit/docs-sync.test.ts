// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

function sources(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(join(root, rel)).isDirectory() ? sources(rel) : /\.ts$/.test(name) ? [rel] : [];
  });
}

// Literals shaped like a code that are not issue codes (MIME types).
const NOT_CODES = new Set(["application/json", "image/png"]);

describe("docs/issue-codes.md matches src/", () => {
  const doc = read("docs/issue-codes.md");
  const documented = [...doc.matchAll(/^\| `([a-z-]+\/[a-z-]+)` \|/gm)].map((m) => m[1]!);
  const all = sources("src").map((f) => [f, read(f)] as const);
  const inSrc = new Set(
    all.flatMap(([, text]) =>
      [...text.matchAll(/["'`]([a-z][a-z-]*\/[a-z][a-z-]*)["'`]/g)].map((m) => m[1]!),
    ),
  );
  for (const c of NOT_CODES) inSrc.delete(c);
  // shortcut: geometry codes are built as `geometry/${code}` in src/check/geometry.ts, so
  // they are matched by their bare name there instead of the full literal.
  const geometry = read("src/check/geometry.ts");

  it("documents every code used in src/", () => {
    for (const code of inSrc) {
      expect(documented, `docs/issue-codes.md is missing code "${code}"`).toContain(code);
    }
  });

  it("documents only codes that exist in src/", () => {
    for (const code of documented) {
      const ok = code.startsWith("geometry/")
        ? geometry.includes(`"${code.slice("geometry/".length)}"`)
        : inSrc.has(code);
      expect(ok, `docs/issue-codes.md lists "${code}" but src/ has no such code`).toBe(true);
    }
  });
});

describe("CLI usage matches the README Commands tables", () => {
  const main = read("src/cli/main.ts");
  const commands = [.../const COMMANDS = \[([^\]]*)\]/.exec(main)![1]!.matchAll(/"([a-z]+)"/g)].map(
    (m) => m[1]!,
  );
  const optionsBlock = /const OPTIONS = \{([\s\S]*?)\} as const/.exec(main)![1]!;
  const options = [...optionsBlock.matchAll(/^ {2}([a-z]+): \{/gm)].map((m) => `--${m[1]}`);
  const usage = read("src/cli/usage.ts");
  // -h/--help and -v/--version are help-only; the tables document the working options.
  const tableOptions = options.filter((o) => o !== "--help" && o !== "--version");

  it("finds the commands and options in main.ts", () => {
    expect(commands.length).toBeGreaterThan(0);
    expect(options.length).toBeGreaterThan(0);
  });

  it("src/cli/usage.ts mentions every command and option", () => {
    for (const c of commands)
      expect(usage, `src/cli/usage.ts is missing command "${c}"`).toContain(`trazo ${c}`);
    for (const o of options)
      expect(usage, `src/cli/usage.ts is missing option "${o}"`).toContain(o);
  });

  const tables = ["README.md", "README_ES.md"].map((f) => {
    const rows = read(f)
      .split("\n")
      .filter((l) => l.startsWith("| `trazo "));
    return [f, rows] as const;
  });

  for (const [file, rows] of tables) {
    it(`${file} Commands table lists every command and option`, () => {
      const text = rows.join("\n");
      for (const c of commands)
        expect(text, `${file} Commands table is missing command "${c}"`).toContain(`trazo ${c}`);
      for (const o of tableOptions)
        expect(text, `${file} Commands table is missing option "${o}"`).toContain(o);
    });
  }

  it("README.md and README_ES.md list the same commands", () => {
    const names = (rows: readonly string[]) => rows.map((r) => /^\| `trazo ([a-z]+)/.exec(r)![1]);
    expect(names(tables[1]![1]), "README_ES.md Commands table differs from README.md").toEqual(
      names(tables[0]![1]),
    );
  });
});
