export type Direction = "Albolote" | "Armilla";

export interface Stop {
  id: string;
  trains: { direction: Direction; minutes: number }[];
}

export interface DirectionTrains {
  direction: Direction;
  minutes: number[];
}

export interface ServiceStatus {
  normal: boolean;
  text: string;
  updatedAt: number;
}

export interface BoardText {
  towards: Record<Direction, string>;
  arrivingAtTerminus: string;
  now: string;
  minutes: string;
  empty: string;
}

const ALBOLOTE_ID = "101";
const ARMILLA_ID = "126";
const MAX_STATUS_AGE_MS = 10 * 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isDirection = (value: unknown): value is Direction => value === "Albolote" || value === "Armilla";

/** Validate the API payload. Malformed entries are dropped; a non-list payload returns null. */
export function parseArrivals(payload: unknown): Stop[] | null {
  if (!Array.isArray(payload)) return null;
  return payload.flatMap((entry) => {
    if (!isRecord(entry) || !isRecord(entry.parada) || typeof entry.parada.id !== "string") return [];
    const upcoming = Array.isArray(entry.proximos) ? entry.proximos : [];
    const trains = upcoming.flatMap((train) =>
      isRecord(train) && isDirection(train.direccion) && typeof train.minutos === "number" && Number.isFinite(train.minutos)
        ? [{ direction: train.direccion, minutes: train.minutos }]
        : [],
    );
    return [{ id: entry.parada.id, trains }];
  });
}

/** Both ends of the line only report trains labelled "Albolote" (arrivals at 101, departures at 126). */
const directionsAt = (stationId: string): Direction[] =>
  stationId === ALBOLOTE_ID || stationId === ARMILLA_ID ? ["Albolote"] : ["Albolote", "Armilla"];

export function selectDirections(stops: Stop[], stationId: string): DirectionTrains[] {
  const trains = stops.find((stop) => stop.id === stationId)?.trains ?? [];
  return directionsAt(stationId).map((direction) => ({
    direction,
    minutes: trains
      .filter((train) => train.direction === direction)
      .map((train) => train.minutes)
      .sort((a, b) => a - b),
  }));
}

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function directionGroup({ direction, minutes }: DirectionTrains, stationId: string, text: BoardText): HTMLElement {
  const group = element("div", "board-direction");
  group.dataset.direction = direction;
  const title = stationId === ALBOLOTE_ID ? text.arrivingAtTerminus : text.towards[direction];
  group.append(element("h3", "board-direction-name", title));
  if (minutes.length === 0) {
    group.append(element("p", "board-empty", text.empty));
    return group;
  }
  const list = element("ul", "board-times");
  list.append(
    ...minutes.map((value) =>
      element("li", "board-time", value <= 0 ? text.now : text.minutes.replace("{n}", String(value))),
    ),
  );
  group.append(list);
  return group;
}

export function renderArrivals(root: HTMLElement, directions: DirectionTrains[], stationId: string, text: BoardText): void {
  root.replaceChildren(...directions.map((direction) => directionGroup(direction, stationId, text)));
}

export function parseStatus(payload: unknown): ServiceStatus | null {
  if (!isRecord(payload) || typeof payload.normal !== "boolean" || typeof payload.texto !== "string") return null;
  const updatedAt = Date.parse(String(payload.actualizado));
  return Number.isNaN(updatedAt) ? null : { normal: payload.normal, text: payload.texto, updatedAt };
}

export const isFreshStatus = (status: ServiceStatus, now: number): boolean => now - status.updatedAt <= MAX_STATUS_AGE_MS;
