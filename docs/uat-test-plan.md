# UAT test plan (Sprint 10)

PRD §55/§56 both require "UAT completed" before Phase 1 is done. UAT is,
by definition, a human/business sign-off step — an automated pass can
verify that a flow *works*, but not that it's what the business actually
wants. What this document provides instead:

1. A structured checklist, one row per PRD user story (§52), for an actual
   stakeholder to execute and initial.
2. For each row, whether this sprint's automated suite already
   dry-run-verified the underlying mechanism (so UAT can focus on "is this
   right for us," not "does the button work at all").

Use this alongside a real staging environment (not this sandbox) with
representative test accounts for each role.

## How to read the "Automated dry run" column

- **Yes** — covered by `test/integration/lifecycle.test.ts`,
  `rbac-security.test.ts`, or a prior sprint's own committed Playwright
  verification (see that sprint's section of `backend/README.md`/
  `frontend/README.md`).
- **Partial** — the backend mechanism is verified; the actual screen
  needs a human to look at it (visual/UX judgment, not a thing a jest
  assertion can render an opinion on).
- **No** — genuinely not exercised by anything automated yet (real email
  delivery, cross-browser rendering — see the note at the end).

## Epic 1 — Authentication

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-001 | Log in | Yes | ☐ |
| US-002 | Reset password | Yes (token flow; real email delivery is separately gated — see Epic 9 note) | ☐ |
| US-003 | Log out securely | Yes (incl. the Sprint 9 logout-redirect regression fix, covered by `ProtectedRoute.test.tsx`) | ☐ |

## Epic 2 — Customer Management

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-004 | Create a customer | Yes (incl. tenant provisioning) | ☐ |
| US-005 | Edit customer information | Partial (API verified; edit-modal UX needs a look) | ☐ |
| US-006 | Activate/deactivate a customer | Yes | ☐ |

## Epic 3 — User Management

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-007 | Create users | Yes | ☐ |
| US-008 | Assign roles | Yes (RBAC enforcement suite) | ☐ |
| US-009 | Customer Administrator manages their own org's users | Yes | ☐ |

## Epic 4 — Application Management

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-010 | Create an application | Yes | ☐ |
| US-011 | Create modules under an application | Partial (Sprint 4's own Playwright pass; not in this sprint's new suite) | ☐ |
| US-012 | Activate/deactivate applications | Partial | ☐ |

## Epic 5 — Ticket Creation

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-013 | Create a defect ticket | Yes | ☐ |
| US-014 | Select the affected application | Yes | ☐ |
| US-015 | Specify priority and severity | Yes | ☐ |
| US-016 | Provide reproduction steps | Partial (field accepted and persisted; not asserted by name in this sprint's suite) | ☐ |
| US-017 | Attach screenshots and logs | Yes (incl. rejecting a disallowed type and an oversized file) | ☐ |

## Epic 6 — Ticket Processing

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-018 | View assigned tickets | Partial (queue API verified; "assigned to me" filter view needs a look) | ☐ |
| US-019 | Assign tickets | Yes | ☐ |
| US-020 | Reassign tickets | Partial (mechanism identical to assign; not separately re-run this sprint) | ☐ |
| US-021 | Update ticket status | Yes | ☐ |
| US-022 | Add an internal note | Yes, **including the privacy boundary** (internal notes proven absent from the customer-portal response, not just hidden in the UI) | ☐ |
| US-023 | Communicate with the customer (public comments) | Yes | ☐ |

## Epic 7 — Resolution

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-024 | Resolve a ticket | Yes | ☐ |
| US-025 | Customer verifies the resolution | Partial (status/notification mechanism verified; the actual "customer looks at it and agrees" step is inherently a UAT-only step) | ☐ |
| US-026 | Reopen a ticket if the problem remains | Partial (Sprint 6's own pass covered reopen; not re-run this sprint) | ☐ |
| US-027 | Close a resolved ticket | Yes | ☐ |

## Epic 8 — Dashboard

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-028 | Customer sees their ticket statistics | Partial (Sprint 7's own Playwright pass; KPI math exact-match-checked then) | ☐ |
| US-029 | Support Manager sees critical/high-priority tickets | Partial (same) | ☐ |
| US-030 | Support Manager sees engineer workload | Partial (same) | ☐ |

## Epic 9 — Notifications

| # | Story | Automated dry run | UAT sign-off |
|---|---|---|---|
| US-031 | Notified when a ticket is created | Yes, **as a logged event** — real delivery to a real inbox has never been exercised in any sandbox this project has used (SMTP is intentionally unconfigured everywhere so far, logging instead of sending). **Configure real SMTP in staging and have a human actually receive an email before signing this off.** | ☐ |
| US-032 | Support Engineer notified when assigned | Same caveat as above | ☐ |
| US-033 | Notified when resolved | Same caveat as above | ☐ |

## Non-functional (PRD §51) — a UAT environment should also confirm

| Requirement | Target | This sprint's evidence |
|---|---|---|
| Normal API response | < 2s | `backend/scripts/perf/README.md`'s sample run: search 88ms avg, well under target — re-check on the real staging environment's actual hardware/network, not this sandbox's numbers |
| Dashboard API | < 3s under normal load | Sample run: 157ms avg — same caveat |
| Ticket creation | < 3s excluding upload | Sample run: 499ms avg — same caveat |
| Browser support | Current Chrome, Edge, Firefox, Safari | **Not fully covered.** This sandbox has only Chromium available for automated browser testing — every sprint's Playwright verification (including this one's) has only ever run against Chromium. Edge is Chromium-based and very likely fine; **Firefox and Safari have never been exercised against this app and should be part of UAT**, not assumed. |

## Sign-off

UAT is complete when every row above is checked by someone with the
authority to accept it on the business's behalf, the notification rows
have been verified with a real mailbox, and the browser-support row has
been checked in at least one non-Chromium browser.
