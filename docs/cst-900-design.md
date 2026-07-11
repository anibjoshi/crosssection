# CST-900 design specification & cycle methodology

The CST-900 is fictional. Its numbers are nonetheless *internally consistent*:
they are computed from a small set of declared design parameters by a standard
parametric cycle analysis, so undergraduates can check every value — and
changing any parameter regenerates every dependent number.

**Pipeline:** `content/engine-design.json` (declared) →
`scripts/derive-cycle.mjs` (`npm run cycle`) → `content/cycle.json` (derived).
The validator fails if `cycle.json` is stale relative to the design file.

## Declared design point

| Parameter | Value | Rationale |
| --- | --- | --- |
| Condition | Cruise, M 0.78 @ 10,668 m (FL350), ISA | typical single-aisle cruise |
| Total mass flow | 500 kg/s | consistent with a 3.0 m fan at cruise |
| Bypass ratio α | 9.0 | modern high-bypass class |
| Fan pressure ratio | 1.60 | matched to α ≈ 9 for balanced jet velocities |
| Booster pressure ratio | 1.90 (3 stages) | ~1.24/stage |
| HPC pressure ratio | 13.2 (9 stages) | ~1.33/stage; OPR = 1.6·1.9·13.2 ≈ 40 |
| Turbine inlet temp T_t4 | 1480 K (cruise) | current-generation cooled-turbine level |
| Fuel LHV | 42.8 MJ/kg | Jet A |
| N1 / N2 design speed | 2,600 / 9,200 rpm | fan tip speed ≈ 408 m/s |

Component efficiencies (adiabatic): fan 0.88, booster 0.89, HPC 0.87,
HPT 0.90, LPT 0.91; burner efficiency 0.995 with π_b = 0.96; inlet recovery
0.995; nozzle pressure ratios 0.985; mechanical 0.99. Gas model: cold
γ = 1.4, c_p = 1004.5 J/(kg·K); hot γ = 1.33, c_p = 1156 J/(kg·K).

## Method (what the script does)

Standard real-cycle analysis in the style of Mattingly, *Elements of Gas
Turbine Propulsion*, and Hill & Peterson, *Mechanics and Thermodynamics of
Propulsion*:

1. **Ambient**: ISA troposphere; ram totals from isentropic relations at M₀.
2. **Compression**: for each component,
   `ΔT_t = T_t,in · [π^((γ−1)/γ) − 1] / η`; the core stream is compressed by
   fan → booster → HPC (fan hub = tip π simplification).
3. **Burner**: `f = (c_pt·T_t4 − c_pc·T_t3) / (η_b·h_PR − c_pt·T_t4)`.
4. **Power balance**: HPT drives the HPC; LPT drives fan + booster;
   `ΔT_t,turbine = P / (ṁ₄·c_pt·η_mech)`, pressure ratio from adiabatic
   efficiency.
5. **Nozzles**: effective exhaust velocity from ideal expansion to ambient,
   `V = √(2·c_p·T_t·[1 − (p₀/p_t)^((γ−1)/γ)])`; choking reported against
   the critical NPR.
6. **Performance**: momentum thrust per stream, TSFC, and the efficiency
   chain η_o = η_th · η_p.

Assumptions (also embedded in `cycle.json`): single design point, calorically
perfect gases per stream, no bleed/cooling/accessory extraction, ideally
expanded nozzles for velocity purposes.

## Derived results (regenerate with `npm run cycle`)

At cruise the model yields ≈ 68 kN net thrust (80% bypass share),
TSFC ≈ 16.6 g/(kN·s), η_th ≈ 0.43, η_p ≈ 0.76, η_o ≈ 0.33, jet velocities
≈ 352 m/s (bypass) / 492 m/s (core) against V₀ ≈ 231 m/s, with both nozzles
just choked. These sit in the plausible band for current high-bypass engines
— which is the design intent, not a claim about any real product.

## Sanity notes for reviewers

- Core/bypass jet-velocity ratio ≈ 1.4 — reasonable energy split for α = 9.
- T_t3 ≈ 789 K at OPR 40 — consistent with real-cycle expectations.
- HPT ΔT_t ≈ 377 K over 2 stages; LPT ≈ 400 K over 5 — plausible loadings.
- If you change a design parameter, re-run `npm run cycle`, then re-read the
  deep-dive prose in `content/chapters/*.json`: chapter text quotes rounded
  values and must be updated by hand (the validator cannot parse prose).
