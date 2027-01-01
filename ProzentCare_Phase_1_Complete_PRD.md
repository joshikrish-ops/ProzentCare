# ProzentCare — Phase 1 Product Requirements Document (PRD)

**Product:** ProzentCare  
**Phase:** Phase 1 — Core Ticket Management  
**Version:** 1.0  
**Status:** Development Baseline  
**Technology:** React.js + Node.js/TypeScript + MySQL/PostgreSQL

## 1. Product Vision

ProzentCare is a configurable customer support and ticket management platform. Customers can report defects, incidents, service requests, questions, and enhancement requests against one or more applications. Support teams can receive, assign, investigate, communicate, resolve, and close tickets.

**Product principle:** Simple for the customer. Powerful for the support team. Configurable for the administrator. Extensible for the future.

## 2. Phase 1 Objective

Phase 1 must provide a production-usable core platform where:

1. Users can securely log in.
2. Customers can select an application and create tickets.
3. The system generates a unique ticket number.
4. Support users can receive and view tickets.
5. Support can assign and reassign tickets.
6. Engineers can investigate and update tickets.
7. Customers and support can communicate.
8. Support can add private internal notes.
9. Evidence can be attached.
10. Tickets can be resolved, verified, closed, and reopened.
11. Dashboards and basic reports are available.
12. RBAC and customer data isolation are enforced.
13. Important actions are audited.
14. Email and in-app notifications are supported.

## 3. Scope

### In Scope

- Authentication
- User management
- Customer organization management
- RBAC and permissions
- Application management
- Application module management
- Ticket types
- Categories
- Priorities
- Severity
- Statuses
- Customer portal
- Support portal
- Ticket creation and processing
- Assignment/reassignment
- Public comments
- Internal notes
- Attachments
- Ticket history
- Search and filtering
- Customer dashboard
- Support dashboard
- Basic reports
- Email notifications
- In-app notifications
- Audit trail
- Basic administration

### Out of Scope

- SLA engine/countdown
- SLA breach management
- L1/L2/L3 escalation engine
- Workflow designer
- Business rules engine
- Email-to-ticket
- Knowledge base
- AI capabilities
- CMDB/assets
- Incident/problem/change management
- Service catalog
- Advanced ITSM
- Teams/Slack integrations
- Advanced automation
- Predictive analytics
- SSO/SAML/LDAP
- Advanced MFA
- Multi-region architecture

## 4. End-to-End Flow

```text
Customer Login
      |
      v
Customer Dashboard
      |
      v
Select Application
      |
      v
Create Ticket
      |
      v
PC-000001
      |
      v
Support Queue
      |
      v
Assign Engineer
      |
      v
Investigate
      |
      +---- Public Comments <----> Customer
      |
      +---- Internal Notes
      |
      v
Resolve
      |
      v
Customer Verification
      |
      +---- Reopen if required
      |
      v
Close
```

## 5. User Roles

### Super Administrator

System-wide administration.

- Manage customers
- Manage users
- Manage roles and permissions
- Manage applications/modules
- Manage ticket configuration
- View all tickets
- View reports
- View audit logs
- Manage system settings

### Customer Administrator

- Manage customer users
- Create/view customer tickets
- Comment
- Upload attachments
- Reopen eligible tickets
- View customer dashboard/reports

### Customer User

- Create tickets
- View authorized tickets
- Add public comments
- Upload evidence
- View history
- Reopen eligible tickets

### Support Manager

- View support queue
- Assign/reassign tickets
- Monitor workload
- Update tickets
- Add comments/internal notes
- Resolve/close/reopen
- View reports

### Support Engineer

- View assigned/authorized tickets
- Investigate
- Update tickets
- Add public comments
- Add internal notes
- Upload evidence
- Resolve tickets

### Read-Only User

View authorized data without modification.

## 6. Role/Permission Matrix

