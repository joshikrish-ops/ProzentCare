# ProzentCare — Phase 2 Product Requirements Document

**Product:** ProzentCare  
**Phase:** Phase 2 — SLA Management & Escalation  
**Version:** 1.0  
**Status:** Development Baseline  
**Predecessor:** ProzentCare Phase 1 — Core Ticket Management  
**Technology:** React.js + TypeScript, Node.js + TypeScript, MySQL/PostgreSQL  
**API:** REST + JSON  
**Authentication:** JWT + Phase 1 RBAC

---

# 1. Document Purpose

This document defines the complete functional and technical requirements for ProzentCare Phase 2. Phase 2 extends Phase 1 Core Ticket Management with SLA policies, response and resolution SLAs, business calendars, timers, warnings, breach detection, L1/L2/L3 escalation, escalation notifications, SLA dashboards, reports, aging and audit history.

---

# 2. Product Vision

> Simple for the customer. Powerful for the support team. Configurable for the administrator. Measurable against SLA.

---

# 3. Phase 2 Objectives

1. Define configurable SLA policies.
2. Automatically apply the correct SLA to tickets.
3. Track response and resolution SLAs.
4. Calculate due times using business hours, holidays and time zones.
5. Support pause/resume.
6. Warn before breach.
7. Detect breaches.
8. Support L1/L2/L3 escalation.
9. Support manual and automatic escalation.
10. Notify relevant users.
11. Provide SLA dashboards and reports.
12. Preserve complete SLA/escalation history and Phase 1 security controls.

---

# 4. Phase 2 Scope

### SLA
- Policy management and assignment
- Response SLA
- Resolution SLA
- Timers and due dates
- Warnings and breach detection
- Pause/resume
- Business calendars, hours, holidays and time zones
- SLA calculation and history

### Escalation
- L1, L2, L3
- Manual/automatic escalation
- Rules, notifications and history

### Reporting
- SLA compliance
- Breach
- Response/resolution
- Escalation
- Aging
- Engineer/customer/application performance

---

# 5. Out of Scope

Workflow designer, complex business-rule engine, email-to-ticket, knowledge base, AI classification/troubleshooting, CMDB, asset management, incident/problem/change, service catalog, contract management, SSO/SAML/LDAP, advanced ITSM, predictive SLA analytics, AI SLA prediction, Teams/Slack, external ticketing integrations, multi-region architecture and advanced automation designer.

---

# 6. Phase 2 Relationship with Phase 1

Phase 2 extends and does not replace Phase 1. Existing authentication, RBAC, customers, applications, modules, ticket masters, ticket lifecycle, assignment, comments, internal notes, attachments, history, dashboards, notifications, reports and audit remain available.

---

# 7. SLA Concept

An SLA defines the maximum permitted time for a support activity.

## 7.1 Response SLA
Time allowed for the first qualifying support response after ticket creation.

```text
Created 09:00
Response SLA 2 business hours
Due 11:00
```

## 7.2 Resolution SLA
Time allowed to resolve a ticket.

```text
Created 09:00
Resolution SLA 8 business hours
Due 17:00
```

## 7.3 SLA Cycle
An SLA cycle represents one measurable period from SLA start to completion, cancellation or breach. Reopened tickets may create a new cycle while preserving the previous cycle.

## 7.4 SLA Target Duration
A target is stored as a duration, normally in minutes, and interpreted using the applicable business calendar.

## 7.5 Calendar Time vs Elapsed Time
Policies must specify whether the target is measured in calendar minutes or business minutes. Business-minute calculation is recommended for enterprise support SLAs.

## 7.6 SLA Start Event
Response and resolution SLA normally start when the ticket is created and the SLA policy is successfully assigned.

## 7.7 Qualifying Response
A qualifying response is a public support comment or other explicitly configured support action. Internal notes do not satisfy Response SLA.

## 7.8 Resolution Event
The configured Resolved status completes the Resolution SLA. Closure does not restart it.

## 7.9 SLA Ownership
The system records the current assignee, support group and support level for accountability.

## 7.10 SLA Source of Truth
The backend SLA service is authoritative. UI countdowns must never determine SLA completion or breach.

## 7.11 SLA Due Date
Due dates are calculated from the SLA start, target duration and applicable calendar/time zone.

## 7.12 Remaining Time
Remaining time is the target duration minus elapsed billable SLA time, adjusted for pauses.

## 7.13 At-Risk State
A ticket becomes At Risk when a configured warning threshold is reached while the SLA remains incomplete.

## 7.14 Critical State
A Critical state may be shown at a higher warning threshold, such as 90% consumption.

## 7.15 Breach State
An SLA becomes BREACHED when its due time is reached without completion.

## 7.16 Completion State
An SLA becomes COMPLETED when its qualifying completion event occurs before breach.

## 7.17 Pause State
A configured pause condition changes RUNNING to PAUSED. Paused time is excluded from billable SLA duration.

## 7.18 Resume State
When the pause condition ends, the SLA changes back to RUNNING and the due time is extended by the paused business duration.

