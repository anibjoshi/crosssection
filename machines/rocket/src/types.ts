export interface NodeSpec {
  pattern: string;
  count: number;
}

export interface Placeholder {
  type: "shell" | "tank" | "pipe" | "sphereSet" | "ring" | "engineCluster" | "engineBell" | "cone" | "radialArray" | "fairingHalves" | "box";
  [key: string]: unknown;
}

export interface Component {
  id: string;
  name: string;
  section: "stage1" | "stage2" | "payload";
  description: string;
  stations?: string[];
  nodes: NodeSpec[];
  placeholder: Placeholder;
}

export interface Station {
  id: string;
  z: number;
  label: string;
  hud?: string;
}

export interface ComponentGraph {
  engine: {
    id: string;
    name: string;
    description: string;
    overallLength: number;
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
  showVehicle?: boolean;
  showStages?: boolean;
  showBudget?: boolean;
  showOrbit?: boolean;
  showComparison?: boolean;
  showEvents?: boolean;
}

export interface FlightStage {
  name: string;
  propellantMass_kg: number;
  dryMass_kg: number;
  propellantMassFraction: number;
  engines: string;
  thrustSeaLevel_kN?: number;
  thrustVacuum_kN: number;
  ispSeaLevel_s?: number;
  ispVacuum_s: number;
  effectiveIsp_s?: number;
  exhaustVelocityVac_m_s: number;
  massRatio: number;
  deltaV_m_s: number;
  burnTime_s: number;
  peakAccel_g_unthrottled?: number;
  twIgnition?: number;
}

export interface FlightData {
  vehicle: {
    name: string;
    liftoffMass_kg: number;
    payloadMass_kg: number;
    payloadFraction: number;
    height_m: number;
    diameter_m: number;
    twLiftoff: number;
  };
  orbit: {
    altitude_km: number;
    radius_km: number;
    circularVelocity_m_s: number;
    period_min: number;
    launchLatitude_deg: number;
  };
  deltaVBudget_m_s: {
    orbitalVelocity: number;
    gravityLoss: number;
    dragLoss: number;
    steeringLoss: number;
    rotationCredit: number;
    required: number;
    available: number;
    margin: number;
  };
  stages: FlightStage[];
  sstoComparison: {
    description: string;
    massRatio: number;
    deltaV_m_s: number;
    required_m_s: number;
    shortfall_m_s: number;
  };
  events: { t_s: number; label: string; note: string; approximate?: boolean }[];
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface SceneState {
  opacity?: Record<string, number>;
  highlight?: string[];
  explode?: { components: string[]; amount: number };
  offset?: { components: string[]; dz: number };
  plume?: { stage1?: boolean; stage2?: boolean; ramp?: boolean };
  ground?: boolean;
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

export type AudienceMode = "overview" | "engineering";
