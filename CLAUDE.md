# Crosssection — working conventions

Scroll-driven educational Three.js experience about a fictional two-spool
high-bypass turbofan (CST-900). Vanilla TypeScript + Vite + three.js. No
framework, no animation library — scroll progress drives everything.

## The one rule

**`content/components.json` is the single source of truth.** Geometry,
chapters, claims, and animation all reference it by component id or node name.
Never invent a node name in code or content without adding it to the graph.

- Node naming: `{system}_{role}_{index}` snake_case (`hpc_rotor_3`,
  `fuel_injector_7`). Patterns with `{i}` are 1-indexed.
- Engine axis: +z = flow direction, inlet at z≈0, units are meters.
- Spools: `n1` (fan, LPC, LPT, lp_shaft) and `n2` (HPC, HPT, hp_shaft);
  everything else is `static`.

## Before committing

```bash
npm run validate   # content cross-reference gate + cycle freshness — must pass
npm run build      # tsc --noEmit + vite build — must pass
```

## Quantitative content

- Every number shown in the app derives from `content/engine-design.json` via
  `npm run cycle` → `content/cycle.json` (parametric cycle analysis,
  scripts/derive-cycle.mjs). Never hand-write thermodynamic values.
- Data tables render straight from cycle.json; deep-dive prose may quote
  rounded cycle values, but if engine-design.json changes you must re-check
  that prose by hand — the validator only enforces cycle.json freshness.
- Two audience modes: every chapter has a lay `narrative` plus engineering
  `deepDive` blocks (undergraduate level). Keep both in sync when content
  changes; deep dives may reference stations/flows/performance tables
  declaratively instead of embedding numbers.

## Content rules

- Every educational claim lives in `content/claims.json` with at least one
  source (title, URL, accessed date). No claims inline in code or narrative
  that aren't backed by a claim entry.
- Only cite sources whose URLs have actually been checked; mark anything else
  `"status": "needs-verification"` (validator warns).
- Backbone sources: FAA-H-8083-32B (AMT Handbook — Powerplant) and NASA Glenn
  Beginner's Guide to Aeronautics. Prefer these before adding new sources.
- Keep quantitative values out of narratives unless sourced for the fictional
  CST-900 design; qualitative claims use `"level": "qualitative"`.

## Legal / sourcing constraints

- The CST-900 is fictional. Do not copy geometry, dimensions, stage counts, or
  distinctive design features from any specific commercial engine.
- Reference images (Wikimedia, museums) inform the model but are not shipped;
  each shipped asset needs an individual license check.

## Architecture notes

- `src/build.ts` generates the placeholder engine procedurally from the graph.
  When the Blender GLB lands, it must use identical node names so
  `src/chapters.ts` and claims keep working unchanged (see docs/model-spec.md).
- Chapters are declarative (`content/chapters/*.json`): camera poses,
  per-component opacity, highlights, explode sets, spool speeds. Behavior
  belongs in chapter JSON, not hardcoded in TypeScript, wherever possible.
