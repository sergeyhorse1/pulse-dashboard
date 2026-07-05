import { useSyncExternalStore } from "react";

// prefers-reduced-motion как SSR-safe стор (без setState-in-effect, как use-mobile).
// Декоративная анимация чартов (recharts mount) отключается при reduce.
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
