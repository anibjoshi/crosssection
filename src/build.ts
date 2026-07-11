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
  material: THREE.MeshStandardMaterial;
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

function makeMaterial(p: Placeholder): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(str(p.color, "#9aa1aa")),
    roughness: num(p.roughness, 0.55),
    metalness: 0.75,
    transparent: true,
    opacity: num(p.opacity, 1),
    side: THREE.DoubleSide,
  });
  if (typeof p.emissive === "string") {
    mat.emissive = new THREE.Color(p.emissive);
    mat.emissiveIntensity = num(p.emissiveIntensity, 0.3);
  }
  return mat;
}

/** Open cylindrical shell along +z; radiusStart at zStart, radiusEnd at zEnd. */
function shellMesh(zStart: number, zEnd: number, rStart: number, rEnd: number, mat: THREE.Material, closed = false): THREE.Mesh {
  const h = Math.max(zEnd - zStart, 0.01);
  const geo = new THREE.CylinderGeometry(rEnd, rStart, h, 64, 1, !closed);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = (zStart + zEnd) / 2;
  return mesh;
}

function bladeRing(rInner: number, rOuter: number, blades: number, chord: number, role: string, mat: THREE.Material): THREE.Object3D {
  const holder = new THREE.Group();
  const span = Math.max(rOuter - rInner, 0.02);

  if (role === "rotor") {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rInner, rInner, chord * 1.15, 32).rotateX(Math.PI / 2), mat);
    holder.add(hub);
  } else {
    const ring = shellMesh(-chord * 0.6, chord * 0.6, rOuter + 0.015, rOuter + 0.015, mat);
    holder.add(ring);
  }

  const bladeGeo = new THREE.BoxGeometry(0.018, span, chord);
  const inst = new THREE.InstancedMesh(bladeGeo, mat, blades);
  const twistAxis = new THREE.Vector3(0, 1, 0);
  const twist = role === "rotor" ? 0.55 : -0.5;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qTwist = new THREE.Quaternion().setFromAxisAngle(twistAxis, twist);
  const scale = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  for (let i = 0; i < blades; i++) {
    const theta = (i / blades) * Math.PI * 2;
    const rMid = rInner + span / 2;
    pos.set(Math.cos(theta) * rMid, Math.sin(theta) * rMid, 0);
    q.setFromEuler(new THREE.Euler(0, 0, theta - Math.PI / 2));
    q.multiply(qTwist);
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

function buildComponent(component: Component): { group: THREE.Group; material: THREE.MeshStandardMaterial; nodes: BuiltNode[] } {
  const p = component.placeholder;
  const group = new THREE.Group();
  group.name = component.id;
  const material = makeMaterial(p);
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
        addNode(allNames[1], shellMesh(plug.zStart, plug.zEnd, plug.rStart, plug.rEnd, material, true));
      }
      break;
    }
    case "bladeRows": {
      const rows = num(p.rows, 1);
      const zStart = num(p.zStart);
      const zEnd = num(p.zEnd);
      const rowSpec = component.nodes.find((n) => n.pattern.includes("{i}")) ?? component.nodes[component.nodes.length - 1];
      const spinner = p.spinner as { zStart: number; zEnd: number; rStart: number; rEnd: number } | undefined;
      if (spinner) {
        addNode(component.nodes[0].pattern, shellMesh(spinner.zStart, spinner.zEnd, spinner.rStart, spinner.rEnd, material, true));
      }
      for (let i = 0; i < rows; i++) {
        const t = rows === 1 ? 0 : i / (rows - 1);
        const z = zStart + t * (zEnd - zStart);
        const rOuter = num(p.rOuterStart) + t * (num(p.rOuterEnd) - num(p.rOuterStart));
        const ring = bladeRing(num(p.rInner), rOuter, num(p.blades, 30), num(p.chord, 0.06), str(p.role, "rotor"), material);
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

  return { group, material, nodes };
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
    const { group, material, nodes } = buildComponent(component);
    if (component.spool === "n1") spools.n1.add(group);
    else if (component.spool === "n2") spools.n2.add(group);
    else root.add(group);

    const built: BuiltComponent = { component, group, material, nodes };
    components.set(component.id, built);
    for (const node of nodes) nodesByName.set(node.name, node);
  }

  return { root, spools, components, nodesByName };
}
