// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { FAMILIES, familyOf } from "../render/families.js";
import type { Scene, SceneEdge, SceneLegendItem } from "../scene.js";
import { firstBaseline, lineHeight, textWidth } from "../text/measure.js";

const PAD = 24;
const SIZE = 12;
const SWATCH_W = 24;
const SWATCH_H = 14;
const TEXT_GAP = 8;
const ITEM_GAP = 20;
const ROW_H = 20;
const ROW_GAP = 6;
const TOP_GAP = 16;
const BOTTOM = 16;

const FAMILY_LABELS: Record<string, string> = {
  compute: "Compute",
  data: "Data",
  messaging: "Messaging",
  client: "Client",
  external: "External",
  start: "Start",
  end: "End",
  decision: "Decision",
  wait: "Wait",
  task: "Task",
};

// A data flow diagram names its families by what they draw, and all its flows share one style.
const DFD_LABELS: Record<string, string> = {
  compute: "Process",
  data: "Data store",
  external: "External entity",
};

const ACTIVITY_LABELS: Record<string, string> = {
  compute: "Action",
  data: "Decision / merge",
  messaging: "Fork / join",
  client: "Object",
  external: "Final",
  end: "Flow final",
};

const STYLES: { style: SceneEdge["style"]; label: string; cycle?: true }[] = [
  { style: "sync", label: "Sync" },
  { style: "async", label: "Async" },
  { style: "data", label: "Data flow" },
  { style: "reply", label: "Reply" },
];

const GATE_LABELS = {
  and: "AND gate: all inputs",
  or: "OR gate: any input",
  xor: "XOR gate: exactly one input",
} as const;
const EVENT_LABELS = {
  event: "Event",
  basic: "Basic event",
  undeveloped: "Undeveloped event",
} as const;

/** Fault tree legend: the gate kinds drawn, then the event kinds used. */
function faultLegend(scene: Scene) {
  const gates = new Set(scene.gates?.map((g) => g.gate));
  const kinds = new Set(scene.nodes.map((n) => n.kind));
  return [
    ...(["and", "or", "xor"] as const)
      .filter((g) => gates.has(g))
      .map((g) => ({ glyph: `fault-${g}`, label: GATE_LABELS[g] })),
    ...(["event", "basic", "undeveloped"] as const)
      .filter((k) => kinds.has(k))
      .map((k) => ({ glyph: `fault-${k}`, label: EVENT_LABELS[k] })),
  ];
}

const DECISION_LABELS = { decision: "Decision", chance: "Chance", outcome: "Outcome" } as const;

/** Decision tree legend: the node kinds drawn. */
function decisionLegend(scene: Scene) {
  const kinds = new Set(scene.nodes.map((n) => n.kind));
  return (["decision", "chance", "outcome"] as const)
    .filter((k) => kinds.has(k))
    .map((k) => ({ glyph: `decision-${k}`, label: DECISION_LABELS[k] }));
}

/**
 * Adds a legend below the diagram: one entry per node family and edge style the
 * scene uses, families first. Shown only when there is something to tell apart
 * (more than one family or more than one style); grows the scene's height.
 */
export function addLegend(scene: Scene): Scene {
  // An attack tree explains its AND arc, and only when one is drawn.
  const attack = scene.type === "attack-tree";
  if (attack && !scene.andArcs?.length) return scene;
  // A fault tree explains the gates and event kinds it draws, when it draws more than plain events.
  const fault = scene.type === "fault-tree" ? faultLegend(scene) : undefined;
  if (fault && !scene.gates?.length && scene.nodes.every((n) => n.kind === "event")) return scene;
  // A decision tree explains the node kinds it draws.
  const decision = scene.type === "decision-tree" ? decisionLegend(scene) : undefined;
  // An ERD has no node kinds; the family of a table is its group color, explained by the overview.
  // A document schema has no legend: its cards and dashed refs explain themselves.
  // A mind map has no legend: the branch colours only tell the branches apart.
  // Chen, state and class diagrams draw their own notation legend; use case labels explain their lines.
  if (
    scene.type === "erd" ||
    scene.type === "chen" ||
    scene.type === "state" ||
    scene.type === "class" ||
    scene.type === "use-case" ||
    scene.type === "package" ||
    scene.type === "object" ||
    scene.type === "document-schema" ||
    scene.type === "mind-map"
  )
    return scene;
  const usedFamilies = new Set(scene.nodes.map((n) => familyOf(scene, n)));
  const usedStyles = new Set(scene.edges.map((e) => e.style));
  const families = FAMILIES.filter((f) => usedFamilies.has(f));
  // A module graph needs a key only for the dashed cycle imports, so only when it has a cycle.
  const styles =
    scene.type === "module-graph"
      ? scene.edges.some((e) => e.cycle)
        ? [
            { style: "sync" as const, label: "Import" },
            { style: "sync" as const, label: "Import cycle", cycle: true as const },
          ]
        : []
      : scene.type === "dfd" || scene.type === "activity"
        ? []
        : STYLES.filter((s) => usedStyles.has(s.style));
  if (!attack && !fault && !decision && families.length <= 1 && styles.length <= 1) return scene;

  const entries = decision
    ? decision
    : fault
      ? fault
      : attack
        ? [
            { glyph: "attack-and", label: "AND: all children" },
            { glyph: "attack-or", label: "OR: any child" },
          ]
        : [
            ...families.map((f) => ({
              family: f as string,
              // Activity swatches draw the mark seen on the diagram (see activityGlyph).
              ...(scene.type === "activity" ? { glyph: `activity-${f}` } : {}),
              label: (scene.type === "dfd"
                ? DFD_LABELS
                : scene.type === "activity"
                  ? ACTIVITY_LABELS
                  : FAMILY_LABELS)[f]!,
            })),
            ...styles.map((s) => ({
              style: s.style,
              label: s.label,
              ...(s.cycle ? { cycle: s.cycle } : {}),
            })),
          ];

  const top = scene.height + TOP_GAP;
  const right = scene.width - PAD;
  const legend: SceneLegendItem[] = [];
  let x = PAD;
  let row = 0;
  for (const entry of entries) {
    const w = SWATCH_W + TEXT_GAP + textWidth(entry.label, SIZE, 400);
    if (x > PAD && x + w > right) {
      x = PAD;
      row++;
    }
    const y = top + row * (ROW_H + ROW_GAP);
    const textX = x + SWATCH_W + TEXT_GAP;
    legend.push({
      ...("family" in entry
        ? { family: entry.family, ...(entry.glyph ? { glyph: entry.glyph } : {}) }
        : "glyph" in entry
          ? { glyph: entry.glyph }
          : { style: entry.style, ...(entry.cycle ? { cycle: entry.cycle } : {}) }),
      swatch: { x, y: y + (ROW_H - SWATCH_H) / 2, w: SWATCH_W, h: SWATCH_H },
      label: {
        lines: [entry.label],
        x: textX,
        y: y + (ROW_H - lineHeight(SIZE)) / 2 + firstBaseline(SIZE),
        size: SIZE,
        weight: 400,
        anchor: "start",
      },
    });
    x += w + ITEM_GAP;
  }
  return { ...scene, legend, height: top + (row + 1) * ROW_H + row * ROW_GAP + BOTTOM };
}
