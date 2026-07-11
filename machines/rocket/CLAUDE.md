# CSR-2 rocket — working conventions

Scroll-driven educational Three.js experience about a fictional two-stage
kerolox launch vehicle. Same architecture as machines/jet-engine (read the
root CLAUDE.md for catalog-wide invariants).

## Machine-specific facts

- `content/components.json` is the source of truth. Node naming
  `{system}_{part}_{index}` snake_case; graph +z runs along the vehicle from
  the engine plane (z=0) to the fairing tip (z≈40); `src/build.ts` stands the
  vehicle up by rotating the root (+z → world +y). Cameras and the travel
  mode work in world space (y = height).
- Physics pipeline: `content/rocket-design.json` → `npm run flight` →
  `content/flight.json`. Never hand-write performance numbers.
- Chapter scene state supports rocket-specific keys: `offset`
  (staging translation of listed components along the axis), `plume`
  (stage1/stage2 exhaust with optional scroll-ramp), `ground`
  (launch-pad visibility). See content/schema/chapter.schema.json.
- Backbone sources: NASA Glenn Beginner's Guide to Rockets (all cited URLs
  verified), Sutton & Biblarz, Bate/Mueller/White.
- Fictional-design rule: generic launcher design language only; no geometry,
  proportions, or distinctive features of any real vehicle.

## Before committing

```bash
npm run validate   # schema + cross-refs + flight.json freshness
npm run build      # tsc --noEmit + vite build
```

QA helpers: `?ch=5.5` pins chapter progress, `?cam=x,y,z,tx,ty,tz` pins the
camera, `?mode=eng` forces engineering mode, `#4` deep-links a chapter.
