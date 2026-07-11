import * as THREE from "three";
import type { Component, ComponentGraph, Placeholder } from "./types";

export interface BuiltNode {
  name: string;
  object: THREE.Object3D;
  baseZ: number;
}

export interface BuiltComponent {
  component: Component;
  group: THREE.Group;
  /** All materials belonging to this component (primary first) — chapter opacity/highlight applies to every one. */
  materials: THREE.MeshStandardMaterial[];
  nodes: BuiltNode[];
}

export interface BuiltEngine {
  root: THREE.Group;
  spools: { n1: THREE.Group; n2: THREE.Group };
  components: Map<string, BuiltComponent>;
  nodesByName: Map<string, BuiltNode>;
}

const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === "string" ? v : fallback);

// --- Painted textures (generated locally; nothing external) -------------------

/** Spinner swirl: the white comma on a dark cone that every airliner wears. */
function spiralTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#2b2e33";
  ctx.fillRect(0, 0, 512, 512);
  // Lathe UV: u = angle around the axis, v = along profile (tip->base).
  // A swirl = a stripe whose u drifts with v, widening toward the base.
  ctx.fillStyle = "#eceff2";
  ctx.beginPath();
  const turns = 1.25;
  for (let i = 0; i <= 64; i++) {
    const v = i / 64;
    const u = ((v * turns) % 1) * 512;
    const w = 46 + v * 120;
    if (i === 0) ctx.moveTo(u, v * 512);
    ctx.lineTo(u + w, v * 512);
  }
  for (let i = 64; i >= 0; i--) {
    const v = i / 64;
    const u = ((v * turns) % 1) * 512;
    ctx.lineTo(u, v * 512);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Titanium heat colors for the core nozzle: steel -> straw -> violet-blue -> soot. */
function heatTintTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#43454c");
  grad.addColorStop(0.3, "#5a6a8f");
  grad.addColorStop(0.55, "#7a6a9a");
  grad.addColorStop(0.75, "#b98a4e");
  grad.addColorStop(0.92, "#c9c2b2");
  grad.addColorStop(1.0, "#b8bcc2");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Composite fan blade: near-black body with a polished leading-edge strip. */
function fanBladeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 8;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#23262b";
  ctx.fillRect(0, 0, 256, 8);
  const grad = ctx.createLinearGradient(0, 0, 34, 0);
  grad.addColorStop(0, "#d9dde2");
  grad.addColorStop(1, "#3a3e45");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 34, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedHeatTex: THREE.CanvasTexture | null = null;
let sharedFanTex: THREE.CanvasTexture | null = null;

function makeMaterial(p: Placeholder): THREE.MeshStandardMaterial {
  const style = str(p.style, "");
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(str(p.color, "#9aa1aa")),
    roughness: num(p.roughness, 0.55),
    metalness: 0.75,
    transparent: true,
    opacity: num(p.opacity, 1),
    depthWrite: num(p.opacity, 1) > 0.6,
    side: THREE.DoubleSide,
  });
  if (style === "metal") {
    mat.metalness = 0.95;
    mat.roughness = num(p.roughness, 0.3);
  } else if (style === "heatTint") {
    sharedHeatTex ??= heatTintTexture();
    mat.map = sharedHeatTex;
    mat.color.set("#ffffff");
    mat.metalness = 0.9;
    mat.roughness = 0.3;
  } else if (style === "compositeFan") {
    sharedFanTex ??= fanBladeTexture();
    mat.map = sharedFanTex;
    mat.color.set("#ffffff");
    mat.metalness = 0.55;
    mat.roughness = 0.4;
  } else if (p.type === "nacelleCowl" || p.type === "chevronNozzle") {
    mat.metalness = 0.15;
    mat.roughness = num(p.roughness, 0.25);
  }
  if (typeof p.emissive === "string") {
    mat.emissive = new THREE.Color(p.emissive);
    mat.emissiveIntensity = num(p.emissiveIntensity, 0.3);
  }
  return mat;
}

