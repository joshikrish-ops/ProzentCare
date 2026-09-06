# ProzentCare Frontend

Phase 1 status: **Sprint 1 foundation** — the shared UI primitives, auth flow, and permission-gated shell — verified against the real backend. Everything past login/Users is scaffolding for later sprints.

## What's here

- React 19 + TypeScript + Vite, React Router, Zustand (persisted auth store), React Hook Form + Zod, Axios with a shared 401→refresh→retry interceptor.
- Tailwind v4 with `brand-*`/`dark-*` theme tokens and class-based dark mode (`src/index.css`) — no raw `blue-*`/`indigo-*` anywhere in the app (dev-standards).
- The shared component set every later screen builds on, in `src/components/ui/`: `Button` (variants, sizes, `disabledReason`), `FormField`, `Toast`/`ToastProvider`, `Skeleton`, `Pagination`, `ConfirmDeleteModal` — built before the second listing page (Users), not per-page.
- `usePermission(code)` — the granular, per-action check every gate in the UI uses; `RequirePermission` for route-level gating. Never a single `isAdmin` flag.
- A full login → dashboard → Users flow: sign in, forgot/reset password, a permission-gated nav, and a Users page exercising search, pagination, create (validated form), and delete (through `ConfirmDeleteModal`, never `window.confirm()`).

**Not yet built**: Customer/Application/Ticket screens and everything after (Sprint 3+).

## Running it locally

```bash
npm install
npm run dev
```

Needs the backend running on `:4000` (see `../backend/README.md`) — Vite proxies `/api/*` to it (`vite.config.ts`). Sign in with the seeded Super Administrator login from the backend's `.env`.

## Verified, not just typechecked

`npm run build` (tsc + vite build) is clean, and the full login → dashboard → Users → create → delete flow was driven through a real Chromium instance against the live backend with zero console/page errors — including the dark-mode toggle. Screenshots of that run: a plain login screen, the Users list in light mode, and the same page in dark mode, confirming the `.dark`-class token strategy actually repaints every component that uses `dark:` variants, not just the ones tested by eye during development.
