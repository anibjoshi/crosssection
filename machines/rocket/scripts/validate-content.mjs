#!/usr/bin/env node
/**
 * Content integrity gate for the CSR-2 rocket.
 *
 *   1. components.json, claims.json, chapters/*.json match their JSON Schemas
 *   2. every claim's sceneNodes glob resolves to >= 1 node in the component graph
 *   3. every chapter references only existing claims and component ids
 *   4. content/flight.json is fresh relative to rocket-design.json
 *
 * Errors exit 1 (CI gate); warnings exit 0.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import { serializeFlight } from "./derive-flight.mjs";

const Ajv2020 = Ajv2020Module.default ?? Ajv2020Module;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

const errors = [];
const warnings = [];

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateComponents = ajv.compile(readJson("content/schema/component.schema.json"));
const validateClaim = ajv.compile(readJson("content/schema/claim.schema.json"));
const validateChapter = ajv.compile(readJson("content/schema/chapter.schema.json"));

const graph = readJson("content/components.json");
const claims = readJson("content/claims.json");
const chapterFiles = readdirSync(join(root, "content/chapters")).filter((f) => f.endsWith(".json")).sort();
const chapters = chapterFiles.map((f) => ({ file: `content/chapters/${f}`, data: readJson(`content/chapters/${f}`) }));

const schemaCheck = (ok, validator, label) => {
  if (!ok) {
    for (const e of validator.errors ?? []) {
      errors.push(`${label}: schema violation at ${e.instancePath || "/"} — ${e.message}`);
    }
  }
};

schemaCheck(validateComponents(graph), validateComponents, "components.json");
claims.forEach((c, i) => schemaCheck(validateClaim(c), validateClaim, `claims.json[${i}] (${c.id ?? "?"})`));
chapters.forEach(({ file, data }) => schemaCheck(validateChapter(data), validateChapter, file));

// --- Node-name set ------------------------------------------------------------
const nodeNames = new Set();
const componentIds = new Set();
const stationIds = new Set(graph.stations.map((s) => s.id));

for (const comp of graph.components) {
  if (componentIds.has(comp.id)) errors.push(`components.json: duplicate component id "${comp.id}"`);
  componentIds.add(comp.id);
  for (const spec of comp.nodes) {
    if (spec.count > 1 && !spec.pattern.includes("{i}")) {
      errors.push(`component "${comp.id}": node pattern "${spec.pattern}" has count ${spec.count} but no {i} placeholder`);
      continue;
    }
    for (let i = 1; i <= spec.count; i++) {
      const name = spec.pattern.replace("{i}", String(i));
      if (nodeNames.has(name)) errors.push(`component "${comp.id}": node name "${name}" collides with another component's node`);
      nodeNames.add(name);
    }
  }
  for (const st of comp.stations ?? []) {
    if (!stationIds.has(st)) errors.push(`component "${comp.id}": unknown station "${st}"`);
  }
}

// --- Claims -------------------------------------------------------------------
const globToRegex = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
const claimIds = new Set();

for (const claim of claims) {
  if (claimIds.has(claim.id)) errors.push(`claims.json: duplicate claim id "${claim.id}"`);
  claimIds.add(claim.id);
  for (const glob of claim.sceneNodes ?? []) {
    const re = globToRegex(glob);
    if (![...nodeNames].some((n) => re.test(n))) {
      errors.push(`claim "${claim.id}": sceneNodes glob "${glob}" matches no node in the component graph`);
    }
  }
  for (const src of claim.sources ?? []) {
    if (src.status === "needs-verification") {
      warnings.push(`claim "${claim.id}": source "${src.title}" is marked needs-verification`);
    }
  }
}

// --- Flight data freshness ------------------------------------------------------
if (readFileSync(join(root, "content/flight.json"), "utf8") !== serializeFlight()) {
  errors.push("content/flight.json is stale relative to rocket-design.json — run: npm run flight");
}

// --- Chapters -------------------------------------------------------------------
const referencedClaims = new Set();
const orders = new Set();

for (const { file, data } of chapters) {
  if (orders.has(data.order)) errors.push(`${file}: duplicate chapter order ${data.order}`);
  orders.add(data.order);

  for (const cid of data.claims ?? []) {
    if (!claimIds.has(cid)) errors.push(`${file}: references unknown claim "${cid}"`);
    referencedClaims.add(cid);
  }
  for (const [i, block] of (data.deepDive ?? []).entries()) {
    for (const cid of block.claims ?? []) {
      if (!claimIds.has(cid)) errors.push(`${file}: deepDive[${i}] references unknown claim "${cid}"`);
      referencedClaims.add(cid);
    }
  }

  const state = data.sceneState ?? {};
  const compRefs = [
    ...Object.keys(state.opacity ?? {}),
    ...(state.highlight ?? []),
    ...(state.explode?.components ?? []),
    ...(state.offset?.components ?? []),
  ];
  for (const id of compRefs) {
    if (!componentIds.has(id)) errors.push(`${file}: sceneState references unknown component "${id}"`);
  }
}

for (let i = 1; i <= chapters.length; i++) {
  if (!orders.has(i)) errors.push(`chapters: order values must be contiguous 1..${chapters.length}; missing ${i}`);
}
for (const cid of claimIds) {
  if (!referencedClaims.has(cid)) warnings.push(`claim "${cid}" is not referenced by any chapter`);
}

console.log(`components: ${componentIds.size}  nodes: ${nodeNames.size}  claims: ${claimIds.size}  chapters: ${chapters.length}`);
for (const w of warnings) console.log(`  warn: ${w}`);
for (const e of errors) console.error(`  ERROR: ${e}`);
if (errors.length) {
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log(`\nContent graph is consistent.${warnings.length ? ` (${warnings.length} warning(s))` : ""}`);
