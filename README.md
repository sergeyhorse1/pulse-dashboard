# Pulse

One screen for the numbers a solo maker checks every morning: Stripe revenue, GitHub stars, npm downloads.

[![CI](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/sergeyhorse1/pulse-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-live-brightgreen)

**[Live demo](https://pulse-dashboard-sergeyhorse.vercel.app)** · [Source](https://github.com/sergeyhorse1/pulse-dashboard)

The demo takes one click and no email address. It is also read-only, for [reasons explained below](#trying-the-demo).

![Pulse: dashboard, metrics table and the snapshot drawer](docs/media/demo.gif)

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind v4 · Base UI + CVA · Tanstack Query · Tanstack Table (manual mode) · Recharts · Drizzle ORM · Postgres (Neon) · Auth.js v5 · Nango · Inngest · Resend · zod + react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

## Highlights

- Five providers connect through Nango; three of them feed data today. Stripe, Gumroad, GitHub, npm and Twitter/X share one OAuth path, so token storage and refresh never reach application code. Normalizers and a cron exist for Stripe (revenue, net revenue, MRR), GitHub (stars) and npm (downloads): Stripe every 15 minutes, GitHub hourly, npm once a day. Gumroad and Twitter connect fine but do not sync yet, and the sync layer raises an error there rather than returning an empty result that would read as a quiet success.
- The metrics table is server-driven. Tanstack Table runs in manual mode, so paging, sorting, filtering and search all resolve in Postgres instead of against a client-side copy of the dataset. That state lives in `searchParams`, so any view is a URL you can hand to someone.
- Sync is idempotent, and the money arithmetic is deliberately boring. A snapshot is unique on `(user, provider, metric, date)` and written with an upsert, so a reconnect that mints a fresh connection id still lands on the same row, and the date bucket is canonicalized in UTC so a job running at local midnight cannot slip past that key. Amounts stay in integer minor units, and no sum mixes currencies.

## Run locally

```bash
pnpm install
cp .env.example .env.local
```

`src/lib/env.ts` parses the whole environment with zod at boot, so every key in the example file has to be present. Put a real `DATABASE_URL` (Neon or local Postgres) and `AUTH_SECRET` in; the Resend, Nango and Inngest placeholders will hold until you want email delivery or a live provider sync.

```bash
pnpm db:push                       # apply the Drizzle schema
pnpm db:seed                       # ~450 snapshots across three providers
ENABLE_DEMO_LOGIN=true pnpm dev    # http://localhost:3000
```

With that flag on, `/login` grows a demo button and the magic link becomes optional. Production ignores the flag: the guard throws there even when it is set, so a public build needs the separate opt-in described below.

## Tests

```bash
pnpm test        # 249 unit tests, 26 files
pnpm e2e         # 16 Playwright scenarios against a dev server
pnpm typecheck && pnpm lint
```

Coverage of the logic layer sits at 85% against a threshold of 82, and CI runs lint, types, unit tests, browser tests and a production build on every push.

Mobile Lighthouse on `/dashboard` lands in the low to mid nineties from run to run, with accessibility 100 and no layout shift. Contrast in both themes was verified by computing oklch → OKLab → sRGB → WCAG ratios by hand, because axe returns `color-contrast` as `incomplete` on an oklch palette and would have passed a broken one.

## Trying the demo

Open the [live demo](https://pulse-dashboard-sergeyhorse.vercel.app), press **Continue with demo account** on the login screen, and that is the entire signup.

Everyone lands in the same account, which is why it is read-only. Every button is present and clickable, but a write comes back with `Demo is read-only.` instead of going through. If the app looks broken to you, this is probably what you ran into.

The connect flow is the reason for that gate. Without it a visitor could link a real Stripe account to the shared demo user, and whoever opened the page next would be reading someone else's actual revenue. The check sits on the server actions and on the sync jobs, and it keys off `ALLOW_PUBLIC_DEMO` rather than the demo email address, so local development and the Playwright suite keep writing to that same account.

Theme and accent color are per visitor: they live in a cookie, not in the shared row.

## Screens

| Dashboard, light                                            | Dashboard, dark                                           |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![Dashboard in light theme](docs/media/dashboard-light.png) | ![Dashboard in dark theme](docs/media/dashboard-dark.png) |

| Metrics table                                                | Row drawer                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![Server-driven metrics table](docs/media/metrics-table.png) | ![Snapshot drawer over the table](docs/media/metrics-drawer.png) |

---

# Pulse (RU)

Один экран для чисел, которые соло-мейкер проверяет каждое утро: выручка в Stripe, звёзды на GitHub, скачивания в npm.

**[Живое демо](https://pulse-dashboard-sergeyhorse.vercel.app)** · [Исходники](https://github.com/sergeyhorse1/pulse-dashboard)

В демо пускают одним кликом, письмо не понадобится. Оно ещё и read-only, [почему именно так](#демо).

## Стек

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind v4 · Base UI + CVA · Tanstack Query · Tanstack Table (manual mode) · Recharts · Drizzle ORM · Postgres (Neon) · Auth.js v5 · Nango · Inngest · Resend · zod + react-hook-form · next-themes · cmdk · sonner · date-fns · Vitest · Playwright

## Что интересного

- Провайдеров подключается пять, данные идут от трёх. Stripe, Gumroad, GitHub, npm и Twitter/X ходят по одному OAuth-пути: токены хранит и обновляет Nango, а не приложение. Нормализаторы и cron есть у Stripe (выручка, net revenue, MRR), GitHub (звёзды) и npm (скачивания): Stripe обновляется каждые 15 минут, GitHub раз в час, npm раз в сутки. Gumroad и Twitter подключаются, но пока не синкаются, и слой синка отдаёт там ошибку вместо пустого ответа, который легко принять за успех.
- Таблица метрик не тянет выборку в браузер. Tanstack Table работает в manual mode, поэтому страницы, сортировка, фильтры и поиск уходят в Postgres. Состояние лежит в `searchParams`, так что любой вид можно скинуть ссылкой.
- Снапшот уникален по `(user, provider, metric, date)` и пишется через upsert, поэтому переподключение провайдера с новым connection id попадает в ту же строку. Дата-бакет канонизируется в UTC: иначе прогон в локальную полночь проскочил бы мимо этого ключа. Синк от этого идемпотентный. Арифметика денег нарочно скучная: суммы в целых минорных единицах, валюты в SUM не смешиваются.

## Запуск локально

```bash
pnpm install
cp .env.example .env.local
```

`src/lib/env.ts` разбирает окружение целиком через zod ещё на старте, поэтому все ключи из примера должны быть на месте. Настоящими нужны два: `DATABASE_URL` (Neon или локальный Postgres) и `AUTH_SECRET`. Заглушки Resend, Nango и Inngest продержатся, пока не понадобится доставка писем или живой синк провайдера.

```bash
pnpm db:push                       # накатить схему Drizzle
pnpm db:seed                       # ~450 снапшотов по трём провайдерам
ENABLE_DEMO_LOGIN=true pnpm dev    # http://localhost:3000
```

С этим флагом на `/login` появляется демо-кнопка, magic link становится необязательным. В production флаг ничего не решает: guard там бросает ошибку даже со включённым флагом, так что публичной сборке нужен отдельный opt-in, о нём ниже.

## Тесты

```bash
pnpm test        # 249 юнит-тестов, 26 файлов
pnpm e2e         # 16 сценариев Playwright против dev-сервера
pnpm typecheck && pnpm lint
```

Покрытие слоя логики 85% при пороге 82. CI на каждый пуш гоняет lint, типы, юниты, браузерные и прод-билд.

Mobile Lighthouse на `/dashboard` от прогона к прогону держится в районе 92-94, accessibility 100, layout shift нулевой. Контраст обеих тем пришлось проверять вычислением (oklch → OKLab → sRGB → WCAG): на oklch-палитре axe отдаёт `color-contrast` как `incomplete` и пропустил бы сломанную палитру.

## Демо

Открой [живое демо](https://pulse-dashboard-sergeyhorse.vercel.app), нажми **Continue with demo account** на экране логина, и на этом регистрация закончилась.

Все попадают в один и тот же аккаунт, поэтому он read-only. Кнопки на месте и нажимаются, но запись возвращает `Demo is read-only.` вместо результата. Если приложение показалось сломанным, скорее всего дело в этом.

Гейт стоит из-за флоу подключения. Без него гость привязал бы настоящий Stripe к общему демо-юзеру, и следующий открывший страницу читал бы чужую реальную выручку. Проверка живёт на server actions и на джобах синка и завязана на `ALLOW_PUBLIC_DEMO`, а не на демо-почту: локальная разработка и браузерные тесты продолжают писать в тот же аккаунт.

Тема и акцент у каждого свои: они в куке, а не в общей строке.

## Скриншоты

| Дашборд, светлая тема                                     | Дашборд, тёмная тема                                    |
| --------------------------------------------------------- | ------------------------------------------------------- |
| ![Дашборд в светлой теме](docs/media/dashboard-light.png) | ![Дашборд в тёмной теме](docs/media/dashboard-dark.png) |

| Таблица метрик                                            | Drawer строки                                                  |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| ![Серверная таблица метрик](docs/media/metrics-table.png) | ![Drawer снапшота над таблицей](docs/media/metrics-drawer.png) |

---

## License

[MIT](LICENSE)
