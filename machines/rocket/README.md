# CSR-2 — two stages to orbit

An explorable visual textbook chapter: **how a rocket reaches low Earth
orbit** — the physics as much as the machine. The CSR-2 is fictional but
technically credible; every number is derived from declared design parameters
by a reproducible analysis, and every claim cites public references (NASA
Glenn's Beginner's Guide to Rockets, Sutton & Biblarz, Bate/Mueller/White).

## The journey

1. **The tyranny of orbit** — orbit is speed, not height
2. **Climb the stack** — a rocket is 90% propellant tanks (travel + HUD)
3. **The equation that rules everything** — Tsiolkovsky and the exponential bill
4. **Ignition** — thrust, turbopumps, and the gas-generator cycle
5. **Letting go** — staging, with the computed SSTO counterfactual
6. **The bell built for nothing** — nozzle expansion and the vacuum engine
7. **The long lean sideways** — gravity turns, max-Q, the loss ledger
8. **Falling forever** — circular orbits, free fall, and what LEO means

## Quick start

```bash
npm install
npm run validate   # content integrity + flight.json freshness
npm run dev        # scroll journey at localhost:5174
```

Toggle **Overview / Engineering** (top right) for the undergraduate tier:
derivations, Δv budget, stage tables, staging arithmetic, flight timeline.

Physics/derivation details: `docs/csr-2-design.md`.
