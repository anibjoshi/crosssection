export type Spool = "n1" | "n2" | "static";

export interface NodeSpec {
  pattern: string;
  count: number;
}

export interface Placeholder {
  type: "shell" | "bladeRows" | "shaft" | "box" | "radialArray" | "torusSet";
  [key: string]: unknown;
}

export interface Component {
  id: string;
  name: string;
  spool: Spool;
  section: "external" | "cold" | "core" | "hot";
  description: string;
  stations?: string[];
  nodes: NodeSpec[];
  placeholder: Placeholder;
}

export interface Station {
  id: string;
  z: number;
  label: string;
}

export interface ComponentGraph {
  engine: {
    id: string;
    name: string;
    description: string;
    overallLength: number;
    fanRadius: number;
  };
  stations: Station[];
  components: Component[];
}

export interface Source {
  title: string;
  section?: string;
  url: string;
  accessed: string;
  status?: "verified" | "needs-verification";
}

export interface Claim {
  id: string;
  claim: string;
  level: "introductory" | "intermediate" | "qualitative";
  sources: Source[];
  sceneNodes: string[];
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface SceneState {
  opacity?: Record<string, number>;
  highlight?: string[];
  explode?: { components: string[]; amount: number };
  spools?: { n1?: number; n2?: number; rampTo?: { n1?: number; n2?: number } };
  airflow?: { visible?: boolean; speed?: number; split?: boolean };
  spoolFocus?: boolean;
}

export interface Chapter {
  id: string;
  order: number;
  title: string;
  question: string;
  narrative: string;
  claims: string[];
  camera: {
    mode: "orbit" | "travel";
    start: CameraPose;
    end?: CameraPose;
    travel?: { zFrom: number; zTo: number; offset: [number, number] };
  };
  sceneState: SceneState;
}