| Function | Super Admin | Customer Admin | Customer User | Support Manager | Support Engineer | Read Only |
|---|---|---|---|---|---|---|
| Login | Yes | Yes | Yes | Yes | Yes | Yes |
| Dashboard | Yes | Yes | Yes | Yes | Yes | Yes |
| Create Ticket | Yes | Yes | Yes | Optional | Optional | No |
| View Tickets | All | Customer | Authorized | All | Authorized | Authorized |
| Update Ticket | Yes | Limited | Limited | Yes | Yes | No |
| Assign/Reassign | Yes | No | No | Yes | No | No |
| Public Comment | Yes | Yes | Yes | Yes | Yes | No |
| Internal Note | Yes | No | No | Yes | Yes | No |
| Attachments | Yes | Yes | Yes | Yes | Yes | No |
| Resolve | Yes | No | No | Yes | Yes | No |
| Close | Yes | Limited | Limited | Yes | Optional | No |
| Reopen | Yes | Yes | Yes | Yes | Yes | No |
| User Management | Yes | Customer users | No | No | No | No |
| Customer Management | Yes | No | No | No | No | No |
| Application Management | Yes | No | No | No | No | No |
| Configuration | Yes | No | No | No | No | No |
| Reports | Yes | Customer | Customer | Yes | Limited | Yes |
| Audit Logs | Yes | No | No | Limited | No | No |

Permissions must be database-driven and enforced by the backend.

## 7. Authentication

### Phase 1

- Email/password login
- Secure password hashing using Argon2 or bcrypt
- JWT/access token
- Refresh token where required
- Logout
- Forgot password
- Reset password
- Token expiration
- Account lock after repeated failures
- Active/inactive/locked account handling

### Future

SSO, Azure AD, SAML, LDAP, OAuth, MFA.

## 8. Customer Management

### Customer Fields

- ID
- Customer Code
- Name
- Description
- Contact Name
- Contact Email
- Contact Phone
- Address
- Status
- Created Date
- Updated Date

### Functions

Create, view, edit, activate/deactivate, search, manage users, view customer tickets.

## 9. User Management

### Fields

- ID
- Customer ID
- First Name
- Last Name
- Email
- Password Hash
- Role
- Status
- Last Login
- Created Date
- Updated Date

### Statuses

- Active
- Inactive
- Locked
- Pending

## 10. Application Management

Applications must be configurable. Initial examples:

- Prozent
- Prozento

The design must allow any future customer application.

### Fields

- Application ID
- Application Code
- Name
- Description
- Version
- Logo
- Owner
- Status
- Created Date
- Updated Date

### Functions

Add, edit, activate/deactivate, view, search, manage modules.

## 11. Application Modules

Each application can have its own modules.

Example:

```text
Prozent
 ├── Projects
 ├── Requirements
 ├── Test Management
 ├── Test Execution
 ├── Traceability
 ├── Risks
 └── Meetings

Prozento
 ├── Automation
 ├── Test Design
 ├── Execution
 ├── Reports
 └── Framework
```

Fields:

- Module ID
- Application ID
- Module Code
- Module Name
- Description
- Status
- Created Date
- Updated Date

## 12. Ticket Types

Configurable values:

1. Defect
2. Incident
3. Service Request
4. Enhancement
5. Question

## 13. Categories

Initial categories:

- Application
- Authentication
- UI
- API
- Database
- Performance
- Integration
- Report
- Configuration
- Deployment
- Security

Categories may be global or application-specific.

## 14. Priority

| Code | Priority | Meaning |
|---|---|---|
| P1 | Critical | Business/system critical |
| P2 | High | Major impact |
| P3 | Medium | Moderate impact |
| P4 | Low | Minor impact |

Priority must be configurable.

## 15. Severity

| Code | Severity |
|---|---|
| S1 | Critical |
| S2 | High |
| S3 | Medium |
| S4 | Low |
| S5 | Cosmetic |

Severity and priority are separate concepts.

## 16. Ticket Status

Initial lifecycle:

```text
New -> Open -> Assigned -> In Progress -> Resolved -> Closed
```

Optional statuses:

- Pending Customer
- Pending Vendor
- Reopened
- Rejected
- Duplicate
- Cancelled

Phase 1 can use controlled transitions; Phase 3 can introduce a workflow designer.

## 17. Ticket Numbering

Format:

```text
PC-000001
PC-000002
PC-000003
```

Rules:

- Backend-generated
- Globally unique
- Sequential
- Never reused
- Customer cannot choose the number
- Number format isolated for future changes

