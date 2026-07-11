export type Spool = "n1" | "n2" | "static";

export interface NodeSpec {
  pattern: string;
  count: number;
}

export interface Placeholder {
  type: "shell" | "bladeRows" | "shaft" | "box" | "radialArray" | "torusSet" | "nacelleCowl" | "chevronNozzle";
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
  type?: "web" | "book";
  title: string;
  authors?: string;
  publisher?: string;
  section?: string;
  url?: string;
  accessed?: string;
  status?: "verified" | "needs-verification";
}

export interface Claim {
  id: string;
  claim: string;
  level: "introductory" | "intermediate" | "advanced" | "qualitative";
  sources: Source[];
  sceneNodes: string[];
}

export interface DeepDiveBlock {
  heading: string;
  body: string;
  claims?: string[];
  stations?: string[];
  showPerformance?: boolean;
  showFlows?: boolean;
  showShaftPower?: boolean;
  showCompression?: boolean;
}

export interface CycleStation {
  id: string;
  label: string;
  Tt_K: number;
  pt_kPa: number;
  note?: string;
}

export interface CycleData {
  designPoint: {
    condition: string;
    altitude_m: number;
    mach: number;
    T0_K: number;
    p0_kPa: number;
    V0_m_s: number;
  };
  stations: CycleStation[];
  flows: {
    total_kg_s: number;
    core_kg_s: number;
    bypass_kg_s: number;
    fuel_kg_s: number;
    fuelAirRatio: number;
  };
  performance: {
    thrust_kN: number;
    thrustBypass_kN: number;
    thrustCore_kN: number;
    bypassThrustShare: number;
    specificThrust_N_s_kg: number;
    tsfc_g_kN_s: number;
    etaThermal: number;
    etaPropulsive: number;
    etaOverall: number;
    V18_bypassJet_m_s: number;
    V8_coreJet_m_s: number;
    nprBypass: number;
    nprCore: number;
    bypassNozzleChoked: boolean;
    coreNozzleChoked: boolean;
  };
  shaftPower: {
    hpt_MW: number;
    lpt_MW: number;
    fan_MW: number;
    booster_MW: number;
    hpc_MW: number;
  };
  compression: {
    opr: number;
    fan: { stages: number; pressureRatio: number };
    booster: { stages: number; pressureRatio: number; perStage: number };
    hpc: { stages: number; pressureRatio: number; perStage: number };
    hpt: { stages: number };
    lpt: { stages: number };
  };
  spools: { n1DesignRpm: number; n2DesignRpm: number; fanTipSpeed_m_s: number };
}

export type AudienceMode = "overview" | "engineering";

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
  deepDive?: DeepDiveBlock[];
  camera: {
    mode: "orbit" | "travel";
    start: CameraPose;
    end?: CameraPose;
    travel?: { zFrom: number; zTo: number; offset: [number, number] };
  };
  sceneState: SceneState;
}
