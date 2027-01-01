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

---

# 64. Detailed Ticket Field Requirements

The ticket form shall support a clear separation between core identification, business impact, technical evidence, and communication data.

## 64.1 Core Fields

- Ticket Number — system generated and read-only
- Customer — system derived from authenticated user
- Application
- Application Module
- Ticket Type
- Category
- Summary
- Description
- Priority
- Severity
- Status
- Created By
- Assigned Support Group, where configured
- Assigned Engineer

## 64.2 Technical Context

- Application Version
- Environment
- Browser
- Operating System
- Device
- API/endpoint reference, where applicable
- Database reference, where applicable
- Error message
- Log/reference information

## 64.3 Business Context

- Business Impact
- Number of Users Affected
- Business Process Affected
- Customer Reference
- Desired Resolution Date, where applicable

## 64.4 Resolution Fields

- Resolution Summary
- Root Cause, when available
- Corrective Action
- Workaround
- Resolution Version
- Resolved By
- Resolved Date
- Customer Verification Result
- Closure Reason

---

# 65. Ticket Validation Rules

The backend shall validate all ticket operations regardless of frontend validation.

## Creation Validation

1. Application must be active.
2. Ticket type must be active.
3. Summary must not be blank.
4. Description must not be blank.
5. Priority must be valid and active.
6. Severity must be valid and active.
7. Module, if supplied, must belong to the selected application.
8. Category, if application-specific, must belong to the selected application.
9. Attachment validation must occur before permanent storage.
10. Customer identity must be derived from the authenticated session and must not be trusted from arbitrary client input.

## Update Validation

- Only editable fields may be changed by the current role.
- Invalid status transitions must be rejected.
- Assignment must reference an active authorized support user/group.
- A ticket cannot be closed without satisfying configured closure conditions.
- A resolved ticket may be reopened only when the user's permission and ticket rules allow it.

---

# 66. Ticket Status Transition Rules

Phase 1 shall use controlled status transitions.

Recommended default transitions:

```text
New -> Open -> Assigned -> In Progress -> Resolved -> Closed
```

Additional transitions:

```text
In Progress -> Pending Customer
Pending Customer -> In Progress

In Progress -> Pending Vendor
Pending Vendor -> In Progress

Resolved -> Reopened
Reopened -> Assigned
Reopened -> In Progress

Open -> Rejected
Open -> Duplicate
Open -> Cancelled
```

The backend must validate transitions. The frontend must display only transitions available to the user.

Phase 3 may replace this static transition model with a configurable workflow engine.

---

# 67. Resolution and Closure Rules

## Resolution

A support engineer or authorized support manager may resolve a ticket when:

- Investigation has been completed.
- A resolution summary is provided.
- Required evidence is attached where applicable.
- The ticket status changes to `Resolved`.
- `resolved_at` and `resolved_by` are recorded.
- A history entry is created.
- Appropriate notifications are generated.

## Closure

Closure should normally occur after customer verification or an authorized support closure process.

On closure:

- `closed_at` is populated.
- `closed_by` is recorded.
- Closure reason is recorded where configured.
- Ticket becomes read-only except for authorized administrative operations and permitted reopening.
- Full history remains available.

---

# 68. Reopen Rules

A ticket may be reopened when:

- The reported issue remains unresolved.
- The delivered resolution does not solve the problem.
- A related problem reappears within the permitted reopening window.
- The user has `TICKET_REOPEN` permission.

Reopening shall:

1. Change the ticket to `Reopened`.
2. Record the actor and reason.
3. Add a history entry.
4. Notify relevant support users.
5. Preserve all previous comments, attachments and history.
6. Avoid deleting or overwriting the original resolution information.

Future SLA handling shall be implemented in Phase 2.

---

# 69. Customer Portal Detailed Requirements

The customer portal shall prioritize simplicity.

## Customer Dashboard

Display:

- Total tickets
- Open tickets
- In Progress tickets
- Resolved tickets
- Closed tickets
- Reopened tickets

Provide quick actions:

- Create Ticket
- View My Tickets
- Search Ticket
- View Notifications

## Customer Ticket List

Columns:

- Ticket Number
- Application
- Module
- Summary
- Priority
- Severity
- Status
- Created Date
- Updated Date

The customer must see only tickets authorized for the customer's organization.

## Customer Ticket Detail

Display:

- Ticket information
- Public conversation
- Public attachments
- Resolution
- Ticket history appropriate for customer visibility

Internal notes must never be displayed.

---

# 70. Support Portal Detailed Requirements

The support portal shall optimize operational productivity.

## Support Dashboard

Display:

