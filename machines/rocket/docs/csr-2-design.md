# CSR-2 design specification & flight methodology

The CSR-2 is fictional. Its numbers are internally consistent: computed from
declared design parameters by a first-order launch-performance analysis any
undergraduate can check line by line.

**Pipeline:** `content/rocket-design.json` (declared) →
`scripts/derive-flight.mjs` (`npm run flight`) → `content/flight.json`
(derived). The validator fails if `flight.json` is stale.

## Declared design

| Parameter | Value | Rationale |
| --- | --- | --- |
| Mission | 4 t to 200 km circular LEO, due east from 28.5° | small/medium launcher class |
| Diameter × height | 3.6 m × 40 m | road/rail-transportable core |
| Stage 1 | 200 t propellant / 16 t dry, 7 × CS-470 | PMF 0.926; clustered engines for gimbal authority and engine-out margin |
| CS-470 engine | kerolox gas-generator; 470 kN SL / 515 kN vac; Isp 283/311 s | conservative modern kerolox |
| Stage 2 | 28 t propellant / 3.6 t dry (incl. fairing), 1 × CS-470V | same powerhead, vacuum bell |
| CS-470V | 420 kN vac; Isp 348 s | high-expansion nozzle (~50:1) |
| Loss budget | gravity 1,300 + drag 120 + steering 50 m/s | typical published band for LEO ascents |

## Method (what the script does)

Per Sutton & Biblarz (*Rocket Propulsion Elements*) and Bate, Mueller & White
(*Fundamentals of Astrodynamics*):

1. **Orbit**: v = √(μ/r) at r = R⊕ + 200 km; period T = 2π√(r³/μ).
2. **Requirement**: Δv_req = v_circ + declared losses − ω⊕R⊕·cos(latitude).
3. **Stages**: Tsiolkovsky per stage, Δv = Isp·g₀·ln(m₀/m_f); stage 1 uses
   the SL/vac-average Isp as its effective value.
4. **Burn times**: ṁ = F_vac/(Isp_vac·g₀); t_burn = m_prop/ṁ.
5. **Staging lesson**: the same hardware totals flown as a single stage
   (charitably at vacuum Isp) for the SSTO comparison.

Assumptions are embedded in `flight.json` — notably: no trajectory
integration (the loss budget is declared, and the ~1 km/s margin absorbs
real-trajectory effects), no throttling, fairing mass folded into stage-2 dry
mass.

## Derived results (regenerate with `npm run flight`)

251.6 t liftoff, T/W 1.33. Stage 1: Δv 4,614 m/s in 169 s; stage 2: 5,270 m/s
in 228 s — 9,884 m/s available against 8,850 required (margin 1,035).
The identical hardware as a single stage manages only 7,218 m/s: 1,632 m/s
short of orbit, which is the entire argument for staging. Orbit: 7,788 m/s,
88.4-minute period.

## Sanity notes for reviewers

- Payload fraction 1.59% — modest but plausible for a conservative small
  launcher with a generous Δv margin.
- Stage-1 unthrottled burnout acceleration computes to ~7 g; a real flight
  throttles to ~4–5 g (assumption noted, not modeled).
- LOX/RP-1 volumes at ρ ≈ 1141/810 kg/m³ and O/F 2.34 are consistent with
  the tank lengths in the component graph (≈13 m LOX, ≈7 m fuel at 3.6 m dia).
- If you change a design parameter, re-run `npm run flight` and re-check
  deep-dive prose that quotes rounded values — the validator cannot read prose.
