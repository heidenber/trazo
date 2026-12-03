// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DIAGRAM_TYPES } from "../../src/model/index.js";

const root = resolve(__dirname, "../..");
const files = ["README.md", "README_ES.md", "skill/SKILL.md", "skill/AGENTS.md"];

describe("docs list every diagram type", () => {
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    it.each(DIAGRAM_TYPES)(`${file} mentions %s`, (type) => {
      const found = new RegExp(`\\b${type}\\b`).test(text);
      expect(found, `${file} does not mention "${type}"`).toBe(true);
    });
  }
});
