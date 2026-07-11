import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import "./style.css";
import componentsJson from "../content/components.json";
import claimsJson from "../content/claims.json";
import cycleJson from "../content/cycle.json";
import { buildEngine } from "./build";
import { Airflow } from "./airflow";
import { applyComponentState, chapterTargets } from "./chapters";
import { renderDots, renderPanel } from "./ui";
import type { AudienceMode, Chapter, Claim, ComponentGraph, CycleData } from "./types";

const graph = componentsJson as unknown as ComponentGraph;
const claims = claimsJson as unknown as Claim[];
const cycle = cycleJson as unknown as CycleData;
const claimsById = new Map(claims.map((c) => [c.id, c]));
const cycleStationById = new Map(cycle.stations.map((s) => [s.id, s]));

const chapterModules = import.meta.glob("../content/chapters/*.json", { eager: true }) as Record<string, { default: Chapter }>;
const chapters = Object.values(chapterModules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order);

const VH_PER_CHAPTER = 1.6;

// --- Renderer / scene --------------------------------------------------------
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0d1016");
scene.fog = new THREE.Fog("#0d1016", 14, 30);

// Neutral studio environment so metals and gloss read correctly (all local, no assets)
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
camera.position.set(5.5, 2.2, -3.2);

scene.add(new THREE.HemisphereLight("#cfe0f0", "#23262c", 0.5));
const key = new THREE.DirectionalLight("#ffffff", 1.3);
key.position.set(5, 8, -4);
scene.add(key);
const rim = new THREE.DirectionalLight("#8fb4dd", 0.55);
rim.position.set(-6, 3, 8);
scene.add(rim);

const engine = buildEngine(graph);
scene.add(engine.root);

const airflow = new Airflow();
scene.add(airflow.group);

// --- Scroll plumbing ---------------------------------------------------------
const scrollSpace = document.getElementById("scroll-space") as HTMLElement;
scrollSpace.style.height = `${chapters.length * VH_PER_CHAPTER * 100}vh`;

const panel = document.getElementById("panel") as HTMLElement;
const hint = document.getElementById("scroll-hint") as HTMLElement;
const stationHud = document.getElementById("station-hud") as HTMLElement;

const dots = renderDots(chapters, (index) => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: ((index + 0.5) / chapters.length) * max, behavior: "smooth" });
});

// --- Audience mode: overview | engineering ------------------------------------
const modeParam = new URLSearchParams(location.search).get("mode");
let mode: AudienceMode =
  modeParam === "eng" || modeParam === "engineering"
    ? "engineering"
    : modeParam === "overview"
      ? "overview"
      : ((localStorage.getItem("crosssection-mode") as AudienceMode | null) ?? "overview");

const modeButtons = [...document.querySelectorAll<HTMLButtonElement>("#mode-toggle button")];

function setMode(next: AudienceMode): void {
  mode = next;
  localStorage.setItem("crosssection-mode", next);
  modeButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === next));
  activeChapter = -1; // force panel re-render
}
modeButtons.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode as AudienceMode)));

let activeChapter = -1;

function setActiveChapter(index: number): void {
  if (index === activeChapter) return;
  activeChapter = index;
  panel.innerHTML = renderPanel(chapters[index], chapters.length, claimsById, mode, cycle);
  dots.forEach((dot, i) => dot.classList.toggle("active", i === index));
}

// --- Station HUD: live Tt/pt readout while the camera travels the flow path ---
const stationZById = new Map(graph.stations.map((s) => [s.id, s.z]));
let hudStation = "";

