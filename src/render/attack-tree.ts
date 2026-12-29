// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { Box, SceneAndArc } from "../scene.js";
import { escapeXml } from "./svg.js";
import { num } from "./shapes.js";

/** The arc across an AND goal's child connectors. */
export function andArc(a: SceneAndArc): string {
  return `<path class="t-and-arc" data-id="${escapeXml(a.parent)}" d="M${num(a.a.x)} ${num(a.a.y)}Q${num(a.c.x)} ${num(a.c.y)} ${num(a.b.x)} ${num(a.b.y)}"/>`;
}

/** Legend marks: a parent forking to two children, with the AND arc across the forks or without. */
export function attackGlyph(name: string, s: Box): string {
  const cx = s.x + s.w / 2;
  const top = s.y;
  const bus = s.y + s.h * 0.35;
  const bottom = s.y + s.h;
  const l = s.x + 4;
  const r = s.x + s.w - 4;
  const fork = `<path class="t-legend-line t-legend-sync" d="M${num(cx)} ${num(top)}V${num(bus)}M${num(l)} ${num(bottom)}V${num(bus)}H${num(r)}V${num(bottom)}"/>`;
  if (name !== "attack-and") return fork;
  const y = s.y + s.h * 0.65;
  return `${fork}<path class="t-and-arc" d="M${num(l)} ${num(y)}Q${num(cx)} ${num(y + 6)} ${num(r)} ${num(y)}"/>`;
}