## 18. Ticket Creation

### Mandatory

- Application
- Ticket Type
- Summary
- Description
- Priority
- Severity

### Recommended

- Module
- Category
- Expected Result
- Actual Result
- Steps to Reproduce
- Application Version
- Environment
- Browser
- Operating System
- Device
- Business Impact
- Number of Users Affected
- Customer Reference
- Attachments

### Example

```text
Application: Prozent
Module: Test Management
Type: Defect
Priority: P2
Severity: S2
Summary: Test cases cannot be exported

Expected Result:
Test cases should export to Excel.

Actual Result:
Export returns an error.

Steps:
1. Login
2. Open Test Management
3. Select Test Cases
4. Click Export

Environment: Production
Version: 2.1.0
```

## 19. Ticket Processing

Support users can:

- View
- Edit permitted fields
- Assign
- Reassign
- Change status
- Change priority
- Change severity
- Add public comments
- Add internal notes
- Upload attachments
- Resolve
- Close
- Reopen

## 20. Assignment

Phase 1:

- Manual assignment
- Team assignment
- Engineer assignment
- Reassignment

Future:

- Round-robin
- Workload-based
- Skill-based
- Application-based
- Priority-based
- Automatic routing

## 21. Public Comments

Public comments are visible to authorized customer and support users.

Example:

```text
Support:
We have reproduced the issue and are investigating.

Customer:
The issue is still occurring for two users.
```

## 22. Internal Notes

Internal notes are vendor/support-only.

Example:

```text
Root cause appears to be an expired API token.
```

Internal notes must never be returned to customers through UI, API, email, notification, or exports. Backend authorization must enforce this.

## 23. Ticket History

Record:

- Creation
- Assignment/reassignment
- Status changes
- Priority/severity changes
- Comments
- Internal notes
- Attachments
- Resolution
- Closure
- Reopen

Example:

```text
10:00 Created
10:02 Assigned to Engineer A
10:15 In Progress
10:45 Public comment
11:10 Internal note
12:00 Attachment uploaded
14:00 Resolved
15:00 Reopened
```

## 24. Attachments

Supported types:

- PDF
- DOC/DOCX
- XLS/XLSX
- CSV
- TXT
- PNG/JPG/JPEG
- ZIP
- LOG

Features:

- Multiple upload
- Drag/drop
- Type validation
- Size validation
- Secure download
- Delete where permitted
- Metadata
- Audit/history

Use a storage abstraction so the implementation can later support S3, Azure Blob, or Google Cloud Storage.

## 25. Customer Portal

### Screens

1. Login
2. Dashboard
3. Create Ticket
4. My Tickets
5. Ticket Details
6. Profile
7. Notifications

### Dashboard KPIs

- Total
- Open
- In Progress
- Resolved
- Closed
- Reopened

Charts:

- Status
- Priority
- Severity
- Application
- Trend

Filters:

- Application
- Status
- Priority
- Severity
- Date Range

## 26. Support Portal

### Screens

1. Login
2. Dashboard
3. Ticket Queue
4. Ticket Details
5. My Tickets
6. Reports
7. Notifications
8. Profile

### Dashboard KPIs

- Total
- Unassigned
- My Tickets
- Critical
- High Priority
- Open
- In Progress
- Resolved
- Closed

Charts:

- Ticket Trend
- Priority
- Severity
- Application
- Engineer Workload
- Ticket Aging

## 27. Ticket Queue

Filters:

- Customer
- Application
- Module
- Status
- Priority
- Severity
- Ticket Type
- Assigned User
- Date Range
- Ticket Number
- Keyword

Recommended columns:

- Ticket Number
- Customer
- Application
- Summary
- Type
- Priority
- Severity
- Status
- Assigned To
- Created Date
- Updated Date

## 28. Ticket Details

Recommended sections:

```text
Ticket Header
Customer / Application / Module
Type / Category
Priority / Severity / Status

Summary
Description
Expected Result
Actual Result
Steps to Reproduce
Environment / Version

Attachments
Public Conversation
Internal Notes
Resolution
Activity / History
```

## 29. Search

### Global

Search:

- Ticket number
- Summary
- Description

### Advanced

