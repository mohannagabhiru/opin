import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import express from "express";
import { pool } from "../src/config/database";
import routes from "../src/routes/location.routes";
import { PhotonGeocodingService } from "../src/services/photon.service";

test("location search uses stored matches first and filters Photon suggestions", {
  skip: !process.env.DATABASE_URL,
}, async t => {
  // This isolated process uses one idle pool connection for its sequential requests.
  t.after(() => pool.end());
  const ddl = await readFile("migrations/002_locations.sql", "utf8");
  await pool.query(ddl.replace("CREATE TABLE locations", "CREATE TEMP TABLE locations"));
  await pool.query(`INSERT INTO pg_temp.locations
    (osm_type, osm_id, name, country_code, type, longitude, latitude) VALUES
    ('relation', 1, 'A_B City', 'in', 'city', 12, 34),
    ('W', 2, 'A_B Cafe', 'IN', 'house', 12, 34),
    ('R', 3, 'A_B City', 'US', 'city', 12, 34),
    ('R', 4, 'AxB City', 'IN', 'city', 12, 34)`);

  const place = {
    osmId: "1", osmType: "R", name: "Provider duplicate", type: "city", countryCode: "IN",
    osmKey: null, osmValue: null, city: null, district: null, county: null, state: null,
    postcode: null, country: null, locality: null, boundingBox: null, longitude: 12, latitude: 34,
  };
  const forward = t.mock.method(PhotonGeocodingService.prototype, "forward", async () => [
    place, { ...place, osmId: "2", type: "street" }, { ...place, osmId: "3", countryCode: "US" },
    { ...place, osmId: "5", name: "Another city" },
  ]);

  const app = express();
  app.use("/api/locations", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const search = (params: string) => fetch(
    `http://127.0.0.1:${address.port}/api/locations/search?${params}`
  );

  const local = await search("q=a_b&limit=1");
  assert.equal(local.status, 200);
  assert.equal((await local.json()).locations[0].displayName, "A_B City");
  assert.equal(forward.mock.callCount(), 0);

  const mixed = await search("query=a_b&countryCode=in&limit=4");
  assert.equal(mixed.status, 200);
  assert.deepEqual((await mixed.json()).locations.map((row: { osmId: string }) => row.osmId), ["1", "5"]);
  assert.deepEqual(forward.mock.calls[0]?.arguments, ["a_b", { countryCode: "IN", limit: 4 }]);
  assert.equal((await pool.query("SELECT count(*) FROM pg_temp.locations")).rows[0].count, "4");

  for (const params of ["q=ab", "q=abc&countryCode=123", "q=abc&limit=21", "q=abc&limit=1&limit=2"]) {
    assert.equal((await search(params)).status, 400);
  }
  for (let count = 6; count < 30; count++) await search("q=a_b&limit=1");
  assert.equal((await search("q=a_b")).status, 429);
});
