import * as THREE from "three";

/** One engine's exhaust: a particle cone streaming down the vehicle's -z (local). */
class Emitter {
  points: THREE.Points;
  private phases: Float32Array;
  private seeds: Float32Array;
  private positions: THREE.BufferAttribute;
  private colors: THREE.BufferAttribute;
  private material: THREE.PointsMaterial;

  constructor(
    private origin: THREE.Vector3,
    private count: number,
    private length: number,
    private spread: number,
    private coreColor: THREE.Color,
    private tailColor: THREE.Color
  ) {
    this.phases = new Float32Array(count);
    this.seeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      this.phases[i] = Math.random();
      this.seeds[i * 2] = Math.random() * Math.PI * 2;
      this.seeds[i * 2 + 1] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geo.setAttribute("position", this.positions);
    geo.setAttribute("color", this.colors);
    this.material = new THREE.PointsMaterial({
      size: this.spread > 1 ? 0.8 : 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  update(dt: number, intensity: number, deflect: boolean): void {
    this.material.opacity = intensity * 0.9;
    this.points.visible = intensity > 0.02;
    if (!this.points.visible) return;
    const color = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      this.phases[i] = (this.phases[i] + (dt * 2.2) / this.length) % 1;
      const t = this.phases[i];
      const theta = this.seeds[i * 2];
      const rJit = this.seeds[i * 2 + 1];
      let radius = this.spread * (0.15 + t * 1.6) * rJit;
      let z = this.origin.z - t * this.length;
      let washFade = 1;
      if (deflect && z < -3.6) {
        // exhaust hits the trench floor and washes radially outward, cooling
        const excess = -3.6 - z;
        radius += excess * (0.9 + rJit);
        z = -3.6 + (Math.sin(theta * 3) + 1) * 0.1;
        washFade = Math.max(0, 1 - excess / 9);
      }
      this.positions.setXYZ(i, this.origin.x + Math.cos(theta) * radius, this.origin.y + Math.sin(theta) * radius, z);
      color.lerpColors(this.coreColor, this.tailColor, Math.min(t * 1.6, 1));
      color.multiplyScalar(washFade);
      this.colors.setXYZ(i, color.r, color.g, color.b);
    }
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}

const CORE = new THREE.Color("#ffe7b0");
const TAIL = new THREE.Color("#ff5a1a");
const VAC_CORE = new THREE.Color("#dfe8ff");
const VAC_TAIL = new THREE.Color("#7a86c8");

export class Plume {
  group: THREE.Group;
  private s1: Emitter[] = [];
  private s2: Emitter;
  private s1Intensity = 0;
  private s2Intensity = 0;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = "plume";
    // Stage-1 cluster: center engine + ring of six (matches engineCluster layout)
    const origins: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0.15)];
    for (let i = 0; i < 6; i++) {
      const theta = (i / 6) * Math.PI * 2;
      origins.push(new THREE.Vector3(Math.cos(theta) * 1.18, Math.sin(theta) * 1.18, 0.15));
    }
    for (const o of origins) {
      const e = new Emitter(o, 220, 14, 0.55, CORE, TAIL);
      this.s1.push(e);
      this.group.add(e.points);
    }
    // Stage-2 vacuum plume: wider, ghostlier, expanding into nothing
    this.s2 = new Emitter(new THREE.Vector3(0, 0, 24.1), 500, 26, 1.6, VAC_CORE, VAC_TAIL);
    this.group.add(this.s2.points);
  }

  update(dt: number, s1Target: number, s2Target: number, deflect: boolean): void {
    const k = Math.min(dt * 2.5, 1);
    this.s1Intensity += (s1Target - this.s1Intensity) * k;
    this.s2Intensity += (s2Target - this.s2Intensity) * k;
    for (const e of this.s1) e.update(dt, this.s1Intensity, deflect);
    this.s2.update(dt, this.s2Intensity, false);
  }
}
