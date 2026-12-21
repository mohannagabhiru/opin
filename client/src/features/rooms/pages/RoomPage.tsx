import { useMutation, useQueryClient } from "@tanstack/react-query";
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
          exact: true,
        });
      }
    },
  });
  const current = useOutletContext<CurrentLocation>();
  return (
    <section className="room-form" aria-labelledby="room-title">
      <h1 id="room-title">Room</h1>
      <form
        onChange={() => creation.reset()}
        onSubmit={(event) => {
          event.preventDefault();
          if (creation.isPending || current.pending) return;
          const form = event.currentTarget;
          const fields = new FormData(form);
          const visibility = fields.get("visibility");
          if (visibility !== "private" && visibility !== "public") return;
          creation.mutate({
            name: String(fields.get("name") ?? "").trim(),
            description: String(fields.get("description") ?? "").trim() || undefined,
            visibility,
            location: current.location ?? undefined,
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
          ? `Room location: ${current.label}` : "Location unavailable. You can create this room without a location."}</p>
        <button className="room-form__submit" type="submit" disabled={creation.isPending || current.pending}>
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
