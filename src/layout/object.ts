// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import type { ClassDiagram, ClassNode } from "../model/class.js";
import type { ObjectDiagram, ObjectLink } from "../model/object.js";
import type { Scene } from "../scene.js";
import { layoutClass } from "./class.js";

/** An object diagram is a class layout with other texts: slots are rows, roles take the multiplicity slots. */
export function layoutObject(d: ObjectDiagram): Promise<Scene> {
  const byId = new Map(d.objects.map((o) => [o.id, o]));
  const classDiagram: ClassDiagram = {
    type: "class",
    title: d.title,
    ...(d.description === undefined ? {} : { description: d.description }),
    theme: d.theme,
    classes: d.objects.map((o) => ({
      id: o.id,
      attributes: o.slots.map((s) => ({ name: `${s.name} = ${s.value}` })),
      methods: [],
      ...(o.note === undefined ? {} : { note: o.note }),
      ...(o.detail === undefined ? {} : { detail: o.detail }),
      ...(o.source === undefined ? {} : { source: o.source }),
    })),
    relations: d.links.map((l) => ({
      from: l.from,
      to: l.to,
      kind: "association",
      ...(l.fromRole === undefined ? {} : { fromMultiplicity: l.fromRole }),
      ...(l.toRole === undefined ? {} : { toMultiplicity: l.toRole }),
      ...(l.label === undefined ? {} : { label: l.label }),
    })),
  };
  return layoutClass(classDiagram, {
    kind: "object",
    header: (n: ClassNode) => `${n.id} : ${byId.get(n.id)!.class}`,
    describe: (n: ClassNode) => {
      const o = byId.get(n.id)!;
      const role = (r?: string) => (r === undefined ? "" : ` (as ${r})`);
      return [
        o.detail ?? o.note,
        `Object of class ${o.class}.`,
        o.slots.length > 0
          ? `Slots: ${o.slots.map((s) => `${s.name} = ${s.value}`).join("; ")}.`
          : undefined,
        ...d.links.filter((l) => l.from === n.id).map((l) => `Linked to ${l.to}${role(l.toRole)}.`),
        ...d.links
          .filter((l) => l.to === n.id && l.from !== n.id)
          .map((l) => `Linked from ${l.from}${role(l.fromRole)}.`),
      ]
        .filter((l): l is string => l !== undefined)
        .join("\n");
    },
  });
}
