// Header behaviour: scrolled state, sliding nav indicator, mobile menu and theme toggle.

type Theme = "light" | "dark";
const THEME_KEY = "theme";
const THEME_FADE_MS = 250;
const MOBILE_QUERY = "(max-width: 58rem)";

const root = document.documentElement;

function setupScrolledState(header: HTMLElement): void {
  const sentinel = document.querySelector<HTMLElement>("[data-scroll-sentinel]");
  if (!sentinel) return;
  new IntersectionObserver(([entry]) => {
    header.classList.toggle("is-scrolled", !entry.isIntersecting);
  }).observe(sentinel);
}

function setupIndicator(): void {
  const track = document.querySelector<HTMLElement>("[data-nav-track]");
  const indicator = document.querySelector<HTMLElement>("[data-nav-indicator]");
  if (!track || !indicator) return;
  const links = [...track.querySelectorAll<HTMLAnchorElement>("a")];
  const current = links.find((link) => link.getAttribute("aria-current") === "page") ?? null;

  const moveTo = (link: HTMLAnchorElement | null) => {
    if (!link) {
      indicator.classList.remove("is-visible");
      return;
    }
    indicator.style.width = `${link.offsetWidth}px`;
    indicator.style.transform = `translateX(${link.offsetLeft}px)`;
    indicator.classList.add("is-visible");
  };

  // Place it on the current page without animating in from the left.
  indicator.classList.add("no-transition");
  moveTo(current);
  requestAnimationFrame(() => indicator.classList.remove("no-transition"));

  for (const link of links) {
    link.addEventListener("pointerenter", () => moveTo(link));
    link.addEventListener("focus", () => moveTo(link));
  }
  track.addEventListener("pointerleave", () => moveTo(current));
  track.addEventListener("focusout", (event) => {
    if (!track.contains(event.relatedTarget as Node | null)) moveTo(current);
  });
  addEventListener("resize", () => moveTo(current));
  document.fonts?.ready.then(() => moveTo(current));
}

function setupMenu(header: HTMLElement): void {
  const toggle = header.querySelector<HTMLButtonElement>("[data-menu-toggle]");
  const nav = header.querySelector<HTMLElement>("[data-nav]");
  if (!toggle || !nav) return;
  const mobile = matchMedia(MOBILE_QUERY);

  const setOpen = (open: boolean, restoreFocus = false) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", (open ? toggle.dataset.labelClose : toggle.dataset.labelOpen) ?? "");
    header.classList.toggle("menu-open", open);
    root.classList.toggle("no-scroll", open);
    if (open) nav.querySelector<HTMLElement>("a")?.focus();
    else if (restoreFocus) toggle.focus();
  };

  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && header.classList.contains("menu-open")) setOpen(false, true);
  });
  // Keep Tab inside the open menu: toggle plus nav links.
  header.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !header.classList.contains("menu-open")) return;
    const focusable = [toggle, ...nav.querySelectorAll<HTMLElement>("a")];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  mobile.addEventListener("change", () => setOpen(false));
}

const currentTheme = (): Theme => (root.dataset.theme === "dark" ? "dark" : "light");

function applyTheme(theme: Theme, button: HTMLButtonElement): void {
  root.dataset.theme = theme;
  const next = theme === "dark" ? button.dataset.labelLight : button.dataset.labelDark;
  button.setAttribute("aria-label", next ?? "");
  button.setAttribute("aria-pressed", String(theme === "dark"));
}

function setupTheme(): void {
  const button = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
  if (!button) return;
  applyTheme(currentTheme(), button);
  button.addEventListener("click", () => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    root.classList.add("theme-transition");
    applyTheme(next, button);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage can be blocked (private mode); the theme still applies for this page.
    }
    setTimeout(() => root.classList.remove("theme-transition"), THEME_FADE_MS);
  });
  // Follow the system while the visitor has not chosen.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(THEME_KEY);
    } catch {
      stored = null;
    }
    if (!stored) applyTheme(event.matches ? "dark" : "light", button);
  });
}

const header = document.querySelector<HTMLElement>("[data-header]");
if (header) {
  setupScrolledState(header);
  setupIndicator();
  setupMenu(header);
}
setupTheme();
