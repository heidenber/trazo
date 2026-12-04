// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const dist = (path: string) => new URL(`site/dist/${path}`, root);
const names = ["architecture", "workflow", "erd"];

describe("site build", () => {
  beforeAll(() => {
    execFileSync(process.execPath, ["site/build.mjs"], { cwd: root });
  }, 60_000);

  it("writes index.html and every example in both languages and themes", () => {
    expect(existsSync(dist("index.html"))).toBe(true);
    for (const name of names) {
      for (const lang of ["en", "es"]) {
        for (const theme of ["light", "dark"]) {
          const html = readFileSync(dist(`examples/${name}-${lang}-${theme}.html`), "utf8");
          expect(html).toContain("<svg");
        }
      }
    }
  });

  it("renders the Spanish examples from valid trazo input", () => {
    for (const name of names) {
      const input = new URL(`site/examples-es/${name}.json`, root);
      execFileSync(process.execPath, ["dist/cli/main.js", "check", fileURLToPath(input)], {
        cwd: root,
      });
    }
    const es = readFileSync(dist("examples/architecture-es-light.html"), "utf8");
    expect(es).toContain("Tienda de impresión de fotos");
    expect(readFileSync(dist("examples/architecture-en-light.html"), "utf8")).toContain(
      "Photo Print Shop",
    );
  });

  it("leaves the hero iframes without a src so main.js sets the first one", () => {
    const index = readFileSync(dist("index.html"), "utf8");
    const frames = [...index.matchAll(/<iframe[^>]*>/g)].map((m) => m[0]);
    expect(frames).toHaveLength(names.length);
    for (const frame of frames) expect(frame).not.toMatch(/\ssrc=/);
    expect(frames.map((f) => /data-example="([^"]+)"/.exec(f)?.[1])).toEqual(names);
  });
});
