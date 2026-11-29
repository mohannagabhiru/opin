import { randomBytes } from "node:crypto";
import { pool } from "../config/database";

const publicFields = 'id AS "_id", username, email, created_at AS "createdAt", updated_at AS "updatedAt", 0 AS "__v"';

export const User = {
  async find() {
    return (await pool.query("SELECT " + publicFields + " FROM users")).rows;
  },
  async findById(id: string | undefined) {
    return (await pool.query("SELECT " + publicFields + " FROM users WHERE id = $1", [id])).rows[0];
  },
  async findSession(id: string) {
    return (await pool.query('SELECT id AS "_id", active_session_id AS "activeSessionId" FROM users WHERE id = $1', [id])).rows[0];
  },
  async findCredentials(email: string) {
    return (await pool.query('SELECT id AS "_id", username, email, password_hash AS "passwordHash" FROM users WHERE email = $1', [email])).rows[0];
  },
  async setSession(id: string | undefined, sessionId: string | null) {
    await pool.query("UPDATE users SET active_session_id = $2, updated_at = now() WHERE id = $1", [id, sessionId]);
  },
  async create(input: { username: string; email: string; passwordHash: string }) {
    const id = randomBytes(12).toString("hex");
    try {
      const result = await pool.query(
        "INSERT INTO users (id, username, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING " + publicFields,
        [id, input.username.trim(), input.email.trim().toLowerCase(), input.passwordHash],
      );
      return result.rows[0]!;
    } catch (error) {
      if (error instanceof Error && "constraint" in error && error.constraint === "users_email_key") {
        throw new Error("Email already registered");
      }
      throw error;
    }
  },
};
