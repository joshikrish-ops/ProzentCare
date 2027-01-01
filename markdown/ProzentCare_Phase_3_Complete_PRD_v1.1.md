# ProzentCare --- Phase 3 Product Requirements Document

## Workflow Management & Business Rules Engine

**Product:** ProzentCare\
**Phase:** Phase 3 --- Workflow Management & Business Rules\
**Version:** 1.1\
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
existing SLA pause/resume service according to the configured Phase 2
policy. - A workflow transition to `RESOLVED` invokes the existing SLA
completion behaviour. - An SLA breach event may trigger a workflow
action or notification. - An escalation action remains owned by the
Phase 2 escalation service.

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

-   View workflow history for the customer's tickets.
-   Submit approvals or confirmations when explicitly designated.
-   Manage customer users and permitted customer-portal functions already
    supported by the portal.
-   Cannot create, edit, publish or configure workflows, forms, routing
    rules or business rules.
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
-   Preview the workflow graph.
-   Save as draft.
-   Publish a new version.
-   Activate or deactivate a workflow.
-   Clone an existing workflow.

## 7.3 Workflow State Types

Initial supported types:

-   `INITIAL`
-   `STANDARD`
-   `WAITING`
-   `APPROVAL`
-   `RESOLUTION`
-   `CLOSED`
-   `CANCELLED`

A state type is descriptive and does not replace the configured status
identifier.

## 7.4 Example Workflow

``` text
New
 |
 v
Open
 |
 +---- Insufficient information ----> Pending Customer
 |                                      |
 |                                      +---- Customer responds ----+
 |                                                                 |
 +<----------------------------------------------------------------+
 |
 v
Assigned
 |
 v
In Progress
 |
 +---- Approval required ----> Pending Vendor
 |                                  |
 |                                  +---- Approved ----+
 |                                  |                  |
 |                                  +---- Rejected ----+--> IN_PROGRESS
 |
 v
Resolved
 |
 v
Closed
 |
 +---- Not accepted ----> Reopened -> Assigned or In Progress
 |
 v
CLOSED
```

This is an illustrative template. Actual states and transitions must be
configurable.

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
Application module, Ticket type, Category, Priority or Severity. The
resolver evaluates every supported selector consistently, including
Application + Category and Priority/Severity when configured.

## 8.2 Workflow Precedence

The resolver shall use deterministic specificity scoring across all
configured selectors (Customer, Application, Module, Ticket Type,
Category, Priority and Severity). A more specific matching scope wins.
If two active definitions have equal specificity and overlap, publishing
is blocked as ambiguous. The exact tie-break order must be implemented
as a documented, unit-tested resolver contract; it must not depend on
record creation order.

The resolver must detect ambiguous matches. Two active workflows with
the same effective precedence and overlapping scope must not be
permitted.

## 8.3 Workflow Snapshot

When a ticket starts a workflow instance, the system must retain: -
Workflow ID - Workflow version ID - Selected scope and matching
attributes - Initial state - Start timestamp - Relevant configuration
snapshot or immutable version reference

Publishing a new workflow version must not silently alter existing
workflow instances.

## 8.4 No Matching Workflow

The seeded Global Default Workflow is always available and is the sole
fallback. It represents the existing Phase 1 transition behaviour. The
application must not maintain a second hard-coded fallback lifecycle.
Every ticket must resolve to either a scoped published workflow or this
seeded default; resolution outcome is recorded.

# 9. Status Transition Rules

## 9.1 Configurable Rules

Administrators can define: - Which roles may perform a transition. -
Which support groups may perform a transition. - Required fields and
comments. - Required approvals. - Conditions based on ticket
attributes. - Whether the transition is available to customers. -
Whether the transition is automatic or user initiated.

## 9.2 Example Transition Matrix

  --------------------------------------------------------------------------
  From               To                 Permitted actor   Conditions
  ------------------ ------------------ ----------------- ------------------
  New                Open               Support           Ticket is valid

  Open               Assigned           Support Manager   Assignment target
                                                          selected

  Assigned           In Progress        Assignee /        Assignee is valid
                                        Support           

  IN_PROGRESS        Pending Customer   Support Engineer  Public
                                                          question/comment
                                                          required

  Pending Customer   IN_PROGRESS        Support /         Customer response
                                        Customer event    received or
                                                          authorized action

  IN_PROGRESS        Pending Vendor   Support Engineer  Approval policy
                                                          applies

  Pending Vendor   In Progress        Approver /        Rejection or
                                        Support           changes requested

  Pending Vendor   Resolved           Approver /        Required approval
                                        Support           granted

  In Progress        Resolved           Support Engineer  Resolution details
                                                          supplied

  Resolved           Closed             Customer /        Verification or
                                        Support           closure rule
                                                          satisfied

  RESOLVED           REOPENED           Authorized actor  Reopen reason
                                                          required

  REOPENED           ASSIGNED           Support Manager   Assignment target
                                                          selected

  REOPENED           IN_PROGRESS        Authorized actor  Assignee is valid
  --------------------------------------------------------------------------

