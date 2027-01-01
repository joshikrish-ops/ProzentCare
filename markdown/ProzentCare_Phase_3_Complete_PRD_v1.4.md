# ProzentCare --- Phase 3 Product Requirements Document

## Workflow Management & Business Rules Engine

**Product:** ProzentCare\
**Phase:** Phase 3 --- Workflow Management & Business Rules\
**Version:** 1.4\
**Status:** Proposed Development Baseline\
**Predecessors:** Phase 1 --- Core Ticket Management; Phase 2 --- SLA
Management & Escalation\
**Technology:** React.js + TypeScript, Node.js + TypeScript,
MySQL, Microsoft SQL Server (MSSQL) and PostgreSQL\
**API:** REST + JSON\
**Authentication:** Existing JWT authentication and RBAC\
**Document purpose:** Functional and technical baseline for product
design, development, QA and UAT.

------------------------------------------------------------------------

# 1. Executive Summary

ProzentCare Phase 3 introduces configurable ticket workflows and a
business rules engine. It enables each customer, application or ticket
category to follow an appropriate lifecycle, with controlled status
transitions, approvals, assignment logic, conditional fields, custom
ticket forms and automatic routing.

Phase 3 builds on the ticket lifecycle delivered in Phase 1 and the
SLA/escalation capabilities delivered in Phase 2. It must not replace or
duplicate those capabilities. Instead, workflow actions shall invoke
existing ticket, SLA, escalation, notification and audit services
through well-defined service interfaces and domain events.

**Product principle:** Configure the way work is handled without
hardcoding customer-specific processes.

# 2. Phase 3 Objectives

1.  Allow administrators to design and maintain configurable ticket
    workflows.
2.  Define permitted status transitions and enforce them consistently in
    UI and APIs.
3.  Support configurable approval steps and multi-level approval chains.
4.  Define rules for assignment, reassignment and routing.
5.  Support conditional fields, field visibility, mandatory rules and
    validation.
6.  Provide configurable ticket forms by customer, application and
    ticket type.
7.  Execute business rules when defined ticket events occur.
8.  Integrate workflow actions with Phase 2 SLA and escalation services.
9.  Maintain workflow versions and preserve the workflow version used by
    each ticket.
10. Provide a complete history of workflow transitions, decisions, rule
    execution and approvals.
11. Enforce existing RBAC, customer isolation and data-security
    requirements.
12. Provide administrators with monitoring and operational visibility
    into workflow execution.

# 3. Scope

## 3.1 In Scope

-   Workflow definition and designer
-   Workflow templates
-   Workflow versioning and activation
-   Workflow assignment and resolution
-   Status transition configuration
-   Transition guards and validation
-   Approval rules and approval steps
-   Sequential and parallel approvals
-   Approval delegation and reassignment
-   Assignment and routing rules
-   Conditional fields and field behaviours
-   Configurable ticket forms
-   Business rules and rule evaluation
-   Event-triggered actions
-   Workflow timers and due-date actions where supported
-   Workflow history and audit
-   Workflow execution monitoring
-   Notifications for workflow and approval events
-   Integration with Phase 1 ticket services
-   Integration with Phase 2 SLA and escalation services
-   Workflow-related dashboards and reports
-   API and permission extensions
-   Auto-close of resolved tickets
-   Linked tickets (parent/child and related)
-   Priority matrix based on impact and urgency

## 3.2 Out of Scope

The following remain future-phase capabilities unless separately
approved:

-   General-purpose visual automation/RPA designer
-   Arbitrary scripting or user-supplied executable code
-   AI-generated or AI-managed workflows
-   Predictive routing and machine-learning decisions
-   Email-to-ticket and external ticketing integrations
-   Teams/Slack integrations
-   Knowledge base and self-service article workflows
-   Full ITSM processes for incident, problem and change management
-   CMDB and asset lifecycle workflows
-   Enterprise process orchestration across unrelated systems
-   Complex BPMN 2.0 execution engine
-   Multi-region active-active architecture

# 4. Relationship with Previous Phases

## 4.1 Phase 1 --- Core Ticket Management

Phase 1 remains the system of record for:

-   Customers and users
-   Applications and modules
-   Ticket types, categories, priorities and severity
-   Ticket creation and ticket numbering
-   Ticket comments and internal notes
-   Attachments
-   Ticket assignment data
-   Ticket history
-   Ticket resolution, closure and reopening
-   Notifications, reports and audit

Phase 3 controls how these existing operations are permitted and
sequenced. It must not create a separate ticket lifecycle or duplicate
ticket records.

## 4.2 Phase 2 --- SLA and Escalation

Phase 2 remains the system of record for:

-   SLA policies and policy versions
-   Response and resolution SLA instances
-   Business calendars and SLA timers
-   SLA warnings and breaches
-   L1/L2/L3 support levels
-   Escalation rules and escalation history

Workflow actions may trigger or respond to SLA events, but Phase 3 must
not recalculate SLA values independently.

Examples: - A workflow transition to `Pending Customer` invokes the
existing SLA pause/resume service according to the global status pause
flags and any workflow-state override (Section 15). - A workflow
transition to `Resolved` invokes the existing SLA completion behaviour. -
An SLA warning or breach may be consumed as an event by a workflow rule. -
Escalation execution remains owned by the Phase 2 escalation service.

## 4.3 Integration Principle

``` text
Customer / Support User
          |
          v
      ProzentCare UI
          |
          v
       REST API
          |
          v
  Ticket / Workflow Services
       |          |
       |          +---- Business Rules Engine
       |                       |
       v                       v
  Ticket Service          Workflow Actions
       |                       |
       +-----------+-----------+
                   |
       +-----------+------------+
       |           |            |
       v           v            v
   SLA Service  Escalation  Notification
       |        Service      Service
       +-----------+------------+
                   |
                Audit/Event
```

# 5. User Roles

Existing Phase 1 roles remain. Phase 3 adds permissions and
responsibilities rather than requiring a separate authentication model.

## 5.1 Super Administrator

-   Full system-wide workflow administration.
-   Manage global workflow templates and configuration.
-   View and troubleshoot workflow executions across authorized tenants.
-   Activate, deactivate and archive global workflows.
-   Access audit and system-level execution logs.

## 5.2 Customer Administrator

The customer portal has two fixed roles, Customer Admin and Customer
User. Phase 3 does not add customer-side permission administration or a
new portal role model.

-   View workflow history for the customer's tickets, limited to
    customer-visible information.
-   Approve or confirm when assigned as an authorized customer approver.
-   Manage customer users and the portal functions already supported.
-   Cannot create, edit, publish or configure workflows, forms, routing
    rules or business rules (the same applies to Customer User).
-   Cannot access another customer's workflow definitions or execution
    data.

## 5.3 Support Manager

-   View and manage tickets and workflow execution within assigned scope.
-   Review approval queues and pending workflow items.
-   Maintain assignment rules only when the corresponding vendor-side
    administrative permission is explicitly granted.
-   Perform authorized overrides subject to existing ticket permissions,
    transition rules and mandatory reasons.

## 5.4 Support Engineer

-   Perform permitted workflow actions on assigned or authorized
    tickets.
-   Submit approval requests or decisions where designated as an
    approver.
-   View the workflow path and action history available to the role.

## 5.5 Approver

-   Review approval requests assigned to the user or an authorized
    group.
-   Approve, reject or request changes.
-   Add a decision comment and supporting attachment where enabled.

## 5.6 Read-Only User

-   View authorized workflow status and history.
-   Cannot execute transitions, edit workflow definitions or make
    approval decisions.

