import { apiFetch } from "../../services/api";
import type { LocationSelection } from "../locations/api";

interface FeedOpinion {
  id: string;
  username: string;
  content: { text: string };
  location: { displayName: string } | null;
  createdAt: string;
}

export function getOpinionFeed() {
  return apiFetch<{ items: FeedOpinion[] }>("/opinions");
}

export function createOpinion(text: string, location: LocationSelection | null) {
  return apiFetch<{ opinion: { id: string } }>("/opinions", {
    method: "POST",
    body: JSON.stringify({ content: { text }, location }),
  });
}
