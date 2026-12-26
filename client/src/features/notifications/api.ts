import { apiFetch } from "../../services/api";

type ApprovalNotification = {
  id: string;
  type: "room_access_approved";
  roomId: string;
  roomName: string;
  createdAt: string;
  readAt: string | null;
};

export function getNotifications(cursor: string | null, signal: AbortSignal) {
  const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
  return apiFetch<{ items: ApprovalNotification[]; nextCursor: string | null }>(
    "/notifications" + query, { signal },
  );
}

export function markNotificationRead(id: string) {
  return apiFetch<{ id: string; readAt: string }>(`/notifications/${id}/read`, { method: "PATCH" });
}
