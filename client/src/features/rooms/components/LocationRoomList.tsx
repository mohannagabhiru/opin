import { skipToken, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { CurrentLocation, LocationSelection } from "../../locations/api";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import { useAuth } from "../../auth/hooks/useAuth";
import { getRoomsByLocation, requestRoomAccess, type RoomSummary } from "../api";
import "./LocationRoomList.css";

function RoomLock() {
  return (
    <span className="room-lock" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        <rect x="5" y="10" width="14" height="11" rx="3" />
        <path d="M12 14v3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function RoomCard({ room }: { room: RoomSummary }) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const titleId = useId();
  const request = useMutation({
    mutationFn: requestRoomAccess,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roomsByLocation"] }),
  });
  const status = room.myMembershipStatus;
  const canRequest = status === null || status === "rejected" || status === "removed";
  if (room.visibility === "private") {
    return (
      <article className="local-feed__card private-room" ref={card} tabIndex={-1} aria-label={room.name}>
        <div className="private-room__heading">
          <RoomLock />
          <div>
            <span className="private-room__label">Private room</span>
            <h3>{room.name}</h3>
            <p>{room.locationName}</p>
          </div>
        </div>
        <div className="private-room__footer" aria-live="polite">
          {canRequest ? (
            <button className="private-room__open" type="button" aria-haspopup="dialog"
              aria-label={`Request access to ${room.name}`} onClick={() => {
                request.reset();
                dialog.current?.showModal();
              }}>
              Request access <span aria-hidden="true">↗</span>
            </button>
          ) : status === "pending" ? "Request already raised" : status === "active" ? "Member" : "Access blocked"}
        </div>
        <dialog ref={dialog} className="room-access-dialog" aria-labelledby={titleId}
          aria-describedby={titleId + "-description"}
          onCancel={event => { if (request.isPending) event.preventDefault(); }}
          onClose={() => {
            if (!canRequest || request.isSuccess) card.current?.focus();
          }}>
          <RoomLock />
          <h2 id={titleId}>Request access to {room.name}?</h2>
          <p id={titleId + "-description"}>The room owner will review your request to join.</p>
          {request.isError && <p role="alert">Couldn’t send your request. Please try again.</p>}
          <div className="room-access-dialog__actions">
            <button type="button" disabled={request.isPending} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className="room-access-dialog__send" disabled={!canRequest || request.isPending}
              onClick={() => request.mutate(room.id, { onSuccess: () => dialog.current?.close() })}>
              {request.isPending ? "Sending…" : "Send request"}
            </button>
          </div>
        </dialog>
      </article>
    );
  }
  return (
    <article className="local-feed__card">
      <h3>{room.name}</h3>
      <p>{room.locationName}</p>
      <span>Public</span>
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
