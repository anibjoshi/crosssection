# Crosssection — catalog conventions

This repo is a catalog of explorable visual textbooks about machines. Each
machine lives in `machines/<name>/` as a self-contained Vite + TypeScript +
three.js app with its own CLAUDE.md — read that file before working inside a
machine directory.

Current machines: `machines/jet-engine/` (CST-900 turbofan),
`machines/rocket/` (CSR-2 two-stage launcher).

## Invariants that apply to every machine

- **One component graph** (`content/components.json`) is the single source of
  truth; geometry, chapters, claims, and animation reference it by id/node
  name. Never invent node names outside the graph.
- **Numbers are derived, never asserted.** Declared design parameters →
  `scripts/derive-*.mjs` → derived JSON. The machine's validator fails on
  stale derived data. If a design parameter changes, re-run the derive script
  AND re-check deep-dive prose that quotes rounded values.
- **Every educational claim is cited** in `content/claims.json` — web sources
  must have actually-checked URLs (else `"status": "needs-verification"`);
  books need authors + publisher.
- **All machines are fictional designs.** Plausible, internally consistent,
  design-intent realistic — but never copied from a specific commercial
  product (geometry, dimensions, stage counts, distinctive features).
- Before committing inside a machine: `npm run validate` and `npm run build`
  must both pass.

## Working across machines

- Machines currently duplicate their `src/` runtime deliberately; don't try
  to share code between them yet. When a third machine lands, extract the
  common core as its own package instead of copy-adapting again.
- Keep the machines' schemas structurally aligned (claims, chapters,
  components) so a future shared validator/runtime stays feasible.
