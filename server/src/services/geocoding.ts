export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface GeocodedLocation extends Coordinates {
  name: string | null;
  osmId: string | null;
  osmType: string | null;
  osmKey: string | null;
  osmValue: string | null;
  type: string | null;
  locality: string | null;
  district: string | null;
  city: string | null;
  county: string | null;
  state: string | null;
  country: string | null;
  countryCode: string | null;
  postcode: string | null;
  boundingBox: { west: number; south: number; east: number; north: number } | null;
}

export interface ForwardGeocodingOptions {
  countryCode?: string;
  limit?: number;
}

export interface GeocodingProvider {
  forward(query: string, options?: ForwardGeocodingOptions): Promise<GeocodedLocation[]>;
  reverse(point: Coordinates): Promise<GeocodedLocation | null>;
}

export class GeocodingError extends Error {
  constructor(
    readonly code: "INVALID_INPUT" | "TIMEOUT" | "UNAVAILABLE" | "INVALID_RESPONSE",
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GeocodingError";
  }
}