# 6. Workflow Concepts and Definitions

  -----------------------------------------------------------------------
  Term                                Definition
  ----------------------------------- -----------------------------------
  Workflow                            A versioned definition of the
                                      lifecycle and actions applicable to
                                      a ticket.

  Workflow template                   A reusable starting definition that
                                      can be copied and configured.

  Workflow instance                   The runtime execution of a workflow
                                      for a specific ticket.

  State/status                        The current business state of a
                                      ticket.

  Transition                          A permitted movement from one state
                                      to another.

  Transition guard                    A condition that must be satisfied
                                      before a transition is allowed.

  Action                              An operation performed when a
                                      transition or rule executes.

  Approval                            A recorded decision by an
                                      authorized user or group.

  Business rule                       A configurable condition and set of
                                      actions evaluated on a defined
                                      event.

  Rule priority                       The order in which eligible rules
                                      are evaluated.

  Workflow version                    An immutable published version of a
                                      workflow definition.

  Override                            An authorized exception to a normal
                                      workflow path, with reason and
                                      audit record.
  -----------------------------------------------------------------------

# 7. Workflow Designer

## 7.1 Purpose

Provide an administrator interface to define workflow states,
transitions, conditions, actions and approval steps.

The designer should be understandable to business administrators and
must not require programming knowledge for standard configurations.

## 7.2 Designer Capabilities

-   Create a workflow from scratch or a template.
-   Add, edit and remove states before activation.
-   Define the initial state and permitted end states.
-   Connect states using transitions.
-   Configure transition labels and descriptions.
-   Define conditions and required fields.
-   Add approval steps.
-   Configure assignment actions and notifications.
-   Validate the workflow before publication.
-   View the workflow as a read-only graph, where practical.
-   Save as draft.
-   Publish a new version.
-   Activate or deactivate a workflow.
-   Clone an existing workflow.

The first release designer is list and form based: administrators add
states by selecting global statuses, configure transitions and guards in a
table, then validate and publish. A drag-and-drop graph editor is a later
enhancement.

## 7.3 Workflow State Types

Initial supported types:

-   `INITIAL`
-   `STANDARD`
-   `WAITING`
-   `RESOLUTION`
-   `CLOSED`
-   `CANCELLED`

A state type is descriptive and does not replace the configured status
identifier. Approval is not a state type: approvals are requirements on
transitions (Section 10).

## 7.4 Example Workflow

The seeded Global Default Workflow (full table in Section 9.2):

``` text
New ----> Open ----> Assigned ----> In Progress
                                      |    ^
                                      |    |
                                      +----+---- Pending Customer  (customer replies)
                                      |    |
                                      +----+---- Pending Vendor    (vendor responds)
                                      |
                                      v
                                   Resolved ----> Closed
                                      |              |
                                      +------+-------+
                                             |
                                             v
                                          Reopened ----> Assigned or In Progress

New or Open ----> Rejected / Duplicate / Cancelled ----> Reopened
```

An approval does not add a state. The ticket stays in its current status
(for example In Progress) and the transition that needs approval, such as
In Progress to Resolved, is blocked until the approval is granted.

This is an illustrative workflow. Administrators configure states and
transitions using global statuses.

## 7.5 State Configuration

Each state shall support:

-   State code and name
-   Description
-   State type
-   Display colour/icon
-   Active/inactive flag
-   Customer-visible/internal-only flag
-   Entry actions
-   Exit actions
-   Allowed roles/groups
-   SLA behaviour mapping
-   Whether comments are required on entry or exit
-   Whether attachments are required
-   Whether the state is an end state

## 7.6 Transition Configuration

Each transition shall support:

-   Source state
-   Target state
-   Action label
-   Description
-   Allowed roles/groups
-   Guard conditions
-   Required fields
-   Required comment
-   Required attachment
-   Approval requirement
-   Entry/exit actions
-   Notification configuration
-   Effective status

## 7.7 Transition Validation

A transition must be rejected when: - The current ticket state does not
match the transition source. - The user lacks the required permission. -
A required field is missing or invalid. - A required approval is
incomplete or rejected. - A configured guard condition is false. - The
workflow instance is inactive, invalid or in an incompatible state. -
The requested action conflicts with a system-level ticket restriction.

The backend must enforce all transition rules. UI-only validation is
insufficient.

# 8. Workflow Assignment and Resolution

## 8.1 Workflow Selection

A workflow may be associated with Global scope, Customer, Application,
Application module, Ticket type, Category, Priority or Severity, in any
combination. Every selector offered in the designer is evaluated by the
resolver.

## 8.2 Workflow Precedence

A workflow matches when every selector it sets equals the ticket's value.
Among matching workflows the highest specificity score wins:

| Selector | Weight |
|---|---|
| Customer | 64 |
| Application | 32 |
| Application module | 16 |
| Ticket type | 8 |
| Category | 4 |
| Priority | 2 |
| Severity | 1 |

Each weight exceeds the sum of all lower weights, so a more significant
selector always outranks any combination of less significant ones. This
follows the ordering used by the Phase 2 SLA policy resolver. The Global
Default Workflow sets no selector and scores 0.

Two active workflows with the same selectors and values would tie, and
publishing or activating the second one is rejected as ambiguous.
Selection never depends on record creation order. The resolver is covered
by automated tests.

## 8.3 Workflow Snapshot

When a ticket starts a workflow instance, the system must retain: -
Workflow ID - Workflow version ID - Selected scope and matching
attributes - Initial state - Start timestamp - Relevant configuration
snapshot or immutable version reference

Publishing a new workflow version must not silently alter existing
workflow instances.

## 8.4 No Matching Workflow

The seeded Global Default Workflow is always available and is the sole
fallback. The application must not keep a second hard-coded lifecycle.
Every ticket resolves to either a scoped published workflow or this
seeded default, and the resolution outcome is recorded.

# 9. Status Transition Rules

## 9.1 Configurable Rules

Administrators can define: - Which roles may perform a transition. -
Which support groups may perform a transition. - Required fields and
comments. - Required approvals. - Conditions based on ticket
attributes. - Whether the transition is available to customers. -
Whether the transition is automatic or user initiated.

### Who may perform a transition

| Actor | Must satisfy |
|---|---|
| Vendor user | Both the existing ticket permission (resolve, close, reopen or update) and the transition's role, group and guard rules |
| Customer portal user | The existing portal access checks (own customer and permitted ticket action) and a transition marked available to customers. Vendor permissions do not apply |
| System (customer reply, rule or approval outcome) | A published transition marked automatic, plus its guards. No user permission check applies |

Neither control can grant an action denied by the other. System
transitions are recorded with a system actor, the triggering event and,
where applicable, the rule and version that caused them.

## 9.2 Global Default Workflow

The seeded default reproduces the behaviour of `statusTransitions.ts` and
replaces it. No parallel legacy transition engine remains.

| From | To |
|---|---|
| New | Open, Rejected, Duplicate, Cancelled |
| Open | Assigned, Rejected, Duplicate, Cancelled |
| Assigned | In Progress |
| In Progress | Resolved, Pending Customer, Pending Vendor |
| Pending Customer | In Progress |
| Pending Vendor | In Progress |
| Resolved | Closed, Reopened |
| Closed | Reopened |
| Reopened | Assigned, In Progress |
| Rejected | Reopened |
| Duplicate | Reopened |
| Cancelled | Reopened |

The default adds no guards beyond those enforced today: ticket
permissions, a resolution summary to resolve, a closure reason to reject,
mark duplicate or cancel, and a reason to reopen. The two intended
additions are the automatic Pending Customer to In Progress transition on
a customer reply (Section 9.4) and the automatic move to Assigned when an
engineer is assigned (Section 9.5).

