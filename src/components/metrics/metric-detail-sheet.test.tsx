// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { MetricRow } from "@/lib/actions/metrics";

// Server action замокан — компонент тестируем изолированно (в jsdom нет БД/сети).
const getSnapshotDetail = vi.fn();
vi.mock("@/lib/actions/metrics", () => ({
  getSnapshotDetail: (...args: unknown[]) => getSnapshotDetail(...args),
}));

import { MetricDetailSheet } from "@/components/metrics/metric-detail-sheet";

// Base UI Dialog/Sheet в jsdom требует ResizeObserver + scrollIntoView.
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= (() => ({
    matches: false,
    media: "",
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent() {
      return false;
    },
  })) as unknown as typeof window.matchMedia;
});

const ROW: MetricRow = {
  id: "snap-1",
  date: "2026-03-12",
  provider: "stripe",
  metric: "mrr",
  value: "3353.64",
  currency: "usd",
};

function renderSheet(props: {
  open: boolean;
  onOpenChange?: (o: boolean) => void;
  row?: MetricRow | null;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MetricDetailSheet
        row={props.row === undefined ? ROW : props.row}
        open={props.open}
        onOpenChange={props.onOpenChange ?? (() => {})}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => cleanup());

beforeEach(() => {
  getSnapshotDetail.mockReset();
  getSnapshotDetail.mockResolvedValue({
    snapshot: ROW,
    lastSyncRun: {
      status: "success",
      startedAt: "2026-03-12T04:00:00.000Z",
      finishedAt: "2026-03-12T04:00:03.000Z",
      rowsWritten: 42,
      error: null,
    },
  });
});

describe("MetricDetailSheet — controlled open", () => {
  it("open=false → диалог не в DOM", () => {
    renderSheet({ open: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("open=true → диалог по РОЛИ с доступным именем, детали снапшота", async () => {
    renderSheet({ open: true });
    // ассертим по РОЛИ и доступному имени, не по CSS-селектору
    const dialog = await screen.findByRole("dialog", {
      name: "Snapshot details",
    });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("Snapshot details")).toBeTruthy();
    expect(screen.getAllByText("Stripe").length).toBeGreaterThan(0);
  });

  it("подтягивает последний sync_run по клику строки (enabled при open)", async () => {
    renderSheet({ open: true });
    await waitFor(() =>
      expect(getSnapshotDetail).toHaveBeenCalledWith("snap-1"),
    );
    expect(await screen.findByText("Success")).toBeTruthy();
    expect(await screen.findByText("42")).toBeTruthy();
  });

  it("controlled: open=true→false размонтирует диалог (закрытие управляемо)", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MetricDetailSheet row={ROW} open={true} onOpenChange={() => {}} />
      </QueryClientProvider>,
    );
    await screen.findByRole("dialog");
    rerender(
      <QueryClientProvider client={client}>
        <MetricDetailSheet row={ROW} open={false} onOpenChange={() => {}} />
      </QueryClientProvider>,
    );
    // click-outside/focus-trap/ESC — браузерные, проверяются в e2e; здесь —
    // управляемое закрытие через проп open (детерминированно в jsdom).
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("нет sync_run → информативный пустой текст, не краш", async () => {
    getSnapshotDetail.mockResolvedValue({ snapshot: ROW, lastSyncRun: null });
    renderSheet({ open: true });
    expect(
      await screen.findByText(/No sync runs recorded/i),
    ).toBeTruthy();
  });
});
