import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const REPO_URL = "https://github.com/sergeyhorse1/pulse-dashboard";

const HIGHLIGHTS = [
  {
    title: "OAuth through Nango",
    body: "Five providers connect through one integration layer instead of five token flows. Stripe, GitHub and npm pull real data today.",
  },
  {
    title: "Scheduled refresh on Inngest",
    body: "Cron jobs pull Stripe every 15 minutes, GitHub hourly and npm once a day; the same jobs run on demand after a provider is connected.",
  },
  {
    title: "Server-side table",
    body: "Pagination, sorting and filtering happen in Postgres, and the dashboard keeps its state in the URL, so every view is a shareable link.",
  },
  {
    title: "Light and dark themes",
    body: "Three theme modes and four accent colours, applied on the server from a cookie so the first paint is already correct.",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-8 px-4 py-16">
      <header className="space-y-3">
        <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
          Pulse
        </h1>
        <p className="text-muted-foreground max-w-xl text-lg text-pretty">
          A metrics dashboard for solo makers: Stripe, GitHub and npm on one
          screen — revenue, stars and downloads, with trends over any period.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/login"
          className={cn(buttonVariants({ size: "lg" }), "px-4")}
        >
          Open the demo
          <ArrowRightIcon aria-hidden />
        </Link>
        <a
          href={REPO_URL}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "px-4",
          )}
        >
          View source
        </a>
      </div>

      <p className="bg-muted text-muted-foreground rounded-xl px-4 py-3 text-sm text-pretty">
        <span className="text-foreground font-medium">
          The demo is read-only.
        </span>{" "}
        Every visitor signs in to the same shared account, so browsing, filters
        and charts work, while connecting providers and saving settings are
        turned off.
      </p>

      <section className="space-y-3">
        <h2 className="font-heading text-sm font-medium tracking-wide uppercase">
          What&apos;s inside
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {HIGHLIGHTS.map((item) => (
            <li key={item.title}>
              <Card size="sm" className="h-full">
                <CardHeader>
                  <CardTitle>{item.title}</CardTitle>
                  <CardDescription className="text-pretty">
                    {item.body}
                  </CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