// --- Geometry helpers ----------------------------------------------------------

/** Open cylindrical shell along +z; radiusStart at zStart, radiusEnd at zEnd. */
function shellMesh(zStart: number, zEnd: number, rStart: number, rEnd: number, mat: THREE.Material, closed = false): THREE.Mesh {
  const h = Math.max(zEnd - zStart, 0.01);
  const geo = new THREE.CylinderGeometry(rEnd, rStart, h, 64, 1, !closed);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = (zStart + zEnd) / 2;
  return mesh;
}

/** Surface of revolution around +z from (r, z) profile points. */
function latheMesh(profile: [number, number][], mat: THREE.Material, segments = 96): THREE.Mesh {
  const pts = profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.001), z));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(Math.PI / 2); // lathe axis +Y -> +Z (matches z-up-the-flow convention)
  return new THREE.Mesh(geo, mat);
}

/** Conical shell whose trailing edge scallops into chevrons. */
function chevronShellMesh(
  zStart: number,
  zEnd: number,
  rStart: number,
  rEnd: number,
  chevrons: number,
  amp: number,
  mat: THREE.Material
): THREE.Mesh {
  const segTheta = 240;
  const segZ = 10;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segTheta; i++) {
    const theta = (i / segTheta) * Math.PI * 2;
    const zRear = zEnd - amp * (0.5 + 0.5 * Math.cos(chevrons * theta));
    for (let j = 0; j <= segZ; j++) {
      const v = j / segZ;
      const z = zStart + v * (zRear - zStart);
      const r = rStart + v * (rEnd - rStart);
      positions.push(Math.cos(theta) * r, Math.sin(theta) * r, z);
    }
  }
  for (let i = 0; i < segTheta; i++) {
    for (let j = 0; j < segZ; j++) {
      const a = i * (segZ + 1) + j;
      const b = (i + 1) * (segZ + 1) + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

interface BladeParams {
  span: number;
  chord: number;
  camber: number;
  staggerRoot: number;
  staggerTip: number;
  sweep: number;
  wideChord: boolean;
}

/**
 * Cambered, twisted blade as a thin parametric surface.
 * Local frame: +y radial (root at y=0), chord along z, camber bulge along x.
 * Twist (stagger) rotates each spanwise section about the radial axis.
 */
function bladeGeometry(p: BladeParams): THREE.BufferGeometry {
  const segS = 12;
  const segC = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segS; i++) {
    const t = i / segS;
    const chord = p.wideChord ? p.chord * (0.68 + 0.5 * Math.sin(Math.PI * Math.min(t * 0.85 + 0.1, 1))) : p.chord;
    const stagger = p.staggerRoot + (p.staggerTip - p.staggerRoot) * t;
    const cos = Math.cos(stagger);
    const sin = Math.sin(stagger);
    const zShift = p.sweep * t * t;
    for (let j = 0; j <= segC; j++) {
      const s = j / segC - 0.5; // chordwise, -0.5 .. 0.5 (j=0 -> leading edge)
      const camberX = p.camber * chord * (1 - (2 * s) * (2 * s));
      const cz = s * chord;
      // rotate (x, z) section about the radial (y) axis by stagger
      const x = camberX * cos - cz * sin;
      const z = camberX * sin + cz * cos + zShift;
      positions.push(x, t * p.span, z);
      uvs.push(j / segC, t);
    }
  }
  for (let i = 0; i < segS; i++) {
    for (let j = 0; j < segC; j++) {
      const a = i * (segC + 1) + j;
      const b = (i + 1) * (segC + 1) + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function bladeRing(
  rInner: number,
  rOuter: number,
  blades: number,
  chord: number,
  role: string,
  style: string,
  mat: THREE.Material
): THREE.Object3D {
  const holder = new THREE.Group();
  const span = Math.max(rOuter - rInner, 0.02);
  const isFan = style === "compositeFan";
  const isTurbine = style === "turbine";

  if (role === "rotor") {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rInner, rInner, chord * 1.15, 32).rotateX(Math.PI / 2), mat);
    holder.add(hub);
  } else {
    const ring = shellMesh(-chord * 0.6, chord * 0.6, rOuter + 0.015, rOuter + 0.015, mat);
    holder.add(ring);
  }

  const sign = role === "rotor" ? 1 : -1;
  const geo = bladeGeometry({
    span,
    chord,
    camber: isFan ? 0.07 : isTurbine ? 0.18 : 0.1,
    staggerRoot: sign * (isFan ? 0.5 : 0.45),
    staggerTip: sign * (isFan ? 1.05 : 0.6),
    sweep: isFan ? 0.14 : 0,
    wideChord: isFan,
  });
  const inst = new THREE.InstancedMesh(geo, mat, blades);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  for (let i = 0; i < blades; i++) {
    const theta = (i / blades) * Math.PI * 2;
    pos.set(Math.cos(theta) * rInner, Math.sin(theta) * rInner, 0);
    q.setFromEuler(new THREE.Euler(0, 0, theta - Math.PI / 2));
    m.compose(pos, q, scale);
    inst.setMatrixAt(i, m);
  }
  holder.add(inst);
  return holder;
}

function expandNodeNames(component: Component): string[] {
  const names: string[] = [];
  for (const spec of component.nodes) {
    for (let i = 1; i <= spec.count; i++) names.push(spec.pattern.replace("{i}", String(i)));
  }
  return names;
}

function buildComponent(component: Component): { group: THREE.Group; materials: THREE.MeshStandardMaterial[]; nodes: BuiltNode[] } {
  const p = component.placeholder;
  const group = new THREE.Group();
  group.name = component.id;
  const material = makeMaterial(p);
  const materials: THREE.MeshStandardMaterial[] = [material];
  const nodes: BuiltNode[] = [];
  const allNames = expandNodeNames(component);

  const addNode = (name: string, object: THREE.Object3D) => {
    object.name = name;
    group.add(object);
    nodes.push({ name, object, baseZ: object.position.z });
  };

  switch (p.type) {
    case "shell": {
      addNode(allNames[0], shellMesh(num(p.zStart), num(p.zEnd), num(p.rStart), num(p.rEnd), material));
      const plug = p.plug as { zStart: number; zEnd: number; rStart: number; rEnd: number } | undefined;
      if (plug && allNames[1]) {
        const plugMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color("#3c3e44"),
          metalness: 0.85,
          roughness: 0.45,
          transparent: true,
        });
        materials.push(plugMat);
        const mesh = shellMesh(plug.zStart, plug.zEnd, plug.rStart, plug.rEnd, plugMat, true);
        addNode(allNames[1], mesh);
      }
      break;
    }
    case "nacelleCowl": {
      const zStart = num(p.zStart);
      const zEnd = num(p.zEnd);
      const rLip = num(p.rLip, 1.66);
      const rMax = num(p.rMax, 1.8);
      const rExit = num(p.rExit, 1.55);
      const rInner = rLip - 0.14;
      // inner duct lip -> rounded leading edge -> outer barrel -> trailing edge
      const profile: [number, number][] = [
        [rInner + 0.02, zStart + 0.55],
        [rInner, zStart + 0.28],
        [rInner + 0.01, zStart + 0.12],
        [rLip - 0.06, zStart + 0.02],
        [rLip, zStart],
        [rMax - 0.02, zStart + 0.45],
        [rMax, zStart + 0.95],
        [rMax - 0.03, zStart + 1.6],
        [rExit + 0.05, zEnd - 0.5],
        [rExit, zEnd],
      ];
      addNode(allNames[0], latheMesh(profile, material));
      break;
    }
    case "chevronNozzle": {
      addNode(
        allNames[0],
        chevronShellMesh(num(p.zStart), num(p.zEnd), num(p.rStart), num(p.rEnd), num(p.chevrons, 18), num(p.amp, 0.17), material)
      );
      break;
    }
    case "bladeRows": {
      const rows = num(p.rows, 1);
      const zStart = num(p.zStart);
      const zEnd = num(p.zEnd);
      const style = str(p.style, component.section === "hot" ? "turbine" : "");
      const rowSpec = component.nodes.find((n) => n.pattern.includes("{i}")) ?? component.nodes[component.nodes.length - 1];
      const spinner = p.spinner as { zStart: number; zEnd: number; rStart: number; rEnd: number } | undefined;
      if (spinner) {
        const spinMat = new THREE.MeshStandardMaterial({
          map: spiralTexture(),
          metalness: 0.3,
          roughness: 0.35,
          transparent: true,
        });
        materials.push(spinMat);
        const len = spinner.zEnd - spinner.zStart;
        const profile: [number, number][] = [
          [0.001, spinner.zStart],
          [spinner.rEnd * 0.35, spinner.zStart + len * 0.35],
          [spinner.rEnd * 0.7, spinner.zStart + len * 0.68],
          [spinner.rEnd, spinner.zEnd],
        ];
        addNode(component.nodes[0].pattern, latheMesh(profile, spinMat, 64));
      }
      for (let i = 0; i < rows; i++) {
        const t = rows === 1 ? 0 : i / (rows - 1);
        const z = zStart + t * (zEnd - zStart);
        const rOuter = num(p.rOuterStart) + t * (num(p.rOuterEnd) - num(p.rOuterStart));
        const ring = bladeRing(num(p.rInner), rOuter, num(p.blades, 30), num(p.chord, 0.06), str(p.role, "rotor"), style, material);
        ring.position.z = z;
        addNode(rowSpec.pattern.replace("{i}", String(i + 1)), ring);
      }
      break;
    }
    case "shaft": {
      const mesh = shellMesh(num(p.zStart), num(p.zEnd), num(p.radius), num(p.radius), material, true);
      addNode(allNames[0], mesh);
      break;
    }
    case "box": {
      const size = p.size as [number, number, number];
      const center = p.center as [number, number, number];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...center);
      addNode(allNames[0], mesh);
      break;
    }
    case "radialArray": {
      const count = num(p.count, 1);
      const size = p.size as [number, number, number];
      const radius = num(p.radius);
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[2], size[1]), material);
        mesh.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius, num(p.z));
        mesh.rotation.z = theta - Math.PI / 2;
        addNode(allNames[i], mesh);
      }
      break;
    }
    case "torusSet": {
      const zList = p.zList as number[];
      zList.forEach((z, i) => {
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(num(p.radius, 0.14), num(p.tube, 0.025), 12, 40), material);
        mesh.position.z = z;
        addNode(allNames[i], mesh);
      });
      break;
    }
  }

  return { group, materials, nodes };
}

export function buildEngine(graph: ComponentGraph): BuiltEngine {
  const root = new THREE.Group();
  root.name = graph.engine.id;
  const spools = { n1: new THREE.Group(), n2: new THREE.Group() };
  spools.n1.name = "spool_n1";
  spools.n2.name = "spool_n2";
  root.add(spools.n1, spools.n2);

  const components = new Map<string, BuiltComponent>();
  const nodesByName = new Map<string, BuiltNode>();

  for (const component of graph.components) {
    const { group, materials, nodes } = buildComponent(component);
    if (component.spool === "n1") spools.n1.add(group);
    else if (component.spool === "n2") spools.n2.add(group);
    else root.add(group);

    const built: BuiltComponent = { component, group, materials, nodes };
    components.set(component.id, built);
    for (const node of nodes) nodesByName.set(node.name, node);
  }

  return { root, spools, components, nodesByName };
}
