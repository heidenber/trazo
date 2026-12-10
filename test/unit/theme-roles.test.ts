// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { make } from "../../src/index.js";

const input = (): Record<string, unknown> =>
  JSON.parse(readFileSync("examples/architecture.json", "utf8")) as Record<string, unknown>;

const block = (html: string, head: string): string => {
  const start = html.indexOf(head);
  return html.slice(html.indexOf("{", start), html.indexOf("}", start));
};

describe("make roles", () => {
  it("applies a passing override to that theme only", async () => {
    const r = await make(input(), { roles: { light: { accent: "#000000" } } });
    expect(r.ok).toBe(true);
    expect(block(r.html!, ':root, [data-theme="light"]')).toContain("--t-accent: #000000;");
    expect(block(r.html!, '[data-theme="dark"]')).not.toContain("#000000");
  });

  it("rejects an unknown role with a suggestion", async () => {
    const r = await make(input(), { roles: { light: { acent: "#000000" } as never } });
    expect(r.ok).toBe(false);
    expect(r.html).toBeUndefined();
    expect(r.issues).toEqual([
      {
        severity: "error",
        code: "theme/role-unknown",
        path: "roles.light.acent",
        message: 'unknown role "acent"',
        hint: 'did you mean "accent"? Roles: accent, bg, surface, text, muted',
      },
    ]);
  });

  it("rejects a color that is not #rrggbb", async () => {
    const r = await make(input(), { roles: { dusk: { accent: "red" } } });
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual([
      {
        severity: "error",
        code: "theme/color-format",
        path: "roles.dusk.accent",
        message: 'invalid color "red"',
        hint: "use a hex color such as #4457e8",
      },
    ]);
  });

  it("rejects a failing contrast and renders nothing", async () => {
    const r = await make(input(), { roles: { light: { text: "#cccccc" } } });
    expect(r.ok).toBe(false);
    expect(r.html).toBeUndefined();
    expect(r.issues[0]).toEqual({
      severity: "error",
      code: "theme/contrast",
      path: "roles.light.text",
      message: "light: text #cccccc on bg #f4f6fb is 1.4:1, needs 4.5:1",
      hint: "choose a color with more contrast against the background",
    });
  });

  it("rejects an unknown theme name", async () => {
    const r = await make(input(), { roles: { blue: { accent: "#000000" } } as never });
    expect(r.issues[0]?.code).toBe("theme/role-unknown");
    expect(r.issues[0]?.path).toBe("roles.blue");
  });
});

describe("make defaultTheme", () => {
  it("applies when the input has no theme", async () => {
    const { theme: _t, ...rest } = input();
    const r = await make(rest, { defaultTheme: "dusk" });
    expect(r.html).toContain('<html lang="en" data-theme="dusk">');
  });

  it("loses to the diagram's explicit theme", async () => {
    const r = await make({ ...input(), theme: "lagoon" }, { defaultTheme: "dusk" });
    expect(r.html).toContain('data-theme="lagoon"');
  });

  it("loses to the theme option", async () => {
    const r = await make(input(), { defaultTheme: "dusk", theme: "dark" });
    expect(r.html).toContain('<html lang="en" data-theme="dark">');
  });
});

describe("theme menu swatches", () => {
  const swatchOf = (html: string, theme: string): string =>
    html.match(new RegExp(`data-set-theme="${theme}"[^>]*>(<svg.*?</svg>)`))![1]!;

  it("draws an overridden theme with the override and leaves the others alone", async () => {
    const plain = await make(input());
    const r = await make(input(), { roles: { light: { bg: "#ffffff" } } });
    expect(r.ok).toBe(true);
    expect(swatchOf(r.html!, "light")).toContain(
      '<rect width="120" height="56" rx="6" fill="#ffffff"/>',
    );
    expect(swatchOf(plain.html!, "light")).toContain('fill="#f4f6fb"');
    expect(swatchOf(r.html!, "dark")).toBe(swatchOf(plain.html!, "dark"));
  });
});
