import { useState } from "react";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import { nearbyPlace, type LocationSelection } from "../../locations/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import type { CurrentLocation } from "../../locations/api";
import { ApiError } from "../../../services/api";
import { createRoom } from "../api";
import "./RoomPage.css";

export default function RoomPage() {
  const queryClient = useQueryClient();
  const creation = useMutation({
    mutationFn: createRoom,
    retry: false,
    onSuccess: (_, { location }) => {
      if (location) {
        return queryClient.invalidateQueries({
          queryKey: ["roomsByLocation", location.osmType, location.osmId],
        });
      }
    },
  });
  const current = useOutletContext<CurrentLocation>();
  const [selection, setSelection] = useState<LocationSelection | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const position = current.position;
  const nearby = useQuery({
    queryKey: ["nearbyRoomPlace", position],
    enabled: Boolean(position && !current.location),
    queryFn: ({ signal }) => nearbyPlace(position!, signal),
    retry: false,
    staleTime: Infinity,
  });
  const suggestion = nearby.data?.location;
  const location = current.location ?? selection ?? (confirmed ? suggestion : null);
  return (
    <section className="room-form" aria-labelledby="room-title">
      <h1 id="room-title">Room</h1>
      <form
        onChange={() => creation.reset()}
        onSubmit={(event) => {
          event.preventDefault();
          if (creation.isPending || !location) return;
          const form = event.currentTarget;
          const fields = new FormData(form);
          const visibility = fields.get("visibility");
          if (visibility !== "private" && visibility !== "public") return;
          creation.mutate({
            name: String(fields.get("name") ?? "").trim(),
            description: String(fields.get("description") ?? "").trim() || undefined,
            visibility,
            location,
          }, { onSuccess: () => form.reset() });
        }}
      >
        <label className="room-form__field">
          Room name
          <input name="name" disabled={creation.isPending} required pattern={".*\\S.*"} title="Enter a room name with at least one non-space character." />
        </label>
        <label className="room-form__field">
          Description (optional)
          <textarea name="description" rows={4} disabled={creation.isPending} />
        </label>
        <fieldset className="room-form__visibility" disabled={creation.isPending}>
          <legend>Visibility</legend>
          <div className="room-form__toggle">
            <label><input type="radio" name="visibility" value="private" defaultChecked /> Private</label>
            <label><input type="radio" name="visibility" value="public" /> Public</label>
          </div>
        </fieldset>
        <p role="status">{current.pending ? "Finding your location…" : current.location
          ? `Room location: ${current.label}` : nearby.isFetching ? "Looking for a nearby place…" : "Choose the location to save with this room."}</p>
        {!current.pending && !current.location && (
          <fieldset disabled={creation.isPending}>
            <legend>Room location</legend>
            {suggestion && !selection && (
              <label><input type="checkbox" checked={confirmed}
                onChange={event => setConfirmed(event.target.checked)} />
                Use nearby place: {suggestion.name}
              </label>
            )}
            <LocationAutocomplete value={selection} label="Search for a place" onChange={place => {
              setSelection(place);
              setConfirmed(false);
            }} />
          </fieldset>
        )}
        <button className="room-form__submit" type="submit" disabled={creation.isPending || !location}>
          {creation.isPending ? "Creating…" : "Create"}
        </button>
        <div role="status">{creation.isSuccess && `Created room “${creation.data.room.name}”.`}</div>
        {creation.isError && (
          <div role="alert">
            {creation.error instanceof ApiError && creation.error.status === 401
              ? "Sign in to create a room."
              : creation.error instanceof ApiError && creation.error.status === 400
                ? creation.error.message
                : "Unable to create the room. Please try again."}
          </div>
        )}
      </form>
    </section>
  );
}
