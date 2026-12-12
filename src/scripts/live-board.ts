import { isFreshStatus, parseArrivals, parseStatus, renderArrivals, selectDirections, type BoardText, type Stop } from "../lib/board";
import { ARRIVALS_URL, STATUS_URL, WS_URL } from "../lib/config";
import { createMetroLiveConnection } from "../lib/metroLiveConnection.js";

type State = "loading" | "live" | "stale" | "unavailable";
interface PageText extends BoardText {
  loading: string;
  live: string;
  stale: string;
  unavailable: string;
  unavailableShort: string;
  statusNormal: string;
  statusIncident: string;
}

const UNAVAILABLE_AFTER_MS = 12_000;
const STALE_AFTER_MS = 90_000;
const CHECK_EVERY_MS = 3_000;
const STATUS_EVERY_MS = 60_000;

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function startBoard(root: HTMLElement): void {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector);
  const arrivalsNode = find("[data-board-arrivals]");
  const stateNode = find("[data-board-state]");
  const messageNode = find("[data-board-message]");
  const statusNode = find("[data-service-status]");
  const select = find<HTMLSelectElement>("[data-board-select]");
  const link = find<HTMLAnchorElement>("[data-board-link]");
  if (!arrivalsNode || !stateNode || !messageNode || !statusNode) return;

  const text: PageText = JSON.parse(root.dataset.text ?? "{}");
  let stationId = root.dataset.station ?? "";
  let stops: Stop[] | null = null;
  let lastDataAt = 0;
  let waitingSince = Date.now();
  let serverStale = false;
  let timers: number[] = [];

  function setState(state: State): void {
    stateNode!.hidden = false;
    if (stateNode!.dataset.state !== state) {
      stateNode!.dataset.state = state;
      stateNode!.textContent = state === "unavailable" ? text.unavailableShort : text[state];
    }
    messageNode!.hidden = state !== "unavailable";
    messageNode!.textContent = state === "unavailable" ? text.unavailable : "";
  }

  function updateState(): void {
    const now = Date.now();
    if (!stops) setState(now - waitingSince > UNAVAILABLE_AFTER_MS ? "unavailable" : "loading");
    else setState(serverStale || now - lastDataAt > STALE_AFTER_MS ? "stale" : "live");
  }

  function render(): void {
    if (stops) renderArrivals(arrivalsNode!, selectDirections(stops, stationId), stationId, text);
    updateState();
  }

  async function refreshStatus(): Promise<void> {
    const status = await fetchJson(STATUS_URL).then(parseStatus).catch(() => null);
    const visible = status !== null && isFreshStatus(status, Date.now());
    statusNode!.hidden = !visible;
    if (!visible) return;
    statusNode!.dataset.normal = String(status.normal);
    statusNode!.textContent = status.normal ? text.statusNormal : text.statusIncident.replace("{text}", () => status.text);
  }

  const connection = createMetroLiveConnection({
    wsUrl: WS_URL,
    pollUrl: ARRIVALS_URL,
    createSocket: (url: string) => new WebSocket(url),
    fetchJson,
    setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
    clearTimeout: (id: number) => window.clearTimeout(id),
    setInterval: (fn: () => void, ms: number) => window.setInterval(fn, ms),
    clearInterval: (id: number) => window.clearInterval(id),
    onArrivals: (payload: unknown) => {
      const parsed = parseArrivals(payload);
      if (!parsed) return;
      stops = parsed;
      lastDataAt = Date.now();
      serverStale = false;
      render();
    },
    onStale: () => {
      serverStale = true;
      updateState();
    },
  });

  function startTimers(): void {
    timers = [window.setInterval(updateState, CHECK_EVERY_MS), window.setInterval(() => void refreshStatus(), STATUS_EVERY_MS)];
    void refreshStatus();
  }

  function pause(): void {
    timers.forEach((id) => window.clearInterval(id));
    timers = [];
    connection.onBackground();
  }

  function resume(): void {
    if (timers.length > 0) return;
    waitingSince = Date.now();
    connection.onForeground();
    startTimers();
    updateState();
  }

  select?.addEventListener("change", () => {
    stationId = select.value;
    const href = select.selectedOptions[0]?.dataset.href;
    if (link && href) link.href = href;
    render();
  });

  // Hidden tabs disconnect: an open socket keeps the server scraping every 15 seconds.
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : resume()));
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !document.hidden) resume();
  });

  // Browsers may restore the previous choice when reloading.
  if (select) select.value = stationId;
  if (!document.hidden) resume();
}

document.querySelectorAll<HTMLElement>("[data-board]").forEach(startBoard);
