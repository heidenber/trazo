// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Box, SceneGate } from "../scene.js";
import { escapeXml } from "./svg.js";
import { num } from "./shapes.js";

type Kind = SceneGate["gate"];

/**
 * A gate symbol in `box`: output toward the card, inputs toward the children. Drawn for "down"
 * (output on top) and transposed for "right". An XOR is the OR shield with a second curve below it.
 */
function symbol(kind: Kind, box: Box, direction: SceneGate["direction"], id?: string): string {
  const down = direction === "down";
  const [cross, main] = down ? [box.w, box.h] : [box.h, box.w];
  // u across the connector, v along it (0 at the card, `main` at the children).
  const p = (u: number, v: number) =>
    down ? `${num(box.x + u)} ${num(box.y + v)}` : `${num(box.x + v)} ${num(box.y + u)}`;
  const mid = cross / 2;
  const tag = id === undefined ? "" : ` data-id="${escapeXml(id)}"`;
  const shield = (bottom: number) =>
    `M${p(0, bottom)}Q${p(0, bottom * 0.35)} ${p(mid, 0)}Q${p(cross, bottom * 0.35)} ${p(cross, bottom)}Q${p(mid, bottom * 0.7)} ${p(0, bottom)}z`;
  const d =
    kind === "and"
      ? `M${p(0, main)}L${p(0, main * 0.5)}C${p(0, main * 0.1)} ${p(mid * 0.5, 0)} ${p(mid, 0)}C${p(mid * 1.5, 0)} ${p(cross, main * 0.1)} ${p(cross, main * 0.5)}L${p(cross, main)}z`
      : shield(kind === "or" ? main : main * 0.82);
  const gate = `<path class="t-gate t-gate-${kind}"${tag} d="${d}"/>`;
  if (kind !== "xor") return gate;
  return `${gate}<path class="t-gate-xor-bar"${tag} d="M${p(0, main)}Q${p(mid, main * 0.7)} ${p(cross, main)}"/>`;
}

/** The gate drawn after a gated event's card. */
export function faultGate(g: SceneGate): string {
  return symbol(g.gate, g.box, g.direction, g.parent);
}

/** Legend marks: a gate symbol, or the shape of an event kind. */
export function faultGlyph(name: string, s: Box): string {
  const kind = name.slice("fault-".length);
  if (kind === "and" || kind === "or" || kind === "xor") {
    const w = 18;
    const h = 12;
    return symbol(kind, { x: s.x + (s.w - w) / 2, y: s.y + (s.h - h) / 2, w, h }, "down");
  }
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  if (kind === "basic")
    return `<circle class="t-node-box" cx="${num(cx)}" cy="${num(cy)}" r="${num(s.h / 2)}"/>`;
  if (kind === "undeveloped")
    return `<polygon class="t-node-box" points="${num(cx)},${num(s.y)} ${num(s.x + s.w - 4)},${num(cy)} ${num(cx)},${num(s.y + s.h)} ${num(s.x + 4)},${num(cy)}"/>`;
  return `<rect class="t-node-box" x="${num(s.x + 2)}" y="${num(s.y)}" width="${num(s.w - 4)}" height="${num(s.h)}" rx="3"/>`;
}
