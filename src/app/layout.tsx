import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

import { ThemeProvider } from "@/components/layout/theme-provider";
import { ACCENT_COOKIE, parseAccent } from "@/features/settings/appearance";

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
  // Акцент ставим прямо на SSR, иначе на первый кадр прилетит дефолтная палитра.
  const accent = parseAccent((await cookies()).get(ACCENT_COOKIE)?.value);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={geist.variable}
      data-accent={accent}
    >
      <body className="font-sans antialiased">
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
