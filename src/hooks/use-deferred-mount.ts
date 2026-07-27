"use client";

import * as React from "react";

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

// Не intersection: в мобильном вьюпорте Lighthouse (823px) чарты и так видны, а вот idle-defer убирает recharts с критпути LCP.
export function useDeferredMount(): boolean {
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const w = window as IdleWindow;
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => setReady(true), { timeout: 800 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => setReady(true), 200);
    return () => window.clearTimeout(t);
  }, []);

  return ready;
}
