import { apiFetch } from "../../services/api";
import type { LocationSelection } from "../locations/api";

export function createOpinion(text: string, location: LocationSelection | null) {
  return apiFetch<{ opinion: { id: string } }>("/opinions", {
    method: "POST",
    body: JSON.stringify({ content: { text }, location }),
  });
}
