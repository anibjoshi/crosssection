#!/usr/bin/env node
/**
 * CST-900 parametric cycle analysis.
 *
 * Standard undergraduate real-cycle (non-ideal) analysis of a two-spool,
 * unmixed-exhaust, high-bypass turbofan at its design point, in the style of
 * Mattingly ("Elements of Gas Turbine Propulsion") and Hill & Peterson
 * ("Mechanics and Thermodynamics of Propulsion"):
 *
 *   - ISA atmosphere at the declared altitude
 *   - adiabatic component efficiencies, distinct cold/hot gas properties
 *   - power balance: HPT drives HPC; LPT drives fan + booster
 *   - both nozzles treated as ideally expanded to ambient for the effective
 *     exhaust velocity (choking is reported but not separately modeled)
 *
 * Usage:
 *   node scripts/derive-cycle.mjs --write   # regenerate content/cycle.json
 *   node scripts/derive-cycle.mjs --check   # exit 1 if cycle.json is stale
 *
 * The output is deterministic: same engine-design.json -> same cycle.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN_PATH = join(root, "content/engine-design.json");
const CYCLE_PATH = join(root, "content/cycle.json");

const r = (x, digits = 1) => {
  const k = 10 ** digits;
  return Math.round(x * k) / k;
};

export function deriveCycle(design) {
  const { gamma: gc, cp_J_kgK: cpc } = design.gas.cold;
  const { gamma: gt, cp_J_kgK: cpt } = design.gas.hot;
  const R = design.gas.R_J_kgK;
  const e = design.efficiencies;

  // --- Ambient: ISA troposphere ---------------------------------------------
  const h = design.designPoint.altitude_m;
  const T0 = 288.15 - 0.0065 * h;
  const p0 = 101325 * (T0 / 288.15) ** (9.80665 / (0.0065 * R));
  const M0 = design.designPoint.mach;
  const a0 = Math.sqrt(gc * R * T0);
  const V0 = M0 * a0;

  // --- Station 0/2: ram compression + inlet recovery ------------------------
  const ram = 1 + ((gc - 1) / 2) * M0 * M0;
  const Tt0 = T0 * ram;
  const pt0 = p0 * ram ** (gc / (gc - 1));
  const Tt2 = Tt0;
  const pt2 = pt0 * e.inletRecovery;

  // Adiabatic compression: Tt_out = Tt_in * (1 + (pi^((g-1)/g) - 1) / eta)
  const compress = (Tt, pi, eta) => Tt * (1 + (pi ** ((gc - 1) / gc) - 1) / eta);

  // --- Fan (whole flow), booster + HPC (core flow) ---------------------------
  const piF = design.fanPressureRatio;
  const Tt13 = compress(Tt2, piF, e.fanAdiabatic);
  const pt13 = pt2 * piF;

  const piB = design.boosterPressureRatio;
  const Tt25 = compress(Tt13, piB, e.boosterAdiabatic);
  const pt25 = pt13 * piB;

  const piH = design.hpcPressureRatio;
  const Tt3 = compress(Tt25, piH, e.hpcAdiabatic);
  const pt3 = pt25 * piH;
  const opr = (piF * piB * piH * e.inletRecovery * pt0) / pt0 / e.inletRecovery; // = piF*piB*piH

  // --- Flows ------------------------------------------------------------------
  const mdot = design.massFlow_kg_s;
  const alpha = design.bypassRatio;
  const mCore = mdot / (1 + alpha);
  const mBypass = mdot - mCore;

  // --- Burner ------------------------------------------------------------------
  const Tt4 = design.turbineInletTemp_K;
  const pt4 = pt3 * e.burnerPressureRatio;
  const hPR = design.fuel.lhv_J_kg;
  const f = (cpt * Tt4 - cpc * Tt3) / (e.burnerEfficiency * hPR - cpt * Tt4);
  const mFuel = f * mCore;
  const m4 = mCore * (1 + f);

  // Adiabatic expansion through a turbine doing specific work dTt:
  // pi_t = (1 - dTt / (eta_t * Tt_in)) ^ (gt/(gt-1))
  const expandByWork = (TtIn, ptIn, dTt, eta) => {
    const TtOut = TtIn - dTt;
    const pi = (1 - dTt / (eta * TtIn)) ** (gt / (gt - 1));
    return { TtOut, ptOut: ptIn * pi };
  };

  // --- HPT: drives the HPC -----------------------------------------------------
  const hpcPower = mCore * cpc * (Tt3 - Tt25);
  const dTtHpt = hpcPower / (m4 * cpt * e.mechanical);
  const { TtOut: Tt45, ptOut: pt45 } = expandByWork(Tt4, pt4, dTtHpt, e.hptAdiabatic);

  // --- LPT: drives fan + booster ------------------------------------------------
  const fanPower = mdot * cpc * (Tt13 - Tt2);
  const boosterPower = mCore * cpc * (Tt25 - Tt13);
  const dTtLpt = (fanPower + boosterPower) / (m4 * cpt * e.mechanical);
  const { TtOut: Tt5, ptOut: pt5 } = expandByWork(Tt45, pt45, dTtLpt, e.lptAdiabatic);

  // --- Nozzles: effective (ideally expanded) exhaust velocities -----------------
  const pt8 = pt5 * e.coreNozzlePressureRatio;
  const pt18 = pt13 * e.bypassNozzlePressureRatio;
  const jetVelocity = (Tt, pt, gamma, cp) =>
    Math.sqrt(2 * cp * Tt * (1 - (p0 / pt) ** ((gamma - 1) / gamma)));
  const V18 = jetVelocity(Tt13, pt18, gc, cpc);
  const V8 = jetVelocity(Tt5, pt8, gt, cpt);
  const nprCrit = (gamma) => ((gamma + 1) / 2) ** (gamma / (gamma - 1));
  const nprCore = pt8 / p0;
  const nprBypass = pt18 / p0;

  // --- Performance ---------------------------------------------------------------
  const fBypass = mBypass * (V18 - V0);
  const fCore = m4 * V8 - mCore * V0;
  const thrust = fBypass + fCore;
  const tsfc = (mFuel / thrust) * 1e6; // g per kN·s
  const specificThrust = thrust / mdot;

  const keRate =
    0.5 * (mBypass * (V18 * V18 - V0 * V0) + m4 * V8 * V8 - mCore * V0 * V0);
  const etaThermal = keRate / (mFuel * hPR);
  const etaOverall = (thrust * V0) / (mFuel * hPR);
  const etaPropulsive = etaOverall / etaThermal;

  // --- Spools / geometry -----------------------------------------------------------
  const fanTipSpeed = (Math.PI * design.geometry.fanDiameter_m * design.spools.n1DesignRpm) / 60;
  const s = design.stageCounts;

  const kPa = (pa) => r(pa / 1000, 1);

  return {
    $comment: "GENERATED by scripts/derive-cycle.mjs from engine-design.json — do not edit by hand. Regenerate with: npm run cycle",
    designPoint: {
      condition: design.designPoint.condition,
      altitude_m: h,
      mach: M0,
      T0_K: r(T0, 2),
      p0_kPa: kPa(p0),
      a0_m_s: r(a0, 1),
      V0_m_s: r(V0, 1),
    },
    stations: [
      { id: "0", label: "Free stream", Tt_K: r(Tt0, 1), pt_kPa: kPa(pt0), note: `static T ${r(T0, 1)} K, static p ${kPa(p0)} kPa, M ${M0}` },
      { id: "1", label: "Inlet", Tt_K: r(Tt0, 1), pt_kPa: kPa(pt0), note: "total conditions unchanged through the inlet (small friction loss applied at 2)" },
      { id: "2", label: "Fan face", Tt_K: r(Tt2, 1), pt_kPa: kPa(pt2) },
      { id: "13", label: "Bypass duct entry (fan exit)", Tt_K: r(Tt13, 1), pt_kPa: kPa(pt13) },
      { id: "2.5", label: "LPC exit / HPC inlet", Tt_K: r(Tt25, 1), pt_kPa: kPa(pt25) },
      { id: "3", label: "Compressor exit", Tt_K: r(Tt3, 1), pt_kPa: kPa(pt3) },
      { id: "4", label: "Combustor exit / HPT inlet", Tt_K: r(Tt4, 1), pt_kPa: kPa(pt4) },
      { id: "4.5", label: "HPT exit / LPT inlet", Tt_K: r(Tt45, 1), pt_kPa: kPa(pt45) },
      { id: "5", label: "LPT exit", Tt_K: r(Tt5, 1), pt_kPa: kPa(pt5) },
      { id: "8", label: "Core nozzle throat", Tt_K: r(Tt5, 1), pt_kPa: kPa(pt8) },
    ],
    flows: {
      total_kg_s: r(mdot, 1),
      core_kg_s: r(mCore, 2),
      bypass_kg_s: r(mBypass, 1),
      fuel_kg_s: r(mFuel, 3),
      fuelAirRatio: r(f, 5),
    },
    performance: {
      thrust_kN: r(thrust / 1000, 1),
      thrustBypass_kN: r(fBypass / 1000, 1),
      thrustCore_kN: r(fCore / 1000, 1),
      bypassThrustShare: r(fBypass / thrust, 3),
      specificThrust_N_s_kg: r(specificThrust, 1),
      tsfc_g_kN_s: r(tsfc, 2),
      etaThermal: r(etaThermal, 3),
      etaPropulsive: r(etaPropulsive, 3),
      etaOverall: r(etaOverall, 3),
      V18_bypassJet_m_s: r(V18, 1),
      V8_coreJet_m_s: r(V8, 1),
      nprBypass: r(nprBypass, 3),
      nprCore: r(nprCore, 3),
      nprChokeThresholdCold: r(nprCrit(gc), 3),
      bypassNozzleChoked: nprBypass > nprCrit(gc),
      coreNozzleChoked: nprCore > nprCrit(gt),
    },
    shaftPower: {
      hpt_MW: r(hpcPower / (e.mechanical * 1e6), 2),
      lpt_MW: r((fanPower + boosterPower) / (e.mechanical * 1e6), 2),
      fan_MW: r(fanPower / 1e6, 2),
      booster_MW: r(boosterPower / 1e6, 2),
      hpc_MW: r(hpcPower / 1e6, 2),
    },
    compression: {
      opr: r(opr, 1),
      fan: { stages: s.fan, pressureRatio: r(piF, 2) },
      booster: { stages: s.booster, pressureRatio: r(piB, 2), perStage: r(piB ** (1 / s.booster), 3) },
      hpc: { stages: s.hpc, pressureRatio: r(piH, 2), perStage: r(piH ** (1 / s.hpc), 3) },
      hpt: { stages: s.hpt },
      lpt: { stages: s.lpt },
    },
    spools: {
      n1DesignRpm: design.spools.n1DesignRpm,
      n2DesignRpm: design.spools.n2DesignRpm,
      fanTipSpeed_m_s: r(fanTipSpeed, 1),
    },
    assumptions: [
      "Single design point (cruise); no off-design or transient modeling.",
      "ISA troposphere; calorically perfect gas with distinct cold (gamma=1.4, cp=1004.5) and hot (gamma=1.33, cp=1156 J/kg-K) properties.",
      "Adiabatic component efficiencies as declared in engine-design.json; shaft mechanical efficiency 0.99.",
      "Core stream is compressed by the fan at the full fan pressure ratio before the booster (hub = tip pressure ratio simplification).",
      "Both nozzles treated as ideally expanded to ambient for effective exhaust velocity; choking status reported separately.",
      "Bearing, customer bleed, turbine cooling-air, and accessory power extractions neglected.",
      "All values are for the fictional CST-900 and are design-intent plausible, not measurements of any real engine.",
    ],
  };
}

export function serializeCycle() {
  const design = JSON.parse(readFileSync(DESIGN_PATH, "utf8"));
  return JSON.stringify(deriveCycle(design), null, 2) + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}

function runCli() {
const design = JSON.parse(readFileSync(DESIGN_PATH, "utf8"));
const cycle = deriveCycle(design);
const serialized = JSON.stringify(cycle, null, 2) + "\n";
const mode = process.argv[2] ?? "--check";

if (mode === "--write") {
  writeFileSync(CYCLE_PATH, serialized);
  console.log(`wrote content/cycle.json`);
} else {
  let existing = null;
  try {
    existing = readFileSync(CYCLE_PATH, "utf8");
  } catch {
    console.error("content/cycle.json missing — run: npm run cycle");
    process.exit(1);
  }
  if (existing !== serialized) {
    console.error("content/cycle.json is STALE relative to engine-design.json — run: npm run cycle");
    process.exit(1);
  }
  console.log("cycle.json is up to date with engine-design.json");
}

// Human-readable summary either way
const p = cycle.performance;
console.log(
  `CST-900 @ ${cycle.designPoint.condition}: F=${p.thrust_kN} kN (bypass ${Math.round(cycle.performance.bypassThrustShare * 100)}%), ` +
    `TSFC=${p.tsfc_g_kN_s} g/kN·s, OPR=${cycle.compression.opr}, eta_p=${p.etaPropulsive}, eta_th=${p.etaThermal}`
);
for (const st of cycle.stations) {
  console.log(`  st ${st.id.padEnd(4)} ${String(st.Tt_K).padStart(7)} K  ${String(st.pt_kPa).padStart(9)} kPa  ${st.label}`);
}
}