**Administrator-added statuses.** Today any status outside the list above
can be reached from, and can move to, any other status. To keep that
behaviour, migration adds transitions in both directions between each such
status and every other status in the default workflow. Administrators may
tighten these in a later version. A status created after release has no
transitions until it is added to a published workflow, and the status
screen warns about this.

## 9.3 System Status Compatibility

Every workflow state MUST reference an existing global `status_id`. There
is no workflow-specific status master and no separate status code that can
diverge from the ticket record. Global statuses are the source of truth
for tickets, SLA, dashboards, reports and integrations. A workflow state
may add workflow-specific behaviour, labels or guards, but its `status_id`
is mandatory.

The seeded statuses are New, Open, Assigned, In Progress, Resolved,
Closed, Pending Customer, Pending Vendor, Reopened, Rejected, Duplicate
and Cancelled. A new global status is introduced only through a controlled
change with a compatibility review covering APIs, reports, dashboards, SLA
rules, filters, integrations and existing data.

## 9.4 Reopen and Customer Reply

A resolved or closed ticket moves to Reopened, never directly to In
Progress, with a mandatory reason and the existing checks. From Reopened
it moves to Assigned or In Progress depending on whether a valid assignee
exists and on the actor's authority.

A customer reply to a ticket in Pending Customer moves it to In Progress
through the workflow transition service. This happens once per event,
however often it is delivered. The comment itself does not change status
outside the transition service. Any paused SLA timer resumes through the
Phase 2 service.

## 9.5 Assignment and Status

Assigning an engineer, manually or by a routing rule, moves a ticket in
Open or Reopened to Assigned through an automatic system transition. A
ticket still in New passes through Open first, and both transitions are
recorded. Assigning only a support group, reassigning, or assigning a
ticket in any other status does not change the status. Unassigning does
not move the status back.

In a customer or application workflow, this applies where the matching
automatic transition to Assigned is published.

## 9.6 Auto-close of Resolved Tickets

-   Closes a ticket that has stayed Resolved for a set number of days with
    no customer reply, through an automatic system transition to Closed.
-   Off until enabled. The number of days is configurable (suggested
    default 7), with optional settings per customer.
-   The customer is told, when the ticket is resolved, the date it will
    close and how to reopen it.
-   A customer who says the issue is not fixed uses the existing Reopen
    action. Any customer reply on a Resolved ticket cancels the countdown,
    so the team can read it. Replies are not interpreted automatically.
-   Resolving the ticket again starts a new countdown.
-   A pending approval or required confirmation blocks auto-close.
-   For tickets already Resolved when the setting is enabled, the countdown
    starts at that time, not at the original resolution.
-   The due date is stored as due work (Section 22.14).

# 10. Approval Management

## 10.1 Approval Use Cases

-   Customer confirmation before closure.
-   Manager approval for high-priority ticket resolution.
-   Product/development approval for a proposed fix.
-   Customer approval for a workaround.
-   Approval for a ticket to move to a controlled state.
-   Approval for an exception or override.

## 10.2 Approval Configuration

Each approval step shall support: - Approval name and description -
Approver type: user, role or group - Approval sequence - Approval mode:
sequential or parallel - Minimum approvals required - Due date or
duration - Reminder schedule - Escalation recipient/action - Mandatory
decision comment - Rejection destination - Request-changes destination -
Delegation policy - Active dates

Approvals are attached to transitions. While an approval is pending or
rejected, the ticket keeps its current status and the guarded transition
is blocked; no status or SLA timer changes only because an approval was
requested. Rejection and request-changes destinations are optional: when
set, the ticket moves by a normal automatic transition.

Due dates and reminder schedules must select a calendar basis: elapsed
hours (24x7), or business hours using a named Phase 2 business calendar.
The calendar and its version, timezone, due time and reminder schedule are
snapshotted when the approval instance is created. Later calendar changes
do not recalculate existing deadlines.

## 10.3 Approval Outcomes

Supported decisions: - `APPROVED` - `REJECTED` - `CHANGES_REQUESTED` -
`CANCELLED` - `EXPIRED`

A decision must be immutable after submission. Corrections must be
represented by a subsequent action or administrative correction record,
never by silently overwriting the original decision.

## 10.4 Sequential Approval

Example:

``` text
Engineer submits for approval
          |
          v
Team Lead Approval
          |
       Approved
          |
          v
Support Manager Approval
          |
       Approved
          |
          v
Workflow continues
```

## 10.5 Parallel Approval

Example:

``` text
          Submit
             |
      +------+------+
      |             |
   Product        Security
   Approval       Approval
      |             |
      +------+------+
             |
     All required approvals
             |
             v
       Workflow continues
```

## 10.6 Approval Rules

-   Every approval request has a subject type and subject ID. In Phase 3
    the only subject is a ticket, which also records the workflow instance.
    Approval policies, steps, decisions and delegation must not depend on
    ticket-only fields, so that change requests can reuse them in Phase 7.
-   Only authorized approvers may decide.
-   The requester must not approve their own request unless an explicit
    policy permits it.
-   Approval quorum must be configurable.
-   Duplicate decisions must be prevented.
-   Approval history must retain actor, decision, comment and timestamp.
-   Rejection must follow the configured rejection path.
-   A pending approval must prevent transitions that require its
    completion.
-   Approval expiry must follow a configured action; it must not
    silently imply approval.

## 10.7 Delegation

Where enabled, an approver may delegate to an authorized substitute. The
system must record the original approver, delegate, reason, effective
period and decision actor.

# 10A. Linked Tickets

-   Link types: parent/child and related.
-   Links are allowed only between tickets of the same customer. One outage
    reported by several customers cannot be linked in this release.
-   A ticket has at most one parent, a child cannot have children, and a
    ticket cannot link to itself.
-   A link never changes the status, SLA or assignment of either ticket.
    Closing a parent with open children shows a warning.
-   Users see a linked ticket's details only if they may view that ticket.
-   Vendor users with permission add and remove links; each change is
    recorded in the history of both tickets.
-   The existing Duplicate status is unchanged.

# 10B. Priority Matrix

-   Impact and urgency are each High, Medium or Low. The existing free-text
    business impact field stays as the description.
-   An administrator configures the matrix that maps impact and urgency to
    a priority. It is off until enabled, with optional settings per
    customer.

| Impact / Urgency | High | Medium | Low |
|---|---|---|---|
| High | P1 | P2 | P3 |
| Medium | P2 | P3 | P4 |
| Low | P3 | P4 | P4 |

-   When enabled, the priority is set at ticket creation, before the SLA is
    selected.
-   An authorized vendor user can override it with a reason.
-   Later changes to impact or urgency update the priority but create no
    new SLA cycle, matching how priority changes work today.
-   Existing tickets keep their priority.
-   A business rule that sets priority takes precedence over the matrix and
    is recorded as an override.

# 11. Assignment and Automatic Routing Rules

## 11.1 Purpose

Automatically assign or recommend a support group or engineer based on
ticket attributes and operational rules.

## 11.2 Supported Conditions

-   Customer
-   Application
-   Module
-   Ticket type
-   Category
-   Priority
-   Severity
-   Current workflow state
-   Current support level
-   Business hours
-   Existing assignee/group
-   Selected custom field values (from Phase 3C)

Only fields that exist on the ticket are offered. Ticket source is not a
condition until a persisted, validated source field is added by a separate
change. Business-hours conditions name a Phase 2 business calendar and its
timezone.

## 11.3 Supported Actions

