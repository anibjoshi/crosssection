import * as THREE from "three";
import type { BuiltEngine } from "./build";
import type { Chapter } from "./types";

const DEFAULT_SPOOLS = { n1: 0.7, n2: 1.6 };
const N1_COMPONENTS = new Set(["fan", "lpc", "lpt", "lp-shaft"]);
const N2_COMPONENTS = new Set(["hpc", "hpt", "hp-shaft"]);

const damp = (current: number, target: number, dt: number, lambda = 5): number =>
  current + (target - current) * Math.min(dt * lambda, 1);

export interface ChapterFrame {
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  spoolSpeeds: { n1: number; n2: number };
  airflowSpeed: number;
  airflowVisible: boolean;
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Resolve the declarative chapter sceneState + local scroll progress into concrete targets. */
export function chapterTargets(chapter: Chapter, localProgress: number): ChapterFrame {
  const p = smoothstep(Math.min(Math.max(localProgress, 0), 1));
  const cam = chapter.camera;

  let position: THREE.Vector3;
  let target: THREE.Vector3;
  if (cam.mode === "travel" && cam.travel) {
    const z = cam.travel.zFrom + p * (cam.travel.zTo - cam.travel.zFrom);
    position = new THREE.Vector3(cam.travel.offset[0], cam.travel.offset[1], z);
    target = new THREE.Vector3(0, 0, z + 0.9);
  } else {
    const start = cam.start;
    const end = cam.end ?? cam.start;
    position = new THREE.Vector3().fromArray(start.position).lerp(new THREE.Vector3().fromArray(end.position), p);
    target = new THREE.Vector3().fromArray(start.target).lerp(new THREE.Vector3().fromArray(end.target), p);
  }

  const spoolCfg = chapter.sceneState.spools;
  const base = { n1: spoolCfg?.n1 ?? DEFAULT_SPOOLS.n1, n2: spoolCfg?.n2 ?? DEFAULT_SPOOLS.n2 };
  const spoolSpeeds = spoolCfg?.rampTo
    ? {
        n1: base.n1 + p * ((spoolCfg.rampTo.n1 ?? base.n1) - base.n1),
        n2: base.n2 + p * ((spoolCfg.rampTo.n2 ?? base.n2) - base.n2),
      }
    : base;

  const airflow = chapter.sceneState.airflow;
  return {
    cameraPosition: position,
    cameraTarget: target,
    spoolSpeeds,
    airflowSpeed: airflow?.speed ?? 1,
    airflowVisible: airflow?.visible ?? true,
  };
}

/**
 * Apply per-component opacity, highlight, spool focus, and explode offsets.
 * All values are damped toward their targets so chapter transitions stay smooth.
 */
export function applyComponentState(engine: BuiltEngine, chapter: Chapter, localProgress: number, dt: number): void {
  const state = chapter.sceneState;
  const highlighted = new Set(state.highlight ?? []);
  const p = smoothstep(Math.min(Math.max(localProgress, 0), 1));

  const explodeSet = new Set(state.explode?.components ?? []);
  let explodeCenter = 0;
  if (explodeSet.size > 0) {
    let sum = 0;
    let n = 0;
    for (const id of explodeSet) {
      const built = engine.components.get(id);
      if (!built) continue;
      for (const node of built.nodes) {
        sum += node.baseZ;
        n++;
      }
    }
    explodeCenter = n ? sum / n : 0;
  }

  for (const [id, built] of engine.components) {
    let targetOpacity = state.opacity?.[id] ?? 1;
    let targetEmissive = highlighted.has(id) ? 0.35 : 0;

    if (state.spoolFocus) {
      const inN1 = N1_COMPONENTS.has(id);
      const inN2 = N2_COMPONENTS.has(id);
      if (inN1 || inN2) {
        const focused = p < 0.5 ? inN1 : inN2;
        targetOpacity = Math.min(targetOpacity, focused ? 1 : 0.18);
        targetEmissive = focused ? 0.55 : 0;
      }
    }

    const baseEmissive = built.component.id === "combustor-liner" ? 0.35 : 0;
    for (const mat of built.materials) {
      mat.opacity = damp(mat.opacity, targetOpacity, dt);
      // Ghosted surfaces must not occlude what's behind them
      mat.depthWrite = mat.opacity > 0.6;
      if (targetEmissive > 0 && mat.emissive.getHex() === 0x000000) {
        mat.emissive.copy(mat.color);
      }
      mat.emissiveIntensity = damp(mat.emissiveIntensity, Math.max(targetEmissive, baseEmissive), dt);
    }
    built.group.visible = built.materials[0].opacity > 0.015;

    const explodeAmount = explodeSet.has(id) ? (state.explode?.amount ?? 0) * p : 0;
    for (const node of built.nodes) {
      const targetZ = node.baseZ + (node.baseZ - explodeCenter) * explodeAmount;
      node.object.position.z = damp(node.object.position.z, explodeSet.size ? targetZ : node.baseZ, dt);
    }
  }
}
