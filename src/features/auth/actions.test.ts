import { AuthError } from "next-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { magicLinkSignIn } from "@/features/auth/actions";

vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));

const signInMock = vi.fn();
vi.mock("@/lib/auth", () => ({
  signIn: (...args: unknown[]) => signInMock(...args),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const envState = { allowPublicDemo: false };
vi.mock("@/lib/env", () => ({
  env: {
    get ALLOW_PUBLIC_DEMO() {
      return envState.allowPublicDemo;
    },
  },
}));

function withEmail(email: string): FormData {
  const data = new FormData();
  data.set("email", email);
  return data;
}

describe("magicLinkSignIn", () => {
  beforeEach(() => {
    signInMock.mockReset();
    envState.allowPublicDemo = false;
  });

  it("не зовёт signIn на кривом адресе", async () => {
    const state = await magicLinkSignIn({}, withEmail("not-an-email"));

    expect(state.error).toMatch(/valid email/i);
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("отказ отправки возвращается в форму, а не улетает наружу", async () => {
    signInMock.mockRejectedValue(new AuthError("Failed to send magic link"));

    const state = await magicLinkSignIn({}, withEmail("visitor@example.com"));

    expect(state.error).toBeTruthy();
    expect(state.error).not.toMatch(/try again/i);
  });

  it("на публичном демо отказ ведёт к кнопке демо", async () => {
    envState.allowPublicDemo = true;
    signInMock.mockRejectedValue(new AuthError("Failed to send magic link"));

    const state = await magicLinkSignIn({}, withEmail("visitor@example.com"));

    expect(state.error).toMatch(/demo account/i);
    expect(state.error).toMatch(/no link was sent/i);
  });

  it("NEXT_REDIRECT успешного входа пробрасывается дальше", async () => {
    const redirectSignal = new Error("NEXT_REDIRECT");
    signInMock.mockRejectedValue(redirectSignal);

    await expect(
      magicLinkSignIn({}, withEmail("maker@indie.dev")),
    ).rejects.toBe(redirectSignal);
  });
});
