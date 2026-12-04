// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { DIAGRAM_TYPES } from "../../src/model/index.js";

const root = new URL("../../", import.meta.url);
const dist = (path: string) => new URL(`site/dist/${path}`, root);
const names = ["architecture", "workflow", "erd"];
const flat = (html: string) => html.replace(/\s+/g, " ").replace(/\s*([<>])\s*/g, "$1");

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

  it("ships the favicon and Open Graph files and references them in the head", () => {
    const index = readFileSync(dist("index.html"), "utf8");
    const base = "https://heidenber.github.io/trazo/";
    for (const file of [
      "favicon-light.svg",
      "favicon-dark.svg",
      "apple-touch-icon.png",
      "og.png",
    ]) {
      expect(existsSync(dist(`assets/${file}`))).toBe(true);
      expect(index).toContain(`assets/${file}`);
    }
    expect(index).toMatch(
      /<link[^>]*rel="icon"[^>]*favicon-dark\.svg[^>]*prefers-color-scheme: dark/s,
    );
    expect(index).toMatch(/<link[^>]*rel="apple-touch-icon"[^>]*apple-touch-icon\.png/s);
    expect(index).toContain(`property="og:image" content="${base}assets/og.png"`);
    expect(index).toContain(`property="og:url" content="${base}"`);
    for (const meta of ["og:title", "og:description", "og:type", "twitter:card"]) {
      expect(index).toContain(meta);
    }
    expect(statSync(dist("assets/og.png")).size).toBeLessThan(300 * 1024);
  });

  it("fills the version pill from package.json and links the releases page", () => {
    const { version } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
    const index = flat(readFileSync(dist("index.html"), "utf8"));
    expect(index).not.toContain("%%");
    expect(index).toContain(`href="https://github.com/heidenber/trazo/releases">v${version} ·`);
    expect(readFileSync(new URL("site/index.html", root), "utf8")).not.toContain(`v${version}`);
  });

  it("declares the language alternates and the canonical root", () => {
    const index = flat(readFileSync(dist("index.html"), "utf8"));
    const base = "https://heidenber.github.io/trazo/";
    expect(index).toContain(`rel="canonical" href="${base}"`);
    expect(index).toContain(`rel="alternate" hreflang="en" href="${base}"`);
    expect(index).toContain(`rel="alternate" hreflang="es" href="${base}?lang=es"`);
    expect(index).toContain(`rel="alternate" hreflang="x-default" href="${base}"`);
  });

  it("embeds the real trazo check output captured at build time", () => {
    const index = readFileSync(dist("index.html"), "utf8");
    const block = (id: string) => new RegExp(`id="${id}"[^>]*>([^<]+)<`).exec(index)?.[1]?.trim();
    expect(block("check-ok")).toBe("ok");
    expect(block("check-error")).toContain("unknown node");
    expect(block("check-error")).toContain("did you mean");
  });

  it("shows the CLI's type count and one question and preview per type", () => {
    const index = flat(readFileSync(dist("index.html"), "utf8"));
    const count = DIAGRAM_TYPES.length;
    expect(index).toContain(`<b>${count}</b><span><span lang="en">diagram types</span>`);
    const asked = [...index.matchAll(/class="qn mono">([^<]+)</g)].map((m) => m[1]);
    expect(asked).toEqual([...DIAGRAM_TYPES]);
    expect([...index.matchAll(/class="pv" id="pv\d+"/g)]).toHaveLength(count);
    expect(index).toContain(`${count} kinds of diagram`);
    expect(index).toContain(`${count} tipos de diagrama`);
    expect(index).toContain(`Only ${count} diagram types`);
  });

  it("offers a copyable prompt in each language", () => {
    const index = readFileSync(dist("index.html"), "utf8");
    for (const id of ["prompt-en", "prompt-es"]) {
      expect(index).toContain(`id="${id}"`);
      expect(index).toContain(`data-copy="${id}"`);
    }
  });
});
