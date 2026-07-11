# CST-900 Blender model specification

The Blender model replaces the procedural placeholder **without touching any
content or code**, because both are generated from `content/components.json`.
The contract is the node naming.

## Coordinate contract

- Exported GLB: engine axis along **+Z**, flow from inlet (z ≈ 0) toward the
  nozzle (+z). Units: meters. Origin: engine centerline at the inlet-lip plane.
- Overall length ≈ 5.9 m, fan radius ≈ 1.5 m (see `engine` block in
  `components.json`; treat those values as canonical).
- Rotating parts must have their origin **on the engine centerline** so a
  rotation about local Z spins them correctly.

## Node naming contract

One named object (or empty/group) per node listed in `components.json`,
`{system}_{role}_{index}`, snake_case, 1-indexed:

| Component id | Nodes | Count |
| --- | --- | --- |
| nacelle | `nacelle` | 1 |
| fan-case | `fan_case` | 1 |
| fan | `fan_spinner`, `fan_rotor` | 2 |
| bypass-duct | `bypass_duct` | 1 |
| core-cowl | `core_cowl` | 1 |
| lpc | `lpc_rotor_1..3` | 3 |
| lpc-stators | `lpc_stator_1..3` | 3 |
| hpc | `hpc_rotor_1..9` | 9 |
| hpc-stators | `hpc_stator_1..9` | 9 |
| combustor-casing | `combustor_casing` | 1 |
| combustor-liner | `combustor_liner` | 1 |
| fuel-injectors | `fuel_injector_1..14` | 14 |
| hpt-stators | `hpt_stator_1..2` | 2 |
| hpt | `hpt_rotor_1..2` | 2 |
| lpt-stators | `lpt_stator_1..5` | 5 |
| lpt | `lpt_rotor_1..5` | 5 |
| lp-shaft | `lp_shaft` | 1 |
| hp-shaft | `hp_shaft` | 1 |
| bearings | `bearing_1..5` | 5 |
| core-nozzle | `core_nozzle`, `exhaust_plug` | 2 |
| bypass-nozzle | `bypass_nozzle` | 1 |
| accessory-gearbox | `accessory_gearbox` | 1 |
| starter | `starter` | 1 |
| pylon | `pylon` | 1 |
| sensors | `sensor_egt_1..6` | 6 |

If the graph changes, regenerate this table from `components.json` — the JSON
wins.

## Modeling guidance

- **Anatomically plausible, not manufacturing-grade.** No nuts, tubes, or
  cooling passages except where a chapter needs them (chapter 7 will need one
  hero HPT blade with interior cooling passages and film-cooling holes as a
  separate high-detail asset).
- Blade rows: generate procedurally in Blender (array/geometry nodes), then
  **apply and separate** so each row exports as one named mesh. Rotor blade
  twist opposite to stator vane stagger; airfoil-ish sections, not flat boxes.
- Poly budget: ≤ 150k triangles for the whole engine (excluding the hero
  blade). Blade rows dominate; use low-poly airfoils with normal detail.
- No boolean-heavy meshes; keep manifold geometry for clean toon/section
  shading later.
- Materials: one material slot per component id (not per node) named after the
  component id, so runtime opacity/highlight control stays per-component.
- Do not copy geometry, dimensions, stage counts, or distinctive features from
  any real commercial engine. Reference board only.

## Export

- glTF Binary (.glb), +Y up per glTF convention (Blender exporter default
  handles the +Z-up → +Y-up conversion; verify flow axis lands on +Z in
  three.js).
- Apply all modifiers and transforms; no animations, no cameras, no lights.
- Place at `public/models/cst-900.glb`. The loader will map named nodes into
  the same registry the placeholder uses today (`src/build.ts`).
