// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const site = new URL("../../site/", import.meta.url);
const dist = (path: string) => new URL(`dist/${path}`, site);

describe("site build", () => {
  beforeAll(() => {
    execFileSync(process.execPath, ["site/build.mjs"], { cwd: new URL("../..", import.meta.url) });
  }, 60_000);

  it("writes index.html and a light and dark render of each hero example", () => {
    expect(existsSync(dist("index.html"))).toBe(true);
    for (const name of ["architecture", "workflow", "erd"]) {
      for (const theme of ["light", "dark"]) {
        const html = readFileSync(dist(`examples/${name}-${theme}.html`), "utf8");
        expect(html).toContain("<svg");
      }
    }
  });

  it("points the hero iframe at a generated file using a relative url", () => {
    const index = readFileSync(dist("index.html"), "utf8");
    const src = /<iframe[^>]*\ssrc="([^"]+)"/.exec(index)?.[1];
    expect(src).toBeDefined();
    expect(src!.startsWith("/")).toBe(false);
    expect(existsSync(dist(src!))).toBe(true);
  });
});
