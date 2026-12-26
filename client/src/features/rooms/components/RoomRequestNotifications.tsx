import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { getPendingRoomRequests } from "../api";

export default function RoomRequestNotifications({ ownerId }: { ownerId: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const requests = useInfiniteQuery({
    queryKey: ["pendingRoomRequests", ownerId],
    queryFn: ({ pageParam, signal }) => getPendingRoomRequests(ownerId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: page => page.nextCursor,
    refetchOnWindowFocus: "always",
  });
  const items = requests.data?.pages.flatMap(page => page.items) ?? [];

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        bell.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return (
    <div ref={root} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button type="button" ref={bell} className="app-header__bell" aria-expanded={open}
        aria-controls={panelId} aria-label={items.length ? "Notifications, pending room requests" : "Notifications"}
        onClick={() => {
          if (!open) void requests.refetch({ cancelRefetch: false });
          setOpen(!open);
        }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 17c1.5-2 2-4 2-7a5 5 0 0 1 10 0c0 3 .5 5 2 7H5ZM10 20a2.5 2.5 0 0 0 4 0" />
        </svg>
        {items.length > 0 && <span className="app-header__notification-dot" aria-hidden="true" />}
      </button>
      <section id={panelId} hidden={!open} className="app-header__requests" aria-label="Pending room requests">
        <h2>Pending room requests</h2>
        {requests.isPending && <p role="status">Loading requests…</p>}
        {requests.isSuccess && items.length === 0 && <p>No pending room requests.</p>}
        {items.length > 0 && <ul>{items.map(item => (
          <li key={item.roomId + ":" + item.userId}>
            <strong>{item.username}</strong> requested access to <strong>{item.roomName}</strong>.
          </li>
        ))}</ul>}
        {requests.isError && <p role="alert">Couldn’t load {requests.isFetchNextPageError ? "more requests" : "requests"}.</p>}
        {requests.isError && !requests.isFetchNextPageError && (
          <button type="button" disabled={requests.isFetching} onClick={() => void requests.refetch()}>Retry</button>
        )}
        {requests.hasNextPage && (
          <button type="button" disabled={requests.isFetching} onClick={() => void requests.fetchNextPage()}>
            {requests.isFetchingNextPage ? "Loading…" : requests.isFetchNextPageError ? "Retry loading more" : "Load more"}
          </button>
        )}
      </section>
    </div>
  );
}
