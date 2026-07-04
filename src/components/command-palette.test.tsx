// @vitest-environment jsdom
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const push = vi.fn();
const setTheme = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ setTheme }),
}));

import { CommandMenu } from "@/components/command-palette";

// P3(1): cmdk дёргает ResizeObserver + scrollIntoView, обоих нет в jsdom →
// без стабов «Unable to find role=dialog». matchMedia — для Base UI Dialog.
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
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }
});

beforeEach(() => {
  push.mockClear();
  setTheme.mockClear();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

function pressCmdK() {
  // Хоткей через dispatchEvent обёрнут в act() (P3(1)).
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  });
}

describe("CommandMenu — ⌘K и навигация", () => {
  it("⌘K открывает палитру с пунктами навигации", async () => {
    render(<CommandMenu>content</CommandMenu>);
    expect(screen.queryByRole("dialog")).toBeNull();

    pressCmdK();

    await screen.findByRole("dialog");
    expect(screen.getByText("Dashboard")).toBeTruthy();
    expect(screen.getByText("Connections")).toBeTruthy();
  });

  it("выбор пункта роутит и закрывает палитру", async () => {
    render(<CommandMenu>content</CommandMenu>);
    pressCmdK();
    await screen.findByRole("dialog");

    fireEvent.click(screen.getByText("Dashboard"));

    expect(push).toHaveBeenCalledWith("/dashboard");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  // P3(2): always-mounted overlay — поиск сбрасывается на close, reopen свежий.
  it("сбрасывает поиск при закрытии (reset-on-close)", async () => {
    render(<CommandMenu>content</CommandMenu>);
    pressCmdK();
    await screen.findByRole("dialog");

    const input = screen.getByPlaceholderText(
      "Search pages and actions…",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "conn" } });
    expect(input.value).toBe("conn");

    pressCmdK(); // toggle close
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    pressCmdK(); // reopen
    await screen.findByRole("dialog");
    const reopened = screen.getByPlaceholderText(
      "Search pages and actions…",
    ) as HTMLInputElement;
    expect(reopened.value).toBe("");
  });

  // P3(4): recent-дубль неймспейсит value; onSelect репортит ОРИГИНАЛ href.
  it("recent-пункт неймспейсит value, но роутит на оригинальный href", async () => {
    window.localStorage.setItem(
      "pulse:recent-nav",
      JSON.stringify(["/metrics"]),
    );
    render(<CommandMenu>content</CommandMenu>);
    pressCmdK();
    await screen.findByRole("dialog");

    // «Metrics» рендерится дважды: в Recent и в Navigation — value неймспейснут,
    // поэтому двойной aria-selected не возникает (разные value у cmdk).
    const metrics = screen.getAllByText("Metrics");
    expect(metrics.length).toBe(2);

    fireEvent.click(metrics[0]); // recent
    expect(push).toHaveBeenCalledWith("/metrics");
  });
});
