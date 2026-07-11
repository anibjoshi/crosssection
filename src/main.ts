import * as THREE from "three";
import "./style.css";
import componentsJson from "../content/components.json";
import claimsJson from "../content/claims.json";
import { buildEngine } from "./build";
import { Airflow } from "./airflow";
import { applyComponentState, chapterTargets } from "./chapters";
import { renderDots, renderPanel } from "./ui";
import type { Chapter, Claim, ComponentGraph } from "./types";

const graph = componentsJson as unknown as ComponentGraph;
const claims = claimsJson as unknown as Claim[];
const claimsById = new Map(claims.map((c) => [c.id, c]));

const chapterModules = import.meta.glob("../content/chapters/*.json", { eager: true }) as Record<string, { default: Chapter }>;
const chapters = Object.values(chapterModules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order);

const VH_PER_CHAPTER = 1.6;

// --- Renderer / scene --------------------------------------------------------
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0d1016");
scene.fog = new THREE.Fog("#0d1016", 14, 30);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
camera.position.set(5.5, 2.2, -3.2);

scene.add(new THREE.HemisphereLight("#cfe0f0", "#23262c", 0.85));
const key = new THREE.DirectionalLight("#ffffff", 1.6);
key.position.set(5, 8, -4);
scene.add(key);
const rim = new THREE.DirectionalLight("#8fb4dd", 0.7);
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

const dots = renderDots(chapters, (index) => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: ((index + 0.5) / chapters.length) * max, behavior: "smooth" });
});

let activeChapter = -1;

function setActiveChapter(index: number): void {
  if (index === activeChapter) return;
  activeChapter = index;
  panel.innerHTML = renderPanel(chapters[index], chapters.length, claimsById);
  dots.forEach((dot, i) => dot.classList.toggle("active", i === index));
}

// QA override: ?ch=4.5 pins the journey to chapter 4 at 50% local progress.
const chParam = new URLSearchParams(location.search).get("ch");
const chOverride = chParam ? parseFloat(chParam) : NaN;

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
  camera.position.lerp(targets.cameraPosition, lambda);
  lookTarget.lerp(targets.cameraTarget, lambda);
  camera.lookAt(lookTarget);

  spoolAngle.n1 += targets.spoolSpeeds.n1 * dt * Math.PI * 2;
  spoolAngle.n2 += targets.spoolSpeeds.n2 * dt * Math.PI * 2;
  engine.spools.n1.rotation.z = spoolAngle.n1;
  engine.spools.n2.rotation.z = spoolAngle.n2;

  applyComponentState(engine, chapter, local, dt);
  airflow.update(dt, targets.airflowSpeed, targets.airflowVisible);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

setActiveChapter(0);
requestAnimationFrame(frame);
