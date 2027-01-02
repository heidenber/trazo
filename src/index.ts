// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

import { checkGeometry } from "./check/geometry.js";
import { layoutDiagram } from "./layout/index.js";
import type { ThemeName } from "./model/common.js";
import { validateDiagram, type Diagram } from "./model/index.js";
import { parseJson } from "./parse.js";
import { renderHtml } from "./render/html.js";
import { resolveRoles, type ThemeRoles } from "./render/roles.js";
import { hasErrors, type Issue } from "./validate/issues.js";

export type { Issue } from "./validate/issues.js";
export { VERSION } from "./version.js";
export type {
  ActivityInput,
  ArchitectureInput,
  AttackTreeInput,
  ChenInput,
  ClassInput,
  ComponentInput,
  DecisionTreeInput,
  DeploymentInput,
  DfdInput,
  DiagramInput,
  DocumentSchemaInput,
  ErdInput,
  FaultTreeInput,
  MindMapInput,
  ModuleGraphInput,
  ObjectInput,
  OrgChartInput,
  PackageInput,
  SequenceInput,
  StateInput,
  UseCaseInput,
  WbsInput,
  WorkflowInput,
} from "./input.js";

export interface CheckResult {
  ok: boolean;
  issues: Issue[];
}

export type { Role, ThemeRoles } from "./render/roles.js";

export interface MakeOptions {
  theme?: ThemeName;
  /** Theme for an input that sets none; `theme` still wins over both. */
  defaultTheme?: ThemeName;
  /** Closed color overrides per built-in theme; a role that fails WCAG AA is an error. */
  roles?: ThemeRoles;
}

export interface MakeResult extends CheckResult {
  html?: string;
}

interface Validated {
  diagram?: Diagram;
  issues: Issue[];
}

/** A string is JSON text; any other value is treated as already parsed. */
function validate(input: unknown): Validated {
  if (typeof input !== "string") return validateDiagram(input);
  const parsed = parseJson(input);
  return parsed.ok ? validateDiagram(parsed.value) : { issues: parsed.issues };
}

/** Models fill `theme` with "light", so the raw input says whether the author set one. */
function hasTheme(input: unknown): boolean {
  const raw = typeof input === "string" ? parseJson(input) : { ok: true as const, value: input };
  const value = raw.ok ? (raw.value as { theme?: unknown } | null) : null;
  return typeof value === "object" && value !== null && value.theme !== undefined;
}

export function check(input: string | unknown): CheckResult {
  const { issues } = validate(input);
  return { ok: !hasErrors(issues), issues };
}

export async function make(
  input: string | unknown,
  options: MakeOptions = {},
): Promise<MakeResult> {
  const { diagram, issues } = validate(input);
  if (hasErrors(issues) || diagram === undefined) return { ok: false, issues };
  const resolved = options.roles === undefined ? undefined : resolveRoles(options.roles);
  if (resolved !== undefined && "issues" in resolved) return { ok: false, issues: resolved.issues };
  const scene = await layoutDiagram(diagram);
  const theme = options.theme ?? (hasTheme(input) ? undefined : options.defaultTheme);
  const html = renderHtml(theme === undefined ? scene : { ...scene, theme }, {
    source: diagram,
    ...(resolved === undefined ? {} : { palettes: resolved.palettes }),
  });
  return { ok: true, html, issues: [...issues, ...checkGeometry(scene)] };
}
