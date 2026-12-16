// Presentation only: keep canonical data and inline fallback until its exact
// reference is represented in the current place's source dialog.
const marker = "data-hg-source-in-popup";
const normalize = (value: unknown): string => String(value ?? "").replace(/\s+/g, " ").replace(/\s*↗\s*$/, "").trim();

function safeHref(element: Element): string {
  if (element.tagName !== "A") return "";
  try {
    const raw = element.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(raw)) return "";
    const url = new URL(raw);
    return !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function covered(reference: Element, owner: Element, groupKind: string, contextId?: string): boolean {
  const groups = Array.from(owner.querySelectorAll(`[data-source-context-kind="${groupKind}"]`))
    .filter(group => contextId === undefined || group.getAttribute("data-source-context-id") === contextId);
  if (groupKind === "image") groups.push(...Array.from(owner.querySelectorAll(".hg-place-image-credits")));
  const href = safeHref(reference);
  if (reference.tagName === "A") {
    if (!href) return false;
    return groups.some(group => Array.from(group.querySelectorAll("a[href]")).some(link => safeHref(link) === href));
  }
  const label = normalize(reference.textContent);
  if (!label) return false;
  return groups.some(group => Array.from(group.querySelectorAll(".hg-place-source-list li")).some(li => {
    const copy = li.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("small").forEach(node => node.remove());
    return normalize(copy.textContent) === label;
  }));
}

function mark(node: Element, present: boolean): void {
  if (present) node.setAttribute(marker, "1");
  else node.removeAttribute(marker);
}

export function restoreInlineSourcePresentation(root: Element): void {
  root.querySelectorAll(`[${marker}]`).forEach(node => node.removeAttribute(marker));
}

export function syncInlineSourcePresentation(root: Element, owner: Element, placeId: string): void {
  if (!placeId || root.getAttribute("data-place-id") !== placeId
      || owner.closest("[data-hg-place-sheet-sources]")?.getAttribute("data-place-id") !== placeId) {
    restoreInlineSourcePresentation(root);
    return;
  }
  root.querySelectorAll('[data-hg-place-sheet-owner="stories"] .pc-story-sources').forEach(footer => {
    const id = footer.closest("[data-story-id]")?.getAttribute("data-story-id");
    const refs = Array.from(footer.querySelectorAll(".pc-story-source"));
    mark(footer, Boolean(id && refs.length && refs.every(ref => covered(ref, owner, "story", id))));
  });
  root.querySelectorAll('[data-hg-place-sheet-owner="chronology"] .hg-place-timeline-copy > p').forEach(paragraph => {
    const links = Array.from(paragraph.querySelectorAll("a[href]"));
    if (!links.length) return;
    // Do not hide any narrative mixed into a source paragraph.
    const residual = normalize(Array.from(paragraph.childNodes).filter(node => node.nodeType === 3).map(node => node.textContent).join("")).replace(/[·,;\s]/g, "");
    const onlyLinks = Array.from(paragraph.children).every(node => node.tagName === "A") && !residual;
    mark(paragraph, onlyLinks && links.every(link => covered(link, owner, "chronology")));
  });
  root.querySelectorAll('[data-hg-place-sheet-owner="news"] .hg-place-news-source').forEach(link => {
    mark(link, covered(link, owner, "article"));
  });
  root.querySelectorAll('[data-hg-place-sheet-owner="before-after"] figure figcaption a[href]').forEach(link => {
    // Credits and licences beside photos remain visible; only original-source
    // links are relocated, never the actual attribution or figure caption.
    mark(link, normalize(link.textContent) === "Bildekilde" && covered(link, owner, "image"));
  });
  root.querySelectorAll('[data-hg-place-sheet-owner="language"] .hg-language-sources').forEach(container => {
    const refs = Array.from(container.querySelectorAll("a[href]"));
    mark(container, refs.length > 0 && refs.every(ref => covered(ref, owner, "language")));
  });
}
