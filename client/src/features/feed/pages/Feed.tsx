import { useState } from "react";
import "./Feed.css";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createOpinion, getOpinionFeed } from "../api";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import type { LocationSelection } from "../../locations/api";
import LocationRoomList from "../../rooms/components/LocationRoomList";

export default function FeedPage() {
  const [location, setLocation] = useState<LocationSelection | null>(null);
  const [text, setText] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const [selectedTab, setSelectedTab] = useState("Public");
  const feed = useQuery({ queryKey: ["opinionFeed"], queryFn: getOpinionFeed });
  const post = useMutation({
    mutationFn: () => createOpinion(text.trim(), location),
    retry: false,
    onSuccess: () => {
      void feed.refetch();
      setText("");
      setLocation(null);
      setFormVersion(version => version + 1);
    },
  });
  const [likedOpinions, setLikedOpinions] = useState<string[]>([]);

  function toggleLike(id: string) {
    setLikedOpinions((previous) =>
      previous.includes(id)
        ? previous.filter((opinionId) => opinionId !== id)
        : [...previous, id]
    );
  }

  return (
    <section className="local-feed" aria-labelledby="local-feed-title">

      <form className="local-feed__composer" onSubmit={event => {
        event.preventDefault();
        if (text.trim() && !post.isPending) post.mutate();
      }}>
        <fieldset disabled={post.isPending}>
          <label htmlFor="opinion-text">Your opinion</label>
          <textarea id="opinion-text" rows={3} maxLength={5000} required value={text}
            onChange={event => {
              setText(event.target.value);
              if (post.isSuccess || post.isError) post.reset();
            }} />
          <LocationAutocomplete key={formVersion} label="Location (optional)" value={location} onChange={setLocation} />
          <button type="submit" disabled={!text.trim() || post.isPending}>
            {post.isPending ? "Posting…" : "Post opinion"}
          </button>
        </fieldset>
        {post.isError && <p role="alert">Couldn’t post your opinion. Your draft is saved here. Try again.</p>}
        {post.isSuccess && <p role="status">Opinion posted.</p>}
      </form>

      <div className="local-feed__tabs" role="group" aria-label="Feed views">
        {["Rooms", "Public", "By me"].map(tab => (
          <button key={tab} type="button" aria-pressed={selectedTab === tab}
            onClick={() => setSelectedTab(tab)}>
            {tab}
          </button>
        ))}
      </div>

      {selectedTab === "Rooms" ? <LocationRoomList /> : (
      <section aria-labelledby="local-feed-discussions">
        <h2 id="local-feed-discussions">Neighborhood discussions</h2>
        <div className="local-feed__grid">
          {feed.data?.items.map((opinion) => {
            const isLiked = likedOpinions.includes(opinion.id);

            return (
              <article className="local-feed__card" key={opinion.id}>
                <div className="local-feed__author">
                  <span className="local-feed__avatar" aria-hidden="true">
                    {opinion.username.charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <strong>{opinion.username}</strong>
                    <p>{opinion.location && `${opinion.location.displayName} · `}{new Date(opinion.createdAt).toLocaleString()}</p>
                  </div>
                </div>

                <div className="local-feed__content">
                  <p>{opinion.content.text}</p>
                </div>

                <footer className="local-feed__actions">
                  <button
                    type="button"
                    onClick={() => toggleLike(opinion.id)}
                    aria-pressed={isLiked}
                  >
                    <span aria-hidden="true">{isLiked ? "♥" : "♡"}</span>{" "}
                    {isLiked ? "Liked" : "Like"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      alert(`Comments for "${opinion.content.text}" coming soon!`)
                    }
                  >
                    Comments
                  </button>
                  <button type="button" disabled={!opinion.location} onClick={() => alert(opinion.location?.displayName)}>
                    Location <span aria-hidden="true">↗</span>
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>
      )}
    </section>
  );
}