Filter by:

- Customer
- Application
- Module
- Type
- Category
- Priority
- Severity
- Status
- Assigned user
- Created date
- Updated date

Use pagination, sorting, and indexed database fields.

## 30. Notifications

Events:

- Ticket created
- Assigned
- Reassigned
- Updated
- Comment added
- Status changed
- Resolved
- Closed
- Reopened
- Password reset

Phase 1 channels:

- Email
- In-app

Future:

- Teams
- Slack
- Webhooks
- SMS
- Push

## 31. Email Templates

Configurable templates:

- Ticket Created
- Ticket Assigned
- Ticket Reassigned
- Ticket Updated
- Comment Added
- Ticket Resolved
- Ticket Closed
- Ticket Reopened
- Password Reset

Variables:

```text
{{customerName}}
{{ticketNumber}}
{{ticketSummary}}
{{applicationName}}
{{ticketStatus}}
{{priority}}
{{severity}}
{{assignedEngineer}}
{{ticketUrl}}
{{comment}}
```

## 32. Basic Reports

- Ticket Summary
- Tickets by Customer
- Tickets by Application
- Tickets by Priority
- Tickets by Severity
- Tickets by Status
- Tickets by Engineer
- Ticket Aging

Filters:

- Date
- Customer
- Application
- Status
- Priority
- Severity

Export can be included where practical.

## 33. Audit Trail

Audit:

- Login/logout
- Ticket creation/update
- Assignment/reassignment
- Status changes
- Priority/severity changes
- Comments
- Internal notes
- Attachment upload/delete
- Resolution
- Closure
- Reopen
- User changes
- Configuration changes

Fields:

```text
Audit ID
User ID
Action
Entity Type
Entity ID
Old Value
New Value
Timestamp
IP Address
User Agent
```

## 34. RBAC Design

Example permissions:

```text
USER_VIEW
USER_CREATE
USER_UPDATE
USER_DELETE

CUSTOMER_VIEW
CUSTOMER_CREATE
CUSTOMER_UPDATE
CUSTOMER_DELETE

APPLICATION_VIEW
APPLICATION_CREATE
APPLICATION_UPDATE
APPLICATION_DELETE

TICKET_VIEW
TICKET_CREATE
TICKET_UPDATE
TICKET_ASSIGN
TICKET_REASSIGN
TICKET_RESOLVE
TICKET_CLOSE
TICKET_REOPEN

COMMENT_CREATE
INTERNAL_NOTE_CREATE

ATTACHMENT_VIEW
ATTACHMENT_CREATE
ATTACHMENT_DELETE

REPORT_VIEW
AUDIT_VIEW
ADMIN_ACCESS
```

Database relationship:

```text
Users -> Roles -> Permissions
```

Do not hardcode authorization rules only in React.

## 35. Customer Data Isolation

Every protected ticket request must validate:

```text
Authenticated User
       +
Role
       +
Permission
       +
Customer Ownership / Authorization
```

Example:

```text
Customer A -> only authorized Customer A tickets
Customer B -> only authorized Customer B tickets
```

Changing a ticket ID in the API must never allow cross-customer access.

## 36. Database Entities

```text
users
roles
permissions
role_permissions
customers
applications
application_modules
ticket_types
categories
priorities
severities
statuses
tickets
ticket_comments
ticket_attachments
ticket_history
notifications
email_templates
audit_logs
```

### tickets — Core Fields

```text
id
ticket_number
customer_id
application_id
module_id
ticket_type_id
category_id
priority_id
severity_id
status_id
created_by
assigned_to
summary
description
expected_result
actual_result
steps_to_reproduce
environment
version
browser
operating_system
device
business_impact
reference_number
resolution
created_at
updated_at
resolved_at
closed_at
```

### ticket_comments

```text
id
ticket_id
user_id
comment_type
comment_text
created_at
updated_at
```

`comment_type`:

```text
PUBLIC
INTERNAL
```

### ticket_attachments

```text
id
ticket_id
comment_id
uploaded_by
original_filename
stored_filename
storage_path
mime_type
file_size
created_at
```

### ticket_history

```text
id
ticket_id
user_id
action
field_name
old_value
new_value
created_at
```

