// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";
import { THEMES } from "../../src/model/common.js";
import { INTER_400_WOFF2_BASE64, INTER_600_WOFF2_BASE64 } from "../../src/render/generated/font.js";
import { VERSION } from "../../src/version.js";

// The HTML `trazo make` writes for every example in every theme setting, compared with committed
// snapshots in test/__snapshots__/html/. To keep them small:
//  - lines every example's HTML has (viewer, stylesheet, toolbar) are snapshotted once in
//    shared.html and left out of the per-example files;
//  - a theme snapshot holds only the lines that differ from that example's default render.
// So a viewer change fails shared.html, and a render change fails the examples and themes it touches.
const examples = readdirSync(new URL("../../examples/", import.meta.url))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => f.slice(0, -".json".length));
const themes = [undefined, ...THEMES];
const label = (theme: string | undefined): string => theme ?? "default";

// The font is generated (npm run gen:check guards it) and the version changes every release.
const normalize = (html: string): string =>
  html
    .split(INTER_400_WOFF2_BASE64)
    .join("<<FONT_400>>")
    .split(INTER_600_WOFF2_BASE64)
    .join("<<FONT_600>>")
    .split(VERSION)
    .join("<<VERSION>>");

const renders = Object.fromEntries(
  await Promise.all(
    examples.map(async (name) => {
      const text = readFileSync(new URL(`../../examples/${name}.json`, import.meta.url), "utf8");
      const byTheme = await Promise.all(
        themes.map(async (theme) => {
          const result = await make(text, theme === undefined ? {} : { theme });
          return [label(theme), result.ok ? normalize(result.html!).split("\n") : []] as const;
        }),
      );
      return [name, Object.fromEntries(byTheme)] as const;
    }),
  ),
) as Record<string, Record<string, string[]>>;

const defaults = examples.map((name) => renders[name]!["default"]!);
const common = new Set(defaults[0]!.filter((line) => defaults.every((d) => d.includes(line))));

describe("html of every example", () => {
  it("snapshots the lines all examples share", async () => {
    await expect(defaults[0]!.filter((l) => common.has(l)).join("\n")).toMatchFileSnapshot(
      "../__snapshots__/html/shared.html",
    );
  });

  describe.each(examples)("examples/%s.json", (name) => {
    const byTheme = renders[name]!;
    it.each(themes.map(label))("theme %s", async (theme) => {
      expect(byTheme[theme]!.length).toBeGreaterThan(0);
      const base = new Set(byTheme["default"]);
      const own = new Set(byTheme[theme]);
      const snapshot =
        theme === "default"
          ? byTheme[theme]!.filter((l) => !common.has(l)).join("\n")
          : [
              ...byTheme["default"]!.filter((l) => !own.has(l)).map((l) => `- ${l}`),
              ...byTheme[theme]!.filter((l) => !base.has(l)).map((l) => `+ ${l}`),
            ].join("\n");
      await expect(snapshot).toMatchFileSnapshot(`../__snapshots__/html/${name}.${theme}.html`);
    });
  });
});
