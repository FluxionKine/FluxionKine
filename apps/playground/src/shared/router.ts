/**
 * Hash router for the playground shell.
 *
 * Links are real anchors (`href="#c"`), so deep links, back/forward and the
 * browser's own "open in new tab" all work. Panels mount lazily on first
 * activation: a hidden panel has no layout, and Demo A measures its track on
 * mount.
 */

export type DemoId = "a" | "b" | "c" | "d";

const DEFAULT_DEMO: DemoId = "a";

const isDemoId = (value: string): value is DemoId =>
  value === "a" || value === "b" || value === "c" || value === "d";

export function createRouter(mounts: Record<DemoId, () => void>): void {
  const tabs = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-demo-tab]"));
  const panels = Array.from(document.querySelectorAll<HTMLElement>("[data-demo-panel]"));
  const mounted = new Set<DemoId>();

  function activate(id: DemoId): void {
    for (const panel of panels) {
      const own = panel.dataset["demoPanel"];
      panel.hidden = own !== id;
    }
    for (const tab of tabs) {
      const own = tab.dataset["demoTab"] === id;
      tab.classList.toggle("is-active", own);
      if (own) {
        tab.setAttribute("aria-current", "page");
      } else {
        tab.removeAttribute("aria-current");
      }
    }
    if (!mounted.has(id)) {
      mounted.add(id);
      mounts[id]();
    }
  }

  function fromHash(): DemoId {
    const raw = window.location.hash.replace(/^#/, "");
    return isDemoId(raw) ? raw : DEFAULT_DEMO;
  }

  window.addEventListener("hashchange", (): void => {
    activate(fromHash());
  });

  activate(fromHash());
}