## 37. Database Relationships

```text
Customer
 ├── Users
 └── Tickets
       ├── Application
       ├── Module
       ├── Ticket Type
       ├── Category
       ├── Priority
       ├── Severity
       ├── Status
       ├── Assigned User
       ├── Comments
       ├── Attachments
       └── History
```

## 38. API Standards

Base:

```text
/api/v1
```

Standards:

- REST
- JSON
- JWT
- HTTP status codes
- Pagination
- Filtering
- Sorting
- Consistent errors
- Server-side authorization
- Validation

## 39. Authentication APIs

```http
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/refresh
POST /api/v1/auth/forgot-password
POST /api/v1/auth/reset-password
GET  /api/v1/auth/me
```

## 40. User APIs

```http
GET    /api/v1/users
GET    /api/v1/users/:id
POST   /api/v1/users
PUT    /api/v1/users/:id
DELETE /api/v1/users/:id
POST   /api/v1/users/:id/activate
POST   /api/v1/users/:id/deactivate
POST   /api/v1/users/:id/reset-password
```

## 41. Customer APIs

```http
GET    /api/v1/customers
GET    /api/v1/customers/:id
POST   /api/v1/customers
PUT    /api/v1/customers/:id
DELETE /api/v1/customers/:id
GET    /api/v1/customers/:id/users
GET    /api/v1/customers/:id/tickets
```

## 42. Application APIs

```http
GET    /api/v1/applications
GET    /api/v1/applications/:id
POST   /api/v1/applications
PUT    /api/v1/applications/:id
DELETE /api/v1/applications/:id

GET    /api/v1/applications/:id/modules
POST   /api/v1/applications/:id/modules
PUT    /api/v1/modules/:id
DELETE /api/v1/modules/:id
```

## 43. Configuration APIs

```http
GET    /api/v1/ticket-types
POST   /api/v1/ticket-types
PUT    /api/v1/ticket-types/:id
DELETE /api/v1/ticket-types/:id

GET    /api/v1/categories
POST   /api/v1/categories
PUT    /api/v1/categories/:id
DELETE /api/v1/categories/:id

GET    /api/v1/priorities
POST   /api/v1/priorities
PUT    /api/v1/priorities/:id
DELETE /api/v1/priorities/:id

GET    /api/v1/severities
POST   /api/v1/severities
PUT    /api/v1/severities/:id
DELETE /api/v1/severities/:id

GET    /api/v1/statuses
POST   /api/v1/statuses
PUT    /api/v1/statuses/:id
DELETE /api/v1/statuses/:id
```

## 44. Ticket APIs

```http
GET    /api/v1/tickets
GET    /api/v1/tickets/:id
POST   /api/v1/tickets
PUT    /api/v1/tickets/:id
DELETE /api/v1/tickets/:id

POST   /api/v1/tickets/:id/assign
POST   /api/v1/tickets/:id/reassign
POST   /api/v1/tickets/:id/status
POST   /api/v1/tickets/:id/resolve
POST   /api/v1/tickets/:id/close
POST   /api/v1/tickets/:id/reopen

GET    /api/v1/tickets/:id/comments
POST   /api/v1/tickets/:id/comments

GET    /api/v1/tickets/:id/history
GET    /api/v1/tickets/:id/attachments
POST   /api/v1/tickets/:id/attachments
DELETE /api/v1/tickets/:id/attachments/:attachmentId
```

## 45. Dashboard APIs

```http
GET /api/v1/dashboard/customer
GET /api/v1/dashboard/customer/status
GET /api/v1/dashboard/customer/priority
GET /api/v1/dashboard/customer/application
GET /api/v1/dashboard/customer/trend

GET /api/v1/dashboard/support
GET /api/v1/dashboard/support/priority
GET /api/v1/dashboard/support/severity
GET /api/v1/dashboard/support/application
GET /api/v1/dashboard/support/workload
GET /api/v1/dashboard/support/aging
```

## 46. Notification APIs

```http
GET  /api/v1/notifications
POST /api/v1/notifications/:id/read
POST /api/v1/notifications/read-all
```

## 47. Report APIs

