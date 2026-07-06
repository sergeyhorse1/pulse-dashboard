// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// next/link → обычный <a>, чтобы не тащить роутер в jsdom.
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { EmptyState } from "@/components/ui/empty-state";

function Icon({ className }: { className?: string }) {
  return <svg data-testid="icon" className={className} />;
}

afterEach(cleanup);

describe("EmptyState", () => {
  it("renders title and description", () => {
    render(<EmptyState title="Nothing here" description="Try later." />);
    expect(screen.getByText("Nothing here")).toBeTruthy();
    expect(screen.getByText("Try later.")).toBeTruthy();
  });

  it("renders an action link pointing at href", () => {
    render(
      <EmptyState
        title="No providers"
        action={{ label: "Connect a provider", href: "/connections" }}
      />,
    );
    const link = screen.getByRole("link", { name: "Connect a provider" });
    expect(link.getAttribute("href")).toBe("/connections");
  });

  it("marks the icon decorative (aria-hidden) so text carries meaning", () => {
    const { container } = render(
      <EmptyState icon={Icon} title="No metrics yet" />,
    );
    // иконка в aria-hidden обёртке — не участвует в дереве доступности
    const hidden = container.querySelector("[aria-hidden]");
    expect(hidden?.querySelector('[data-testid="icon"]')).toBeTruthy();
  });

  it("renders custom action children", () => {
    render(
      <EmptyState title="No match">
        <button type="button">Clear filters</button>
      </EmptyState>,
    );
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeTruthy();
  });
});
