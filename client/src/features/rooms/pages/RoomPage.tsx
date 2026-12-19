import { useState } from "react";
import "./RoomPage.css";

export default function RoomPage() {
  const [submitted, setSubmitted] = useState(false);

  return (
    <section className="room-form" aria-labelledby="room-title">
      <h1 id="room-title">Room</h1>
      <form
        onChange={() => setSubmitted(false)}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
        }}
      >
        <label className="room-form__field">
          Room name
          <input name="name" required pattern={".*\\S.*"} title="Enter a room name with at least one non-space character." />
        </label>
        <label className="room-form__field">
          Description (optional)
          <textarea name="description" rows={4} />
        </label>
        <fieldset className="room-form__visibility">
          <legend>Visibility</legend>
          <div className="room-form__toggle">
            <label><input type="radio" name="visibility" value="private" defaultChecked /> Private</label>
            <label><input type="radio" name="visibility" value="public" /> Public</label>
          </div>
        </fieldset>
        <button className="room-form__submit" type="submit">Create</button>
        <div role="status">{submitted && "Form validated. Room creation is not connected yet."}</div>
      </form>
    </section>
  );
}