```http
GET /api/v1/reports/tickets
GET /api/v1/reports/customers
GET /api/v1/reports/applications
GET /api/v1/reports/priority
GET /api/v1/reports/severity
GET /api/v1/reports/engineers
GET /api/v1/reports/aging
```

## 48. Standard API Responses

Error:

```json
{
  "success": false,
  "error": {
    "code": "TICKET_NOT_FOUND",
    "message": "Ticket PC-000001 was not found."
  }
}
```

Success:

```json
{
  "success": true,
  "data": {
    "ticketNumber": "PC-000001"
  }
}
```

## 49. Backend Architecture

Recommended:

- Node.js
- TypeScript
- Express.js
- MySQL/PostgreSQL
- Prisma, TypeORM, or Sequelize
- JWT
- bcrypt or Argon2
- Nodemailer
- Multer
- Swagger/OpenAPI
- Pino/Winston

Structure:

```text
src/
 ├── config/
 ├── controllers/
 ├── services/
 ├── repositories/
 ├── routes/
 ├── middleware/
 ├── validators/
 ├── models/
 ├── types/
 ├── utils/
 └── app.ts
```

Business modules:

```text
auth
users
roles
permissions
customers
applications
configuration
tickets
comments
attachments
notifications
dashboard
reports
audit
```

Preferred flow:

```text
Controller -> Service -> Repository -> Database
```

## 50. Frontend Architecture

Recommended:

- React
- TypeScript
- React Router
- Axios
- Material UI or Ant Design
- React Hook Form
- Zod/Yup
- Recharts/Chart.js
- Zustand or Redux Toolkit

Structure:

```text
src/
 ├── components/
 ├── layouts/
 ├── pages/
 │    ├── auth/
 │    ├── customer/
 │    ├── support/
 │    └── admin/
 ├── modules/
 ├── services/
 ├── hooks/
 ├── store/
 ├── routes/
 ├── types/
 └── utils/
```

## 51. Security Requirements

Implement:

- HTTPS
- Secure password hashing
- JWT expiration
- Secure password reset
- RBAC
- Backend authorization
- Input validation
- SQL injection protection
- XSS protection
- Secure headers
- Rate limiting
- File validation
- File size limits
- Secure attachment storage
- Audit logging
- Safe error messages
- No secrets/passwords in logs

**Critical rule:** frontend visibility is not a security control. Every protected operation must be authorized by the backend.

## 52. Non-Functional Requirements

### Performance

- Normal API response: target < 2 seconds
- Dashboard: target < 3 seconds
- Ticket creation: target < 3 seconds excluding large uploads

### Availability

Target 99.5%+.

### Scalability

Design for multiple customers, multiple applications, thousands of users, and long-term growth to large ticket volumes.

### Browser Support

Current Chrome, Edge, Firefox, and Safari.

## 53. User Stories

### Authentication

- **US-001:** As a user, I want secure login.
- **US-002:** As a user, I want password reset.
- **US-003:** As an administrator, I want to deactivate users.

### Customer Management

- **US-004:** As a Super Admin, I want to create customers.
- **US-005:** As a Super Admin/Customer Admin, I want to manage authorized users.

### Application

- **US-006:** As an administrator, I want configurable applications.
- **US-007:** As an administrator, I want configurable application modules.

### Ticket Creation

- **US-008:** As a customer, I want to create a defect.
- **US-009:** As a customer, I want to attach evidence.
- **US-010:** As a customer, I want to select priority/severity.
- **US-011:** As a customer, I want a unique ticket number.

### Processing

- **US-012:** As support, I want to view incoming tickets.
- **US-013:** As support, I want to assign tickets.
- **US-014:** As support, I want to reassign tickets.
- **US-015:** As an engineer, I want to update status.
- **US-016:** As an engineer, I want private internal notes.
- **US-017:** As an engineer, I want customer communication.

### Resolution

- **US-018:** As an engineer, I want to resolve a ticket.
- **US-019:** As a customer, I want to verify resolution.
- **US-020:** As a customer, I want to reopen an unresolved issue.
- **US-021:** As support, I want to close verified tickets.

### Dashboard/Reporting

