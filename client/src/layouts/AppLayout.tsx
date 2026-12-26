import { useEffect, useState } from "react";
import { reverseLocation, type CurrentLocation } from "../features/locations/api";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { logout } from "../features/auth/api";
import { AUTH_QUERY_KEY, useAuth } from "../features/auth/hooks/useAuth";
import RoomRequestNotifications from "../features/rooms/components/RoomRequestNotifications";
import "./AppLayout.css";

const headerPlaceKey = "opin.headerPlace";
type HeaderPlace = { label: string; savedAt: number };

function readHeaderPlace(): HeaderPlace | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(headerPlaceKey) ?? "null");
    return typeof value?.label === "string" && Number.isFinite(value.savedAt) ? value : null;
  } catch {
    return null;
  }
}

export default function AppLayout() {
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const onFeed = pathname.replace(/\/$/, "") === "/feed";
  const composing = onFeed && hash === "#opinion-text";
  const queryClient = useQueryClient();
  const ownerId = useAuth().data?.id;
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [headerPlace, setHeaderPlace] = useState(readHeaderPlace);
  const [location, setLocation] = useState<CurrentLocation>(() => ({
    pending: Boolean(navigator.geolocation),
    label: navigator.geolocation ? "Finding your location…" : "Location unavailable",
    location: null,
  }));

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    if (!navigator.geolocation) {
      return;
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (signal.aborted) return;
      const latitude = Number(coords.latitude.toFixed(2));
      const longitude = Number(coords.longitude.toFixed(2));
      const fallback = `${latitude}°, ${longitude}°`;
      const position = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
      try {
        const place = await reverseLocation(coords.latitude, coords.longitude, AbortSignal.any([signal, AbortSignal.timeout(15000)]));
        if (!signal.aborted && place.label) {
          const previous = readHeaderPlace();
          const now = Date.now();
          const next = previous && now - previous.savedAt < 300000
            ? previous : { label: place.label, savedAt: now };
          setHeaderPlace(next);
          try {
            sessionStorage.setItem(headerPlaceKey, JSON.stringify(next));
          } catch {
            // Keep the label in memory when browser storage is unavailable.
          }
        }
        if (!signal.aborted) setLocation({ position, label: place.label || fallback, location: place.location ?? null, pending: false });
      } catch {
        if (!signal.aborted) setLocation({ position, label: fallback, location: null, pending: false });
      }
    }, error => {
      if (!signal.aborted) setLocation({
        label: error.code === 1 ? "Location access off" : "Location unavailable", location: null, pending: false,
      });
    }, { timeout: 10000, maximumAge: 300000 });
    return () => controller.abort();
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    setError("");

    try {
      await logout();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      await queryClient.invalidateQueries();
      navigate("/login", { replace: true });
    } catch {
      setError("Logout failed. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      <header className="app-header">
        <nav aria-label="Main navigation">
          <Link to="/feed" aria-current={onFeed && !composing ? "page" : undefined}>Feed</Link>
          <a href="/feed#opinion-text" aria-current={composing ? "location" : undefined}>Create opinion</a>
          <NavLink to="/room">Create room</NavLink>
        </nav>
        <div className="app-header__actions">
          {ownerId && <RoomRequestNotifications key={ownerId} ownerId={ownerId} />}
          <button onClick={handleLogout} disabled={loggingOut}>
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </header>
      <div className="location-bar">
        <span className="location-bar__place" role="status">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6D28D9" strokeWidth="2">
            <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          {headerPlace?.label ?? location.label}
          {headerPlace && !location.pending && !location.location && headerPlace.label !== location.label && " (last known)"}
        </span>
        <a className="location-bar__create" href="/feed#opinion-text">+ Create opinion</a>
      </div>

      <main>
        <Outlet context={location} />
      </main>
    </>
  );
}