-   Assign to a support group.
-   Assign to a specific eligible user.
-   Assign to the least-loaded eligible user, if workload data is
    available and enabled.
-   Assign to the current group's queue.
-   Reassign to a target group.
-   Set a routing reason.
-   Notify the assigned user/group.
-   Request manual assignment when no rule matches.

## 11.4 Rule Priority

Rules shall have: - Priority/order - Effective dates - Active status -
Stop-processing option - Conflict validation

The first matching rule may stop evaluation, or multiple rules may
execute where explicitly configured. The behaviour must be visible in
the rule configuration.

Assignment rules are delivered in Phase 3B with their own condition
evaluator and do not depend on the Phase 3C business rules engine.

## 11.5 Assignment Safeguards

-   Never move an escalated ticket to a lower support level. Routing may
    assign an engineer or change group only at the current level or higher.
    An authorized user can still move it down manually, as today.

-   Never assign to an inactive user.
-   Validate user membership and scope.
-   Respect customer and application access.
-   Do not reset Phase 2 SLA timers when assigning or reassigning.
-   Preserve assignment history.
-   If no eligible target exists, place the ticket in a configured
    unassigned queue and alert the appropriate manager.

# 12. Business Rules Engine

## 12.1 Rule Structure

A business rule consists of: 1. Name and description 2. Trigger event 3.
Scope 4. Conditions 5. Evaluation priority 6. Actions 7. Stop/continue
behaviour 8. Effective dates 9. Active status 10. Version and audit
metadata

## 12.2 Trigger Events

Initial supported events:

-   `TICKET_CREATED`
-   `TICKET_UPDATED`
-   `STATUS_TRANSITION_REQUESTED`
-   `STATUS_CHANGED`
-   `ASSIGNMENT_CHANGED`
-   `PRIORITY_CHANGED`
-   `SEVERITY_CHANGED`
-   `COMMENT_ADDED`
-   `CUSTOMER_RESPONDED`
-   `APPROVAL_REQUESTED`
-   `APPROVAL_COMPLETED`
-   `APPROVAL_REJECTED`
-   `SLA_WARNING`
-   `SLA_BREACHED`
-   `SLA_COMPLETED`
-   `TICKET_ESCALATED`
-   `TICKET_RESOLVED`
-   `TICKET_REOPENED`
-   `TICKET_CLOSED`

## 12.3 Condition Operators

Support safe, typed operators: - Equals / not equals - Contains / does
not contain - Starts with / ends with - Greater than / less than -
Greater than or equal / less than or equal - Is empty / is not empty -
In list / not in list - Between - AND / OR grouping

Type compatibility must be validated at configuration time.

## 12.4 Rule Actions

Initial supported actions: - Change permitted ticket field - Set
priority or severity - Set category or ticket type - Assign group/user -
Initiate a workflow transition - Create an approval request - Send an
in-app/email notification - Add a system-generated internal note - Set a
supported custom field - Invoke an existing SLA service operation -
Invoke an existing escalation service operation - Create an audit/event
record

Rules must not directly execute arbitrary SQL, shell commands,
JavaScript or other user-supplied code.

A rule that changes priority or severity does not start a new SLA cycle,
reset elapsed time or recalculate an existing SLA instance.

Escalation and notification triggers remain owned by Phase 2. Rules may
request Phase 2 actions through service interfaces but must not create
duplicate escalation records or send duplicate escalation notifications.
Existing Phase 2 rule triggers are reused or migrated, not duplicated.

## 12.5 Rule Evaluation

-   Evaluate rules on the configured event.
-   Evaluate the rules for an event by rule priority, then by rule ID as
    the final tie-break.
-   Validate conditions against a consistent ticket snapshot.
-   Prevent recursive rule loops.
-   Enforce execution limits.
-   Record matched and non-matched outcomes at an appropriate diagnostic
    level.
-   Make actions idempotent where possible.
-   Retry transient failures safely.
-   Do not repeat completed side effects during retries.

## 12.6 Rule Conflict Handling

If multiple rules attempt to update the same field: - Use explicit
priority and stop-processing settings. - Record the applied action and
skipped conflicting action. - Do not allow nondeterministic
last-write-wins behaviour. - Provide configuration validation warnings.

# 13. Conditional Fields and Field Behaviour

## 13.1 Supported Behaviours

-   Show/hide a field
-   Enable/disable a field
-   Make a field mandatory/optional
-   Set a default value
-   Restrict selectable values
-   Validate a field
-   Display contextual help text

## 13.2 Condition Sources

Field behaviour may depend on: - Ticket type - Category -
Application/module - Priority/severity - Workflow state - User role -
Other field values

## 13.3 Field Types

Initial supported custom field types: - Text - Multi-line text -
Number - Decimal - Date - Date/time - Single select - Multi-select -
Checkbox/boolean - URL

File upload fields should use the existing secure attachment service and
its restrictions.

## 13.4 Validation

-   Required fields must be validated by the backend.
-   Field type and length constraints must be enforced.
-   Select values must belong to the configured option set.
-   Hidden fields must not be trusted as client-provided values.
-   Sensitive fields must follow role and customer visibility rules.
-   Existing ticket data must remain readable when a field is later
    deactivated.

# 14. Custom Ticket Forms

## 14.1 Form Configuration

Administrators can create forms for: - Ticket creation - Ticket update -
Workflow transition - Approval request - Customer verification or
closure

## 14.2 Form Attributes

-   Form name/code
-   Description
-   Scope
-   Associated ticket type/category
-   Field list and order
-   Sections and grouping
-   Visibility conditions
-   Mandatory conditions
-   Validation rules
-   Customer/support visibility
-   Version and status

## 14.3 Form Behaviour

-   Render only fields permitted for the current user and context.
-   Preserve entered data when validation fails.
-   Display clear validation messages.
-   Support responsive layouts.
-   Enforce the same rules through API submissions.
-   Prevent unauthorized users from submitting internal-only fields.

## 14.4 Form Versioning

Published form versions must be retained. Existing tickets must not lose
access to historical field values when a form changes.

# 15. Workflow and SLA Integration

Phase 3 must integrate with Phase 2 through service calls/events rather
than duplicate logic.

Pause behaviour comes from the global status flags for response-SLA pause
and resolution-SLA pause. A workflow state may override either flag; NULL
inherits the status setting. The two timers are evaluated independently.
The seeded statuses have no pause flags enabled, so Pending Customer and
Pending Vendor pause nothing until the flags are configured or an override
is published.

| Workflow event/action | Expected Phase 2 behaviour |
|---|---|
| Ticket created | Start the response and resolution SLA, as today |
| First public reply by the vendor team | Complete the response SLA, as today |
| Transition to Reopened | Start a new SLA cycle, as today; earlier cycles are kept |
| Enter a state whose effective flag pauses a timer | Pause that timer |
| Exit that state | Resume that timer |
| Transition to Resolved | Complete the resolution SLA through the existing service |
| SLA warning | Allow a configured workflow rule or notification action |
| SLA breach | Allow a configured workflow action; the Phase 2 breach stays the source of truth |
| Escalation completed | Update workflow context if configured; do not reset SLA |

All SLA side effects must be idempotent. Workflow retries must not create
duplicate SLA events or pause records.

# 16. Notifications

## 16.1 Events

-   Workflow assigned
-   Workflow transition completed
-   Transition rejected
-   Approval requested
-   Approval reminder
-   Approval approved
-   Approval rejected
-   Changes requested
-   Approval expired
-   Ticket automatically assigned
-   Ticket reassigned by rule
-   Workflow execution failed
-   Workflow overridden

## 16.2 Notification Channels