## 7.19 Cancelled State
An SLA can be CANCELLED when the ticket is cancelled or an authorized administrative operation invalidates the cycle. Cancellation must be audited.

## 7.20 Not Assigned State
If no policy matches, the ticket remains valid but its SLA state is NOT_ASSIGNED. The system should alert administrators/support.

## 7.21 Policy Matching
The SLA Policy Resolver evaluates ticket/customer/application/type/priority/severity attributes to identify the applicable policy.

## 7.22 Policy Precedence
More specific rules take precedence over generic rules. Conflicting active policies at the same precedence should be prevented.

## 7.23 Policy Snapshot
The selected policy/version and relevant target values must be snapshotted into the SLA instance so historical calculations remain stable.

## 7.24 Policy Versioning
Changing an active policy creates a new version for future tickets. Existing SLA instances retain their original version.

## 7.25 Response SLA Completion
Only the first qualifying support response completes the Response SLA. Later comments are ordinary ticket activity.

## 7.26 Resolution SLA Completion
The first transition into the configured Resolved state completes the current Resolution SLA cycle.

## 7.27 Reopen Handling
A reopen can create a new SLA cycle. Previous cycle data remains immutable.

## 7.28 Priority Change
Priority changes are audited. If policy configuration permits recalculation, a new SLA cycle/version is created rather than silently rewriting history.

## 7.29 Assignee Change
Changing an assignee does not reset an SLA.

## 7.30 Escalation Effect
Escalation does not reset an SLA. L1 to L2 remains within the same active SLA unless an explicit new cycle rule exists.

## 7.31 SLA Visibility
Customer-visible SLA fields must be separated from internal operational/escalation details.

## 7.32 SLA History
Every significant SLA state transition must be reconstructable from events and pause records.

## 7.33 SLA Accuracy
All calculations must correctly handle business hours, holidays, time zones, partial holidays, pauses and calendar boundaries.

## 7.34 SLA Worker
A background worker evaluates active SLA instances and generates warning, breach and other events.

## 7.35 Worker Frequency
A default one-minute evaluation interval is recommended; the interval must be configurable.

## 7.36 Idempotency
An SLA event must not be processed twice. Event keys or unique constraints must protect against duplicate warnings/breaches.

## 7.37 Warning Thresholds
Policies may define percentage and remaining-time thresholds.

## 7.38 Warning Notification
Each configured threshold should generate at most one notification per SLA cycle unless explicitly reset.

## 7.39 Breach Duration
After breach, the system should calculate continuing breach duration for operational reporting.

## 7.40 SLA Compliance
Compliance should distinguish completed SLA cycles that met the target from breached cycles and current open exposure.

## 7.41 Business Calendar Assignment
Calendars may be assigned globally, to a customer, application or SLA policy.

## 7.42 Business Days
Each calendar defines working/non-working days.

## 7.43 Working Periods
A day may contain multiple working periods such as 09:00-13:00 and 14:00-18:00.

## 7.44 Holidays
Calendars support full-day and partial-day holidays.

## 7.45 Time Zone
Policy/customer time zone determines business-time interpretation. Persistent timestamps should be stored in UTC.

## 7.46 Pause Rules
Administrators configure which ticket statuses pause response and/or resolution SLA.

## 7.47 Pending Customer
Recommended default: Pending Customer pauses Resolution SLA. Response SLA is normally already completed once the first response exists.

## 7.48 Pending Vendor
Pending Vendor may pause Resolution SLA if configured.

## 7.49 SLA Calculation Example
```text
Working: Mon-Fri 09:00-18:00
SLA: 4 business hours
Created Friday 16:00
Friday counted: 2 hours
Monday counted: 2 hours
Due Monday 11:00
```

---

# 8. SLA Policy

An SLA Policy defines the SLA rules applicable to tickets.

Example:
```text
Enterprise Critical Support
P1: Response 30m / Resolution 4h
P2: Response 1h / Resolution 8h
P3: Response 4h / Resolution 2 business days
P4: Response 8h / Resolution 5 business days
```

---

# 9. SLA Policy Attributes

Policy ID, code, name, description, customer, application, ticket type, priority, severity, response target, resolution target, calendar, time zone, pause rules, warning thresholds, escalation rules, effective dates, status, created/updated metadata.

---

# 10. SLA Policy Scope

Supported scopes: Global; Customer; Application; Customer + Application; Ticket Type; Priority; Severity; Customer + Application + Priority; Customer + Application + Severity. The implementation should support combinations without hardcoding customer-specific logic.

---

# 11. SLA Policy Precedence

Recommended order:
```text
Customer + Application + Priority
Customer + Application + Severity
Customer + Application
Customer
Application
Global
```
Conflicting policies at the same precedence must be rejected or prevented from activation.

---

# 12. SLA Policy Versioning

Existing tickets retain the policy/version used when their SLA was initialized. New policy versions apply to new eligible tickets.

---

# 13. SLA Status

```text
NOT_STARTED
RUNNING
PAUSED
COMPLETED
BREACHED
CANCELLED
NOT_ASSIGNED
```

---

# 14. SLA Timer

Track start time, target duration, due time, elapsed time, remaining time, paused duration, completion time and breach time.

