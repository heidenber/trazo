// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Box } from "../scene.js";
import { num } from "./shapes.js";

/** Legend marks: the shape of each node kind. */
export function decisionGlyph(name: string, s: Box): string {
  const kind = name.slice("decision-".length);
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  if (kind === "chance")
    return `<circle class="t-node-box" cx="${num(cx)}" cy="${num(cy)}" r="${num(s.h / 2)}"/>`;
  if (kind === "outcome") {
    const r = s.h / 2;
    // Wrapped like a diagram outcome so it takes the same connector stroke.
    return `<g class="t-shape-triangle-right"><polygon class="t-node-box" points="${num(cx - r)},${num(s.y)} ${num(cx + r)},${num(cy)} ${num(cx - r)},${num(s.y + s.h)}"/></g>`;
  }
  return `<rect class="t-node-box" x="${num(s.x + 2)}" y="${num(s.y)}" width="${num(s.w - 4)}" height="${num(s.h)}" rx="3"/>`;
}