- Total tickets
- Unassigned tickets
- My tickets
- Critical tickets
- High-priority tickets
- Open tickets
- In Progress tickets
- Resolved tickets
- Closed tickets

Charts:

- Ticket trend
- Priority distribution
- Severity distribution
- Application distribution
- Engineer workload
- Ticket aging

## Support Queue

The queue shall support:

- Search
- Filtering
- Sorting
- Pagination
- Bulk selection where safe
- Assignment
- Reassignment
- Status updates
- Priority updates
- Severity updates

The queue shall default to the most operationally relevant tickets without exposing unauthorized customer data.

---

# 71. Administration Portal Requirements

The administration portal shall provide controlled configuration.

## Administration Areas

```text
Customers
Users
Roles & Permissions
Applications
Modules
Ticket Types
Categories
Priorities
Severities
Statuses
Email Templates
System Settings
Audit Logs
Reports
```

## Configuration Principles

- Configuration shall be database-driven.
- Active/inactive controls shall be provided where appropriate.
- Deleting referenced master data should normally be prevented; deactivation is preferred.
- Configuration changes shall be audited.
- Only authorized administrators may modify configuration.

---

# 72. Attachment Security and Storage

Attachments are customer and support evidence and must be treated as untrusted input.

## Security Controls

- Allow-list permitted extensions.
- Validate MIME type.
- Validate file size.
- Generate server-side stored filenames.
- Do not execute uploaded files.
- Store uploads outside executable web roots where possible.
- Require authorization before download.
- Record uploader and timestamp.
- Scan files for malware where infrastructure permits.
- Prevent path traversal.
- Prevent direct unauthorized URL access.

## Storage Abstraction

The application should expose a storage interface:

```text
upload()
download()
delete()
exists()
getMetadata()
```

The initial implementation may use local/Plesk storage while retaining compatibility with future object storage.

---

# 73. Notification Processing Requirements

Notifications shall be event-driven at the application service level.

Example:

```text
Ticket Created
      ↓
Ticket Service
      ↓
Notification Service
      ├── Email
      └── In-App
```

## Notification Rules

Notifications shall:

- Respect recipient authorization.
- Never expose internal notes to customers.
- Use configurable templates.
- Record notification status.
- Support retry for transient email failures.
- Avoid duplicate notifications where the same event is processed more than once.

Recommended notification states:

```text
PENDING
SENT
FAILED
CANCELLED
```

---

# 74. Email Service Requirements

The email service shall support configurable SMTP settings.

Required configuration:

- SMTP host
- SMTP port
- SMTP username
- SMTP password/secret
- Encryption mode
- From address
- From name
- Connection timeout
- Retry policy

Credentials must be stored securely and must never be returned by configuration APIs.

Email sending should preferably be asynchronous so ticket operations are not unnecessarily delayed by SMTP response time.

---

# 75. Audit and Compliance Requirements

Audit records shall be append-oriented and protected from normal user modification.

The audit system shall capture:

- Authentication events
- User changes
- Customer changes
- Application changes
- Configuration changes
- Ticket creation
- Ticket updates
- Assignment
- Reassignment
- Status changes
- Priority/severity changes
- Public comments
- Internal notes
- Attachment operations
- Resolution
- Closure
- Reopen
- Administrative actions

Audit records should contain enough context to answer:

```text
Who?
What?
Which record?
When?
From what value?
To what value?
From where?
```

Normal application users shall not be allowed to edit audit records.

---

# 76. Error Handling and Observability

The platform shall provide consistent error handling.

## Error Categories

```text
AUTHENTICATION_ERROR
AUTHORIZATION_ERROR
VALIDATION_ERROR
NOT_FOUND
CONFLICT
RATE_LIMITED
FILE_ERROR
DATABASE_ERROR
INTERNAL_ERROR
```

The API shall return appropriate HTTP status codes.

Example:

```json
{
  "success": false,
  "error": {
    "code": "AUTHORIZATION_ERROR",
    "message": "You do not have permission to perform this action."
  }
}
```

## Logging

Application logs should include:

- Timestamp
- Log level
- Request/correlation ID
- User ID where available
- Module
- Operation
- Outcome
- Error details appropriate for internal logs

Never log passwords, access tokens, refresh tokens, SMTP passwords, database passwords, or other secrets.

---

# 77. Backup and Recovery Requirements

Production deployment shall include a documented backup and recovery approach.

## Database

At minimum:

- Scheduled database backup
- Backup retention policy
- Backup integrity verification
- Restore test
- Secure backup storage

## Files

Attachment storage shall be included in backup planning.

## Recovery

The deployment documentation shall define:

- Recovery procedure
- Responsible administrator
- Backup location
- Restore procedure
- Expected recovery objectives
- Post-restore validation