---

# 15. Real-Time SLA Countdown

Display authoritative countdowns such as `01h 24m remaining`. Backend timestamps remain authoritative and UI timers must tolerate refresh/network latency.

---

# 16. SLA Warning Thresholds

Support percentage thresholds such as 50%, 75%, 90% and remaining-time thresholds such as 30 minutes before breach.

---

# 17. SLA Warning Example

For a four-hour SLA: 0% Created, 50% Warning, 75% Warning, 90% Critical, 100% Breach. Each threshold should fire once per cycle.

---

# 18. SLA Breach

At due time without completion, set BREACHED, store breached_at and calculate breach duration. Create event, audit entry and configured notification/escalation.

---

# 19. SLA Completion

Response completes on first qualifying public support response. Resolution completes on configured Resolved status.

---

# 20. Reopened Tickets

Recommended default: preserve original SLA cycle and create a new cycle on reopen. Reports must distinguish cycles.

---

# 21. Business Hours

Calendars support working days and business periods. Business-time calculations must skip non-working periods.

---

# 22. Multiple Working Periods

Support multiple intervals per day, for example 09:00-13:00 and 14:00-18:00. Breaks do not count toward business SLA.

---

# 23. Holidays

Administrators can configure full-day and partial holidays. Holiday dates must be associated with a calendar.

---

# 24. Holiday Calendar

Calendars can be global, customer-specific, application-specific or assigned to an SLA policy.

---

# 25. Time Zones

Support IANA time zones such as `Asia/Kuala_Lumpur` and `Asia/Singapore`. Store timestamps in UTC and render in the appropriate user/customer/policy time zone.

---

# 26. SLA Pause

Configured ticket states can pause SLA. Example: In Progress → Pending Customer pauses Resolution SLA; customer response resumes it.

---

# 27. Configurable Pause Rules

Example:

| Status | Response SLA | Resolution SLA |
|---|---|---|
| New | Running | Running |
| Assigned | Running | Running |
| In Progress | Running | Running |
| Pending Customer | No | Paused |
| Pending Vendor | No | Paused |
| Resolved | Completed | Completed |
| Closed | Completed | Completed |

---

# 28. SLA Pause History

Record SLA instance, ticket, pause start/end, duration, reason, triggering status, actor and timestamps.

---

# 29. L1/L2/L3 Support Model

L1 = first-line/basic troubleshooting. L2 = advanced technical investigation. L3 = product/development-level investigation, complex defects and fixes.

---

# 30. Support Groups

Support levels should map to groups. Example: Prozent L1, Prozent L2 and Prozent L3. Users can belong to authorized groups.

---

# 31. Ticket Support Level

Store current level, previous level, escalation count, current group and current assignee.

---

# 32. Manual Escalation

Authorized users may escalate by selecting target level and entering a reason. Optional comment/attachment may be included.

---

# 33. Automatic Escalation

Rules may trigger on SLA warning, breach or breach duration. Example: 90% warning → manager notification; breach → L1 to L2; two-hour extended breach → L2 to L3.

---

# 34. Escalation Rules

Rule attributes: name, customer, application, priority, severity, current level, target level, trigger, threshold, target group, recipients, status and effective dates.

---

# 35. Escalation Trigger Types

Phase 2: `SLA_WARNING`, `SLA_BREACH`, `BREACH_DURATION`, `MANUAL`. Future: `NO_ACTIVITY`, `CUSTOM_RULE`, `CUSTOMER_REQUEST`, `BUSINESS_IMPACT`.

---

# 36. Escalation Example

P1 ticket at L1 with four-hour resolution SLA: warning at 90%; breach causes L1→L2; extended breach may cause L2→L3.

---

# 37. Escalation Does Not Reset SLA

Escalation changes operational ownership but does not reset or restart the SLA.

---

# 38. Escalation History

Record ticket, source/target level and group, previous/new assignee, trigger, reason, actor, timestamp and automatic/manual indicator.

---

# 39. Escalation Notifications

Recipients may include engineer, source/target group, manager and administrators. Customer messages must not expose internal escalation information unless configured.

---

# 40. Notification Events

`SLA_STARTED`, `SLA_WARNING`, `SLA_CRITICAL_WARNING`, `SLA_BREACHED`, `SLA_COMPLETED`, `SLA_PAUSED`, `SLA_RESUMED`, `TICKET_ESCALATED`, `MANUAL_ESCALATION`.

---

# 41. Customer SLA Visibility

Customers may see response/resolution status, due time or remaining time according to configuration. Internal rules, notes, groups and escalation reasons remain protected.

---

# 42. Support Ticket View

Display SLA policy, response status, resolution status, remaining time, current support level, escalation count and due times.

---

# 43. SLA Dashboard

KPIs: SLA Compliance %, Breached, At Risk, Response Breached, Resolution Breached, Completed, Escalated, L1/L2/L3 counts.

---

# 44. SLA Dashboard Charts

Recommended: compliance trend, breach trend, response performance, resolution performance, by customer, application, priority, severity, engineer, support level, escalation level and aging.

---

# 45. At-Risk Tickets