function updateStationHud(chapter: Chapter, cameraZ: number): void {
  if (chapter.camera.mode !== "travel") {
    if (hudStation) {
      hudStation = "";
      stationHud.hidden = true;
    }
    return;
  }
  let nearest = "";
  let best = 0.35;
  for (const [id, z] of stationZById) {
    const d = Math.abs(z - cameraZ);
    if (d < best) {
      best = d;
      nearest = id;
    }
  }
  if (nearest === hudStation) return;
  hudStation = nearest;
  const data = nearest ? cycleStationById.get(nearest) : undefined;
  if (!data) {
    stationHud.hidden = true;
    return;
  }
  stationHud.hidden = false;
  stationHud.innerHTML = `<span class="st-id">STATION ${data.id}</span> ${data.label} · T<sub>t</sub> ${data.Tt_K.toLocaleString()} K · p<sub>t</sub> ${data.pt_kPa.toLocaleString()} kPa`;
}

// QA override: ?ch=4.5 pins the journey to chapter 4 at 50% local progress.
const chParam = new URLSearchParams(location.search).get("ch");
const chOverride = chParam ? parseFloat(chParam) : NaN;

// QA override: ?cam=x,y,z,tx,ty,tz pins the camera, ignoring chapter choreography.
const camParam = new URLSearchParams(location.search).get("cam");
const camOverride = camParam?.split(",").map(Number).filter((n) => !Number.isNaN(n));
const camPin = camOverride && camOverride.length === 6 ? camOverride : null;

function scrollProgress(): { index: number; local: number } {
  let f: number;
  if (!Number.isNaN(chOverride)) {
    f = Math.min(Math.max(chOverride - 1, 0), chapters.length - 1e-4);
  } else {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const t = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
    f = Math.min(t * chapters.length, chapters.length - 1e-4);
  }
  return { index: Math.floor(f), local: f - Math.floor(f) };
}

window.addEventListener("scroll", () => {
  if (window.scrollY > 40) hint.classList.add("hidden");
}, { passive: true });

// --- Resize ------------------------------------------------------------------
function resize(): void {
  const { innerWidth: w, innerHeight: h } = window;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// --- Main loop ---------------------------------------------------------------
// Deep link: #3 jumps to chapter 3.
const hashChapter = parseInt(location.hash.replace(/[^0-9]/g, ""), 10);
if (hashChapter >= 1 && hashChapter <= chapters.length) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: ((hashChapter - 0.5) / chapters.length) * max, behavior: "instant" });
}

const lookTarget = new THREE.Vector3(0, 0, 2.6);
const spoolAngle = { n1: 0, n2: 0 };
let lastTime = performance.now();
let framesRun = 0;
// With a ?ch override, snap the damped state for a few frames so QA
// screenshots capture the chapter's settled look, not a transition.
const snapFrames = Number.isNaN(chOverride) ? 1 : 6;

function frame(now: number): void {
  const rawDt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
  lastTime = now;
  const snapping = framesRun < snapFrames;
  const dt = snapping ? 0.5 : rawDt;
  framesRun++;

  const { index, local } = scrollProgress();
  setActiveChapter(index);
  const chapter = chapters[index];
  const targets = chapterTargets(chapter, local);

  const lambda = snapping ? 1 : Math.min(dt * 3.2, 1);
  if (camPin) {
    camera.position.set(camPin[0], camPin[1], camPin[2]);
    lookTarget.set(camPin[3], camPin[4], camPin[5]);
  } else {
    camera.position.lerp(targets.cameraPosition, lambda);
    lookTarget.lerp(targets.cameraTarget, lambda);
  }
  camera.lookAt(lookTarget);

  spoolAngle.n1 += targets.spoolSpeeds.n1 * dt * Math.PI * 2;
  spoolAngle.n2 += targets.spoolSpeeds.n2 * dt * Math.PI * 2;
  engine.spools.n1.rotation.z = spoolAngle.n1;
  engine.spools.n2.rotation.z = spoolAngle.n2;

  applyComponentState(engine, chapter, local, dt);
  airflow.update(dt, targets.airflowSpeed, targets.airflowVisible);
  updateStationHud(chapter, targets.cameraPosition.z);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

setMode(mode);
setActiveChapter(0);
requestAnimationFrame(frame);
