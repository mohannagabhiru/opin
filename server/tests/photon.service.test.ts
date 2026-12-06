import assert from "node:assert/strict";
import { test } from "node:test";
import { PhotonGeocodingService } from "../src/services/photon.service";

const base = "https://example.test/photon";

test("forward encodes the query and normalizes Photon geometry and optional fields", async () => {
  const service = new PhotonGeocodingService(base, 1000, async url => {
    assert.equal(String(url), base + "/api?q=A%26B");
    return Response.json({ features: [{
      geometry: { type: "Point", coordinates: [120, -30] },
      properties: { osm_id: 123, countrycode: "au", extent: [119, -29, 121, -31] },
    }] });
  });
  const [result] = await service.forward(" A&B ");
  assert.ok(result);
  assert.equal(result.latitude, -30);
  assert.equal(result.longitude, 120);
  assert.equal(result.osmId, "123");
  assert.equal(result.countryCode, "AU");
  assert.equal(result.district, null);
  assert.deepEqual(result.boundingBox, { west: 119, south: -31, east: 121, north: -29 });
});

test("reverse sends named coordinates and handles no match", async () => {
  const service = new PhotonGeocodingService(base, 1000, async url => {
    assert.equal(String(url), base + "/reverse?lat=0&lon=-120&limit=1");
    return Response.json({ features: [] });
  });
  assert.equal(await service.reverse({ latitude: 0, longitude: -120 }), null);
  await assert.rejects(service.reverse({ latitude: 91, longitude: 0 }), { code: "INVALID_INPUT" });
});

test("reverse accepts missing address and extent", async () => {
  const service = new PhotonGeocodingService(base, 1000, async () => Response.json({
    features: [{ geometry: { type: "Point", coordinates: [0, 0] }, properties: {} }],
  }));
  const result = await service.reverse({ latitude: 0, longitude: 0 });
  assert.ok(result);
  assert.equal(result.boundingBox, null);
  assert.equal(result.name, null);
});

test("distinguishes HTTP, malformed response, and network failures", async () => {
  const search = (fetcher: typeof fetch) => new PhotonGeocodingService(base, 1000, fetcher).forward("Paris");
  await assert.rejects(search(async () => new Response(null, { status: 429 })), { code: "UNAVAILABLE", status: 429 });
  await assert.rejects(search(async () => new Response("{")), { code: "INVALID_RESPONSE" });
  await assert.rejects(search(async () => Response.json({ features: [{}] })), { code: "INVALID_RESPONSE" });
  await assert.rejects(search(async () => { throw new TypeError("offline"); }), { code: "UNAVAILABLE" });
});

test("timeout covers reading the response body", async () => {
  const service = new PhotonGeocodingService(base, 5, async (_url, options) => {
    const body = new ReadableStream({
      start(controller) {
        const timer = setTimeout(() => controller.close(), 1000);
        options?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          controller.error(new Error("aborted"));
        });
      },
    });
    return new Response(body);
  });
  await assert.rejects(service.forward("Paris"), { code: "TIMEOUT" });
});