Provide an At Risk queue, for example when SLA consumption exceeds 75% while incomplete. Columns include ticket, customer, application, priority, severity, assignee, level, SLA %, remaining time and due time.

---

# 46. SLA Queue Filters

Customer, application, module, priority, severity, ticket type, status, SLA status, support level, engineer, SLA policy, created date, due date and breach status.

---

# 47. Ticket Aging

Calculate ticket age and provide configurable bands such as <4h, 4-8h, 8-24h, 1-3d, 3-7d and >7d.

---

# 48. SLA Reports

SLA Compliance Report: customer, application, policy, total, completed, breached, compliance %, average response and average resolution.

---

# 49. Response SLA Report

Ticket, customer, application, priority, created, first response, target, actual response and Met/Breached result.

---

# 50. Resolution SLA Report

Ticket, customer, application, priority, created, resolved, target, actual resolution and SLA result.

---

# 51. Escalation Report

Ticket, customer, application, priority, previous/new level, trigger, reason, time, actor and automatic/manual flag.

---

# 52. Engineer SLA Report

Tickets assigned/resolved, SLA met/breached, compliance %, average response/resolution and escalations.

---

# 53. Customer SLA Report

Total tickets, SLA met/breached, compliance %, average response/resolution, open, at-risk and escalated.

---

# 54. Application SLA Report

Ticket volumes, priority mix, response/resolution compliance, breaches, escalations and average resolution.

---

# 55. SLA Calculation Engine

Recommended components:
```text
SLA Service
 ├─ Policy Resolver
 ├─ Calendar Service
 ├─ Business Hours Calculator
 ├─ Timer Service
 ├─ Warning Service
 ├─ Breach Service
 └─ SLA History Service
```

---

# 56. SLA Policy Resolver

At ticket creation: find matching policies → apply precedence → select version → create SLA instances → calculate due times.

---

# 57. SLA Initialization

```text
Create Ticket → Resolve Policy → Create Response SLA → Create Resolution SLA → Calculate Due Dates → Start
```

---

# 58. SLA Worker

Recommended worker cycle:
```text
Every minute → Find active SLAs → Calculate state → Check warnings → Check breach → Generate event → Notify/escalate → Record history
```

---

# 59. Idempotency

Use unique event keys/constraints to prevent repeated warning or breach events and duplicate notifications/escalations.

---

# 60. SLA Event Processing

Events can trigger notification, escalation, audit, history and dashboard updates. Event processing should be transactionally safe and retryable.

---

# 61. Database Design

Phase 2 tables: `sla_policies`, `sla_policy_versions`, `sla_policy_priorities`, `sla_policy_rules`, `business_calendars`, `business_calendar_hours`, `business_calendar_holidays`, `sla_instances`, `sla_pauses`, `sla_events`, `escalation_rules`, `escalation_actions`, `ticket_escalations`, `support_levels`, `support_groups`, `support_group_members`.

---

# 62. SLA Policies Table

```text
id
policy_code
policy_name
description
customer_id
application_id
ticket_type_id
priority_id
severity_id
calendar_id
timezone
status
effective_from
effective_to
created_by
created_at
updated_by
updated_at
```

---

# 63. SLA Instances Table

```text
id
ticket_id
sla_policy_id
sla_policy_version_id
sla_type
target_minutes
start_at
due_at
completed_at
paused_minutes
elapsed_minutes
remaining_minutes
status
breached_at
cycle_number
created_at
updated_at
```
`sla_type`: `RESPONSE` or `RESOLUTION`.

---

# 64. SLA Pause Table

```text
id
sla_instance_id
ticket_id
started_at
ended_at
duration_minutes
reason
status
created_by
created_at
```

---

# 65. SLA Event Table

```text
id
sla_instance_id
ticket_id
event_type
event_time
threshold
details
created_by
created_at
```
Add uniqueness appropriate to event type/threshold/cycle to prevent duplicates.

---

# 66. Business Calendar Tables

### business_calendars
`id, name, description, timezone, status, created_at, updated_at`

### business_calendar_hours
`id, calendar_id, day_of_week, start_time, end_time, is_working_day`

### business_calendar_holidays
`id, calendar_id, holiday_date, name, start_time, end_time, is_full_day`

---

# 67. Support Levels

```text
support_levels
id
code
name
description
level_order
status
```
Initial values: L1, L2, L3.

---

# 68. Support Groups

```text
support_groups
id
name
support_level_id
description
status
created_at
updated_at
```

---

# 69. Support Group Members

```text
support_group_members
id
group_id
user_id
is_primary
created_at
```

---

# 70. Escalation Rules

```text
id
rule_name
description
customer_id
application_id
priority_id
severity_id
current_level_id
target_level_id
trigger_type
trigger_threshold
target_group_id
status
effective_from
effective_to
created_at
updated_at
```

---

# 71. Ticket Escalations

```text
ticket_escalations
id
ticket_id
from_level_id
to_level_id
from_group_id
to_group_id
previous_assignee
new_assignee
trigger_type
reason
is_automatic
escalated_by
escalated_at
```

---

# 72. Ticket Table Changes

