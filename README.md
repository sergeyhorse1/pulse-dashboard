# Pulse — SaaS analytics dashboard

> Production-grade admin dashboard a-la Linear / Vercel / Stripe: KPI cards, server-paginated tables, charts, magic-link auth, dark/light themes. Built with Next.js 15, shadcn/ui, Tanstack and Prisma.

[![CI](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-in_development-orange)

🚧 **Status:** in active development. Demo and screenshots will appear here as features land.

---

## EN

### What it is
A demo SaaS dashboard for hotel booking analytics: KPI cards (revenue / bookings / ADR / occupancy), revenue and channel-breakdown charts, server-paginated bookings table with filters and search, magic-link auth, dark/light theme. Built to demonstrate the full Next.js + Tanstack + Prisma stack at production quality.

### Stack
Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind · shadcn/ui · Tanstack Query · Tanstack Table (manual mode) · Tremor · Prisma · NextAuth (magic link via Resend) · zod · react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

### Highlights
- Server Components for data reads (direct Prisma); client islands for interactive UI
- Tanstack Table in **manual mode** — true server-side pagination/sort/filter
- Table state lives in URL `searchParams` for shareability
- Magic-link auth via Resend; demo-bypass strictly gated by `NODE_ENV !== 'production'` AND `ENABLE_DEMO_LOGIN=true`
- Dark/light theme without FOUC (`suppressHydrationWarning` + CSS-vars)
- E2E on Playwright in CI

### Run locally
```bash
pnpm install
pnpm prisma migrate dev --name init   # SQLite locally
pnpm prisma db seed                   # 1 user, 5 properties, 500 bookings
pnpm dev                              # http://localhost:3000
```

In prod, swap `DATABASE_URL` to Postgres (Neon / Supabase).

---

## RU

### Что это
Демо-дашборд SaaS-аналитики для бронирования отелей: KPI-карточки (revenue / bookings / ADR / occupancy), графики revenue и breakdown по каналам, таблица бронирований с серверной пагинацией, фильтрами и поиском, magic-link auth, тёмная/светлая темы. Демонстрация полного стека Next.js + Tanstack + Prisma на production-уровне.

### Стек
Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind · shadcn/ui · Tanstack Query · Tanstack Table (manual mode) · Tremor · Prisma · NextAuth (magic link через Resend) · zod · react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

### Highlights
- Server Components читают данные напрямую через Prisma; интерактив — в клиентских островах
- Tanstack Table в **manual mode** — настоящая серверная пагинация/сортировка/фильтрация
- Состояние таблицы — в URL `searchParams`, чтобы можно было поделиться ссылкой
- Magic-link auth через Resend; demo-bypass — только при `NODE_ENV !== 'production'` И `ENABLE_DEMO_LOGIN=true`
- Тёмная/светлая темы без FOUC (`suppressHydrationWarning` + CSS-vars)
- E2E на Playwright в CI

### Запуск локально
```bash
pnpm install
pnpm prisma migrate dev --name init
pnpm prisma db seed
pnpm dev
```

В проде `DATABASE_URL` переключается на Postgres (Neon / Supabase).

---

## License
[MIT](LICENSE)
