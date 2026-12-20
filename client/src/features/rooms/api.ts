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
