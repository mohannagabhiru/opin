import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { upsertSelectedLocation } from "../src/services/location.persistence.service";

const selection = {
  name: "Example district", osmType: "R", osmId: "42", latitude: 3, longitude: 175,
  boundingBox: { west: 170, east: -170, south: -4, north: 4 },
};

test("rejects invalid selected locations before persistence", async () => {
  for (const change of [
    { osmType: "city" }, { osmId: "9223372036854775808" }, { latitude: 91 },
    { name: " " }, { boundingBox: { west: 0, east: 4, south: 2, north: 1 } },
  ]) {
    await assert.rejects(upsertSelectedLocation({ ...selection, ...change }), { name: "ZodError" });
  }
});

// Run with LOCATION_TEST_ADMIN_URL pointing to a server that permits creating test databases.
test("concurrent selections share one UUID and preserve optional geometry", {
  skip: !process.env.LOCATION_TEST_ADMIN_URL,
}, async () => {
  const url = new URL(process.env.LOCATION_TEST_ADMIN_URL!);
  const admin = new Pool({ connectionString: url.href });
  const databaseName = "opin_test_" + randomUUID().replaceAll("-", "");
  try {
    await admin.query("CREATE DATABASE " + databaseName);
    url.pathname = "/" + databaseName;
    const database = new Pool({ connectionString: url.href });
    try {
      for (const file of ["002_locations.sql", "003_location_geometry.sql"]) {
        await database.query(await readFile("migrations/" + file, "utf8"));
      }
      const ids = await Promise.all(["R", "relation", "r"].map(osmType =>
        upsertSelectedLocation({ ...selection, osmType }, database)
      ));
      assert.equal(new Set(ids).size, 1);
      assert.match(ids[0]!, /^[0-9a-f-]{36}$/);
      const id = await upsertSelectedLocation({
        ...selection, name: undefined, displayName: "Example district, Earth",
        latitude: 2, boundingBox: null,
      }, database);
      assert.equal(id, ids[0]);
      const { rows } = await database.query(`
        SELECT name, ST_X(coordinates) AS lon, ST_Y(coordinates) AS lat,
               ST_SRID(coordinates) AS srid, ST_NumGeometries(bounding_box) AS pieces,
               ST_IsValid(bounding_box) AS valid FROM locations
      `);
      assert.deepEqual(rows, [{
        name: selection.name, lon: 175, lat: 2, srid: 4326, pieces: 2, valid: true,
      }]);
    } finally {
      await database.end();
      await admin.query("DROP DATABASE " + databaseName);
    }
  } finally {
    await admin.end();
  }
});
