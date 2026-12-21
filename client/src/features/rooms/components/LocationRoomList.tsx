import { skipToken, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { CurrentLocation, LocationSelection } from "../../locations/api";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import { useAuth } from "../../auth/hooks/useAuth";
import { getRoomsByLocation, requestRoomAccess, type RoomSummary } from "../api";

function RoomCard({ room }: { room: RoomSummary }) {
  const queryClient = useQueryClient();
  const request = useMutation({
    mutationFn: requestRoomAccess,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roomsByLocation"] }),
  });
  const status = room.myMembershipStatus;
  const canRequest = status === null || status === "rejected" || status === "removed";
  return (
    <article className="local-feed__card">
      <h3>{room.name}</h3>
      <span>{room.visibility === "public" ? "Public" : "Private"}</span>
      {canRequest || status === "pending" ? (
        <button type="button" disabled={!canRequest || request.isPending} onClick={() => request.mutate(room.id)}>
          {status === "pending" ? "Request already raised" : request.isPending ? "Requesting…" : "Request access"}
        </button>
      ) : <span>{status === "active" ? "Member" : "Access blocked"}</span>}
      {request.isError && <p role="alert">Couldn’t request access. Try again.</p>}
    </article>
  );
}

export default function LocationRoomList() {
  const current = useOutletContext<CurrentLocation>();
  const userId = useAuth().data?.id;
  const [selection, setSelection] = useState<LocationSelection | null>(null);
  const location = current.location ?? selection;
  const rooms = useInfiniteQuery({
    queryKey: ["roomsByLocation", location?.osmType, location?.osmId, userId],
    queryFn: location && userId && !current.pending
      ? ({ pageParam, signal }) => getRoomsByLocation(location, pageParam, signal)
      : skipToken,
    initialPageParam: null as string | null,
    getNextPageParam: page => page.nextCursor,
  });
  if (current.pending) return <p role="status">Finding your location…</p>;
  const items = rooms.data?.pages.flatMap(page => page.items);

  return (
    <section aria-labelledby="local-rooms-title">
      <h2 id="local-rooms-title">{location ? `Rooms in ${current.location ? current.label : selection?.displayName}` : "Rooms"}</h2>
      {!current.location && (
        <LocationAutocomplete label="Choose a location to see rooms" value={selection} onChange={setSelection} />
      )}
      {location && rooms.isPending && <p role="status">Loading rooms…</p>}
      {rooms.isError && <p role="alert">Couldn’t load {rooms.isFetchNextPageError ? "more rooms" : "rooms"}.</p>}
      {rooms.isError && !rooms.isFetchNextPageError && (
        <button type="button" onClick={() => void rooms.refetch()}>Retry</button>
      )}
      {items?.length === 0 && <p>No rooms at this location yet.</p>}
      <div className="local-feed__grid">
        {items?.map(room => (
          <RoomCard key={room.id} room={room} />
        ))}
      </div>
      {rooms.hasNextPage && (
        <button type="button" disabled={rooms.isFetching} onClick={() => void rooms.fetchNextPage()}>
          {rooms.isFetchingNextPage ? "Loading…" : "Load more"}
        </button>
      )}
    </section>
  );
}
