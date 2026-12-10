// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { error_ } from "../model/common.js";
import type { Issue } from "../validate/issues.js";
import { FAMILIES } from "./families.js";
import type { Palette } from "./palettes.js";

const lum = (hex: string): number => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};

/** WCAG contrast ratio of two #rrggbb colors. */
export function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

type Named = readonly [name: string, hex: string];

/**
 * WCAG AA over a palette: text and muted reach 4.5:1 on every fill; strokes, edges and the accent
 * reach 3:1 on their backgrounds. Each failure is an error whose path is `roles.<theme>.<fg>`.
 */
export function checkPalette(palette: Palette, theme: string): Issue[] {
  const b = palette.base;
  const at = (k: string): Named => [k, b[k]!];
  const fills: Named[] = [
    ...["bg", "surface", "card", "node-fill", "group-fill", "table-head", "label-bg"].map(at),
    ...["lane-fill-odd", "lane-header", "note-fill"].map(at),
    ...FAMILIES.map((f): Named => [`${f} fill`, palette.fam[f][1]]),
  ];
  const pairs: [Named, Named, number][] = [];
  for (const fg of [at("text"), at("muted")]) for (const bg of fills) pairs.push([fg, bg, 4.5]);
  for (const f of FAMILIES)
    for (const bg of [at("bg"), at("card"), [`${f} fill`, palette.fam[f][1]] as Named])
      pairs.push([[`${f} stroke`, palette.fam[f][0]], bg, 3]);
  for (const e of ["sync", "async", "data", "reply"] as const)
    for (const bg of ["bg", "label-bg", "group-fill"].map(at))
      pairs.push([[`${e} edge`, palette.edge[e]], bg, 3]);
  for (const bg of ["bg", "card", "group-fill"].map(at)) pairs.push([at("node-stroke"), bg, 3]);
  for (const bg of ["bg", "surface"].map(at)) pairs.push([at("accent"), bg, 3]);

  const issues: Issue[] = [];
  for (const [fg, bg, min] of pairs) {
    const r = ratio(fg[1], bg[1]);
    if (r >= min) continue;
    issues.push(
      error_(
        "theme/contrast",
        `roles.${theme}.${fg[0]}`,
        `${theme}: ${fg[0]} ${fg[1]} on ${bg[0]} ${bg[1]} is ${(Math.floor(r * 10) / 10).toFixed(1)}:1, needs ${min}:1`,
        "choose a color with more contrast against the background",
      ),
    );
  }
  return issues;
}
