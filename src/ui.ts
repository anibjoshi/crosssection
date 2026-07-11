import type { Chapter, Claim } from "./types";

const escapeHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderPanel(chapter: Chapter, total: number, claimsById: Map<string, Claim>): string {
  const claims = chapter.claims.map((id) => claimsById.get(id)).filter((c): c is Claim => Boolean(c));
  const sourceCount = claims.reduce((n, c) => n + c.sources.length, 0);

  const claimItems = claims
    .map((claim) => {
      const sources = claim.sources
        .map((src) => {
          const badge = src.status === "needs-verification" ? ' <span class="badge">unverified</span>' : "";
          const section = src.section ? ` — ${escapeHtml(src.section)}` : "";
          return `<li><a href="${escapeHtml(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.title)}</a>${section}${badge}</li>`;
        })
        .join("");
      return `<li class="claim"><p>${escapeHtml(claim.claim)}</p><ul class="src-list">${sources}</ul></li>`;
    })
    .join("");

  return `
    <div class="ch-num">Chapter ${chapter.order} / ${total}</div>
    <h2>${escapeHtml(chapter.title)}</h2>
    <p class="question">${escapeHtml(chapter.question)}</p>
    <p class="narrative">${escapeHtml(chapter.narrative)}</p>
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