Use existing Phase 1 notification services: - In-app notification -
Email notification

Additional channels are out of scope for this phase.

## 16.3 Notification Security

-   Customer notifications must not expose internal notes, internal
    groups or restricted approval comments.
-   Notification recipients must be checked against customer and ticket
    access.
-   Templates must support configurable wording and approved variables.
-   Notification delivery failure must not roll back a successfully
    committed workflow transition.

# 17. Workflow History and Audit

Every material action must be traceable.

Record: - Ticket ID - Workflow instance ID - Workflow/version ID -
Previous and new state - Transition/action - Trigger source - Actor or
system identity - Rule ID/version where applicable - Approval ID and
decision where applicable - Reason/comment - Execution timestamp -
Result and failure details

Audit records must be append-only from normal application operations.
Administrative correction must create a separate audit event.

# 18. Workflow Execution Monitoring

Provide operational visibility for authorized administrators and support
managers.

## 18.1 Dashboard Indicators

-   Active workflow instances
-   Tickets awaiting approval
-   Overdue approvals
-   Failed workflow executions
-   Tickets blocked by validation
-   Tickets with no eligible assignment
-   Workflow transition volume
-   Average time in selected states

## 18.2 Workflow Execution Log

Display: - Execution ID - Ticket number - Workflow and version - Trigger
event - Rules evaluated - Actions attempted - Execution result - Failure
reason - Retry status - Timestamp

Sensitive internal details must be hidden from customer roles.

# 19. Administrative Override

An authorized administrator or manager may override a workflow
restriction only where the workflow or system policy permits it.

Requirements: - Dedicated override permission. - Mandatory reason. -
Optional supporting comment/attachment. - Capture original state and
target state. - Capture actor and timestamp. - Record the rule/guard
that was bypassed. - Generate an audit event and configured
notification. - Never bypass tenant isolation, authentication, security
controls or data-integrity constraints.

An override does not bypass mandatory ticket permissions. It cannot skip
an approval, a required resolution summary, required fields or another
mandatory control unless a separately defined and explicitly authorized
exception is configured and fully audited. By default these controls
cannot be bypassed.

# 20. Workflow Versioning and Lifecycle

Workflow lifecycle:

``` text
DRAFT → VALIDATED → PUBLISHED → ACTIVE → INACTIVE → ARCHIVED
```

Rules: - Drafts may be edited. - Published versions are immutable. -
Activation must validate scope conflicts and graph integrity. - New
tickets use the active matching version. - Existing instances continue
on their original version unless a controlled migration is explicitly
initiated. - Deactivation must not strand existing workflow instances. -
Archiving must not delete historical execution data.

# 21. Workflow Validation

Before publication, validate: - Exactly one initial state. - At least
one reachable end state. - No invalid or dangling transitions. - All
referenced states and actions exist. - Required approval configuration
is complete. - Conditions use compatible field types. - No prohibited
circular execution path. - All transition targets are valid. - No
conflicting active workflow scope. - Required permissions are defined. -
SLA mappings reference valid Phase 2 behaviour. - No unsupported action
or expression is present.

A workflow may contain legitimate loops, such as reopening a ticket.
Such loops must be explicitly allowed and must not create automatic
infinite execution.

# 22. Database Design

The final schema must follow existing project naming, tenant strategy
and migration conventions. The following logical entities are
recommended.

## 22.1 Workflow Definition

`workflows`

``` text
id
workflow_code
workflow_name
description
scope_type
customer_id
application_id
application_module_id
ticket_type_id
category_id
priority_id
severity_id
status
active_version_id
created_by
created_at
updated_by
updated_at
```

## 22.2 Workflow Versions

`workflow_versions`

``` text
id
workflow_id
version_number
status
published_at
published_by
created_at
```

The normalized `workflow_states` and `workflow_transitions` tables are
the single source of truth for executable definitions. Do not duplicate
state/transition definitions in a second authoritative `definition_json`
blob. A non-authoritative export/cache may be generated for diagnostics,
but must be reproducible from normalized rows. Published versions are
immutable.

## 22.3 Workflow States

`workflow_states`

``` text
id
workflow_version_id
status_id                 -- FK/reference to global status master
state_key                 -- workflow-local stable identifier
description
state_type
is_initial
is_terminal
is_customer_visible       -- default visibility override
response_sla_pause_override  -- NULL = use global status flag
resolution_sla_pause_override -- NULL = use global status flag
display_order
configuration_json
created_at
```

`status_id` is required and must reference the global status master.
The global status pause flags are the default SLA behaviour; optional
workflow-state overrides are allowed only when explicitly configured.
Workflow state names/codes must not create a second status identity.

## 22.4 Workflow Transitions

`workflow_transitions`

``` text
id
workflow_version_id
transition_code
transition_name
from_state_id
to_state_id
guard_definition_json
required_fields_json
required_roles_json
configuration_json
is_active
created_at
```

## 22.5 Workflow Instances

`workflow_instances`

``` text
id
ticket_id
workflow_id
workflow_version_id
current_state_id
instance_status
started_at
completed_at
last_transition_at
created_at
updated_at
```

Enforce appropriate uniqueness so a ticket cannot accidentally acquire
multiple active instances for the same workflow context.

## 22.6 Workflow Transition History

`workflow_transition_history`

``` text
id
workflow_instance_id
ticket_id
transition_id
from_state_id
to_state_id
actor_id
trigger_source
reason
result
created_at
```

## 22.7 Approval Definitions and Runtime

Recommended tables: - `approval_definitions` - `approval_steps` -
`approval_instances` - `approval_assignments` - `approval_decisions` -
`approval_delegations`

`approval_instances` holds `subject_type` and `subject_id`, with an optional
workflow instance reference. The service checks that the subject exists and
that the user may access it.

Approval decisions must be retained as historical records.

## 22.8 Business Rules

Recommended tables: - `business_rules` - `business_rule_versions` -
`business_rule_conditions` - `business_rule_actions` -
`business_rule_executions` - `business_rule_execution_actions`

## 22.9 Forms and Custom Fields

Recommended tables: - `ticket_forms` - `ticket_form_versions` -
`ticket_form_fields` - `ticket_form_field_options` -
`ticket_custom_field_values`

Use the existing attachment tables/service for file fields. Avoid
storing large files directly in custom-field value columns.

## 22.10 Data Integrity

-   Foreign keys and indexes must be defined within each database. There
    are no cross-database foreign keys.
-   Tenant/customer scope must be enforced.
-   Workflow version references must remain valid.
-   Runtime history must not be deleted when a definition is archived.
-   Use transactions for state changes and related workflow records.
-   Use the outbox described in Section 22.12 for asynchronous side
    effects.

## 22.11 Multi-Database and Tenant Architecture

MySQL, MSSQL and PostgreSQL are supported in migrations, repositories,
SQL compatibility testing and CI. Avoid vendor-specific SQL in shared
services unless isolated behind a database adapter.

-   Workflow definitions and configuration are stored in the master
    database.
-   Ticket workflow instances, transition history and ticket-linked
    approval records are stored in the customer's database.
-   No distributed transaction between master and customer databases is
    assumed.
-   Ticket links are stored in the customer's database. The priority matrix
    and auto-close settings are stored in the master database.
-   Cross-customer queues, approval inboxes, monitoring views and
    aggregate reports use a master-database index, like the existing
    ticket index. Customer records remain authoritative; index updates are
    retryable and reconciled.

## 22.12 Events and Outbox

Services currently call each other directly; there is no domain event or
outbox framework. Phase 3A builds a transactional outbox before
event-driven workflow rules are enabled.