The matrix is an example only. Administrators define the actual matrix
per workflow.

## 9.3 System Status Compatibility

Every workflow state MUST reference an existing global `status_id`.
There is no workflow-specific status master and no separate status code
that can diverge from the ticket record. Global statuses are the source
of truth for tickets, SLA, dashboards, reports and integrations. A
workflow state may add workflow-specific behaviour, labels or guards,
but its `status_id` is mandatory and canonical.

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

-   Approval requests must be linked to a ticket and workflow instance.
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
-   Ticket source
-   Business hours
-   Existing assignee/group
-   Selected custom field values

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

## 11.5 Assignment Safeguards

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

## 12.5 Rule Evaluation

-   Evaluate rules on the configured event.
-   Evaluate in deterministic priority order.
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

  -----------------------------------------------------------------------
  Workflow event/action               Expected Phase 2 behaviour
  ----------------------------------- -----------------------------------
  Enter configured Pending Customer   Pause Resolution SLA if the active
  state                               policy says so

  Exit Pending Customer state         Resume Resolution SLA if applicable

  Enter configured Pending Vendor     Apply configured SLA pause
  state                               behaviour

  Transition to Resolved              Complete Resolution SLA through the
                                      existing service

  SLA warning                         Allow configured workflow
                                      rule/notification action

  SLA breach                          Allow configured workflow action;
                                      retain Phase 2 breach as source of
                                      truth

  Escalation completed                Update workflow context if
                                      configured; do not reset SLA
  -----------------------------------------------------------------------

All SLA side effects must be idempotent. Workflow retries must not
create duplicate SLA events or pause records.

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
ticket_type_id
category_id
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

-   Foreign keys and indexes must be defined.
-   Tenant/customer scope must be enforced.
-   Workflow version references must remain valid.
-   Runtime history must not be deleted when a definition is archived.
-   Use transactions for state changes and related workflow records.
-   Use an outbox/event pattern or equivalent reliable mechanism for
    external side effects.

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
GET    /workflows/:id/states
POST   /workflows/:id/states
PUT    /workflows/:id/states/:stateId
DELETE /workflows/:id/states/:stateId

