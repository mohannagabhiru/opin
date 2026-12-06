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

export function searchLocations(query: string, countryCode: string, signal: AbortSignal) {
  const params = new URLSearchParams({ query, countryCode });
  return apiFetch<{ locations: LocationSelection[]; attribution: string }>(
    `/locations/search?${params}`,
    { signal },
  );
}
