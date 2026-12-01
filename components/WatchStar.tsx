"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Watch / unwatch a player. Flips at once, saves in the background, and flips back if saving fails. */
export function WatchStar({ playerKey, name, initial }: { playerKey: string; name: string; initial: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const next = !on;
    setOn(next);
    setFailed(false);
    const res = await fetch("/api/watch", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ playerKey, watched: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setOn(!next);
      setFailed(true);
      return;
    }
    router.refresh(); // drawer counts and the Watched list
  }

  return (
    <button type="button" className={`star${on ? " on" : ""}`} aria-pressed={on} aria-label={`Watch ${name}`}
      title={failed ? "Couldn't save. Try again." : on ? "Watching" : "Watch"} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"
          fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
