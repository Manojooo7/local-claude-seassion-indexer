import { useState, useTransition } from "react";
import { setStar } from "@/services/actions/marks";

/** Stars or unstars a session. Shows the new state at once and goes back if saving fails. */
export function useStar(sessionId: string, starred: boolean) {
  const [on, setOn] = useState(starred);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const toggle = () => {
    const next = !on;
    setOn(next);
    setError("");
    start(async () => {
      const r = await setStar(sessionId, next);
      if (r.error) {
        setOn(!next);
        setError(r.error);
      }
    });
  };

  return { on, pending, error, toggle };
}
