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

This document defines the complete functional and technical requirements for **Phase 2 of ProzentCare**.

Phase 2 extends the Phase 1 ticket management platform with:

- SLA policies
- Response SLA
- Resolution SLA
- Business hours
- Holidays
- SLA timers
- SLA pause/resume
- SLA warnings
- SLA breach detection
- L1/L2/L3 support levels
- Automatic escalation
- Manual escalation
- Escalation notifications
- SLA dashboards
- SLA reports
- Ticket aging
- SLA audit history

The objective is to make ProzentCare suitable for managing customer support operations against measurable service commitments.

---

# 2. Product Vision

> **Simple for the customer. Powerful for the support team. Configurable for the administrator. Measurable against SLA.**

Phase 2 transforms ProzentCare from a basic ticket management platform into a **structured customer support and SLA management system**.

---

# 3. Phase 2 Objectives

The primary objectives are:

1. Allow administrators to define SLA policies.
2. Automatically apply the correct SLA policy to tickets.
3. Track first-response SLA.
4. Track resolution SLA.
5. Calculate SLA due dates using business hours.
6. Support weekends and holidays.
7. Support configurable SLA pause conditions.
8. Warn support teams before SLA breach.
9. Detect SLA breaches automatically.
10. Support L1/L2/L3 escalation.
11. Automatically escalate tickets based on configurable rules.
12. Allow authorized users to manually escalate tickets.
13. Notify appropriate users when escalation occurs.
14. Provide SLA dashboards.
15. Provide SLA reports.
16. Maintain complete SLA and escalation history.
17. Preserve all Phase 1 security and customer-data isolation controls.

---

# 4. Phase 2 Scope

## 4.1 In Scope

### SLA

- SLA policy management
- SLA policy assignment
- Response SLA
- Resolution SLA
- SLA timers
- SLA due dates
- SLA status
- SLA warnings
- SLA breach
- SLA pause/resume
- Business calendars
- Working hours
- Holidays
- Time zones
- SLA calculation
- SLA history

### Escalation

- L1 support
- L2 support
- L3 support
- Manual escalation
- Automatic escalation
- Escalation rules
- Escalation notifications
- Escalation history
- Escalation dashboard

### Reporting

- SLA compliance
- SLA breach
- Response SLA
- Resolution SLA
- Escalation
- Ticket aging
- Engineer performance
- Customer SLA performance
- Application SLA performance

---

# 5. Out of Scope

The following remain outside Phase 2:

- Visual workflow designer
- Complex business-rule engine
- Email-to-ticket
- Knowledge base
- AI-based ticket classification
- AI troubleshooting
- CMDB
- Asset management
- Incident/problem/change management
- Service catalog
- Contract management
- SSO/SAML/LDAP
- Advanced ITSM
- Predictive SLA analytics
- AI SLA prediction
- Teams/Slack integration
- External ticketing integrations
- Multi-region architecture
- Advanced automation designer

These can be introduced in later phases.

---

# 6. Phase 2 Relationship with Phase 1

Phase 2 must extend Phase 1 rather than replace it.

Existing Phase 1 capabilities remain available:

- Authentication
- RBAC
- Customers
- Applications
- Application modules
- Ticket types
- Categories
- Priorities
- Severities
- Statuses
- Ticket creation
- Ticket assignment
- Comments
- Internal notes
- Attachments
- Ticket history
- Dashboards
- Notifications
- Reports
- Audit trail

Phase 2 adds SLA and escalation capabilities on top of these features.

---

# 7. SLA Concept

An SLA defines the maximum permitted time for a support activity.

Two primary SLA measurements are required.

## 7.1 Response SLA

Time allowed for the support team to provide the first qualifying response after ticket creation.

Example:

```text
Ticket Created: 09:00
Response SLA: 2 Business Hours

Response Due: 11:00

The SLA is satisfied when an authorized support user provides the first qualifying response.

7.2 
Time allowed to resolve the ticket.

Example:
--text
Ticket Created: 09:00
Resolution SLA: 8 Business Hours

Resolution Due: 17:00
The SLA is satisfied when the ticket enters the configured resolved state.