Add `sla_policy_id`, `current_support_level_id`, `current_support_group_id`, `escalation_count`, `last_escalated_at` and `first_response_at`. Keep detailed SLA data in dedicated SLA tables.

---

# 73. API Design

Base path: `/api/v1`. All endpoints use Phase 1 authentication, authorization, validation, pagination, filtering, sorting, error handling and customer-scope enforcement.

---

# 74. SLA Policy APIs

```text
GET    /sla/policies
GET    /sla/policies/:id
POST   /sla/policies
PUT    /sla/policies/:id
DELETE /sla/policies/:id
POST   /sla/policies/:id/activate
POST   /sla/policies/:id/deactivate
GET    /sla/policies/:id/versions
```

---

# 75. Business Calendar APIs

```text
GET    /sla/calendars
GET    /sla/calendars/:id
POST   /sla/calendars
PUT    /sla/calendars/:id
DELETE /sla/calendars/:id
GET    /sla/calendars/:id/hours
POST   /sla/calendars/:id/hours
GET    /sla/calendars/:id/holidays
POST   /sla/calendars/:id/holidays
PUT    /sla/holidays/:id
DELETE /sla/holidays/:id
```

---

# 76. Ticket SLA APIs

```text
GET /tickets/:id/sla
GET /tickets/:id/sla/history
GET /tickets/:id/sla/events
```
Example response:
```json
{"success":true,"data":{"response":{"status":"COMPLETED","dueAt":"2026-09-11T11:00:00Z","completedAt":"2026-09-11T10:15:00Z"},"resolution":{"status":"RUNNING","dueAt":"2026-09-11T17:00:00Z","remainingMinutes":245}}}
```

---

# 77. Escalation APIs

```text
GET    /escalation/rules
POST   /escalation/rules
GET    /escalation/rules/:id
PUT    /escalation/rules/:id
DELETE /escalation/rules/:id
GET    /tickets/:id/escalations
POST   /tickets/:id/escalate
```

---

# 78. Support Group APIs

```text
GET    /support-levels
GET    /support-groups
POST   /support-groups
PUT    /support-groups/:id
DELETE /support-groups/:id
GET    /support-groups/:id/members
POST   /support-groups/:id/members
DELETE /support-groups/:id/members/:userId
```

---

# 79. SLA Dashboard APIs

```text
GET /dashboard/sla
GET /dashboard/sla/compliance
GET /dashboard/sla/breaches
GET /dashboard/sla/at-risk
GET /dashboard/sla/escalations
```

---

# 80. SLA Report APIs

```text
GET /reports/sla
GET /reports/sla/response
GET /reports/sla/resolution
GET /reports/sla/customer
GET /reports/sla/application
GET /reports/sla/engineer
GET /reports/sla/escalation
GET /reports/ticket-aging
```

---

# 81. RBAC Changes

Add permissions: `SLA_VIEW`, `SLA_CREATE`, `SLA_UPDATE`, `SLA_DELETE`, `SLA_ACTIVATE`, `SLA_DEACTIVATE`, `CALENDAR_VIEW/CREATE/UPDATE/DELETE`, `ESCALATION_VIEW/CREATE/UPDATE/DELETE/EXECUTE`, `SUPPORT_LEVEL_VIEW/CREATE/UPDATE`, `SUPPORT_GROUP_VIEW/CREATE/UPDATE/DELETE`, `SLA_REPORT_VIEW`, `SLA_DASHBOARD_VIEW`.

---

# 82. Recommended Permission Model

**Super Administrator:** full access.

**Support Manager:** SLA/escalation management, reports, support groups.

**Support Engineer:** view SLA, history and authorized escalation.

**Customer Administrator:** customer-visible SLA and reports where permitted.

**Customer User:** SLA status on authorized tickets.

**Read-Only:** authorized read access.

---

# 83. SLA Security

Every SLA API must validate authentication → role → permission → customer scope → ticket scope. Customer A must never access Customer B SLA data.

---

# 84. Internal Escalation Security

Customer APIs must not expose internal escalation reason, internal support groups, internal comments or management notes unless explicitly configured as customer-visible.

---

# 85. SLA Notification Templates

Templates: Started, Warning, Critical Warning, Breached, Completed, Paused, Resumed, Ticket Escalated, Manual Escalation. Variables include `{{ticketNumber}}`, `{{ticketSummary}}`, `{{customerName}}`, `{{applicationName}}`, `{{priority}}`, `{{severity}}`, `{{slaPolicy}}`, `{{slaType}}`, `{{slaDueTime}}`, `{{slaRemainingTime}}`, `{{supportLevel}}`, `{{assignedEngineer}}`, `{{escalationReason}}`, `{{ticketUrl}}`.

---

# 86. SLA Notification Example

Subject: `[SLA Warning] PC-001234 — Resolution SLA at Risk`

Include ticket, customer, application, priority, target, remaining time and current level. Provide a direct authorized ticket link.

---

# 87. Escalation Notification Example

Subject: `[Escalated] PC-001234 — L1 → L2`

Include ticket, previous/new level, reason, current status and action requested. Avoid exposing restricted internal information to customers.

