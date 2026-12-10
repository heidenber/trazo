// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { ICON_TEXT_LEFT, LABEL_PAD_X } from "../render/card.js";
import { lineHeight, textWidth, wrapText } from "../text/measure.js";
import type { LayoutBox } from "./elk.js";
import { NOTE_SIZE, noteHeight, noteLines } from "./note.js";

// Sizing shared by the box-and-arrow diagram types.
export const CARD_LABEL_SIZE = 14;
export const GROUP_TITLE_SIZE = 12;
export const GROUP_TITLE_X = 12;
export const GROUP_TITLE_TOP = 8;
export const EDGE_LABEL_SIZE = 12;
export const EDGE_LABEL_PAD = 4;
const CARD_WRAP = 150;
const RIGHT_PAD = 12;
export const CARD_MIN_W = 120;
const CARD_MIN_H = 48;
const CARD_PAD_Y = 10;
const EDGE_WRAP = 140;

export const half = (v: number) => Math.round(v * 2) / 2;
export const widest = (lines: string[], size: number, weight: 400 | 600) =>
  Math.max(0, ...lines.map((l) => textWidth(l, size, weight)));

export function sizeCard(
  label: string,
  noteText?: string,
): { width: number; height: number; lines: string[]; note: string[] } {
  const lines = wrapText(label, CARD_WRAP, CARD_LABEL_SIZE, 600);
  const note = noteText === undefined ? [] : noteLines(noteText, CARD_WRAP);
  const text = Math.max(widest(lines, CARD_LABEL_SIZE, 600), widest(note, NOTE_SIZE, 400));
  const width = Math.max(CARD_MIN_W, Math.ceil(ICON_TEXT_LEFT + text + RIGHT_PAD));
  const height = Math.max(
    CARD_MIN_H,
    Math.ceil(lines.length * lineHeight(CARD_LABEL_SIZE) + noteHeight(note) + 2 * CARD_PAD_Y),
  );
  return { width, height, lines, note };
}

// Builds the ELK box tree: groups wrap their children, leaves take `sizes`.
export function buildBoxes(
  id: string,
  groupById: ReadonlyMap<string, { label: string; children: readonly string[] }>,
  sizes: ReadonlyMap<string, { width: number; height: number }>,
): LayoutBox {
  const group = groupById.get(id);
  if (group) {
    const minWidth = Math.ceil(widest([group.label], GROUP_TITLE_SIZE, 600) + 2 * GROUP_TITLE_X);
    return {
      id,
      width: minWidth,
      height: 0,
      minWidth,
      children: group.children.map((c) => buildBoxes(c, groupById, sizes)),
    };
  }
  const size = sizes.get(id)!;
  return { id, width: size.width, height: size.height };
}

export function edgeLabel(text: string | undefined) {
  if (text === undefined) return undefined;
  const lines = wrapText(text, EDGE_WRAP, EDGE_LABEL_SIZE, 400);
  return { lines, ...edgeLabelSize(lines) };
}

export function edgeLabelSize(lines: string[]): { width: number; height: number } {
  return {
    width: Math.ceil(widest(lines, EDGE_LABEL_SIZE, 400)) + 2 * LABEL_PAD_X,
    height: Math.ceil(lines.length * lineHeight(EDGE_LABEL_SIZE)) + 2 * EDGE_LABEL_PAD,
  };
}
