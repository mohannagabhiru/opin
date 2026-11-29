import { findPublished, insertOpinion } from "../models/Opinion";
import type { CreateOpinionInput } from "../validators/opinion.validator";

interface FeedOptions {
  limit: number;
  cursor?: string | undefined;
  authorId?: string;
}

interface FeedCursor {
  createdAt: string;
  id: string;
}

export class OpinionServiceError extends Error {
  constructor(
    public readonly code:
      | "INVALID_AUTHOR_ID"
      | "INVALID_CURSOR",
  ) {
    super(code);
    this.name = "OpinionServiceError";
  }
}

export async function createOpinion(
  input: CreateOpinionInput & { authorId: string },
) {
  if (!/^[0-9a-f]{24}$/i.test(input.authorId)) {
    throw new OpinionServiceError("INVALID_AUTHOR_ID");
  }

  const text = input.content.text.trim();

  if (!text || text.length > 5000) {
    throw new Error("INVALID_OPINION_TEXT");
  }

  const location = input.location;
  const displayName = location.displayName
    .trim()
    .replace(/\s+/g, " ");

  const normalizedName = displayName
    .normalize("NFKC")
    .toLocaleLowerCase("en");

  return insertOpinion(input.authorId.toLowerCase(), text, location, displayName, normalizedName);
}

function encodeCursor(opinion: {
  createdAt: Date;
  _id: string;
}): string {
  const cursor: FeedCursor = {
    createdAt: opinion.createdAt.toISOString(),
    id: opinion._id.toString(),
  };

  return Buffer.from(
    JSON.stringify(cursor),
    "utf8",
  ).toString("base64url");
}

function decodeCursor(
  cursor: string,
): FeedCursor | null {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );

    if (
      typeof decoded !== "object" ||
      decoded === null
    ) {
      return null;
    }

    const candidate = decoded as Record<string, unknown>;

    if (
      typeof candidate.createdAt !== "string" ||
      typeof candidate.id !== "string"
    ) {
      return null;
    }

    const timestamp = Date.parse(candidate.createdAt);

    if (!Number.isFinite(timestamp)) {
      return null;
    }

    if (!/^[0-9a-f]{24}$/i.test(candidate.id)) {
      return null;
    }

    return {
      createdAt: new Date(timestamp).toISOString(),
      id: candidate.id.toLowerCase(),
    };
  } catch {
    return null;
  }
}

async function getFeed(options: FeedOptions) {
  const { limit } = options;

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error("INVALID_FEED_LIMIT");
  }

  if (options.authorId && !/^[0-9a-f]{24}$/i.test(options.authorId)) {
    throw new OpinionServiceError("INVALID_AUTHOR_ID");
  }
  const cursor = options.cursor ? decodeCursor(options.cursor) : null;
  if (options.cursor && !cursor) throw new OpinionServiceError("INVALID_CURSOR");
  const documents = await findPublished(limit + 1, options.authorId?.toLowerCase(), cursor ?? undefined);

  const hasMore = documents.length > limit;
  const items = documents.slice(0, limit);
  const lastItem = items.at(-1);

  return {
    items: items.map((opinion) => ({
      id: opinion._id.toString(),
      authorId: opinion.authorId.toString(),

      content: {
        text: opinion.content.text,
      },

      location: {
        displayName: opinion.location.displayName,
        normalizedName: opinion.location.normalizedName,
        countryCode: opinion.location.countryCode,
        region: opinion.location.region,
        city: opinion.location.city,
        geo: opinion.location.geo,
      },

      status: opinion.status,
      createdAt: opinion.createdAt,
      updatedAt: opinion.updatedAt,
    })),

    nextCursor:
      hasMore && lastItem
        ? encodeCursor(lastItem)
        : null,
  };
}

export function getPublicOpinionFeed(options: {
  limit: number;
  cursor?: string | undefined;
}) {
  return getFeed(options);
}

export function getMyOpinions(options: {
  authorId: string;
  limit: number;
  cursor?: string | undefined;
}) {
  return getFeed(options);
}
