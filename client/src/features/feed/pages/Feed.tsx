import { useState } from "react";
import "./Feed.css";
import { useMutation } from "@tanstack/react-query";
import { createOpinion } from "../api";
import LocationAutocomplete from "../../locations/components/LocationAutocomplete";
import type { LocationSelection } from "../../locations/api";

interface MockOpinion {
  id: string;
  username: string;
  initials: string;
  location: string;
  time: string;
  title: string;
  content: string;
  category: string;
  likes: number;
  comments: number;
}

const mockOpinions: MockOpinion[] = [
  {
    id: "1",
    username: "Aditi Rao",
    initials: "AR",
    location: "Indiranagar, Bengaluru",
    time: "2 hours ago",
    title: "We need more shaded walking paths",
    content:
      "Walking around Indiranagar in the afternoon is becoming difficult. More trees and shaded footpaths would make this area much more pedestrian-friendly.",
    category: "Infrastructure",
    likes: 24,
    comments: 8,
  },
  {
    id: "2",
    username: "Karthik S",
    initials: "KS",
    location: "12th Main, Bengaluru",
    time: "4 hours ago",
    title: "Where can I find the best filter coffee?",
    content:
      "Looking for underrated places serving authentic filter coffee around 12th Main. Not necessarily fancy cafes—just great coffee and a nice atmosphere.",
    category: "Food & Drink",
    likes: 17,
    comments: 12,
  },
  {
    id: "3",
    username: "Nisha M",
    initials: "NM",
    location: "Domlur, Bengaluru",
    time: "Yesterday",
    title: "The park renovation is a huge improvement 🌿",
    content:
      "The cleaner walking paths, better seating, and improved greenery make this park much more enjoyable. Hoping the maintenance continues!",
    category: "Public Spaces",
    likes: 42,
    comments: 6,
  },
  {
    id: "4",
    username: "Rahul Varma",
    initials: "RV",
    location: "Koramangala, Bengaluru",
    time: "Yesterday",
    title: "Traffic signals need better timing",
    content:
      "Some junctions have unnecessarily long waiting times even when there is very little traffic on the other side. Better signal coordination could help everyone.",
    category: "Traffic",
    likes: 31,
    comments: 15,
  },
];

export default function FeedPage() {
  const [location, setLocation] = useState<LocationSelection | null>(null);
  const [text, setText] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const post = useMutation({
    mutationFn: () => createOpinion(text.trim(), location),
    retry: false,
    onSuccess: () => {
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
      <header className="local-feed__hero">
        <p className="local-feed__location">Indiranagar, Bengaluru</p>
        <h1 id="local-feed-title">Your local pulse</h1>
        <p>Discover what people around you are thinking.</p>
      </header>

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

      <section aria-labelledby="local-feed-discussions">
        <h2 id="local-feed-discussions">Neighborhood discussions</h2>
        <div className="local-feed__grid">
          {mockOpinions.map((opinion) => {
            const isLiked = likedOpinions.includes(opinion.id);

            return (
              <article className="local-feed__card" key={opinion.id}>
                <div className="local-feed__author">
                  <span className="local-feed__avatar" aria-hidden="true">
                    {opinion.initials}
                  </span>
                  <div>
                    <strong>{opinion.username}</strong>
                    <p>{opinion.location} · {opinion.time}</p>
                  </div>
                </div>

                <div className="local-feed__content">
                  <span className="local-feed__category">{opinion.category}</span>
                  <h3>{opinion.title}</h3>
                  <p>{opinion.content}</p>
                </div>

                <footer className="local-feed__actions">
                  <button
                    type="button"
                    onClick={() => toggleLike(opinion.id)}
                    aria-pressed={isLiked}
                  >
                    <span aria-hidden="true">{isLiked ? "♥" : "♡"}</span>{" "}
                    {opinion.likes + (isLiked ? 1 : 0)} Likes
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      alert(`Comments for "${opinion.title}" coming soon!`)
                    }
                  >
                    {opinion.comments} Comments
                  </button>
                  <button type="button" onClick={() => alert(opinion.location)}>
                    Location <span aria-hidden="true">↗</span>
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>
    </section>
  );
}