A backup shall not be considered successful until restore testing demonstrates that usable data can be recovered.

---

# 78. Deployment and Environment Requirements

The application shall support separate environments:

```text
Development
     ↓
Test / QA
     ↓
UAT
     ↓
Production
```

Environment-specific configuration must be externalized.

Examples:

- Database connection
- JWT secrets
- SMTP settings
- File storage path
- Application URL
- API URL
- Logging level

Secrets must not be committed to source control.

For a Windows/Plesk deployment, the solution should support Node.js application hosting, scheduled/background tasks where required, database migration execution, secure environment variables and application log access.

---

# 79. API Documentation and Developer Standards

All production APIs shall be documented using OpenAPI/Swagger or an equivalent standard.

Each endpoint should document:

- HTTP method
- URL
- Authentication requirement
- Required permission
- Request parameters
- Request body
- Validation rules
- Success response
- Error responses
- Pagination/filtering/sorting
- Example request
- Example response

Development standards shall include:

- TypeScript strictness where practical
- Consistent naming
- Service/repository separation
- Centralized error handling
- Input validation
- Transaction handling for critical operations
- Unit tests for business logic
- API tests for protected endpoints
- Code review before production merge

---

# 80. Complete Phase 1 Traceability and Acceptance Matrix

The implementation team shall maintain traceability from requirement to implementation and test evidence.

| Area | Requirement | API | UI | Database | Test |
|---|---|---|---|---|---|
| Authentication | Secure login | Yes | Yes | Yes | Yes |
| RBAC | Permission enforcement | Yes | Yes | Yes | Yes |
| Customer | Customer isolation | Yes | Yes | Yes | Yes |
| Application | Configurable applications | Yes | Yes | Yes | Yes |
| Configuration | Ticket master data | Yes | Yes | Yes | Yes |
| Ticket | Create/update/process | Yes | Yes | Yes | Yes |
| Assignment | Assign/reassign | Yes | Yes | Yes | Yes |
| Communication | Public comments | Yes | Yes | Yes | Yes |
| Internal Notes | Private support communication | Yes | Yes | Yes | Yes |
| Attachments | Secure evidence | Yes | Yes | Yes | Yes |
| Lifecycle | Resolve/close/reopen | Yes | Yes | Yes | Yes |
| Dashboard | Operational KPIs | Yes | Yes | Yes | Yes |
| Reports | Basic reporting | Yes | Yes | Yes | Yes |
| Notifications | Email/in-app | Yes | Yes | Yes | Yes |
| Audit | Traceable actions | Yes | Yes | Yes | Yes |
| Security | Protected platform | Yes | Yes | Yes | Yes |
| Backup | Recovery capability | N/A | N/A | Yes | Yes |

### Final Phase 1 Acceptance Gate

Phase 1 shall not be considered production-ready unless:

- All in-scope requirements are implemented.
- Critical and high-severity defects are resolved or formally accepted.
- Backend authorization has been tested.
- Cross-customer access has been tested and prevented.
- Internal-note confidentiality has been verified.
- Attachment security has been verified.
- Ticket lifecycle has been validated end to end.
- Email and in-app notifications have been validated.
- Audit records are available.
- Database backup and restore have been validated.
- Performance targets have been assessed.
- Security testing has been completed.
- UAT has been completed and approved.
- Production deployment and rollback procedures are documented.

---

# 81. Final Phase 1 Product Baseline

## Complete Product Flow

```text
CUSTOMER
   |
   v
Secure Login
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
Assign / Reassign
   |
   v
Engineer Investigation
   |
   +----------------------+
   |                      |
   v                      v
Public Communication   Internal Notes
   |                      |
   +----------+-----------+
              |
              v
           Resolve
              |
              v
      Customer Verification
              |
       +------+------+
       |             |
       v             v
     Reopen         Close
       |             |
       +------<------+
              |
              v
      Complete Audit History
```

## Phase 1 Final Statement

> **ProzentCare Phase 1 is a production-ready core customer support and ticket management platform that enables customers to report and track application issues while providing support teams with secure assignment, investigation, communication, resolution, closure, dashboards, reporting, notifications, RBAC, customer isolation and complete auditability.**

Phase 1 establishes the foundation for:

```text
Phase 1
Core Ticket Management
        ↓
Phase 2
SLA + Escalation
        ↓
Phase 3
Workflow + Business Rules
        ↓
Phase 4
Advanced Analytics
        ↓
Phase 5+
Integrations / Knowledge Base / ITSM /
Automation / AI / Enterprise
```

The Phase 1 architecture, database model, API contracts and event/audit foundations should therefore be implemented in a modular manner so that future phases can extend the platform without redesigning the core ticket management system.

---
