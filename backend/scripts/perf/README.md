# Performance testing (Sprint 10)

`npm run perf` (`scripts/perf/loadTest.ts`) is a real load-generation
script against a REAL running backend — start it first (`npm run dev` or
`npm start`), then run `npm run perf` in a second terminal. It hits the
actual HTTP stack (not an in-process supertest call, unlike the
integration suite), so the numbers reflect real network/connection-pool
behavior.

Covers every item on PRD §54's performance list:

| PRD item | Scenario in `loadTest.ts` |
|---|---|
| Concurrent users | Scenario 2 (concurrent dashboard reads) |
| Concurrent ticket creation | Scenario 1 — the one that actually matters most: not just latency, but whether the master-store ticket-number counter's row-lock-and-retry (development plan §1.9) ever hands out a **duplicate** number under real concurrency |
| Dashboard load | Scenario 2 |
| Search performance | Scenario 3 |
| Large ticket history | Scenario 4 (read latency after +30 history events on one ticket) |
| Attachment upload | Scenario 5 |

## Sample run (this sandbox, Postgres, single backend instance, seed-scale data)

```
Scenario 1: 20 concurrent ticket creations from one tenant user
  ticket creation latency: n=20 min=293.9ms avg=499.2ms p95=635.8ms max=635.8ms
  0 of 20 requests failed
  Uniqueness check: 20 tickets created, 20 unique numbers — PASS, no duplicate ticket numbers under concurrency.

Scenario 2: 20 concurrent requests to the Admin dashboard (simulating concurrent users)
  dashboard load latency: n=20 min=60.2ms avg=157.0ms p95=208.8ms max=208.8ms

Scenario 3: 20 concurrent customer-search requests
  customer search latency: n=20 min=77.9ms avg=88.4ms p95=103.0ms max=103.0ms

Scenario 4: ticket detail read cost as history grows (large ticket history)
  ticket detail read latency (after +30 history events): n=10 min=1.4ms avg=4.2ms p95=20.2ms max=20.2ms

Scenario 5: attachment upload latency (10 sequential 1MB uploads)
  1MB attachment upload latency: n=10 min=3.1ms avg=21.3ms p95=52.7ms max=52.7ms
```

**Reading this honestly:** this is one backend process, one small local
Postgres instance, and seed-scale data (a handful of customers/tickets) —
it proves the concurrency-correctness property (no duplicate ticket
numbers, the one genuinely load-bearing assertion) and gives a rough sense
of per-request cost, but it is **not** a substitute for a real capacity/
load test against production-scale data volumes and the actual deployment
topology before go-live. Treat the latency numbers as "nothing is
obviously broken," not as a capacity guarantee.

**Rate limiting note:** the login endpoint's brute-force protection
(`LOGIN_RATE_LIMIT_MAX`, PRD §50) applies to this script exactly like any
other caller — running it back-to-back within one rate-limit window will
itself return `429`. Restart the backend (resets the in-memory limiter, a
carried-over note from every prior sprint's own manual testing) or wait
out the window between runs.
