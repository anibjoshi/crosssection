import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import "./style.css";
import componentsJson from "../content/components.json";
import claimsJson from "../content/claims.json";
import flightJson from "../content/flight.json";
import { buildRocket } from "./build";
import { Plume } from "./plume";
import { applyComponentState, chapterTargets } from "./chapters";
import { renderDots, renderPanel } from "./ui";
import type { AudienceMode, Chapter, Claim, ComponentGraph, FlightData } from "./types";

const graph = componentsJson as unknown as ComponentGraph;
const claims = claimsJson as unknown as Claim[];
const flight = flightJson as unknown as FlightData;
const claimsById = new Map(claims.map((c) => [c.id, c]));

const chapterModules = import.meta.glob("../content/chapters/*.json", { eager: true }) as Record<string, { default: Chapter }>;
const chapters = Object.values(chapterModules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order);

const VH_PER_CHAPTER = 1.6;

// --- Renderer / scene ----------------------------------------------------------
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b0e14");
scene.fog = new THREE.Fog("#0b0e14", 90, 220);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
camera.position.set(38, 12, 34);

scene.add(new THREE.HemisphereLight("#cfe0f0", "#1c1f26", 0.5));
const key = new THREE.DirectionalLight("#fff4e0", 1.4);
key.position.set(60, 80, 40);
scene.add(key);
const rim = new THREE.DirectionalLight("#8fb4dd", 0.5);
rim.position.set(-50, 30, -60);
scene.add(rim);

const rocket = buildRocket(graph);
scene.add(rocket.root);

const plume = new Plume();
rocket.root.add(plume.group); // vehicle-local: streams down the stack

// Launch pad: flame trench floor 4 m below the vehicle, hold-down mount posts
const groundMat = new THREE.MeshStandardMaterial({ color: "#161a21", roughness: 1, metalness: 0, transparent: true });
const ground = new THREE.Mesh(new THREE.CircleGeometry(140, 64), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -4;
scene.add(ground);
const padMat = new THREE.MeshStandardMaterial({ color: "#2a2f38", roughness: 0.8, metalness: 0.2, transparent: true });
const pad = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const theta = (i / 4) * Math.PI * 2 + Math.PI / 4;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.9, 0.6), padMat);
  post.position.set(Math.cos(theta) * 2.05, -2.0, Math.sin(theta) * 2.05);
  pad.add(post);
}
const apron = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.5, 0.4, 48), padMat);
apron.position.y = -3.9;
pad.add(apron);
scene.add(pad);

// --- Scroll plumbing --------------------------------------------------------------
const scrollSpace = document.getElementById("scroll-space") as HTMLElement;
scrollSpace.style.height = `${chapters.length * VH_PER_CHAPTER * 100}vh`;

const panel = document.getElementById("panel") as HTMLElement;
const hint = document.getElementById("scroll-hint") as HTMLElement;
const stationHud = document.getElementById("station-hud") as HTMLElement;

const dots = renderDots(chapters, (index) => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: ((index + 0.5) / chapters.length) * max, behavior: "smooth" });
});

// --- Audience mode ------------------------------------------------------------------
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
  activeChapter = -1;
}
modeButtons.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode as AudienceMode)));

let activeChapter = -1;

function setActiveChapter(index: number): void {
  if (index === activeChapter) return;
  activeChapter = index;
  panel.innerHTML = renderPanel(chapters[index], chapters.length, claimsById, mode, flight);
  dots.forEach((dot, i) => dot.classList.toggle("active", i === index));
}

// --- Anatomy HUD during the travel chapter -------------------------------------------
let hudStation = "";

function updateStationHud(travelHeight: number | null): void {
  if (travelHeight === null) {
    if (hudStation) {
      hudStation = "";
      stationHud.hidden = true;
    }
    return;
  }
  let nearest: (typeof graph.stations)[number] | null = null;
  let best = 3.8;
  for (const st of graph.stations) {
    const d = Math.abs(st.z - travelHeight);
    if (d < best) {
      best = d;
      nearest = st;
    }
  }
  const key = nearest?.id ?? "";
  if (key === hudStation) return;
  hudStation = key;
  if (!nearest) {
    stationHud.hidden = true;
    return;
  }
  stationHud.hidden = false;
  stationHud.innerHTML = `<span class="st-id">${nearest.label.toUpperCase()}</span> ${nearest.hud ?? ""}`;
}

// --- QA overrides ----------------------------------------------------------------------
const chParam = new URLSearchParams(location.search).get("ch");
const chOverride = chParam ? parseFloat(chParam) : NaN;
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

// Deep link: #3 jumps to chapter 3.
const hashChapter = parseInt(location.hash.replace(/[^0-9]/g, ""), 10);
if (hashChapter >= 1 && hashChapter <= chapters.length) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: ((hashChapter - 0.5) / chapters.length) * max, behavior: "instant" });
}

// --- Resize --------------------------------------------------------------------------
function resize(): void {
  const { innerWidth: w, innerHeight: h } = window;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// --- Main loop --------------------------------------------------------------------------
const lookTarget = new THREE.Vector3(0, 17, 0);
let lastTime = performance.now();
let framesRun = 0;
const snapFrames = Number.isNaN(chOverride) ? 1 : 6;
let groundOpacity = 1;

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

  applyComponentState(rocket, chapter, local, dt);
  plume.update(dt, targets.plumeStage1, targets.plumeStage2, targets.groundVisible);
  updateStationHud(targets.travelHeight);

  groundOpacity += ((targets.groundVisible ? 1 : 0) - groundOpacity) * Math.min(dt * 3, 1);
  groundMat.opacity = groundOpacity;
  padMat.opacity = groundOpacity;
  ground.visible = groundOpacity > 0.02;
  pad.visible = groundOpacity > 0.02;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

setMode(mode);
setActiveChapter(0);
requestAnimationFrame(frame);
