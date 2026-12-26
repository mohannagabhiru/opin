import { z } from "zod";
import { GeocodingError } from "./geocoding";
import type { Coordinates, ForwardGeocodingOptions, GeocodedLocation, GeocodingProvider } from "./geocoding";

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const point = z.object({ latitude, longitude });
const optionalText = z.string().trim().min(1).nullable().catch(null);
const osmId = z.union([z.int().positive(), z.string().regex(/^\d+$/)])
  .transform(String)
  .nullable()
  .catch(null);

// Photon supplies the northwest corner first, followed by the southeast corner.
const extent = z.tuple([longitude, latitude, longitude, latitude])
  .refine(([, north, , south]) => north >= south)
  .transform(([west, north, east, south]) => ({ west, south, east, north }))
  .nullable()
  .catch(null);

const photonFeature = z.object({
  geometry: z.object({
    type: z.literal("Point"),
    coordinates: z.tuple([longitude, latitude]),
  }),
  properties: z.object({
    name: optionalText,
    street: optionalText,
    housenumber: optionalText,
    osm_id: osmId,
    osm_type: optionalText,
    osm_key: optionalText,
    osm_value: optionalText,
    type: optionalText,
    locality: optionalText,
    district: optionalText,
    city: optionalText,
    county: optionalText,
    state: optionalText,
    country: optionalText,
    countrycode: optionalText,
    postcode: optionalText,
    extent,
  }),
});

function normalizeFeature({ geometry, properties }: z.infer<typeof photonFeature>): GeocodedLocation {
  const [longitude, latitude] = geometry.coordinates;
  const streetAddress = [properties.housenumber, properties.street].filter(Boolean).join(" ");

  return {
    longitude,
    latitude,
    boundingBox: properties.extent,
    name: properties.name ?? (streetAddress || null),
    osmId: properties.osm_id,
    osmType: properties.osm_type,
    osmKey: properties.osm_key,
    osmValue: properties.osm_value,
    type: properties.type,
    locality: properties.locality,
    district: properties.district,
    city: properties.city,
    county: properties.county,
    state: properties.state,
    country: properties.country,
    countryCode: properties.countrycode?.toUpperCase() ?? null,
    postcode: properties.postcode,
  };
}

const collection = z.object({ features: z.array(photonFeature) });

export class PhotonGeocodingService implements GeocodingProvider {
  constructor(
    private readonly baseUrl = "https://photon.komoot.io/",
    private readonly timeoutMs = 5000,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async forward(query: string, options: ForwardGeocodingOptions = {}): Promise<GeocodedLocation[]> {
    const searchTerm = query.trim();
    if (!searchTerm) {
      throw new GeocodingError("INVALID_INPUT", "Enter a location to search.");
    }
    const params: Record<string, string> = { q: searchTerm };
    if (options.countryCode) params.countrycode = options.countryCode;
    if (options.limit !== undefined) params.limit = String(options.limit);
    return this.request("api", params);
  }

  async reverse(coordinates: Coordinates): Promise<GeocodedLocation | null> {
    if (!point.safeParse(coordinates).success) {
      throw new GeocodingError("INVALID_INPUT", "Latitude or longitude is out of range.");
    }
    const results = await this.request("reverse", {
      lat: String(coordinates.latitude),
      lon: String(coordinates.longitude),
      limit: "1",
    });
    return results[0] ?? null;
  }

  async nearbySettlements({ latitude, longitude, accuracy }: Coordinates & { accuracy: number }) {
    return this.request("reverse", {
      lat: String(latitude), lon: String(longitude), layer: "city", limit: "5",
      radius: String(Math.min(25, Math.max(10, accuracy / 1000))),
    });
  }

  private async request(path: string, params: Record<string, string>): Promise<GeocodedLocation[]> {
    const url = new URL(path, this.baseUrl.replace(/\/?$/, "/"));
    url.search = new URLSearchParams(params).toString();
    const signal = AbortSignal.timeout(this.timeoutMs);
    try {
      const response = await this.fetcher(url, { signal, headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new GeocodingError("UNAVAILABLE", "Geocoding provider returned an error.", response.status);
      }
      const parsed = collection.safeParse(await response.json());
      if (!parsed.success) {
        throw new GeocodingError("INVALID_RESPONSE", "Invalid geocoding result.");
      }
      return parsed.data.features.map(normalizeFeature);
    } catch (error) {
      if (signal.aborted) {
        throw new GeocodingError("TIMEOUT", "Geocoding request timed out.");
      }
      if (error instanceof GeocodingError) {
        throw error;
      }
      if (error instanceof SyntaxError) {
        throw new GeocodingError("INVALID_RESPONSE", "Invalid geocoding JSON.");
      }
      throw new GeocodingError("UNAVAILABLE", "Unable to reach the geocoding provider.");
    }
  }
}
