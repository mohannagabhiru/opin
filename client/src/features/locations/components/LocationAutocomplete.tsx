import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ApiError } from "../../../services/api";
import { searchLocations } from "../api";
import type { LocationSelection } from "../api";
import "./LocationAutocomplete.css";

interface Props {
  value: LocationSelection | null;
  onChange: (location: LocationSelection | null) => void;
  countryCode?: string;
  label?: string;
}

interface SearchResult {
  query: string;
  countryCode: string;
  locations: LocationSelection[];
  message: string;
}

function LocationLabel({ location }: { location: LocationSelection }) {
  const [name, ...parents] = location.displayName.split(", ");
  const hierarchy = parents.length ? parents : [location.city, location.region, location.countryCode]
    .filter(part => part && part !== name);
  return <span className="location-picker__place">
    <strong>{name}</strong>
    {hierarchy.length > 0 && <small>{hierarchy.join(" · ")}</small>}
  </span>;
}

export default function LocationAutocomplete({ value, onChange, countryCode = "IN", label = "Location" }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<SearchResult | null>(null);
  const query = text.trim();
  const searching = !value && open && query.length >= 3;
  const current = searching && result?.query === query && result.countryCode === countryCode ? result : null;
  const locations = current?.locations ?? [];

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await searchLocations(query, countryCode, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ query, countryCode, locations: response.locations,
            message: response.locations.length ? response.attribution : "No locations found." });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = error instanceof ApiError && error.status === 429
            ? "Too many searches. Try again later."
            : "Location search failed. Try again.";
          setResult({ query, countryCode, locations: [], message });
        }
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, countryCode, searching]);

  function close() {
    setOpen(false);
    setActive(-1);
    setResult(null);
  }

  function select(location: LocationSelection) {
    close();
    setText("");
    onChange(location);
    requestAnimationFrame(() => removeButton.current?.focus());
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (locations.length) {
        const next = event.key === "ArrowDown" ? active + 1 : active < 0 ? locations.length - 1 : active - 1;
        setActive((next + locations.length) % locations.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (locations[active]) select(locations[active]);
    }
  }

  return (
    <div className="location-picker">
      <label htmlFor={id}>{label}</label>
      {value ? (
        <div className="location-picker__selected">
          <LocationLabel location={value} />
          <button type="button" id={id} ref={removeButton} aria-label={`Remove ${value.displayName}`}
            onClick={() => {
              onChange(null);
              requestAnimationFrame(() => input.current?.focus());
            }}>Remove</button>
        </div>
      ) : (
        <input id={id} ref={input} role="combobox" aria-autocomplete="list" autoComplete="off"
          aria-expanded={searching} aria-controls={`${id}-options`}
          aria-activedescendant={locations[active] ? `${id}-option-${active}` : undefined}
          placeholder="Search by place name (3+ characters)" maxLength={150} value={text}
          onFocus={() => setOpen(true)} onBlur={close} onKeyDown={handleKey}
          onChange={event => {
            setText(event.target.value);
            setOpen(true);
            setActive(-1);
          }} />
      )}
      <ul role="listbox" id={`${id}-options`} aria-label={label} hidden={!searching}>
        {locations.map((location, index) => (
          <li key={`${location.osmType}:${location.osmId}`} id={`${id}-option-${index}`}
            role="option" aria-selected={active === index}
            onMouseDown={event => event.preventDefault()} onClick={() => select(location)}>
            <LocationLabel location={location} />
          </li>
        ))}
      </ul>
      <small role="status">{searching ? current?.message ?? "Searching locations…" : value?.attribution}</small>
    </div>
  );
}
