import NextAuth from "next-auth";

import { authConfig } from "@/lib/auth.config";

// Edge-safe инстанс: authConfig без adapter/db. Гейт — callbacks.authorized.
export default NextAuth(authConfig).auth;

export const config = {
  // Всё, кроме статики и /api/auth (сам auth-роут не гейтим — иначе цикл редиректов).
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
