import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../config/database";
import type { CreateOpinionInput } from "../validators/opinion.validator";

interface OpinionRow {
  id: string;
  author_id: string;
  content_text: string;
  location_id: string | null;
  display_name: string | null;
  normalized_name: string | null;
  country_code: string | null;
  region: string | null;
  city: string | null;
  osm_type: string | null;
  osm_id: string | null;
  longitude: number | null;
  latitude: number | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

function toFeedItem(row: OpinionRow) {
  return {
    id: row.id,
    authorId: row.author_id,
    content: { text: row.content_text },
    locationId: row.location_id,
    location: row.display_name === null ? null : {
      displayName: row.display_name,
      normalizedName: row.normalized_name,
      countryCode: row.country_code ?? undefined,
      region: row.region ?? undefined,
      city: row.city ?? undefined,
      geo: { type: "Point", coordinates: [row.longitude, row.latitude] },
    },
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function insertOpinion(
  client: PoolClient,
  authorId: string,
  text: string,
  location: CreateOpinionInput["location"],
  locationId: string | null,
) {
  const displayName = (location?.displayName ?? location?.name)?.trim().replace(/\s+/g, " ");
  const normalizedName = displayName?.normalize("NFKC").toLocaleLowerCase("en");
  const result = await client.query<OpinionRow>(
    `INSERT INTO opinions (id, author_id, content_text, display_name, normalized_name,
       country_code, region, city, osm_type, osm_id, longitude, latitude, location_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [randomBytes(12).toString("hex"), authorId, text, displayName, normalizedName,
      location?.countryCode, location?.region ?? location?.state, location?.city,
      location?.osmType, location?.osmId, location?.longitude, location?.latitude, locationId],
  );
  const row = result.rows[0]!;
  const { id, location: snapshot, ...opinion } = toFeedItem(row);
  return {
    ...opinion,
    _id: id,
    location: snapshot && { ...snapshot, osmType: row.osm_type, osmId: row.osm_id },
  };
}

export async function findPublished(limit: number, authorId?: string, cursor?: { createdAt: string; id: string }) {
  const params: (string | number)[] = [limit];
  let sql = `SELECT o.*, u.username
    FROM opinions AS o
    JOIN users AS u ON u.id = o.author_id
    WHERE o.status = 'published'`;
  if (authorId) {
    params.push(authorId);
    sql += ` AND o.author_id = $${params.length}`;
  } else {
    sql += " AND o.room_id IS NULL";
  }
  if (cursor) {
    params.push(cursor.createdAt, cursor.id);
    sql += ` AND (o.created_at, o.id) < ($${params.length - 1}, $${params.length})`;
  }
  const result = await pool.query<OpinionRow & { username: string }>(
    sql + " ORDER BY o.created_at DESC, o.id DESC LIMIT $1", params,
  );
  return result.rows.map(row => ({ ...toFeedItem(row), username: row.username }));
}
