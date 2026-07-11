# Crosssection

An explorable visual textbook chapter: **inside a jet engine**.

A scroll-driven Three.js experience that teaches how a two-spool high-bypass
turbofan works — from the giant fan to the turbine blades that shouldn't
survive their own environment. The engine (the **CST-900**) is fictional but
technically credible; every educational claim cites public references (FAA,
NASA Glenn).

## The core idea

This is not "a jet engine model in Three.js." It is a single **component
graph** that four layers all refer to:

| Layer | Lives in | Refers to the graph via |
| --- | --- | --- |
| 3D geometry | Blender → GLB (placeholder: procedural) | node names (`hpc_rotor_3`, `lp_shaft`, …) |
| Narrative | `content/chapters/*.json` | claim ids + component ids |
| Animation | chapter `sceneState` + camera | component ids |
| Evidence | `content/claims.json` | `sceneNodes` globs + source URLs |

`npm run validate` enforces that the layers stay consistent: every claim's
`sceneNodes` glob must match a real node, every chapter must reference real
claims and components, every source needs a URL and access date.

## Quick start

```bash
npm install
npm run validate   # content integrity gate
npm run dev        # scroll journey at localhost:5173
npm run build      # typecheck + production build
```

## Current state (MVP skeleton)

- Component graph with 25 assemblies / 79 named nodes, NASA-style station numbers
- 8 scroll chapters (cruise → two streams → follow-the-air → compressor
  explosion → combustor → two spools → turbine blade → takeoff)
- 29 sourced claims (FAA-H-8083-32B, NASA Glenn, Mattingly, Hill & Peterson,
  Cumpsty), levels from introductory to advanced
- **Two audience modes**: Overview (lay narrative) and Engineering
  (undergraduate deep dives with derivations, stage loading, power balances,
  cooling technology, surge, choked flow)
- **Derived thermodynamics**: `engine-design.json` → `npm run cycle` →
  `cycle.json`; a real parametric cycle analysis computes every station
  temperature/pressure, thrust split, TSFC, and the efficiency chain
  (docs/cst-900-design.md). The validator fails on stale numbers.
- Live station HUD (Tt/pt readout) while riding the flow path in chapter 3
- **Placeholder engine generated procedurally from the graph** — spinning
  spools, exploding compressor, split bypass/core airflow particles
- Sources panel in every chapter

## Roadmap

1. Replace procedural placeholder with the purpose-made Blender model
   (see `docs/model-spec.md` — same node names, drop-in GLB)
2. Chapter 7 blade close-up: modeled internal cooling passages + film-cooling holes
3. Interactive divider in chapter 2 (bypass/core mass split)
4. Sound design + thrust readout for chapter 8
5. Second layer: bird ingestion, engine start, thrust reversers, oil/fuel systems

## Non-goals

- Reproducing any real GE / Rolls-Royce / Pratt & Whitney geometry
- Manufacturing-grade detail (every nut, tube, cooling passage)
- Quantitative performance figures unless sourced for this fictional design
