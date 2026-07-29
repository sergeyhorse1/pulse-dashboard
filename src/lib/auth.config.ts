import type { NextAuthConfig } from "next-auth";

export const PROTECTED_PREFIXES = ["/dashboard", "/connections", "/settings"];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// Ни adapter, ни db, ни env: конфиг едет в middleware на edge-рантайме, всё Node-only живёт в auth.ts.
export const authConfig = {
  pages: {
    signIn: "/login",
    verifyRequest: "/verify-request",
    error: "/auth/error",
  },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    authorized({ request, auth }) {
      if (isProtected(request.nextUrl.pathname) && !auth) {
        return false;
      }
      return true;
    },
    session({ session, token }) {
      if (token.sub && session.user) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