GET    /workflows/:id/transitions
POST   /workflows/:id/transitions
PUT    /workflows/:id/transitions/:transitionId
DELETE /workflows/:id/transitions/:transitionId
```

## 23.3 Ticket Workflow APIs

``` http
GET  /tickets/:ticketId/workflow
GET  /tickets/:ticketId/workflow/history
GET  /tickets/:ticketId/workflow/available-transitions
POST /tickets/:ticketId/workflow/transition
POST /tickets/:ticketId/workflow/override
```

The transition endpoint must revalidate current state, permissions,
guards and required data on the server.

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

-   Initial capacity target: 100 active tenants, 100,000 tickets per
    tenant, 1,000,000 ticket records overall, and 50 concurrent workflow
    transition requests per tenant. Architecture must permit these values
    to be raised through capacity testing.
-   Separate runtime execution from workflow configuration.
-   Support background workers for asynchronous actions.
-   Avoid loading full execution history for routine ticket views.

## 25.4 Usability

-   Designer must provide clear validation messages.
-   Workflow graph must be readable and navigable.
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
`APPROVAL_ALREADY_DECIDED` - `APPROVER_NOT_AUTHORIZED` -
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

Phase 3 is acceptable when:

## Workflow Designer

-   Administrators can create, edit, clone and validate workflows.
-   States and transitions can be configured.
-   Invalid workflow definitions cannot be published.
-   Published versions are immutable.
-   Active workflow scope conflicts are prevented.

## Runtime

-   A ticket resolves to the correct workflow.
-   Workflow instances are created and linked to tickets.
-   Only valid transitions are available.
-   Backend APIs reject unauthorized or invalid transitions.
-   Workflow history is complete and accurate.
-   Existing tickets retain their workflow version.

## Approvals

-   Sequential and parallel approval paths work.
-   Only authorized approvers can decide.
-   Approve, reject and request-changes outcomes work.
-   Approval reminders and expiry actions work when configured.
-   Decisions and delegation are fully audited.

## Business Rules

-   Rules execute for supported trigger events.
-   Conditions and operators work correctly.
-   Actions execute in deterministic priority order.
-   Rule loops and duplicate execution are prevented.
-   Failures are logged and safely handled.

## Assignment

-   Rules can route tickets to valid groups/users.
-   Inactive or unauthorized targets are rejected.
-   No-match cases enter the configured fallback queue.
-   Assignment history is retained.

## Forms and Fields

-   Forms can be configured and versioned.
-   Conditional visibility and mandatory rules work.
-   Backend validation matches UI validation.
-   Existing values remain available after configuration changes.

## Phase 2 Integration

-   SLA pause/resume/completion is invoked correctly.
-   SLA warnings and breaches can trigger configured workflow rules.
-   Assignment and workflow transitions do not reset SLA timers.
-   No duplicate SLA events are generated.

## Security and Operations

-   RBAC is enforced for all new features.
-   Customer isolation is tested.
-   Internal data is not exposed to customer roles.
-   Audit records are generated.
-   Monitoring and reports are available.
-   Backup, restore and deployment checks are completed.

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
11. Ticket enters Pending Customer and the Phase 2 SLA service pauses
    the applicable timer.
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

Recommended implementation sequence:

  -------------------------------------------------------------------------
  Workstream              Scope                     Dependency
  ----------------------- ------------------------- -----------------------
  1\. Foundation          Workflow schema,          Phase 1 and Phase 2
                          versioning, resolver,     
                          permissions               

  2\. Workflow runtime    Instances, states,        Foundation
                          transitions, guards,      
                          history                   

  3\. Workflow designer   Graph editor,             Foundation
                          configuration and         
                          validation                

  4\. Approval engine     Approval steps,           Runtime
                          decisions, delegation,    
                          reminders                 

  5\. Business rules      Triggers, conditions,     Runtime
                          actions, execution safety 

  6\. Assignment rules    Group/user routing and    Business rules
                          fallback                  

  7\. Forms and fields    Form designer, custom     Foundation
                          fields, conditional       
                          behaviour                 

  8\. SLA integration     Pause/resume/completion   Runtime + Phase 2
                          and SLA event handling    

  9\. Monitoring          Execution logs,           Runtime
                          dashboards and reports    

  10\. Hardening          Security, performance,    All workstreams
                          regression, UAT and       
                          release                   
  -------------------------------------------------------------------------

A detailed sprint plan and effort estimate should be prepared after
technical design and confirmation of the existing Phase 1/Phase 2
implementation.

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

**End of Document**


# 36. Version 1.1 — Binding Architecture Decisions and Implementation Clarifications

This section is normative. Where any earlier section conflicts with this
section, Section 36 takes precedence. The code-level review findings have
been incorporated as implementation requirements rather than left as
open design suggestions.

## 36.1 Canonical Global Status Model

The application already uses one global status master. Phase 3 shall
continue to use it. Workflow states reference `status_id`; they do not
create independent status records. The currently seeded status set is:

- New
- Open
- Assigned
- In Progress
- Resolved
- Closed
- Pending Customer
- Pending Vendor
- Reopened
- Rejected
- Duplicate
- Cancelled

The example workflow and default transition model must use these seeded
statuses. New global statuses may be introduced only through a controlled
migration and compatibility review covering ticket APIs, reports,
dashboards, SLA rules, filters, integrations and existing data. Do not
introduce TRIAGE, PENDING_APPROVAL or CUSTOMER_VERIFICATION as workflow-
local statuses. `Pending Vendor` may represent an approval/vendor wait
when the business meaning matches; otherwise add a global status through
the controlled process.

The default lifecycle shall include, at minimum:

| From | To | Rule |
|---|---|---|
| New | Open | Valid ticket accepted into support queue |
| Open | Assigned | Valid support group/user assigned |
| Assigned | In Progress | Authorized assignee starts work |
| In Progress | Pending Customer | Public customer information requested |
| Pending Customer | In Progress | Customer reply received; automatic transition |
| In Progress | Pending Vendor | Vendor/approval dependency recorded |
| Pending Vendor | In Progress | Vendor response or approval rejection requiring work |
| Pending Vendor | Resolved | Required approval granted and resolution requirements met |
| In Progress | Resolved | Resolution summary and mandatory fields supplied |
| Resolved | Closed | Authorized confirmation/closure rule satisfied |
| Resolved | Reopened | Authorized reopen with reason |
| Reopened | Assigned | Support manager assigns ownership |
| Reopened | In Progress | Authorized reassignment/continuation when owner is valid |

The seeded default workflow is the implementation of the existing
`statusTransitions.ts` behaviour, migrated into the workflow engine. It
must replace—not run alongside—the legacy transition table. The table is
seeded as the global default workflow and is maintained through the same
workflow engine after migration. Admin-added global statuses do not
become automatically transitionable; transitions must be explicitly
configured and validated.

## 36.2 Reopen and Customer Reply Behaviour

A resolved ticket must not transition directly to In Progress when
reopened. The required path is `Resolved -> Reopened -> Assigned` or
`Resolved -> Reopened -> In Progress`, with a mandatory reopen reason
and the existing permission check. The target path depends on whether a
valid assignee exists and the actor's authority.

A customer reply to a ticket in `Pending Customer` shall automatically
move the ticket to `In Progress` through the workflow transition service.
The event must be idempotent. The customer comment itself remains a
comment; it does not independently mutate status outside the transition
service. The applicable SLA timer resumes using the existing Phase 2
service and configured global status flags/overrides.

## 36.3 SLA Behaviour and Phase 2 Ownership

Global status master flags for response-SLA pause and resolution-SLA
pause are the default. A workflow state may optionally override either
flag; NULL means inherit the global status setting. The two timers must
be evaluated independently. Current seeded statuses do not have pause
flags enabled; therefore Phase 3 must not assume that Pending Customer
or Pending Vendor pauses either timer until the relevant global flags
are configured or a workflow override is explicitly published.

Phase 3 calls Phase 2 SLA services for pause, resume and completion. A
rule-driven priority or severity change does not start a new SLA cycle,
reset elapsed time or recalculate an existing SLA instance in Phase 3.
Existing Phase 2 behaviour remains authoritative. Phase 3 must not
re-implement or duplicate Phase 2 escalation and notification triggers.
An SLA warning/breach may be consumed as an event, but only the Phase 2
escalation service owns escalation execution.

## 36.4 Permissions and Customer Portal Boundary

The customer portal currently supports two fixed roles: Customer Admin
and Customer User. Phase 3 shall not assume a configurable customer-side
permission administration screen or new portal role-management model.

Workflow, form, business-rule, assignment-rule and transition
configuration are vendor-side administrative capabilities. Customer
portal users may perform only explicitly exposed ticket actions, provide
requested information, and approve/confirm when assigned as an
authorized customer approver. Customer Admin and Customer User do not
configure workflows or rules.

Every transition must satisfy BOTH controls:

1. Existing ticket permission checks (including resolve, close, reopen
   and update permissions); and
2. The active workflow transition's actor/group/guard rules.

Neither control can grant an action denied by the other. Administrative
overrides do not bypass mandatory permissions. An override cannot skip
an approval, required resolution summary, required fields or other
mandatory control unless a separately defined, explicitly authorized
exception is configured and fully audited. Default behaviour is that
these controls cannot be bypassed.

## 36.5 Event and Outbox Foundation

The current implementation uses direct service-to-service calls and
does not yet have a domain event/outbox framework. Phase 3 must not
assume that event infrastructure already exists. Workstream 3A shall
introduce a transactional outbox foundation before event-driven workflow
rules are enabled.

Minimum requirements:

- Persist an outbox event in the same database transaction as the
  originating ticket/workflow change wherever both records share a
  database.
- Use stable event IDs, tenant/customer scope, aggregate ID, event type,
  schema version, occurrence timestamp and correlation ID.
- Provide at-least-once delivery with idempotent consumers and bounded
  retry/backoff.
- Record delivery status, attempts, last error and next retry time.
- Reuse/extend the existing email retry queue only for email delivery;
  do not treat it as a general-purpose domain event outbox.
- Ensure a failed notification or asynchronous action cannot roll back a
  committed ticket transition.
- Prevent duplicate execution of business rules and side effects using
  event ID + rule/version idempotency keys.

Direct synchronous service calls may remain for operations requiring an
immediate response, but event subscribers must use the outbox mechanism.

## 36.6 Ticket Versioning and Concurrency

Add an integer `version` (or equivalent row-version token) to the ticket
runtime record. Every state-changing update increments it atomically.
Transition APIs must accept the expected version or equivalent
concurrency token. If the stored version has changed, reject the request
with a conflict response and return a safe refresh/retry instruction.

The ticket update, workflow instance state update and transition history
write must be committed atomically within the customer database
transaction. Duplicate or stale transition requests must not create
multiple history rows, approvals or notifications.

## 36.7 Multi-Database and Tenant Architecture

Support MySQL, MSSQL and PostgreSQL in database migrations, repository
implementation, SQL compatibility testing and CI test coverage. Avoid
vendor-specific SQL in shared services unless isolated behind a database
adapter. MSSQL support is a first-class compatibility requirement, not a
future assumption.

Workflow definitions/configuration are stored in the master database.
Ticket workflow runtime records, transition history and ticket-linked
approval/runtime records are stored in the relevant customer database.
There are no cross-database foreign keys and no distributed transaction
assumption between master and customer databases.

Any cross-customer operational queue, approval inbox, monitoring view or
aggregate report must use a master-database index/projection (similar to
the existing ticket index approach). The projection is not the source of
truth; customer database records remain authoritative. Projection
updates must be retryable and reconciled.

## 36.8 Background Processing Model

The current background timers execute within one designated server
process. Phase 3 technical design must explicitly decide whether this
model is retained for initial release or whether a dedicated worker
process is introduced. The selected model must guarantee single-owner
execution or distributed locking, survive process restart, prevent
concurrent duplicate runs and support retry/recovery.

Approval reminders, approval expiry, scheduled workflow actions,
outbox delivery and rule retries must not rely solely on an in-memory
`setTimeout` or process-local timer. Due work must be persisted in the
appropriate database and recoverable after restart. If the designated
server-process model is retained, document its single-instance
assumption, operational monitoring and failover/recovery procedure.

## 36.9 Workflow Definition Storage and Draft APIs

Normalized workflow version, state and transition records are the
executable source of truth. Do not persist a second authoritative JSON
workflow definition alongside those records. A JSON export or compiled
cache is permitted only if generated from normalized records and safely
rebuildable.

All designer mutations target a draft version. Draft state/transition
APIs require `workflow_version_id`; published versions are immutable.
Publishing validates references, transition reachability, initial and
terminal state rules, status IDs, permission constraints, scope
collisions and all referenced approval/rule/form versions. Publishing
creates a new immutable version; active instances remain pinned to the
version with which they started.

## 36.10 Workflow Selection Completeness

Workflow scope matching must include all fields offered in the designer:
Customer, Application, Module, Ticket Type, Category, Priority and
Severity. The precedence resolver must not omit Application + Category
or Priority/Severity combinations. Scope matching and tie-breaking must
be deterministic, documented and covered by automated tests. Ambiguous
overlapping active definitions must be rejected at publish time.

Ticket source is not currently a guaranteed ticket attribute. It must
not appear as a supported routing condition until a persisted, validated
source field is introduced through a separate schema/API change. The
initial rule condition catalog must use fields that demonstrably exist
in the ticket model.

## 36.11 Approval and Assignment Timing

Approval due dates and reminder schedules must explicitly select a
calendar basis:

- Elapsed hours (24x7); or
- Business hours using a named Phase 2 business calendar.

The selected calendar ID/version, timezone, due timestamp and reminder
schedule must be snapshotted when the approval instance is created.
Changes to a calendar must not silently recalculate existing approval
deadlines. Assignment rules that evaluate business hours must reference
the same explicit calendar/timezone model. Do not use an undefined
system-wide notion of business hours.

## 36.12 Rule Precedence and Side-Effect Ownership

Rule conditions and actions must cover every advertised selection field,
including Application and Category, as well as Priority and Severity.
Rule execution order is explicit: event priority, rule priority, then
stable rule ID as a final deterministic tie-break. A rule execution
must be idempotent and bounded. Rules must not recursively invoke
unbounded rules or directly mutate database tables.

Phase 2 escalation and notification triggers remain owned by Phase 2.
Phase 3 rules may request supported Phase 2 actions through service
interfaces, but must not independently create duplicate escalation
records or send duplicate escalation notifications. Existing Phase 2
rule triggers must be reused or migrated, not duplicated.

## 36.13 Existing Ticket Migration

At deployment, tickets already open or in progress must be assigned a
workflow instance using the seeded Global Default Workflow unless an
explicitly matching published workflow is selected by the resolver.
The initial workflow state is resolved from the ticket's current global
`status_id`; do not reset the ticket status or replay historical
transitions. If the status cannot be mapped to a valid state, migration
must place the ticket in a controlled exception queue for administrator
reconciliation. Migration is idempotent, resumable and produces a
reconciliation report. Closed tickets may remain without an active
workflow instance unless reporting/history requirements require a
read-only migrated instance.

## 36.14 UI Scope and Designer Delivery

The first release designer is list/form-based. Administrators create a
workflow, add states by selecting global statuses, configure transitions
in a tabular editor, define guards and validate/publish. A visual graph
viewer may be included for read-only visualization if practical. A
full drag-and-drop graph editor is deferred until a later increment and
must not block Phase 3A delivery.

Customer portal UI remains limited to ticket actions, customer replies,
and assigned approval/confirmation actions. Vendor-side administration
screens own configuration.

## 36.15 Phase 3 Delivery Split

Phase 3 is delivered in three controlled increments:

### Phase 3A — Foundation and Default Workflow

- Event/outbox foundation and idempotent event consumers.
- Ticket optimistic concurrency/version field.
- Workflow schema, normalized versions/states/transitions and resolver.
- Seeded Global Default Workflow replacing the legacy hard-coded
  `statusTransitions.ts` engine.
- Workflow runtime, transition validation, transition history and
  workflow version pinning.
- MySQL, MSSQL and PostgreSQL migration/repository compatibility.
- Existing-ticket migration and reconciliation utility.
- List/form-based vendor administrator workflow designer.
- Permission enforcement and basic monitoring.

### Phase 3B — Approvals and Assignment

- Approval policies, sequential/parallel approval instances and
  decisions.
- Delegation/reassignment with audit.
- Approval due dates, reminders and expiry using explicit calendar
  semantics.
- Assignment/routing rules, fallback queues and deterministic priority.
- Customer portal approval/confirmation actions within the fixed roles.
- Cross-customer approval inbox projection in the master database.

### Phase 3C — Business Rules, Forms and Custom Fields

- Event-triggered business rule engine and safe action catalog.
- Conditional fields, field validation and configurable ticket forms.
- Rule execution history, retry handling and operational monitoring.
- Cross-customer workflow monitor/index projections.
- Additional reporting and hardening.

Each increment requires its own acceptance sign-off and regression
suite. Phase 3A is the prerequisite for 3B and 3C. A full visual graph
editor is a later enhancement, not a release dependency.

## 36.16 Numeric Non-Functional Targets

The performance targets in Section 25 are initial engineering targets,
not a claim about current production capacity. Validate with a repeatable
load profile and publish measured throughput, p95/p99 latency, database
utilization and worker backlog. Dashboard and monitoring queries must
use pagination and appropriate indexes. Asynchronous side effects must
not extend the synchronous ticket transition response beyond the stated
target unless the action is explicitly synchronous by design.

## 36.17 Acceptance Additions

- All workflow states reference valid global `status_id` values.
- Seeded default workflow reproduces approved legacy transition
  behaviour, and no parallel legacy transition engine remains active.
- Reopen follows Resolved -> Reopened -> Assigned/In Progress.
- Customer reply automatically transitions Pending Customer -> In
  Progress exactly once and invokes Phase 2 SLA resume behaviour.
- Global status pause flags are honoured, with optional per-workflow
  overrides; both SLA timers are tested independently.
- Priority/severity rule updates do not create a new SLA cycle.
- Existing ticket permissions and workflow transition rules are both
  enforced.
- Customer portal roles cannot configure workflows or business rules.
- Outbox delivery and rule execution are idempotent and recoverable.
- Stale concurrent transition requests are rejected using ticket
  versioning.
- Workflow APIs mutate draft versions only.
- Workflow definitions are tenant-safe across master/customer DB
  boundaries and MySQL/MSSQL/PostgreSQL.
- Existing open tickets are migrated without status reset or history
  replay.
- Phase 2 escalation/notification logic is not duplicated.

---

**Document control:** Version 1.1 supersedes Version 1.0. This document
is the revised functional and technical baseline for Phase 3 planning.
