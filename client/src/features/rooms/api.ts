import { apiFetch } from "../../services/api";
import type { CurrentPlace } from "../locations/api";

export type CreateRoomInput = {
  name: string;
  description?: string;
  location?: CurrentPlace;
  visibility: "private" | "public";
};

export type Room = {
  id: string;
  ownerId: string;
  locationId: string | null;
  name: string;
  description: string | null;
  visibility: CreateRoomInput["visibility"];
  createdAt: string;
  updatedAt: string;
};

export function createRoom(input: CreateRoomInput) {
  return apiFetch<{ room: Room }>("/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getRoomsByLocation(place: Pick<CurrentPlace, "osmType" | "osmId">, cursor: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ osmType: place.osmType, osmId: place.osmId });

  if (cursor) params.set("cursor", cursor);
  return apiFetch<{ items: Pick<Room, "id" | "name" | "visibility">[]; nextCursor: string | null }>(
    `/rooms?${params}`, { signal },
  );
}
