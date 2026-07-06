import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider";
import { ACCENT_COOKIE, parseAccent } from "@/lib/settings/appearance";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Pulse",
  description: "Revenue dashboard for indie hackers",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Акцент из cookie применяем на SSR (без FOUC). data-accent детерминирован →
  // не конфликтует с suppressHydrationWarning.
  const accent = parseAccent((await cookies()).get(ACCENT_COOKIE)?.value);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={geist.variable}
      data-accent={accent}
    >
      <body className="font-sans antialiased">
        {/* next-themes сам инжектит anti-FOUC inline-скрипт до гидрации; класс на <html>. */}
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
