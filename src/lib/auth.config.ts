import type { NextAuthConfig } from "next-auth";

// Пути под (app)/* — route-группа в URL не видна, гейтим по реальным префиксам.
export const PROTECTED_PREFIXES = ["/dashboard", "/connections", "/settings"];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// Edge-safe: НИ adapter, НИ db, НИ env — этот конфиг тянется в middleware (edge-runtime).
// Полный конфიг с Drizzle-adapter и провайдерами — в auth.ts (Node-only).
export const authConfig = {
  pages: {
    signIn: "/login",
    verifyRequest: "/verify-request",
  },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    authorized({ request, auth }) {
      if (isProtected(request.nextUrl.pathname) && !auth) {
        return false; // редирект на pages.signIn (/login)
      }
      return true;
    },
    session({ session, token }) {
      // JWT-strategy кладёт userId в token.sub автоматически — пробрасываем в session.
      if (token.sub && session.user) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
