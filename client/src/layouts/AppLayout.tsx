import { useEffect, useState } from "react";
import { reverseLocation, type CurrentLocation } from "../features/locations/api";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { logout } from "../features/auth/api";
import { AUTH_QUERY_KEY } from "../features/auth/hooks/useAuth";
import "./AppLayout.css";

export default function AppLayout() {
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const onFeed = pathname.replace(/\/$/, "") === "/feed";
  const composing = onFeed && hash === "#opinion-text";
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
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
      try {
        const place = await reverseLocation(latitude, longitude, AbortSignal.any([signal, AbortSignal.timeout(15000)]));
        if (!signal.aborted) setLocation({ label: place.label || fallback, location: place.location ?? null, pending: false });
      } catch {
        if (!signal.aborted) setLocation({ label: fallback, location: null, pending: false });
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
          <button onClick={handleLogout} disabled={loggingOut}>
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        {error && <p role="alert">{error}</p>}
      </header>
      <div className="location-bar">
        <span className="location-bar__place" role="status">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6D28D9" strokeWidth="2">
            <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          {location.label}
        </span>
        <a className="location-bar__create" href="/feed#opinion-text">+ Create opinion</a>
      </div>

      <main>
        <Outlet context={location} />
      </main>
    </>
  );
}
