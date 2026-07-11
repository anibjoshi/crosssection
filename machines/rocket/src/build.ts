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
  materials: THREE.MeshStandardMaterial[];
  nodes: BuiltNode[];
}

export interface BuiltEngine {
  root: THREE.Group;
  components: Map<string, BuiltComponent>;
  nodesByName: Map<string, BuiltNode>;
}

const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === "string" ? v : fallback);

function makeMaterial(p: Placeholder): THREE.MeshStandardMaterial {
  const style = str(p.style, "");
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(str(p.color, "#9aa1aa")),
    roughness: num(p.roughness, 0.5),
    metalness: 0.6,
    transparent: true,
    opacity: num(p.opacity, 1),
    depthWrite: num(p.opacity, 1) > 0.6,
    side: THREE.DoubleSide,
  });
  if (style === "paint") {
    mat.metalness = 0.1;
    mat.roughness = 0.3;
  } else if (style === "carbon") {
    mat.metalness = 0.25;
    mat.roughness = 0.55;
  } else if (style === "gold") {
    // multi-layer insulation foil
    mat.metalness = 0.9;
    mat.roughness = 0.35;
  }
  return mat;
}

/** Surface of revolution around +z from (r, z) profile points. */
function latheMesh(profile: [number, number][], mat: THREE.Material, segments = 72, phiStart = 0, phiLength = Math.PI * 2): THREE.Mesh {
  const pts = profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.001), z));
  const geo = new THREE.LatheGeometry(pts, segments, phiStart, phiLength);
  geo.rotateX(Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

function shellMesh(zStart: number, zEnd: number, rStart: number, rEnd: number, mat: THREE.Material, closed = false): THREE.Mesh {
  const h = Math.max(zEnd - zStart, 0.01);
  const geo = new THREE.CylinderGeometry(rEnd, rStart, h, 64, 1, !closed);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = (zStart + zEnd) / 2;
  return mesh;
}

/** Propellant tank: cylinder with elliptical dome ends. */
function tankMesh(zStart: number, zEnd: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const domeH = Math.min(radius * 0.55, (zEnd - zStart) * 0.28);
  const profile: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    profile.push([radius * Math.sin(a), zStart + domeH * (1 - Math.cos(a))]);
  }
  profile.push([radius, zEnd - domeH]);
  for (let i = 8; i >= 0; i--) {
    const a = (i / 8) * (Math.PI / 2);
    profile.push([radius * Math.sin(a), zEnd - domeH * (1 - Math.cos(a))]);
  }
  return latheMesh(profile, mat);
}

/** Engine bell: throat at top flaring to exit at bottom (rocket stands on +z up). */
function bellMesh(zExit: number, zTop: number, rExit: number, rThroat: number, mat: THREE.Material): THREE.Mesh {
  const profile: [number, number][] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n; // 0 at exit (bottom), 1 at throat (top)
    const r = rThroat + (rExit - rThroat) * Math.pow(1 - t, 1.6);
    profile.push([r, zExit + t * (zTop - zExit)]);
  }
  return latheMesh(profile, mat, 56);
}

/** Ogive fairing half from a base cylinder to a rounded tip. */
function fairingHalfMesh(
  zStart: number,
  zCylEnd: number,
  zTip: number,
  radius: number,
  mat: THREE.Material,
  phiStart: number
): THREE.Mesh {
  const profile: [number, number][] = [[radius, zStart], [radius, zCylEnd]];
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const r = radius * Math.cos((t * Math.PI) / 2) ** 0.78;
    profile.push([Math.max(r, 0.02), zCylEnd + t * (zTip - zCylEnd)]);
  }
  return latheMesh(profile, mat, 48, phiStart, Math.PI);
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
    case "shell":
      addNode(allNames[0], shellMesh(num(p.zStart), num(p.zEnd), num(p.rStart), num(p.rEnd), material));
      break;
    case "tank":
      addNode(allNames[0], tankMesh(num(p.zStart), num(p.zEnd), num(p.radius), material));
      break;
    case "pipe": {
      const mesh = shellMesh(num(p.zStart), num(p.zEnd), num(p.radius), num(p.radius), material, true);
      addNode(allNames[0], mesh);
      break;
    }
    case "ring": {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(num(p.radius), num(p.tube, 0.08), 12, 64), material);
      mesh.position.z = num(p.z);
      addNode(allNames[0], mesh);
      break;
    }
    case "sphereSet": {
      const count = num(p.count, 1);
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(num(p.radius, 0.35), 20, 14), material);
        mesh.position.set(Math.cos(theta) * num(p.ringRadius), Math.sin(theta) * num(p.ringRadius), num(p.z));
        addNode(allNames[i], mesh);
      }
      break;
    }
    case "engineCluster": {
      const count = num(p.count, 7);
      for (let i = 0; i < count; i++) {
        const holder = new THREE.Group();
        if (i > 0) {
          const theta = ((i - 1) / (count - 1)) * Math.PI * 2;
          holder.position.set(Math.cos(theta) * num(p.ringRadius), Math.sin(theta) * num(p.ringRadius), 0);
        }
        holder.add(bellMesh(num(p.zExit), num(p.zTop), num(p.rExit), num(p.rThroat), material));
        addNode(allNames[i], holder);
      }
      break;
    }
    case "engineBell": {
      addNode(allNames[0], bellMesh(num(p.zExit), num(p.zTop), num(p.rExit), num(p.rThroat), material));
      if (allNames[1]) {
        const head = shellMesh(num(p.zTop), num(p.powerheadTop, num(p.zTop) + 0.7), 0.5, 0.45, material, true);
        addNode(allNames[1], head);
      }
      break;
    }
    case "cone":
      addNode(allNames[0], shellMesh(num(p.zStart), num(p.zEnd), num(p.rStart), num(p.rEnd), material));
      break;
    case "fairingHalves": {
      addNode(allNames[0], fairingHalfMesh(num(p.zStart), num(p.zCylEnd), num(p.zTip), num(p.radius), material, -Math.PI / 2));
      addNode(allNames[1], fairingHalfMesh(num(p.zStart), num(p.zCylEnd), num(p.zTip), num(p.radius), material, Math.PI / 2));
      break;
    }
    case "radialArray": {
      const count = num(p.count, 1);
      const size = p.size as [number, number, number];
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2 + Math.PI / 4;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[2], size[1]), material);
        mesh.position.set(Math.cos(theta) * num(p.radius), Math.sin(theta) * num(p.radius), num(p.z));
        mesh.rotation.z = theta - Math.PI / 2;
        addNode(allNames[i], mesh);
      }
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
  }

  return { group, materials, nodes };
}

export function buildRocket(graph: ComponentGraph): BuiltEngine {
  const root = new THREE.Group();
  root.name = graph.engine.id;
  // Graph convention: +z along the vehicle. Stand it up: +z (vehicle) -> +y (world).
  root.rotation.x = -Math.PI / 2;

  const components = new Map<string, BuiltComponent>();
  const nodesByName = new Map<string, BuiltNode>();

  for (const component of graph.components) {
    const { group, materials, nodes } = buildComponent(component);
    root.add(group);
    const built: BuiltComponent = { component, group, materials, nodes };
    components.set(component.id, built);
    for (const node of nodes) nodesByName.set(node.name, node);
  }

  return { root, components, nodesByName };
}