---

# 88. SLA Dashboard — Customer

KPIs: Total, Open, Resolved, SLA Met, SLA Breached, SLA At Risk. Charts: compliance, SLA status, application, priority and trend.

---

# 89. SLA Dashboard — Support

KPIs: Active, At Risk, Breached, Escalated, L1, L2, L3, Compliance. Provide priority breakdown and operational queues.

---

# 90. Executive SLA Dashboard

Show SLA Compliance %, Response SLA %, Resolution SLA %, Breached, At Risk, Escalated, Average Response and Average Resolution. Filters: date range, customer, application, priority and severity.

---

# 91. SLA Metrics

First Response Time = first qualifying response timestamp − ticket creation timestamp. Resolution Time = resolution timestamp − ticket creation timestamp. Use business-time calculations where policy requires.

---

# 92. SLA Compliance

```text
SLA Compliance % = SLA Met / Eligible Completed × 100
```
Reports must clearly define inclusion/exclusion of open and breached tickets.

---

# 93. SLA Breach Rate

```text
Breach Rate % = SLA Breached / Eligible SLA Tickets × 100
```
Distinguish historical breach rate from current open exposure.

---

# 94. Average Response Time

```text
Sum of response durations / Number of responded tickets
```
Use business duration when configured.

---

# 95. Average Resolution Time

```text
Sum of resolution durations / Number of resolved tickets
```
Exclude configured paused time.

---

# 96. SLA Data Integrity

For each SLA, policy/version, calendar, time zone, start, due, pauses, resume, completion and breach must be reconstructable from stored data.

---

# 97. SLA Recalculation

Do not silently recalculate historical results after policy/calendar changes. New tickets use new configuration. Explicit recalculation, if later introduced, must preserve the original cycle.

---

# 98. Ticket Priority Change

Audit priority changes. If recalculation is enabled, preserve the original SLA and create a new version/cycle rather than overwriting history.

---

# 99. SLA Policy Assignment Failure

If no policy matches, set SLA to `NOT_ASSIGNED`, keep ticket valid, notify support/admin and display a warning. Do not invent an SLA.

---

# 100. Default SLA Policy

Provide one global default policy to minimize unassigned tickets. Example: P1 response 1h/resolution 8h; P2 2h/16h; P3 4h/2 business days; P4 8h/5 business days.

---

# 101. SLA Configuration UI

Administration → SLA Management → SLA Policies, Business Calendars, Holidays, Warning Rules, Escalation Rules.

---

# 102. SLA Policy Screen

Fields: policy name/code, description, customer, application, ticket type, priority, severity, calendar, time zone, response SLA, resolution SLA, warning thresholds, status and effective dates. Show conflict validation before activation.

---

# 103. Business Calendar UI

Configure calendar name, time zone, working days, multiple daily periods and holidays. Example: Monday-Friday 09:00-18:00, weekends non-working.

---

# 104. Escalation Rule UI

Fields: rule name, customer, application, priority, current level, trigger, target level, target group and notification recipients. Validate direction and conflicts.

---

# 105. Ticket SLA Panel

Display SLA policy, response status/actual/target, resolution status/remaining/target, current level and escalation count.

---

# 106. SLA Timeline

Include events such as ticket created, assigned, first response, warning, critical warning, escalation and resolution. This provides operational transparency.

---

# 107. Phase 2 Ticket Status Interaction

Default lifecycle remains `New → Open → Assigned → In Progress → Pending Customer → In Progress → Resolved → Closed`. SLA behavior depends on configured pause/completion rules.

---

# 108. SLA and Pending Customer

Recommended default: Pending Customer pauses Resolution SLA. Response SLA is unaffected once completed.

---

# 109. SLA and Pending Vendor

Pending Vendor may pause Resolution SLA when configured. Organization/customer policy determines whether vendor dependency time is excluded.

---

# 110. SLA and Reopen

On reopen, create a new SLA cycle when configured. Keep the prior cycle immutable and report cycles separately.

---

# 111. SLA and Assignment

Assignee changes do not restart SLA. Assignment/reassignment is recorded in ticket history and audit.

---

# 112. SLA and Escalation

Escalation does not reset SLA. The active cycle continues and may already be breached.

---

# 113. Automatic Assignment During Escalation

When escalating, assign to configured target group and optional engineer. If no engineer is configured, leave unassigned within the target group. Workload balancing is future scope.

---

# 114. Escalation Loop Prevention

Prevent unintended L1↔L2 loops. Rules should enforce level ordering, allowed directions and maximum escalation count. Recommended path: L1 → L2 → L3.

---

# 115. Maximum Escalation

L3 is the default maximum. After L3, no automatic level escalation occurs; prolonged breach notifications may continue.

---

# 116. SLA Breach Ownership

At breach identify current assignee, group, level, policy, SLA type and breach duration for accountability.

---

# 117. Audit Requirements

Audit SLA policy create/update/activate/deactivate, calendar/holiday changes, SLA assignment/start/pause/resume/warning/breach/completion, escalation rule changes and ticket escalation.

---

# 118. Logging

