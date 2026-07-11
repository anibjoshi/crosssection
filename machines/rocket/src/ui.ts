import type { AudienceMode, Chapter, Claim, DeepDiveBlock, FlightData, FlightStage, Source } from "./types";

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

const t = (kg: number): string => `${(kg / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} t`;

function stageTable(s: FlightStage): string {
  const rows: [string, string][] = [
    ["Propellant / dry", `${t(s.propellantMass_kg)} / ${t(s.dryMass_kg)} (PMF ${s.propellantMassFraction})`],
    ["Engines", s.engines],
    ["Thrust", s.thrustSeaLevel_kN ? `${s.thrustSeaLevel_kN.toLocaleString()} kN SL / ${s.thrustVacuum_kN.toLocaleString()} kN vac` : `${s.thrustVacuum_kN.toLocaleString()} kN vac`],
    ["Isp", s.ispSeaLevel_s ? `${s.ispSeaLevel_s} s SL / ${s.ispVacuum_s} s vac` : `${s.ispVacuum_s} s vac`],
    ["Exhaust velocity (vac)", `${s.exhaustVelocityVac_m_s.toLocaleString()} m/s`],
    ["Mass ratio m₀/m_f", `${s.massRatio}`],
    ["Δv", `${s.deltaV_m_s.toLocaleString()} m/s`],
    ["Burn time", `${s.burnTime_s} s`],
  ];
  return dataTable(rows, s.name);
}

function blockTables(block: DeepDiveBlock, flight: FlightData): string {
  let html = "";
  if (block.showVehicle) {
    const v = flight.vehicle;
    html += dataTable(
      [
        ["Liftoff mass", t(v.liftoffMass_kg)],
        ["Payload", `${t(v.payloadMass_kg)} (${(v.payloadFraction * 100).toFixed(2)}% of liftoff mass)`],
        ["Height × diameter", `${v.height_m} m × ${v.diameter_m} m`],
        ["Liftoff thrust/weight", `${v.twLiftoff}`],
      ],
      `${flight.vehicle.name} at liftoff`
    );
  }
  if (block.showStages) html += flight.stages.map(stageTable).join("");
  if (block.showBudget) {
    const b = flight.deltaVBudget_m_s;
    html += dataTable(
      [
        ["Orbital velocity (200 km)", `${b.orbitalVelocity.toLocaleString()} m/s`],
        ["+ gravity loss", `${b.gravityLoss} m/s`],
        ["+ drag loss", `${b.dragLoss} m/s`],
        ["+ steering loss", `${b.steeringLoss} m/s`],
        ["− Earth-rotation credit", `${b.rotationCredit} m/s`],
        ["= required", `${b.required.toLocaleString()} m/s`],
        ["Vehicle Δv available", `${b.available.toLocaleString()} m/s`],
        ["Margin", `${b.margin.toLocaleString()} m/s`],
      ],
      "Δv budget to low Earth orbit"
    );
  }
  if (block.showOrbit) {
    const o = flight.orbit;
    html += dataTable(
      [
        ["Altitude / radius", `${o.altitude_km} km / ${o.radius_km.toLocaleString()} km`],
        ["Circular velocity", `${o.circularVelocity_m_s.toLocaleString()} m/s`],
        ["Period", `${o.period_min} min`],
      ],
      "The achieved orbit"
    );
  }
  if (block.showComparison) {
    const c = flight.sstoComparison;
    html += dataTable(
      [
        ["Two stages (as flown)", `${flight.deltaVBudget_m_s.available.toLocaleString()} m/s ✓`],
        ["Single stage, same hardware", `${c.deltaV_m_s.toLocaleString()} m/s`],
        ["Required", `${c.required_m_s.toLocaleString()} m/s`],
        ["Single-stage shortfall", `${c.shortfall_m_s.toLocaleString()} m/s — does not reach orbit`],
      ],
      "Staging vs. no staging"
    );
  }
  if (block.showEvents) {
    const rows = flight.events.map(
      (e) =>
        `<tr><td>T+${e.t_s}s${e.approximate ? "≈" : ""}</td><td>${escapeHtml(e.label)}</td><td>${escapeHtml(e.note)}</td></tr>`
    );
    html += `<table class="data-table"><caption>Flight timeline</caption><tbody>${rows.join("")}</tbody></table>`;
  }
  return html;
}

export function renderPanel(
  chapter: Chapter,
  total: number,
  claimsById: Map<string, Claim>,
  mode: AudienceMode,
  flight: FlightData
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
        ${blockTables(block, flight)}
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
