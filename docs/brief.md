# Project brief — an explorable turbofan

*Distilled from the founding brief, 2026-07-10.*

The subject is a jet engine: clear narrative, dramatic motion, visible
physics, and depth for several levels of exploration. We do **not** reproduce
a specific GE / Rolls-Royce / Pratt & Whitney engine — modern engine geometry
is proprietary and random CAD models are unreliable or improperly licensed.
Instead: a technically credible, **fictional** two-spool high-bypass turbofan
(the CST-900).

The real project is not "find a jet-engine model and put it in Three.js." It
is **an explorable visual textbook chapter whose geometry, narrative,
animation, and evidence all refer to the same component graph.**

## Content stack

1. **Technical truth** — FAA-H-8083-32B (AMT Handbook — Powerplant, Chapter 1)
   as the backbone: construction, compressors, combustion, turbines, exhaust,
   bearings, lubrication, accessories. NASA Glenn's Beginner's Guide for
   simpler explanations, station numbering, and propulsion equations. Enough
   authority for an educational experience without manufacturer marketing.
2. **Visual references** — NASA diagrams, FAA illustrations, Smithsonian
   photographs, Wikimedia Commons cutaways (per-asset license check). Used as
   a reference board; the artist creates an original model, never traces.
3. **The 3D model** — purpose-made educational model in Blender, ~30
   meaningful assemblies, anatomically plausible rather than
   manufacturing-grade. Repeated blade rows generated procedurally and
   exported as separate named nodes so Three.js can rotate, hide, isolate, or
   explode each assembly. See `model-spec.md`.
4. **Narrative content** — engineering documentation converted into hook
   questions, each becoming a 20–40 s interactive chapter:
   - Why is this giant fan here?
   - Where does all the air go?
   - How can a compressor squeeze moving air?
   - Why does combustion not blow forward?
   - Why does the turbine give up energy instead of producing thrust directly?
   - How can concentric shafts rotate at different speeds?
   - Why do modern airliners use bypass air?
   - What happens when a bird enters the engine? *(post-MVP)*
   - How does an engine start from rest? *(post-MVP)*
   - Why do turbine blades not melt?

## The scroll journey (MVP: 8 chapters)

1. **The engine at cruise** — engine beside a translucent wing; air particles
   show most air moving *around* the core. Hook: the fan and bypass stream are
   central to thrust; the core supplies energy to drive the machinery.
2. **Remove the nacelle** — bypass duct glows blue, core glows orange.
   Later: draggable divider (bypass mass vs. core mass vs. exhaust velocity).
3. **Follow one parcel of air** — camera shrinks and travels
   inlet → fan → compressor → combustor → turbine → nozzle, structured by
   NASA station numbering.
4. **Explode the compressor** — rows separate axially; rotors spin, stators
   hold. Visualize what changes: pressure ↑, temperature ↑, flow area ↓,
   blade angles redirect.
5. **Enter the combustor** — between fuel injectors; atomization, ignition.
   Key idea: combustion is continuous, not a series of explosions.
6. **Two spools** — only the concentric shafts remain; selecting one
   highlights its compressor and turbine stages. The flagship 3D moment —
   obvious in animated 3D, opaque in a flat diagram.
7. **Turbine blade survival** — one blade fills the screen, goes transparent,
   reveals cooling passages and surface film. Qualitative unless values are
   sourced for the fictional design.
8. **Reassemble and accelerate** — idle → takeoff with synchronized fan
   speed, core speed, airflow, sound, EGT, thrust.

## Trust architecture

Every claim lives in a structured content file with sources
(`content/claims.json`), separating the 3D engine, the animation timeline, the
educational prose, and the supporting evidence. Each chapter exposes a small
**Sources** control rather than presenting the experience as unquestionable
authority.

## MVP scope (aggressive)

Teach only the primary thermodynamic journey:
fan → compressor → combustor → turbine → exhaust.

**In:** one original generic turbofan model; eight scroll chapters; ~20
labeled components; animated airflow; rotating two-spool system; exploded
view; one blade-level close-up; citations per chapter.

**Out (second layer):** maintenance, failure modes, history, material supply
chains, thrust reversers, lubrication detail, controls detail.
