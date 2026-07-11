# Crosssection

**A catalog of explorable visual textbooks about great machines.**

Each machine is a scroll-driven Three.js experience whose geometry, narrative,
animation, and evidence all refer to one component graph — with every
quantitative claim derived from declared design parameters by a reproducible
physics script, and every educational claim backed by cited sources. Each has
two audience modes: an Overview narrative for the curious, and Engineering
deep dives for undergraduates.

## The catalog

| Machine | Directory | Status | The physics inside |
| --- | --- | --- | --- |
| **CST-900** — two-spool high-bypass turbofan | [`machines/jet-engine/`](machines/jet-engine/) | 8 chapters, placeholder 3D | Brayton cycle, parametric cycle analysis, propulsive efficiency |
| **CSR-2** — two-stage kerolox rocket to LEO | [`machines/rocket/`](machines/rocket/) | 8 chapters, placeholder 3D | Tsiolkovsky equation, staging, nozzle expansion, orbital mechanics |

## Running a machine

Each machine is a self-contained Vite app:

```bash
cd machines/jet-engine   # or machines/rocket
npm install
npm run validate         # content integrity + physics freshness gate
npm run dev
```

## The shared architecture

Every machine follows the same contract (see each machine's CLAUDE.md):

- `content/components.json` — the component graph: named 3D nodes, spatial
  layout, physical markers. The single source of truth.
- `content/*-design.json` → `scripts/derive-*.mjs` → derived physics JSON.
  Numbers are computed, never hand-written; the validator fails on staleness.
- `content/claims.json` — every educational claim with sources (verified web
  URLs or standard textbooks).
- `content/chapters/*.json` — declarative scroll chapters: camera choreography,
  scene state, lay narrative + engineering deep dives.
- `scripts/validate-content.mjs` — cross-reference gate; must pass before
  committing.
- `src/` — procedural placeholder 3D built from the graph, ready to be
  swapped for a purpose-made Blender model with identical node names
  (`docs/model-spec.md`).

Machines currently duplicate their `src/` runtime; once a third machine
lands, the common core (scroll engine, chapter state, panel UI, validator)
should be extracted into a shared package.

## Adding a machine

1. Copy the closest existing machine as a starting skeleton.
2. Declare the design in `content/*-design.json`; write the derive script and
   check its outputs against real-world plausibility bands.
3. Build the component graph, chapters, and claims (verify every URL you cite).
4. Adapt the procedural geometry and flow visualization.
5. `npm run validate` and `npm run build` must pass; screenshot every chapter.
