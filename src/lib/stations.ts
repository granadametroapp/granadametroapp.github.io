import sellPointsData from "../data/sellPoints.json";
import stationsData from "../data/stations.json";

export interface Station {
  id: string;
  slug: string;
  name: string;
  municipality: string;
  lat: number;
  lon: number;
  underground: boolean;
  pointsOfInterest: { es: string[]; en: string[] };
  services: string[];
}

export type SellPoint = (typeof sellPointsData)[number];

export const stations: readonly Station[] = stationsData;
export const sellPoints: readonly SellPoint[] = sellPointsData;

export function neighbours(station: Station): { previous: Station | null; next: Station | null } {
  const index = stations.findIndex((s) => s.id === station.id);
  return { previous: stations[index - 1] ?? null, next: stations[index + 1] ?? null };
}

const EARTH_RADIUS_METRES = 6_371_000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distanceMetres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(h));
}

/** Closest card sell points in a straight line, nearest first. */
export function nearestSellPoints(station: Station, limit: number, radiusMetres: number) {
  return sellPoints
    .map((point) => ({ ...point, distance: distanceMetres(station, point) }))
    .filter((point) => point.distance <= radiusMetres)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}

export const mapUrl = (place: { lat: number; lon: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`;
