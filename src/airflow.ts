import * as THREE from "three";

/** Piecewise-linear radius profile along z. */
type Profile = [number, number][];

const CORE_PROFILE: Profile = [
  [-1.4, 0.55], [0.3, 0.5], [0.9, 0.45], [1.1, 0.42], [1.9, 0.36],
  [3.0, 0.29], [3.4, 0.36], [4.0, 0.33], [4.9, 0.4], [5.6, 0.28], [6.4, 0.33],
];
const BYPASS_PROFILE: Profile = [
  [-1.4, 1.12], [0.3, 1.02], [0.72, 0.98], [1.1, 1.02], [4.2, 1.1], [4.6, 1.16], [6.4, 1.26],
];

const Z_MIN = -1.4;
const Z_MAX = 6.4;
const SPAN = Z_MAX - Z_MIN;

function radiusAt(profile: Profile, z: number): number {
  if (z <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    if (z <= profile[i][0]) {
      const [z0, r0] = profile[i - 1];
      const [z1, r1] = profile[i];
      return r0 + ((z - z0) / (z1 - z0)) * (r1 - r0);
    }
  }
  return profile[profile.length - 1][1];
}

class Stream {
  points: THREE.Points;
  private phases: Float32Array;
  private thetas: Float32Array;
  private jitters: Float32Array;
  private positions: THREE.BufferAttribute;
  private colors: THREE.BufferAttribute;

  constructor(private count: number, private profile: Profile, private speed: number, private colorFor: (z: number, out: THREE.Color) => void) {
    this.phases = new Float32Array(count);
    this.thetas = new Float32Array(count);
    this.jitters = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.phases[i] = Math.random();
      this.thetas[i] = Math.random() * Math.PI * 2;
      this.jitters[i] = 0.72 + Math.random() * 0.26;
    }
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geo.setAttribute("position", this.positions);
    geo.setAttribute("color", this.colors);
    const mat = new THREE.PointsMaterial({
      size: 0.032,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  update(dt: number, speedFactor: number): void {
    const color = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      this.phases[i] = (this.phases[i] + (dt * this.speed * speedFactor) / SPAN) % 1;
      const z = Z_MIN + this.phases[i] * SPAN;
      const r = radiusAt(this.profile, z) * this.jitters[i];
      const theta = this.thetas[i] + z * 0.05;
      this.positions.setXYZ(i, Math.cos(theta) * r, Math.sin(theta) * r, z);
      this.colorFor(z, color);
      this.colors.setXYZ(i, color.r, color.g, color.b);
    }
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}

const COOL = new THREE.Color("#7fb2e8");
const COMPRESSED = new THREE.Color("#e8f1fa");
const FLAME = new THREE.Color("#ff7a2a");
const EXHAUST = new THREE.Color("#ffd28a");

export class Airflow {
  group: THREE.Group;
  private bypass: Stream;
  private core: Stream;
  private currentSpeed = 1;
  private currentOpacity = 1;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = "airflow";

    this.bypass = new Stream(1100, BYPASS_PROFILE, 2.1, (_z, out) => out.copy(COOL));
    this.core = new Stream(650, CORE_PROFILE, 1.5, (z, out) => {
      if (z < 1.1) out.copy(COOL);
      else if (z < 3.1) out.lerpColors(COOL, COMPRESSED, (z - 1.1) / 2.0);
      else if (z < 3.7) out.lerpColors(COMPRESSED, FLAME, (z - 3.1) / 0.6);
      else out.lerpColors(FLAME, EXHAUST, Math.min((z - 3.7) / 2.7, 1));
    });
    this.group.add(this.bypass.points, this.core.points);
  }

  /** dt in seconds; targetSpeed/targetVisible come from the active chapter. */
  update(dt: number, targetSpeed: number, targetVisible: boolean): void {
    this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(dt * 3, 1);
    const targetOpacity = targetVisible ? 0.85 : 0;
    this.currentOpacity += (targetOpacity - this.currentOpacity) * Math.min(dt * 3, 1);

    for (const stream of [this.bypass, this.core]) {
      const mat = stream.points.material as THREE.PointsMaterial;
      mat.opacity = this.currentOpacity;
      stream.points.visible = this.currentOpacity > 0.02;
    }
    if (this.currentOpacity > 0.02) {
      this.bypass.update(dt, this.currentSpeed);
      this.core.update(dt, this.currentSpeed);
    }
  }
}