- **US-022:** As a customer, I want ticket statistics.
- **US-023:** As support management, I want critical/high-priority visibility.
- **US-024:** As support management, I want engineer workload.
- **US-028:** As a manager, I want ticket reports.
- **US-029:** As a manager, I want report filters.

### Notifications/Audit

- **US-025:** As a customer, I want ticket creation notification.
- **US-026:** As an engineer, I want assignment notification.
- **US-027:** As a customer, I want resolution notification.
- **US-030:** As an administrator, I want ticket changes audited.
- **US-031:** As an administrator, I want user/configuration changes audited.

## 54. Development Plan

### Sprint 1 — Foundation

- Repository
- React
- Node/TypeScript
- Database
- Environment configuration
- Logging
- Error handling
- API structure
- Base UI

### Sprint 2 — Authentication/RBAC

- Login/logout
- JWT
- Password hashing
- Reset
- Users
- Roles
- Permissions
- Authorization middleware

### Sprint 3 — Customer Management

- Customer CRUD
- Customer users
- Customer authorization
- Portal foundation

### Sprint 4 — Application/Configuration

- Applications
- Modules
- Ticket types
- Categories
- Priorities
- Severities
- Statuses

### Sprint 5 — Ticket Creation

- Customer dashboard
- Create ticket
- Number generation
- Validation
- Attachments
- Ticket list/details

### Sprint 6 — Processing

- Support dashboard
- Queue
- Assignment/reassignment
- Status
- Comments
- Internal notes
- Resolve/close/reopen

### Sprint 7 — Dashboards

- KPIs
- Charts
- Filters
- Aging
- Workload

### Sprint 8 — Notifications

- Email service
- Templates
- In-app notifications
- Event triggers

### Sprint 9 — Reports/Audit

- Reports
- Search
- Audit logs
- Export

### Sprint 10 — QA/Production

- Functional testing
- API testing
- RBAC testing
- Security testing
- Performance testing
- Cross-browser testing
- UAT
- Deployment
- Backup/restore
- Production release

## 55. Testing Strategy

### Functional

Authentication, customer/user management, configuration, ticket lifecycle, comments, attachments, notifications, dashboards, reports.

### RBAC

Verify every role, unauthorized 401/403 responses, customer isolation, internal-note privacy, and direct API access.

### API

Positive/negative, validation, auth, authorization, pagination, sorting, filtering, error handling.

### Security

SQL injection, XSS, IDOR/broken access control, malicious files, authentication attacks, token/session issues, rate limiting, sensitive-data exposure.

### Performance

Concurrent login, ticket creation, listing, search, dashboard, reports, attachment upload.

## 56. Definition of Done

A feature is complete only when:

- Requirement implemented
- UI completed
- API completed
- Database changes completed
- Validation completed
- RBAC completed
- Error handling completed
- Appropriate automated/manual tests completed
- Security checked
- Code reviewed
- Documentation updated
- Deployment verified
- UAT accepted

## 57. Acceptance Criteria

Phase 1 is accepted when:

1. Secure login works.
2. Customers can create tickets.
3. Unique PC ticket numbers are generated.
4. Applications/modules are configurable.
5. Ticket master data is configurable.
6. Customers can view authorized tickets.
7. Support can view incoming tickets.
8. Tickets can be assigned/reassigned.
9. Engineers can process tickets.
10. Public comments work.
11. Internal notes remain private.
12. Attachments work securely.
13. Ticket history is maintained.
14. Tickets can be resolved.
15. Customers can reopen eligible tickets.
16. Tickets can be closed.
17. Customer dashboard works.
18. Support dashboard works.
19. Reports work.
20. Notifications work.
21. RBAC works.
22. Customer isolation works.
23. Audit logging works.
24. Security testing is completed.
25. Backup/restore is validated.
26. UAT is completed.
27. Production deployment is successful.

## 58. Recommended Navigation

### Customer

```text
Dashboard
Tickets
 ├── My Tickets
 └── Create Ticket
Notifications
Profile
Logout
```

### Support

```text
Dashboard
Tickets
 ├── Queue
 ├── My Tickets
 └── All Tickets
Reports
Notifications
Profile
Logout
```

### Administrator