-   Write the outbox event in the same database transaction as the
    originating change wherever both records share a database.
-   Each event has a stable ID, tenant/customer scope, aggregate ID, type,
    schema version, occurrence time and correlation ID.
-   Delivery is at-least-once, with idempotent consumers and bounded retry
    and backoff.
-   Record delivery status, attempts, last error and next retry time.
-   The existing email retry queue handles email delivery only; it is not
    the event outbox.
-   A failed notification or asynchronous action never rolls back a
    committed transition.
-   Use event ID plus rule and version as idempotency keys.

Direct synchronous calls may remain where an immediate response is
required; event subscribers use the outbox.

## 22.13 Ticket Versioning and Concurrency

Add an integer `version` (or row-version token) to the ticket record. Every
state-changing update increments it atomically. Transition requests send
the expected version; a stale request is rejected with a conflict response
asking the user to refresh. The ticket update, workflow instance update,
transition history and outbox event are committed in one transaction in
the customer database. Duplicate or stale requests must not create extra
history rows, approvals or notifications.

## 22.14 Background Processing

Background timers currently run inside one designated server process.
Technical design must decide whether the first release keeps this model or
adds a dedicated worker. Either way it must guarantee single-owner
execution or distributed locking, survive restarts, prevent concurrent
duplicate runs and support retry and recovery.

Approval reminders and expiry, scheduled actions, outbox delivery and rule
retries are persisted as due work in the database and never rely only on
in-memory timers. If one server process is kept, document that assumption,
its monitoring and its recovery procedure.

## 22.15 Existing Ticket Migration

At deployment every ticket that is not closed, rejected, duplicate or
cancelled receives a workflow instance: a matching published workflow if
one is selected by the resolver, otherwise the Global Default Workflow.
The initial state comes from the ticket's current `status_id`; the status
is not reset and history is not replayed. A status that cannot be mapped
goes to an exception queue for an administrator. Migration is idempotent,
resumable and produces a reconciliation report. Finished tickets have no
instance until they are reopened.

# 23. API Design

Base path: `/api/v1`. All endpoints use existing authentication, RBAC,
validation, pagination, filtering, sorting, error handling and
customer-scope enforcement.

## 23.1 Workflow APIs

``` http
GET    /workflows
POST   /workflows
GET    /workflows/:id
PUT    /workflows/:id
POST   /workflows/:id/clone
POST   /workflows/:id/validate
POST   /workflows/:id/publish
POST   /workflows/:id/activate
POST   /workflows/:id/deactivate
GET    /workflows/:id/versions
GET    /workflows/:id/versions/:versionId
```

## 23.2 Workflow State and Transition APIs

``` http
GET    /workflows/:id/versions/:versionId/states
POST   /workflows/:id/versions/:versionId/states
PUT    /workflows/:id/versions/:versionId/states/:stateId
DELETE /workflows/:id/versions/:versionId/states/:stateId

GET    /workflows/:id/versions/:versionId/transitions
POST   /workflows/:id/versions/:versionId/transitions
PUT    /workflows/:id/versions/:versionId/transitions/:transitionId
DELETE /workflows/:id/versions/:versionId/transitions/:transitionId
```

Changes are accepted for draft versions only. Publishing validates
references, reachability, initial and end states, status IDs, permission
constraints, scope collisions and referenced approval, rule and form
versions, then creates an immutable version.

## 23.3 Ticket Workflow APIs

``` http
GET  /tickets/:ticketId/workflow
GET  /tickets/:ticketId/workflow/history
GET  /tickets/:ticketId/workflow/available-transitions
POST /tickets/:ticketId/workflow/transition
POST /tickets/:ticketId/workflow/override
```

The transition endpoint must revalidate current state, permissions,
guards and required data on the server. The request includes the expected
ticket version (Section 22.13).

## 23.4 Approval APIs

``` http
GET  /approvals
GET  /approvals/:id
POST /tickets/:ticketId/approvals
POST /approvals/:id/approve
POST /approvals/:id/reject
POST /approvals/:id/request-changes
POST /approvals/:id/delegate
GET  /approvals/:id/history
```

``` http
GET    /tickets/:ticketId/links
POST   /tickets/:ticketId/links
DELETE /tickets/:ticketId/links/:linkId
GET    /priority-matrix
PUT    /priority-matrix
GET    /settings/auto-close
PUT    /settings/auto-close
```

## 23.5 Business Rule APIs

``` http
GET    /business-rules
POST   /business-rules
GET    /business-rules/:id
PUT    /business-rules/:id
POST   /business-rules/:id/validate
POST   /business-rules/:id/activate
POST   /business-rules/:id/deactivate
GET    /business-rules/:id/executions
```

## 23.6 Forms APIs

``` http
GET    /ticket-forms
POST   /ticket-forms
GET    /ticket-forms/:id
PUT    /ticket-forms/:id
POST   /ticket-forms/:id/validate
POST   /ticket-forms/:id/publish
GET    /ticket-forms/:id/versions
GET    /ticket-forms/resolve
```

## 23.7 Monitoring APIs

``` http
GET /dashboard/workflow
GET /workflow-executions
GET /workflow-executions/:id
GET /reports/workflow
GET /reports/approvals
```

# 24. RBAC and Security

Add granular permissions, subject to the existing permission model:

-   `WORKFLOW_VIEW`
-   `WORKFLOW_CREATE`
-   `WORKFLOW_UPDATE`
-   `WORKFLOW_DELETE_DRAFT`
-   `WORKFLOW_VALIDATE`
-   `WORKFLOW_PUBLISH`
-   `WORKFLOW_ACTIVATE`
-   `WORKFLOW_DEACTIVATE`
-   `WORKFLOW_ARCHIVE`
-   `WORKFLOW_EXECUTION_VIEW`
-   `WORKFLOW_TRANSITION_EXECUTE`
-   `WORKFLOW_OVERRIDE`
-   `APPROVAL_VIEW`
-   `APPROVAL_DECIDE`
-   `APPROVAL_DELEGATE`
-   `BUSINESS_RULE_VIEW`
-   `BUSINESS_RULE_CREATE`
-   `BUSINESS_RULE_UPDATE`
-   `BUSINESS_RULE_ACTIVATE`
-   `BUSINESS_RULE_DEACTIVATE`
-   `FORM_VIEW`
-   `FORM_CREATE`
-   `FORM_UPDATE`
-   `FORM_PUBLISH`
-   `WORKFLOW_REPORT_VIEW`
-   `TICKET_LINK_MANAGE`
-   `PRIORITY_MATRIX_MANAGE`
-   `PRIORITY_OVERRIDE`

Auto-close settings use `WORKFLOW_UPDATE`.

Security requirements: 1. Authenticate every request. 2. Validate
permission at API/service level. 3. Enforce customer and ticket scope.
4. Prevent cross-customer data access. 5. Validate all rule and workflow
definitions. 6. Do not permit arbitrary code execution or SQL
expressions. 7. Protect internal comments, approval notes and internal
routing data. 8. Audit configuration changes and runtime actions. 9.
Apply rate limits and execution limits where appropriate. 10. Prevent
replay, duplicate and recursive execution.

# 25. Non-Functional Requirements

## 25.1 Performance

-   Under the agreed baseline load, p95 synchronous transition response
    time shall be <= 500 ms, excluding separately queued external side
    effects; p99 shall be <= 1,000 ms. The target must be validated in
    the release performance environment.
-   Rule evaluation must be bounded and deterministic.
-   Long-running actions must be processed asynchronously.
-   Workflow dashboards must use indexed queries and pagination.
-   Performance targets must be confirmed during technical design and
    load testing.