Log worker execution, SLA events, escalation events, notification failures, policy resolution failures, calendar errors and invalid configurations. Never log passwords, tokens or sensitive secrets.

---

# 119. Background Processing

Use a worker, scheduled process, queue worker, BullMQ/Redis or database-backed job mechanism. Implementation should fit deployment architecture.

---

# 120. Deployment Considerations

For Windows/Plesk deployments, support Windows Scheduled Task, Windows Service, Node.js process manager, Plesk Scheduled Task or database polling. Worker must support restart and monitoring.

---

# 121. Performance Requirements

Support thousands of active SLA instances and large ticket volumes. Index status, due_at, ticket_id, SLA type, event time, escalation ticket and escalation time.

---

# 122. SLA Worker Optimization

Evaluate only active SLA instances. Use batching, indexed due/warning windows and pagination. Do not scan completed historical records every minute.

---

# 123. Time Calculation Accuracy

Handle time zones, DST where applicable, weekends, holidays, partial holidays, breaks, pauses, reopened cycles, month/year boundaries and leap years.

---

# 124. API Error Examples

No policy:
```json
{"success":false,"error":{"code":"SLA_POLICY_NOT_FOUND","message":"No applicable SLA policy was found."}}
```
Unauthorized escalation and invalid escalation should use explicit error codes and HTTP 403/400 as appropriate.

---

# 125. Frontend Architecture Changes

Add `pages/admin/sla`, `pages/admin/calendars`, `pages/admin/escalation`, support SLA/escalation pages and customer SLA views. Components: `SLAStatusBadge`, `SLACountdown`, `SLAProgressBar`, `SLAPanel`, `SLATimeline`, `EscalationPanel`, `EscalationDialog`, `SLAWarningBadge`, `SLAReportChart`.

---

# 126. SLA Status Presentation

Use clear textual states: Healthy, At Risk, Critical, Breached, Completed, Paused. Do not rely on color alone; support accessibility.

---

# 127. Mobile/Responsive Requirements

SLA information and support dashboards should work on desktop, tablet and mobile browsers. Complex administration may prioritize desktop.

---

# 128. Testing Strategy

Test policy creation/matching/precedence, SLA initialization, response/resolution, completion, breach, pause/resume, reopen cycles, escalation and notifications.

---

# 129. Business Calendar Testing

Test weekdays, weekends, holidays, partial holidays, multiple periods, breaks, time zones, year/month boundaries, leap years and DST where applicable.

---

# 130. SLA Calculation Test Example

```text
Working: 09:00-18:00 Mon-Fri
SLA: 4 business hours
Created Friday 16:00
Expected due: Monday 11:00
```

---

# 131. Pause Testing

Example: 8-hour SLA starts 09:00; Pending Customer at 12:00; customer responds 15:00. Three hours are paused and excluded from billable SLA duration.

---

# 132. Escalation Testing

Test L1→L2 and L2→L3. Verify assignment, notifications, history, audit, continuous SLA, permissions and duplicate prevention.

---

# 133. Negative Testing

Test unauthorized SLA configuration/escalation, invalid levels, L3 escalation, customer access to internal data, conflicting policies, invalid calendars/holidays/time zones, negative durations and duplicate events.

---

# 134. Security Testing

Test broken access control, API authorization bypass, customer isolation, SLA/ticket ID manipulation, escalation abuse, role escalation, SQL injection, XSS, CSRF where applicable, rate limiting and audit protection.

---

# 135. Performance Testing

Simulate 10,000, 50,000 and 100,000 tickets with active SLA instances. Measure worker time, DB load, queries, API/dashboard response, notification throughput and queue backlog.

---

# 136. Concurrency Testing

Test concurrent ticket creation, updates, status changes, SLA events, escalations, comments and assignment. The same breach/escalation must never be processed twice.

---

# 137. Data Consistency

Use transactions for escalation operations: update level/group/assignment, create escalation history and audit event as one logical operation. Roll back where consistency requires.

---

# 138. User Stories

### SLA Administration
1. Create SLA policy.
2. Define response SLA.
3. Define resolution SLA.
4. Assign SLA to customer.
5. Assign SLA to application.
6. Configure priority SLA.
7. Configure severity SLA.
8. Configure business hours.
9. Configure holidays.
10. Configure warnings.

### SLA Operations
11. Customer views SLA.
12. Engineer views remaining time.
13. Manager views at-risk tickets.
14. Engineer views SLA history.
15. Manager views compliance.

### Escalation
16. Configure L1/L2/L3 groups.
17. Engineer manually escalates.
18. Manager configures automatic breach escalation.
19. Manager receives escalation notification.
20. Engineer views escalation history.

---

# 139. Definition of Done

A Phase 2 feature is complete only when requirement, UI, API, DB, validation, RBAC, customer isolation, audit, error handling, tests, security/performance checks where applicable, documentation, code review and UAT are complete.

---

# 140. Phase 2 Acceptance Criteria

