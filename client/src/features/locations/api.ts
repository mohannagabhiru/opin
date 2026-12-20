import { apiFetch } from "../../services/api";

export interface LocationSelection {
  displayName: string;
  latitude: number;
  longitude: number;
  countryCode: string;
  region?: string;
  city?: string;
  osmType: "node" | "way" | "relation";
  osmId: string;
  attribution: string;
}

export type CurrentPlace = Pick<LocationSelection, "osmType" | "osmId" | "latitude" | "longitude"> & {
  name: string;
};

export type CurrentLocation = {
  pending: boolean;
  label: string;
  location: CurrentPlace | null;
};

export function reverseLocation(latitude: number, longitude: number, signal: AbortSignal) {
  return apiFetch<{ label: string | null; location: CurrentPlace | null }>("/locations/reverse", {
    method: "POST", body: JSON.stringify({ latitude, longitude }), signal,
  });
}

export function searchLocations(query: string, countryCode: string, signal: AbortSignal) {
  const params = new URLSearchParams({ query, countryCode });
  return apiFetch<{ locations: LocationSelection[]; attribution: string }>(
    `/locations/search?${params}`,
    { signal },
  );
}