## 25.2 Reliability

-   A failed notification must not undo a committed transition.
-   A failed workflow action must be visible and safely retryable.
-   Retries must not duplicate completed side effects.
-   Database transaction boundaries must protect ticket state and
    workflow history consistency.

## 25.3 Scalability

-   Initial capacity target: 100 active tenants; up to 100,000 tickets in
    any one tenant; 1,000,000 ticket records overall; 50 concurrent
    workflow transition requests per tenant. Architecture must allow these
    to be raised through capacity testing.
-   Separate runtime execution from workflow configuration.
-   Support background workers for asynchronous actions.
-   Avoid loading full execution history for routine ticket views.

These are engineering targets, not a statement of current capacity.
Validate them with a repeatable load profile that states the number of
tenants active at once, and publish throughput, p95/p99 latency, database
utilization and worker backlog.

## 25.4 Usability

-   Designer must provide clear validation messages.
-   The read-only workflow view must be readable and navigable.
-   Users must see only actions available to their role and current
    ticket state.
-   Approval queues must make pending actions and due dates clear.

## 25.5 Maintainability

-   Keep workflow, rules, approval and ticket services modular.
-   Use typed condition/action definitions.
-   Maintain API and database migration compatibility.
-   Log failures with correlation IDs.

# 26. Error Handling

Standard error categories: - `WORKFLOW_NOT_FOUND` -
`WORKFLOW_NOT_ACTIVE` - `WORKFLOW_VERSION_CONFLICT` -
`WORKFLOW_INSTANCE_NOT_FOUND` - `INVALID_CURRENT_STATE` -
`TRANSITION_NOT_ALLOWED` - `TRANSITION_GUARD_FAILED` -
`REQUIRED_FIELD_MISSING` - `APPROVAL_REQUIRED` - `APPROVAL_PENDING` -
`APPROVAL_ALREADY_DECIDED` - `TICKET_VERSION_CONFLICT` - `APPROVER_NOT_AUTHORIZED` -
`RULE_VALIDATION_FAILED` - `RULE_EXECUTION_LIMIT_EXCEEDED` -
`RULE_RECURSION_DETECTED` - `ASSIGNMENT_TARGET_UNAVAILABLE` -
`CUSTOMER_SCOPE_VIOLATION`

Return safe, actionable messages to users. Internal stack traces and
sensitive rule details must not be exposed.

# 27. Key Business Rules

1.  A ticket may have only one active workflow instance for the
    applicable workflow context unless an explicitly approved design
    supports otherwise.
2.  A ticket transition must be validated against its current state at
    execution time.
3.  Workflow definitions are versioned; published versions are
    immutable.
4.  Existing workflow instances retain their original version.
5.  Approval decisions require authorization and must be auditable.
6.  A rejected or expired approval must not be treated as approved.
7.  A rule cannot execute arbitrary code or direct SQL.
8.  Rule execution must be deterministic and protected from recursion.
9.  Assignment changes must not reset SLA timers.
10. Workflow actions must call existing SLA and escalation services.
11. Customer-visible data must be separated from internal operational
    data.
12. An override requires explicit permission and a mandatory reason.
13. A workflow configuration change must not rewrite historical ticket
    events.
14. If a rule fails, the system must record the failure and apply the
    configured safe failure behaviour.
15. No workflow action may bypass authentication, tenant isolation or
    core data-integrity controls.

# 28. Acceptance Criteria

Each increment has its own sign-off and regression suite.

## Phase 3A

**Designer**

-   Administrators can create, edit, clone and validate workflows using
    the list/form designer.
-   Invalid definitions cannot be published; published versions are
    immutable; ambiguous scopes are rejected.
-   Workflow APIs change draft versions only.

**Runtime**

-   A ticket resolves to the correct workflow and keeps its version.
-   Backend APIs reject unauthorized or invalid transitions, enforcing
    both ticket permissions and transition rules.
-   All workflow states reference valid global status IDs.
-   The default workflow matches Section 9.2, including
    administrator-added statuses, and no legacy transition engine remains.
-   Reopen goes through Reopened.
-   A customer reply moves Pending Customer to In Progress exactly once.
-   Stale concurrent transitions are rejected.
-   Existing open tickets are migrated without status reset or history
    replay.
-   Workflow history is complete and accurate.

**Phase 2 integration**

-   Status pause flags and workflow overrides are honoured; response and
    resolution timers are tested separately.
-   Assignment and transitions do not reset SLA timers; no duplicate SLA
    events are generated.

-   Ticket creation, the first public vendor reply, resolution and reopening
    drive the SLA as they do today; reopening starts a new cycle.
-   Assigning an engineer moves New, Open or Reopened tickets to Assigned.
-   When enabled, auto-close closes a Resolved ticket once after the set
    days; a customer reply or reopen cancels it.

**Security and operations**

-   RBAC and customer isolation are tested; internal data is not exposed to
    customer roles; audit records are generated.
-   Outbox delivery is idempotent and recoverable.
-   MySQL, MSSQL and PostgreSQL migrations and tests pass.
-   Backup, restore and deployment checks are completed.

## Phase 3B

-   Sequential and parallel approvals work; only authorized approvers can
    decide; approve, reject and request-changes work.
-   A pending approval blocks its transition without changing status or
    SLA.
-   Reminders and expiry follow the selected calendar basis; decisions and
    delegation are fully audited.
-   Routing rules assign valid targets, reject inactive or unauthorized
    ones, use the fallback queue and keep assignment history.
-   Customers can approve or confirm only when assigned.
-   Routing rules never lower an escalated ticket's support level.
-   Approval records use a subject type and ID, with ticket as the only
    subject.
-   Parent/child and related links follow Section 10A and never expose a
    ticket the user may not view.

## Phase 3C

-   Rules run for supported events in deterministic order; loops and
    duplicate execution are prevented; failures are logged and handled.
-   Priority or severity rule changes create no new SLA cycle.
-   Phase 2 escalation and notification logic is not duplicated.
-   Forms are configured and versioned; conditional rules work; backend
    validation matches the UI; old values remain readable.
-   Monitoring and reports are available.
-   With the priority matrix enabled, the priority is set before the SLA is
    selected, and overrides are audited.

# 29. QA and Test Strategy

Testing must include:

-   Unit tests for workflow resolver, transition guards and rule
    evaluator.
-   API tests for workflow configuration and runtime endpoints.
-   RBAC and customer-isolation tests.
-   Positive and negative transition tests.
-   Sequential and parallel approval tests.
-   Approval delegation and expiry tests.
-   Rule priority and conflict tests.
-   Recursion and duplicate-execution tests.
-   Assignment fallback tests.
-   Conditional field and form validation tests.
-   SLA integration tests for pause, resume, completion and breach
    events.
-   Concurrent transition tests to prevent race conditions.
-   Auto-close timing, cancellation and restart tests.
-   Ticket link validation and access tests.
-   Priority matrix and SLA selection tests.
-   Versioning and existing-instance regression tests.
-   Notification failure and retry tests.
-   Audit completeness tests.
-   Performance and security tests.
-   End-to-end customer and support user UAT.

## 29.1 Critical Scenarios

1.  Customer creates a ticket and the correct workflow is selected.
2.  Support user attempts a transition without permission; request is
    rejected.
3.  Transition is blocked because a required field is missing.
4.  Transition is blocked while approval is pending.
5.  Sequential approvals complete and workflow continues.
6.  Parallel approval quorum is reached and workflow continues.
7.  An approval is rejected and the configured rejection path is
    followed.