1. SLA policies configurable.
2. Correct SLA automatically assigned.
3. Response SLA tracked.
4. Resolution SLA tracked.
5. Business hours respected.
6. Holidays respected.
7. Time zones correct.
8. Pause/resume works.
9. Warnings work.
10. Breaches detected.
11. Completion recorded.
12. Reopen cycles supported.
13. L1/L2/L3 supported.
14. Manual escalation works.
15. Automatic escalation works.
16. Notifications work.
17. History retained.
18. Dashboards work.
19. Reports work.
20. Customer isolation preserved.
21. Internal details protected.
22. SLA events auditable.
23. Duplicate events prevented.
24. Worker reliable.
25. Performance acceptable.

---

# 141. Recommended Sprint Plan

## Sprint 1 — SLA Foundation
Database, entities, policy CRUD, RBAC, APIs.

## Sprint 2 — Business Calendar
Working hours, holidays, time zones, calendar UI, business-time calculator.

## Sprint 3 — SLA Engine
Policy resolver, initialization, response/resolution, due dates.

## Sprint 4 — SLA Lifecycle
Pause/resume, completion, breach, warnings, history.

## Sprint 5 — SLA UI
Ticket panel, countdown, badges, timeline, at-risk queue.

## Sprint 6 — L1/L2/L3
Levels, groups, members, ticket level, manual escalation.

## Sprint 7 — Automatic Escalation
Rules, SLA triggers, assignment, notifications, history.

## Sprint 8 — Dashboards
KPIs, charts, escalation and aging dashboards.

## Sprint 9 — Reports
Compliance, response, resolution, customer, application, engineer, escalation.

## Sprint 10 — QA/Production
Functional, API, security, performance, concurrency, UAT and deployment.

---

# 142. Recommended Phase 2 Navigation

### Customer
Dashboard; Tickets/My Tickets/Create Ticket; Notifications; Profile; Logout. Ticket details include Ticket Information, SLA Status, Conversation, Attachments and History.

### Support
Dashboard; Tickets/Queue/My Tickets/At Risk/Breached/Escalated; Reports/SLA/Response/Resolution/Aging/Escalation; Notifications; Profile; Logout.

### Administration
Dashboard; Customers; Users; Roles & Permissions; Applications; Modules; SLA Management; Support Management; Email Templates; Audit Logs; Reports; Logout.

---

# 143. Recommended Architecture

```text
Customer Portal (React)
        |
      REST API
        |
 Auth/RBAC ---- Ticket Service ---- Config Service
                    |
                SLA Service
                    |
        +-----------+-----------+
        |           |           |
 Policy Resolver Calendar    SLA Worker
        |           |           |
        +-----------+-----------+
                    |
             Escalation Service
                    |
            Notification Service
                    |
              MySQL/PostgreSQL
```

---

# 144. SLA Service Components

```text
sla/
  controllers/
  services/
    sla-policy.service.ts
    sla-calculation.service.ts
    sla-policy-resolver.service.ts
    sla-calendar.service.ts
    sla-instance.service.ts
    sla-event.service.ts
    sla-breach.service.ts
    sla-warning.service.ts
  repositories/
  workers/
    sla-worker.ts
  validators/
  types/
```

---

# 145. Escalation Service Components

```text
escalation/
  controllers/
  services/
    escalation-rule.service.ts
    escalation.service.ts
    escalation-notification.service.ts
  repositories/
  validators/
  types/
```

---

# 146. Recommended Technical Principle

Keep SLA calculation independent from the Ticket Controller. Prefer `Ticket Service → SLA Service → SLA Engine` so Phase 3 workflow and future automation can consume SLA events cleanly.

---

# 147. Future Compatibility

Design SLA events so future modules can subscribe:
```text
SLA_BREACHED
  ├─ Notification
  ├─ Escalation
  ├─ Audit
  ├─ Dashboard
  └─ Future Automation
```

---

# 148. Phase 3 Preparation

Leave extension points for workflow designer, business rules, conditional transitions, automatic assignment, approval workflows, custom fields, custom forms and event-driven automation. Do not build the complete workflow engine in Phase 2.

---

# 149. Phase 2 Product Outcome

```text
Customer → Create Ticket → SLA Assigned → L1 Support → SLA Monitoring
→ Warning → Escalation if Required → L2 → L3 if Required
→ Resolution → SLA Completed/Breached → Customer Verification → Closure
```

---

# 150. Phase 2 Final Product Statement

> **ProzentCare Phase 2 provides configurable SLA management, business-calendar-aware timers, proactive SLA warnings, automated L1/L2/L3 escalation, operational dashboards, reporting, and complete auditability—enabling support teams to manage customer tickets against measurable service commitments.**

---

# 151. Phase 2 Roadmap to Phase 3

```text
Phase 1 — Core Ticket Management
          ↓
Phase 2 — SLA + Escalation
          ↓
Phase 3 — Workflow + Business Rules
          ↓
Phase 4 — Advanced Analytics
          ↓
Phase 5 — Integrations
          ↓
Phase 6 — Knowledge Base
          ↓
Phase 7 — ITSM
          ↓
Phase 8 — Automation
          ↓
Phase 9 — AI
          ↓
Phase 10 — Enterprise
```

Phase 2 should remain modular and API-driven so later capabilities can be added without redesigning the core ticketing platform.

---
