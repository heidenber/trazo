// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Heidenber Palacio Garzón

export class UsageError extends Error {}

export const USAGE = `trazo: semantic JSON in, laid-out interactive HTML out

Usage:
  trazo make <input> [-o, --out <file>] [--theme light|dark|lagoon|dusk] [--json]
  trazo check <input> [--json]
  trazo schema [<type>]
  trazo example <type>
  trazo doctor [--json]
  trazo skill install --agent claude|pi|codex|cursor|cline|copilot|gemini|opencode [--scope user|project]

Commands:
  make     validate, lay out and write a self-contained HTML file
  check    validate only; writes nothing
  schema   print the compact field reference for a diagram type; without <type>, list every type
  example  print a complete example diagram, valid input for make
  doctor   check Node, .trazo.json, theme contrast and installed skills; read-only
           (exit 1 if a check fails)
  skill    install the trazo skill for an agent, in your home directory
           (--scope user, default) or the current directory (--scope project);
           an existing copy is updated

Options:
  -o, --out <file>   output path (default: <input> with .html, or stdout when <input> is "-"; "-" forces stdout)
      --theme <t>    light, dark, lagoon or dusk; overrides the diagram's theme
      --json         print one JSON line instead of plain text
      --agent <a>    claude, pi, codex, cursor, cline, copilot, gemini or opencode (skill install only)
      --scope <s>    user (default) or project (skill install only)
  -h, --help         show this help
  -v, --version      print the version

<input> is a JSON file, or "-" to read stdin.
make and check read .trazo.json from the current directory if present:
  {"theme": "dusk", "themes": {"dusk": {"accent": "#8a5cf6"}}}
Roles: accent, bg, surface, text, muted (#rrggbb, WCAG AA checked). Theme precedence: --theme,
the diagram's theme, .trazo.json, light. An invalid .trazo.json is a usage error (exit 2).
<type> is architecture, workflow, erd, sequence, chen, state, class, component, deployment, use-case, package, dfd, activity, object, module-graph, org-chart, wbs, attack-tree, fault-tree, decision-tree, document-schema or mind-map.
Exit codes: 0 ok, 1 invalid input, 2 usage error, 3 internal error.

Find trazo useful? Star it on GitHub: https://github.com/heidenber/trazo
`;
