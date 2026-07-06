"use client";

import * as React from "react";

// Откладываем монтирование тяжёлого контента (recharts) до простоя ПОСЛЕ первого
// paint. На мобиле чарты попадают в высокий вьюпорт Lighthouse (823px), поэтому
// intersection не спасает — а idle-defer гарантирует, что recharts грузится уже
// после того, как LCP (KPI-число) зафиксирован, и не сидит в его критпути.
type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

export function useDeferredMount(): boolean {
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    // set-state в async-колбэке (idle/timeout), не в теле эффекта — не нарушает
    // react-hooks v6.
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
