import { skipToken, useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { CurrentLocation, LocationSelection } from "../../locations/api";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import { getRoomsByLocation } from "../api";

export default function LocationRoomList() {
  const current = useOutletContext<CurrentLocation>();
  const [selection, setSelection] = useState<LocationSelection | null>(null);
  const location = current.location ?? selection;
  const rooms = useInfiniteQuery({
    queryKey: ["roomsByLocation", location?.osmType, location?.osmId],
    queryFn: location && !current.pending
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
          <article className="local-feed__card" key={room.id}>
            <h3>{room.name}</h3>
            <span>{room.visibility === "public" ? "Public" : "Private"}</span>
          </article>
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