```text
Dashboard
Customers
Users
Roles & Permissions
Applications
 └── Modules
Configuration
 ├── Ticket Types
 ├── Categories
 ├── Priorities
 ├── Severities
 └── Statuses
Email Templates
Audit Logs
Reports
Logout
```

## 59. Future Roadmap

### Phase 2 — SLA and Escalation

- SLA policies
- Response/resolution SLA
- Countdown
- Business hours/holidays
- Warning thresholds
- SLA breach
- L1/L2/L3 escalation
- Escalation notifications
- SLA dashboards

### Phase 3 — Workflow and Business Rules

- Workflow designer
- Status transition rules
- Approval rules
- Assignment rules
- Conditional fields
- Business rules
- Automatic routing
- Custom ticket forms

### Phase 4 — Advanced Analytics

- Executive dashboard
- SLA analytics
- Team/customer/application trends
- MTTR
- First response
- Advanced aging

### Phase 5 — Integrations

- Email-to-ticket
- Teams
- Slack
- Webhooks
- REST integrations
- External ticketing integrations

### Phase 6 — Knowledge Base

- Knowledge articles
- FAQs
- Known issues
- Suggested solutions
- Self-service
- Article feedback

### Phase 7 — ITSM

- Incident
- Problem
- Change
- Service request
- Service catalog
- Approvals

### Phase 8 — Automation

- Automatic routing
- Scheduled actions
- Notification rules
- Workflow automation
- External automation

### Phase 9 — AI

- Ticket classification
- Priority/severity suggestion
- Duplicate detection
- Summarization
- Troubleshooting assistance
- Suggested solutions
- Similar-ticket search
- Root-cause assistance
- SLA breach prediction

### Phase 10 — Enterprise

- CMDB
- Asset management
- Vendor management
- Contracts
- SSO
- SAML
- LDAP
- Advanced MFA
- Multi-region
- Multi-language
- Enterprise integrations

## 60. Architecture Direction

Phase 1 should remain simple but must not block future modules.

```text
Customer Portal (React)
          |
          v
REST API (Node.js/TypeScript)
          |
   +------+-------+----------------+
   |              |                |
 Auth/RBAC   Ticket Service   Config Service
   |              |                |
 Users       Comments/Files   Applications
                  |
                  v
           Notification Service
                  |
                  v
          MySQL / PostgreSQL
```

Future services can include:

```text
SLA Engine
Workflow Engine
Automation Engine
AI Engine
Integration Engine
Knowledge Base
Analytics Engine
```

## 61. Final Phase 1 Scenario

```text
Customer logs in
   ↓
Selects Prozent / Test Management
   ↓
Creates defect
   ↓
System creates PC-000001
   ↓
Support receives ticket
   ↓
Manager assigns Engineer
   ↓
Engineer investigates
   ↓
Engineer communicates with customer
   ↓
Engineer resolves
   ↓
Customer verifies
   ↓
Ticket closed
   ↓
Complete history remains available for audit
```

## 62. Release Checklist

```text
[ ] Build successful
[ ] Database migration successful
[ ] Authentication tested
[ ] RBAC tested
[ ] Customer isolation tested
[ ] Ticket creation tested
[ ] Assignment tested
[ ] Processing tested
[ ] Comments tested
[ ] Internal notes tested
[ ] Attachments tested
[ ] Resolution tested
[ ] Closure tested
[ ] Reopen tested
[ ] Notifications tested
[ ] Dashboard tested
[ ] Reports tested
[ ] Audit tested
[ ] API security tested
[ ] UI security tested
[ ] Performance tested
[ ] Backup tested
[ ] Restore tested
[ ] UAT completed
[ ] Production deployment verified
```

## 63. Final Recommendation

Keep Phase 1 focused on the core support lifecycle:

```text
Create
  ↓
Assign
  ↓
Investigate
  ↓
Communicate
  ↓
Resolve
  ↓
Verify
  ↓
Close
```

Build the database model, REST APIs, RBAC, authorization, ticket history, event model, and configuration model correctly in Phase 1. These foundations will make SLA, escalation, workflow, automation, analytics, AI, and ITSM phases easier to implement.

> **ProzentCare provides a simple customer support experience for reporting and tracking issues, while giving support teams the control, visibility, communication, and auditability required to manage tickets effectively.**