8.  A routing rule assigns the ticket to the correct group.
9.  No eligible assignee exists and the fallback queue is used.
10. SLA warning triggers a configured workflow action once only.
11. With the pause flag configured, a ticket enters Pending Customer and
    the Phase 2 SLA service pauses the applicable timer.
12. Customer responds and the applicable SLA resumes.
13. A workflow version is published while older tickets are active;
    existing instances remain unchanged.
14. Two users attempt conflicting transitions concurrently; only a valid
    state change succeeds.
15. A business rule attempts recursive execution; the engine stops it
    safely.
16. A customer user attempts to access another customer's workflow
    history; access is denied.

# 30. Implementation Components

Recommended backend modules:

``` text
workflow/
  controllers/
  services/
    workflow.service.ts
    workflow-resolver.service.ts
    workflow-version.service.ts
    workflow-instance.service.ts
    workflow-transition.service.ts
    workflow-validation.service.ts
  repositories/
  validators/
  types/

business-rules/
  controllers/
  services/
    rule.service.ts
    rule-evaluator.service.ts
    rule-execution.service.ts
    rule-validation.service.ts
    rule-action.service.ts
  repositories/
  workers/
  validators/
  types/

approvals/
  controllers/
  services/
    approval.service.ts
    approval-routing.service.ts
    approval-decision.service.ts
    approval-reminder.service.ts
  repositories/
  workers/
  validators/

ticket-forms/
  controllers/
  services/
    form.service.ts
    form-resolver.service.ts
    form-validation.service.ts
    custom-field.service.ts
  repositories/
  validators/
```

Reuse existing ticket, SLA, escalation, notification, attachment, RBAC
and audit services.

# 31. Recommended UI Navigation

## Administrator

``` text
Dashboard
Workflow Management
 ├── Workflows
 ├── Workflow Designer
 ├── Workflow Templates
 ├── Workflow Versions
 └── Workflow Execution Monitor
Business Rules
 ├── Rules
 └── Rule Execution History
Approvals
 ├── Approval Policies
 └── Approval History
Ticket Forms
 ├── Forms
 └── Custom Fields
Reports
Settings
```

## Support Manager

``` text
Dashboard
Tickets
 ├── Queue
 ├── At Risk
 └── My Group
Approvals
 ├── Pending Approvals
 └── Approval History
Workflow Monitor
Reports
```

## Support Engineer

``` text
My Tickets
Ticket Details
 ├── Available Actions
 ├── Workflow Progress
 ├── Approval Requests
 └── History
My Approvals
Notifications
```

## Customer

``` text
Dashboard
Tickets
 ├── My Tickets
 └── Create Ticket
Approvals / Confirmations
Notifications
Profile
```

# 32. Delivery Plan

Phase 3 is delivered in three increments. Phase 3A is the prerequisite for
3B and 3C.

## Phase 3A --- Foundation and Default Workflow

-   Event/outbox foundation and idempotent consumers
-   Ticket version field and optimistic concurrency
-   Workflow schema, versions, states, transitions and resolver
-   Seeded Global Default Workflow replacing `statusTransitions.ts`
-   Runtime, transition validation, history and version pinning
-   SLA pause, resume and completion integration
-   MySQL, MSSQL and PostgreSQL compatibility
-   Existing-ticket migration and reconciliation
-   List/form-based designer for vendor administrators, with an optional
    read-only graph view
-   Permissions and basic monitoring
-   Auto-close of resolved tickets

## Phase 3B --- Approvals and Assignment

-   Approval policies, sequential and parallel approvals, delegation
-   Due dates, reminders and expiry with explicit calendar basis
-   Assignment and routing rules, fallback queues, deterministic priority
-   Customer portal approval and confirmation actions
-   Cross-customer approval inbox index
-   Linked tickets (parent/child and related)

## Phase 3C --- Business Rules, Forms and Custom Fields

-   Event-triggered rule engine and safe action catalogue
-   Custom fields, conditional behaviour and configurable forms
-   Rule execution history, retries and operational monitoring
-   Cross-customer workflow monitor index
-   Priority matrix with impact and urgency
-   Additional reporting and hardening

A full drag-and-drop graph editor is a later enhancement, not a release
dependency. A detailed sprint plan and effort estimate follow technical
design.

# 33. Definition of Done

Phase 3 is complete when:

-   Workflow configuration and designer are available to authorized
    administrators.
-   Workflow validation and versioning are implemented.
-   Tickets resolve to the correct workflow.
-   Workflow transitions are enforced by backend services.
-   Approval workflows function and are auditable.
-   Business rules execute safely and deterministically.
-   Assignment and routing rules work with fallback handling.
-   Conditional fields and configurable forms work.
-   Phase 2 SLA and escalation services are integrated without
    duplicated logic.
-   Workflow history and execution monitoring are available.
-   RBAC and customer data isolation are verified.
-   Automated tests and regression tests pass.
-   Security and performance testing are completed.
-   UAT is signed off.
-   Production deployment, backup and restore checks are completed.
-   Administrator, support and customer documentation is available.

# 34. Phase 3 Product Outcome

``` text
Customer creates ticket
          |
          v
Workflow is resolved and started
          |
          v
Business rules evaluate ticket
          |
          v
Ticket routed to correct support group
          |
          v
Support processes ticket through permitted states
          |
          +---- Conditional information / approval
          |
          +---- SLA warning or breach event
          |
          v
Resolution and customer verification
          |
          v
Ticket closed through permitted transition
          |
          v
Complete workflow, approval and audit history
```

**Phase 3 product statement:**

> ProzentCare Phase 3 provides configurable workflows, controlled status
> transitions, approval management, automatic assignment, conditional
> ticket forms and a secure business rules engine. It enables
> organizations to standardize and automate their support processes
> while preserving the SLA, escalation, security and audit controls
> established in the earlier phases.

# 35. Roadmap After Phase 3

The existing product roadmap remains:

-   **Phase 4 --- Advanced Analytics:** executive dashboards, SLA
    analytics, customer/application/team trends, MTTR, first response
    and advanced aging.
-   **Phase 5 --- Integrations:** email-to-ticket, Teams/Slack,
    webhooks, REST integrations and external ticketing systems.
-   **Phase 6 --- Knowledge Base:** articles, FAQs, known issues,
    suggested solutions and customer self-service.
-   **Phase 7 --- ITSM:** incident, problem, change, service request and
    service catalogue.
-   **Phase 8 --- Automation:** scheduled actions, advanced automation
    and external automation.
-   **Phase 9 --- AI:** classification, priority/severity suggestions,
    duplicate detection, summarization, troubleshooting and root-cause
    assistance.
-   **Phase 10 --- Enterprise:** CMDB, asset/vendor/contract management,
    SSO/SAML/LDAP, multi-language and advanced enterprise capabilities.

------------------------------------------------------------------------

# 36. Document Control

| Version | Change |
|---|---|
| 1.0 | Initial baseline |
| 1.1 | Added binding architecture decisions after review against the Phase 1 and 2 code |
| 1.2 | Merged those decisions into the body. Completed the default workflow table, kept administrator-added statuses working, defined who may perform automatic and customer transitions, made approvals block transitions without changing status, set workflow precedence weights, added missing workflow scope fields, corrected the capacity target and grouped acceptance criteria by increment |
| 1.3 | Listed the existing SLA triggers including the new cycle on reopen, moved assigned tickets to Assigned, and stopped routing rules lowering an escalated ticket's support level |
| 1.4 | Added auto-close, linked tickets and the priority matrix, and made approvals reusable beyond tickets |

Version 1.4 supersedes earlier versions.

------------------------------------------------------------------------

**End of Document**
