import type { AudienceMode, Chapter, Claim, CycleData, DeepDiveBlock, Source } from "./types";

const escapeHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderSource(src: Source): string {
  const badge = src.status === "needs-verification" ? ' <span class="badge">unverified</span>' : "";
  const section = src.section ? ` — ${escapeHtml(src.section)}` : "";
  if (src.type === "book") {
    return `<li><span class="book">${escapeHtml(src.authors ?? "")}, <em>${escapeHtml(src.title)}</em>, ${escapeHtml(src.publisher ?? "")}</span>${section}${badge}</li>`;
  }
  return `<li><a href="${escapeHtml(src.url ?? "")}" target="_blank" rel="noopener">${escapeHtml(src.title)}</a>${section}${badge}</li>`;
}

function dataTable(rows: [string, string][], caption?: string): string {
  const body = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
  const cap = caption ? `<caption>${escapeHtml(caption)}</caption>` : "";
  return `<table class="data-table">${cap}<tbody>${body}</tbody></table>`;
}

function stationTable(cycle: CycleData, ids: string[]): string {
  const wanted = new Set(ids);
  const rows = cycle.stations
    .filter((s) => wanted.has(s.id))
    .map(
      (s) =>
        `<tr><td>${escapeHtml(s.id)}</td><td>${escapeHtml(s.label)}</td><td>${s.Tt_K.toLocaleString()}</td><td>${s.pt_kPa.toLocaleString()}</td></tr>`
    )
    .join("");
  return `<table class="data-table stations"><thead><tr><th>St</th><th></th><th>Tₜ (K)</th><th>pₜ (kPa)</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function blockTables(block: DeepDiveBlock, cycle: CycleData): string {
  let html = "";
  if (block.stations?.length) html += stationTable(cycle, block.stations);
  if (block.showFlows) {
    const f = cycle.flows;
    html += dataTable(
      [
        ["Total airflow", `${f.total_kg_s} kg/s`],
        ["Bypass / core", `${f.bypass_kg_s} / ${f.core_kg_s} kg/s`],
        ["Fuel flow", `${f.fuel_kg_s} kg/s`],
        ["Fuel–air ratio f", `${f.fuelAirRatio}`],
      ],
      "Flows at the cruise design point"
    );
  }
  if (block.showShaftPower) {
    const s = cycle.shaftPower;
    html += dataTable(
      [
        ["HPT → HPC", `${s.hpt_MW} MW`],
        ["LPT → fan + booster", `${s.lpt_MW} MW (${s.fan_MW} + ${s.booster_MW})`],
      ],
      "Shaft power balance"
    );
  }
  if (block.showCompression) {
    const c = cycle.compression;
    html += dataTable(
      [
        ["Overall pressure ratio", `${c.opr}`],
        ["Fan", `${c.fan.stages} stage · π ${c.fan.pressureRatio}`],
        ["Booster", `${c.booster.stages} stages · π ${c.booster.pressureRatio} (${c.booster.perStage}/stage)`],
        ["HPC", `${c.hpc.stages} stages · π ${c.hpc.pressureRatio} (${c.hpc.perStage}/stage)`],
      ],
      "Compression system"
    );
  }
  if (block.showPerformance) {
    const p = cycle.performance;
    html += dataTable(
      [
        ["Net thrust", `${p.thrust_kN} kN (${p.thrustBypass_kN} bypass + ${p.thrustCore_kN} core)`],
        ["Bypass share", `${Math.round(p.bypassThrustShare * 100)}%`],
        ["Specific thrust", `${p.specificThrust_N_s_kg} N·s/kg`],
        ["TSFC", `${p.tsfc_g_kN_s} g/(kN·s)`],
        ["Jet velocities V₁₈ / V₈", `${p.V18_bypassJet_m_s} / ${p.V8_coreJet_m_s} m/s`],
        ["ηₚ · ηₜₕ · ηₒ", `${p.etaPropulsive} · ${p.etaThermal} · ${p.etaOverall}`],
        ["Nozzle NPR (bypass / core)", `${p.nprBypass}${p.bypassNozzleChoked ? " (choked)" : ""} / ${p.nprCore}${p.coreNozzleChoked ? " (choked)" : ""}`],
      ],
      "Cruise design-point performance"
    );
  }
  return html;
}

export function renderPanel(
  chapter: Chapter,
  total: number,
  claimsById: Map<string, Claim>,
  mode: AudienceMode,
  cycle: CycleData
): string {
  const claimIds = [...chapter.claims];
  if (mode === "engineering") {
    for (const block of chapter.deepDive ?? []) {
      for (const id of block.claims ?? []) if (!claimIds.includes(id)) claimIds.push(id);
    }
  }
  const claims = claimIds.map((id) => claimsById.get(id)).filter((c): c is Claim => Boolean(c));
  const sourceCount = claims.reduce((n, c) => n + c.sources.length, 0);

  const claimItems = claims
    .map((claim) => {
      const level = claim.level === "advanced" ? ' <span class="level">advanced</span>' : "";
      const sources = claim.sources.map(renderSource).join("");
      return `<li class="claim"><p>${escapeHtml(claim.claim)}${level}</p><ul class="src-list">${sources}</ul></li>`;
    })
    .join("");

  const deepDive =
    mode === "engineering"
      ? (chapter.deepDive ?? [])
          .map(
            (block) => `
      <section class="deep">
        <h3>${escapeHtml(block.heading)}</h3>
        <p>${escapeHtml(block.body)}</p>
        ${blockTables(block, cycle)}
      </section>`
          )
          .join("")
      : "";

  return `
    <div class="ch-num">Chapter ${chapter.order} / ${total}</div>
    <h2>${escapeHtml(chapter.title)}</h2>
    <p class="question">${escapeHtml(chapter.question)}</p>
    <p class="narrative">${escapeHtml(chapter.narrative)}</p>
    ${deepDive}
    <details class="sources">
      <summary>Sources · ${claims.length} claim${claims.length === 1 ? "" : "s"}, ${sourceCount} reference${sourceCount === 1 ? "" : "s"}</summary>
      <ul class="claim-list">${claimItems}</ul>
    </details>`;
}

export function renderDots(chapters: Chapter[], onSelect: (index: number) => void): HTMLElement[] {
  const dots = document.getElementById("dots");
  if (!dots) return [];
  const elements: HTMLElement[] = [];
  chapters.forEach((chapter, i) => {
    const button = document.createElement("button");
    button.className = "dot";
    button.title = `${chapter.order}. ${chapter.title}`;
    button.setAttribute("aria-label", button.title);
    button.addEventListener("click", () => onSelect(i));
    dots.appendChild(button);
    elements.push(button);
  });
  return elements;
}
