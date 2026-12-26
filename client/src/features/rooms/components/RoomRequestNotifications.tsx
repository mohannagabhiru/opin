import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { getPendingRoomRequests, reviewRoomAccess, type PendingRoomRequest } from "../api";
import { getNotifications, markNotificationRead } from "../../notifications/api";
import { ApiError } from "../../../services/api";
import "./LocationRoomList.css";

export default function RoomRequestNotifications({ ownerId }: { ownerId: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<PendingRoomRequest | null>(null);
  const [message, setMessage] = useState("");
  const queryClient = useQueryClient();
  const requests = useInfiniteQuery({
    queryKey: ["pendingRoomRequests", ownerId],
    queryFn: ({ pageParam, signal }) => getPendingRoomRequests(ownerId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: page => page.nextCursor,
    refetchOnWindowFocus: "always",
  });
  const items = requests.data?.pages.flatMap(page => page.items) ?? [];
  const notifications = useInfiniteQuery({
    queryKey: ["notifications", ownerId],
    queryFn: ({ pageParam, signal }) => getNotifications(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: page => page.nextCursor,
    refetchOnWindowFocus: "always",
  });
  const approvals = notifications.data?.pages.flatMap(page => page.items) ?? [];
  const needsAttention = items.length > 0 || approvals.some(item => !item.readAt);
  const read = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", ownerId] }),
  });
  const review = useMutation({
    mutationFn: reviewRoomAccess,
    onSuccess: result => {
      setMessage(result.status === "active" ? "Access request accepted." : "Access request rejected.");
      dialog.current?.close();
      void queryClient.invalidateQueries({ queryKey: ["pendingRoomRequests", ownerId] });
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 404) {
        setMessage("This request is no longer pending.");
        dialog.current?.close();
        void queryClient.invalidateQueries({ queryKey: ["pendingRoomRequests", ownerId] });
      }
    },
  });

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
        aria-controls={panelId} aria-label={needsAttention ? "Notifications, items need attention" : "Notifications"}
        onClick={() => {
          if (!open) {
            void requests.refetch({ cancelRefetch: false });
            void notifications.refetch({ cancelRefetch: false });
          }
          setOpen(!open);
        }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 17c1.5-2 2-4 2-7a5 5 0 0 1 10 0c0 3 .5 5 2 7H5ZM10 20a2.5 2.5 0 0 0 4 0" />
        </svg>
        {needsAttention && <span className="app-header__notification-dot" aria-hidden="true" />}
      </button>
      <section id={panelId} hidden={!open} className="app-header__requests" aria-label="Notifications">
        <p role="status">{message}</p>
        <h2>Pending room requests</h2>
        {requests.isPending && <p role="status">Loading requests…</p>}
        {requests.isSuccess && items.length === 0 && <p>No pending room requests.</p>}
        {items.length > 0 && <ul>{items.map(item => (
          <li key={item.roomId + ":" + item.userId}>
            <strong>{item.username}</strong> requested access to <strong>{item.roomName}</strong>.
            <button type="button" onClick={() => {
              review.reset();
              setMessage("");
              setSelected(item);
              setOpen(false);
              dialog.current?.showModal();
            }}>Review</button>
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
        <h2>Room approvals</h2>
        {notifications.isPending && <p role="status">Loading approvals…</p>}
        {notifications.isSuccess && !approvals.length && <p>No room approvals yet.</p>}
        {!!approvals.length && <ul>{approvals.map(item => (
          <li key={item.id}>
            Your request to join <strong>{item.roomName}</strong> was approved.
            {!item.readAt && <button type="button" disabled={read.isPending}
              onClick={() => read.mutate(item.id)}>Mark as read</button>}
          </li>
        ))}</ul>}
        {read.isError && <p role="alert">Couldn’t mark the notification as read. Please try again.</p>}
        {notifications.isError && <p role="alert">Couldn’t load approvals.</p>}
        {notifications.isError && !notifications.isFetchNextPageError &&
          <button type="button" onClick={() => void notifications.refetch()}>Retry</button>}
        {notifications.hasNextPage && <button type="button" disabled={notifications.isFetching}
          onClick={() => void notifications.fetchNextPage()}>
          {notifications.isFetchingNextPage ? "Loading…" : "Load more approvals"}
        </button>}
      </section>
      <dialog ref={dialog} aria-labelledby={titleId} className="room-access-dialog"
        onCancel={event => { if (review.isPending) event.preventDefault(); }}
        onClose={() => { setSelected(null); setOpen(true); bell.current?.focus(); }}>
        <h2 id={titleId}>Review access request</h2>
        {selected && <>
          <p><strong>{selected.username}</strong> requested access to <strong>{selected.roomName}</strong>.</p>
          {review.isError && <p role="alert">Couldn’t save your decision. Please try again.</p>}
          <div className="room-access-dialog__actions">
            <button type="button" autoFocus disabled={review.isPending} onClick={() => dialog.current?.close()}>Cancel</button>
            {(["reject", "accept"] as const).map(decision => (
              <button type="button" key={decision} disabled={review.isPending} onClick={() =>
                review.mutate({ roomId: selected.roomId, requesterId: selected.userId, decision })}>
                {decision === "accept" ? "Accept" : "Reject"}
              </button>
            ))}
          </div>
        </>}
      </dialog>
    </div>
  );
}
