import { apiFetch } from "../../services/api";
import type { CurrentPlace } from "../locations/api";

export type CreateRoomInput = {
  name: string;
  description?: string;
  location: CurrentPlace | import("../locations/api").LocationSelection;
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

export type RoomSummary = Pick<Room, "id" | "name" | "visibility"> & {
  locationName: string;
  myMembershipStatus: "active" | "pending" | "removed" | "rejected" | "blocked" | null;
};

export function requestRoomAccess(roomId: string) {
  return apiFetch<{ roomId: string; status: "pending" }>(`/rooms/${roomId}/access-requests`, { method: "POST" });
}

export function reviewRoomAccess({ roomId, requesterId, decision }: {
  roomId: string;
  requesterId: string;
  decision: "accept" | "reject";
}) {
  return apiFetch<{ roomId: string; requesterId: string; status: "active" | "rejected" }>(
    `/rooms/${roomId}/access-requests/${requesterId}`,
    { method: "PATCH", body: JSON.stringify({ decision }) },
  );
}

export type PendingRoomRequest = {
  roomId: string;
  roomName: string;
  userId: string;
  username: string;
  status: "pending";
};

export function getPendingRoomRequests(ownerId: string, cursor: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ userId: ownerId });
  if (cursor) params.set("cursor", cursor);
  return apiFetch<{ items: PendingRoomRequest[]; nextCursor: string | null }>(
    `/rooms/access-requests?${params}`, { signal },
  );
}

export function getRoomsByLocation(place: Pick<CurrentPlace, "osmType" | "osmId">, cursor: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ osmType: place.osmType, osmId: place.osmId });

  if (cursor) params.set("cursor", cursor);
  return apiFetch<{ items: RoomSummary[]; nextCursor: string | null }>(
    `/rooms?${params}`, { signal },
  );
}
