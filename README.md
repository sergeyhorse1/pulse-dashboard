# Pulse — indie hacker revenue dashboard

> One screen for all your numbers as a solo founder. Stripe + Gumroad + GitHub + npm + Twitter in one place, with trends. Stop opening 6 tabs every morning.

[![CI](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-in_development-orange)

🚧 **Status:** in active development. Live demo will appear here.

---

## EN

### What it is

For solo founders, indie hackers, and open-source maintainers: connect your accounts once (Stripe, Gumroad, Lemon Squeezy, GitHub, npm), see all your numbers on one screen. Today's revenue, week-over-week trends, new stars, downloads, mentions. Stop tab-hopping every morning.

### Stack

Next.js 15+ (App Router) · React 19 · TypeScript (strict) · Tailwind · shadcn/ui + CVA · Tanstack Query · Tanstack Table (manual mode) · shadcn/charts (Recharts) · Drizzle ORM · Postgres (Neon) · Auth.js v5 · Nango (third-party OAuth integrations) · Inngest (scheduled jobs) · Resend (transactional email) · zod + react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

### Highlights

- **Nango** handles OAuth flow with 5+ data providers — zero boilerplate
- **Inngest** runs scheduled data refresh every 5–15 minutes
- Server Components for data reads with direct Drizzle queries
- Tanstack Table in manual mode (true server-side pagination/sort/filter)
- Dashboard state lives in URL `searchParams` — every view is a shareable link

### Run locally

```bash
pnpm install
# set DATABASE_URL in .env.local (or use Neon)
pnpm db:push          # apply Drizzle migrations
pnpm db:seed          # seed demo data
pnpm dev              # http://localhost:3000
```

---

## RU

### Что это

Для соло-фаундеров, indie-хакеров и open-source мейкеров: подключаешь свои аккаунты (Stripe, Gumroad, Lemon Squeezy, GitHub, npm) один раз, видишь все свои числа на одном экране. Сегодняшний доход, тренды по неделям, новые звёзды, скачивания, упоминания. Хватит открывать 6 вкладок утром.

### Стек

Next.js 15+ (App Router) · React 19 · TypeScript (strict) · Tailwind · shadcn/ui + CVA · Tanstack Query · Tanstack Table (manual mode) · shadcn/charts (Recharts) · Drizzle ORM · Postgres (Neon) · Auth.js v5 · Nango (OAuth с третьими провайдерами) · Inngest (scheduled jobs) · Resend (transactional email) · zod + react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

### Highlights

- **Nango** делает OAuth с 5+ провайдерами — без boilerplate
- **Inngest** запускает рефреш данных каждые 5–15 мин
- Server Components читают данные напрямую через Drizzle
- Tanstack Table в manual mode (server-side пагинация/sort/filter)
- Состояние дашборда — в URL `searchParams`, каждый вид = шарабельная ссылка

### Запуск локально

```bash
pnpm install
# DATABASE_URL в .env.local (или Neon)
pnpm db:push
pnpm db:seed
pnpm dev
```

---

## License

[MIT](LICENSE)
