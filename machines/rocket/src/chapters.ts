import * as THREE from "three";
import type { BuiltEngine } from "./build";
import type { Chapter } from "./types";

const damp = (current: number, target: number, dt: number, lambda = 5): number =>
  current + (target - current) * Math.min(dt * lambda, 1);

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

export interface ChapterFrame {
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  plumeStage1: number;
  plumeStage2: number;
  groundVisible: boolean;
  travelHeight: number | null;
}

export function chapterTargets(chapter: Chapter, localProgress: number): ChapterFrame {
  const p = smoothstep(Math.min(Math.max(localProgress, 0), 1));
  const cam = chapter.camera;

  let position: THREE.Vector3;
  let target: THREE.Vector3;
  let travelHeight: number | null = null;
  if (cam.mode === "travel" && cam.travel) {
    const h = cam.travel.zFrom + p * (cam.travel.zTo - cam.travel.zFrom);
    travelHeight = h;
    position = new THREE.Vector3(cam.travel.offset[0], h, cam.travel.offset[1]);
    target = new THREE.Vector3(0, h + 1.2, 0);
  } else {
    const start = cam.start;
    const end = cam.end ?? cam.start;
    position = new THREE.Vector3().fromArray(start.position).lerp(new THREE.Vector3().fromArray(end.position), p);
    target = new THREE.Vector3().fromArray(start.target).lerp(new THREE.Vector3().fromArray(end.target), p);
  }

  const plume = chapter.sceneState.plume;
  const ramp = plume?.ramp ? p : 1;
  return {
    cameraPosition: position,
    cameraTarget: target,
    plumeStage1: plume?.stage1 ? ramp : 0,
    plumeStage2: plume?.stage2 ? ramp : 0,
    groundVisible: chapter.sceneState.ground ?? true,
    travelHeight,
  };
}

/** Apply per-component opacity, highlight, explode, and staging offsets (all damped). */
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

  const offsetSet = new Set(state.offset?.components ?? []);
  const offsetDz = (state.offset?.dz ?? 0) * p;

  for (const [id, built] of engine.components) {
    const targetOpacity = state.opacity?.[id] ?? 1;
    const targetEmissive = highlighted.has(id) ? 0.35 : 0;

    for (const mat of built.materials) {
      mat.opacity = damp(mat.opacity, targetOpacity, dt);
      mat.depthWrite = mat.opacity > 0.6;
      if (targetEmissive > 0 && mat.emissive.getHex() === 0x000000) {
        mat.emissive.copy(mat.color);
      }
      mat.emissiveIntensity = damp(mat.emissiveIntensity, targetEmissive, dt);
    }
    built.group.visible = built.materials[0].opacity > 0.015;

    const explodeAmount = explodeSet.has(id) ? (state.explode?.amount ?? 0) * p : 0;
    for (const node of built.nodes) {
      let targetZ = node.baseZ;
      if (explodeAmount) targetZ += (node.baseZ - explodeCenter) * explodeAmount;
      if (offsetSet.has(id)) targetZ += offsetDz;
      node.object.position.z = damp(node.object.position.z, targetZ, dt);
    }
  }
}
