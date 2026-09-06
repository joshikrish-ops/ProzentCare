# ProzentCare — Phase 1
## Core Ticket Management
### Product Requirements Document (PRD)

**Product:** ProzentCare  
**Phase:** 1 — Core Ticket Management  
**Version:** 1.0  
**Status:** Development Baseline  
**Technology:** React.js + Node.js + MySQL/PostgreSQL

---

# 1. Phase 1 Objective

Phase 1 delivers a production-usable core customer support and ticket management platform.

The primary use case is:

> A customer logs a defect or issue against an application such as Prozent or Prozento, and the vendor support team receives, assigns, investigates, communicates, resolves and closes the ticket.

Phase 1 must be simple enough for customers to use immediately while the underlying architecture remains configurable for future SLA, escalation, workflow, automation, ITSM and AI capabilities.

---

# 2. Phase 1 Scope

## In Scope

- Authentication
- Customer Management
- User Management
- Role-Based Access Control
- Application Management
- Module Management
- Ticket Types
- Categories
- Priorities
- Severity
- Status Management
- Customer Ticket Portal
- Support Ticket Portal
- Ticket Creation
- Ticket Assignment
- Ticket Processing
- Ticket Comments
- Internal Notes
- Attachments
- Ticket History
- Customer Dashboard
- Support Dashboard
- Basic Reports
- Email Notifications
- In-App Notifications
- Audit Trail
- Basic Administration

## Out of Scope

The following are planned for later phases:

- SLA engine
- SLA countdown
- Automatic escalation
- L1/L2/L3 workflow engine
- Workflow designer
- Email-to-ticket
- Knowledge Base
- Incident Management
- Problem Management
- Change Management
- CMDB
- Asset Management
- AI features
- Advanced automation
- Advanced ITSM

---

# 3. Product Users

## 3.1 Super Administrator

Full system access.

## 3.2 Customer Administrator

Manages users belonging to their organization and views customer tickets.

## 3.3 Customer User

Creates and tracks tickets.

## 3.4 Support Manager

Manages support queues, assignments and ticket processing.

## 3.5 Support Engineer

Processes assigned tickets.

## 3.6 Read-Only User

Can view permitted tickets and dashboards without modification rights.

---

# 4. Role and Permission Matrix

| Function | Super Admin | Customer Admin | Customer User | Support Manager | Support Engineer | Read Only |
|---|---:|---:|---:|---:|---:|---:|
| Login | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create Ticket | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| View Own Tickets | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| View Customer Tickets | ✓ | ✓ | - | ✓ | Based on access | ✓ |
| Assign Ticket | ✓ | - | - | ✓ | - | - |
| Reassign Ticket | ✓ | - | - | ✓ | - | - |
| Update Ticket | ✓ | Limited | Limited | ✓ | ✓ | - |
| Add Public Comment | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| Add Internal Note | ✓ | - | - | ✓ | ✓ | - |
| Resolve Ticket | ✓ | - | - | ✓ | ✓ | - |
| Close Ticket | ✓ | - | ✓* | ✓ | ✓ | - |
| Reopen Ticket | ✓ | ✓ | ✓* | ✓ | ✓ | - |
| Manage Users | ✓ | ✓** | - | - | - | - |
| Manage Applications | ✓ | - | - | - | - | - |
| Manage Configuration | ✓ | - | - | Limited | - | - |
| View Reports | ✓ | ✓ | Limited | ✓ | Limited | ✓ |

\* Subject to ticket rules.

\** Only users belonging to the customer's organization.

---

# 5. Application Management

ProzentCare must support multiple applications.

Initial applications may include:

- Prozent
- Prozento

Additional applications must be configurable without code changes.

## Application Fields

- Application ID
- Application Name
- Application Code
- Description
- Version
- Logo
- Status
- Owner
- Created By
- Created Date
- Updated Date

## Example

```text
Applications
|
+-- Prozent
|    +-- Project Management
|    +-- Test Management
|
+-- Prozento
     +-- Web Automation
     +-- API Automation
```

---

# 6. Customer Management

A customer represents an organization using ProzentCare.

## Customer Fields

- Customer ID
- Customer Name
- Customer Code
- Address
- Country
- Time Zone
- Email
- Phone
- Status
- Created Date
- Updated Date

## Customer Users

Each customer can have multiple users.

```text
Customer
|
+-- Customer Administrator
|
+-- Customer User
|
+-- Customer User
```

---

# 7. User Management

## User Fields

- User ID
- Customer ID
- Role
- First Name
- Last Name
- Email
- Phone
- Password Hash
- Status
- Last Login
- Created Date
- Updated Date

## User Status

- Active
- Inactive
- Locked

---

# 8. Authentication

Phase 1 authentication:

- Username/email
- Password
- JWT-based authentication
- Password hashing
- Forgot password
- Reset password
- Session/token expiration
- Logout

Future authentication:

- SSO
- Azure AD
- SAML
- LDAP
- OAuth
- MFA

---

# 9. Role-Based Access Control

Permissions must be database-driven.

Example permissions:

```text
USER_VIEW
USER_CREATE
USER_UPDATE
USER_DELETE

CUSTOMER_VIEW
CUSTOMER_CREATE
CUSTOMER_UPDATE

APPLICATION_VIEW
APPLICATION_CREATE
APPLICATION_UPDATE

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

ATTACHMENT_UPLOAD
ATTACHMENT_DELETE

REPORT_VIEW
REPORT_EXPORT

ADMIN_ACCESS
```

Do not hardcode role permissions in React components or Node.js controllers.

---

# 10. Ticket Types

Initial ticket types:

- Defect
- Incident
- Service Request
- Enhancement
- Question

Administrators can add additional ticket types.

---

# 11. Ticket Priority

Initial values:

| Code | Name | Description |
|---|---|---|
| P1 | Critical | Major business/system impact |
| P2 | High | Significant functionality affected |
| P3 | Medium | Moderate impact |
| P4 | Low | Minor impact |

Priority must be configurable.

---

# 12. Ticket Severity

Initial values:

| Code | Name | Description |
|---|---|---|
| S1 | Critical | System/application unusable |
| S2 | High | Major functionality affected |
| S3 | Medium | Partial functionality affected |
| S4 | Low | Minor issue |
| S5 | Cosmetic | UI/text/cosmetic issue |

Severity must be configurable.

---

# 13. Ticket Categories

Examples:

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

Categories must be configurable.

Categories may optionally be associated with an application.

---

# 14. Ticket Status

Phase 1 default workflow:

```text
New
 ↓
Open
 ↓
Assigned
 ↓
In Progress
 ↓
Resolved
 ↓
Closed
```

Additional statuses may be configured:

- Pending Customer
- Pending Vendor
- Reopened
- Rejected
- Duplicate
- Cancelled

The database design must support future workflow configuration.

---

# 15. Ticket Number

Every ticket receives a unique system-generated ticket number.

Example:

```text
PC-000001
PC-000002
PC-000003
```

Requirements:

- Unique
- Sequential
- Searchable
- Never reused

The numbering mechanism should be isolated so the format can be changed later.

---

# 16. Ticket Creation

## Customer Ticket Form

### General Information

- Application
- Module
- Ticket Type
- Summary
- Description
- Category
- Priority
- Severity

### Defect Information

- Expected Result
- Actual Result
- Steps to Reproduce

### Environment

- Application Version
- Environment
- Browser
- Operating System
- Device

### Business Information

- Business Impact
- Number of Users Affected
- Customer Reference

### Attachments

- Screenshots
- Logs
- Documents
- Videos

---

# 17. Ticket Field Rules

## Mandatory Fields

- Application
- Ticket Type
- Summary
- Description
- Priority
- Severity

## Optional Fields

- Module
- Category
- Version
- Environment
- Browser
- Operating System
- Expected Result
- Actual Result
- Steps to Reproduce
- Business Impact
- Reference Number
- Tags

The system should validate mandatory fields on both frontend and backend.

---

# 18. Ticket Processing

Support users can:

- View ticket
- Edit ticket
- Assign ticket
- Reassign ticket
- Change status
- Change priority
- Change severity
- Add public comment
- Add internal note
- Upload attachments
- Resolve ticket
- Close ticket
- Reopen ticket where permitted

---

# 19. Ticket Assignment

Phase 1 supports:

- Manual assignment
- Assignment to support team
- Assignment to individual engineer
- Reassignment

Future:

- Round Robin
- Skill-based assignment
- Workload-based assignment
- Application-based assignment
- Automatic assignment

---

# 20. Public Comments

Public comments are visible to:

- Customer
- Customer Administrator
- Support Manager
- Support Engineer

Features:

- Rich text
- Attachments
- Timestamp
- Author
- Edit/delete according to permissions

---

# 21. Internal Notes

Internal notes are visible only to vendor/support users.

Example:

```text
Internal Note:
"Initial analysis indicates a database connection timeout
after the latest deployment."
```

Customers must never receive internal notes.

---

# 22. Ticket Timeline

The ticket timeline must show important events.

Example:

```text
10:00 - Ticket created
10:05 - Assigned to John
10:20 - Status changed to In Progress
11:00 - Public comment added
11:15 - Attachment uploaded
14:00 - Status changed to Resolved
15:30 - Ticket closed
```

Timeline events include:

- Ticket creation
- Assignment
- Reassignment
- Status change
- Priority change
- Severity change
- Comment
- Internal note
- Attachment
- Resolution
- Closure
- Reopen

---

# 23. Attachments

Supported file types:

- PDF
- DOC
- DOCX
- XLS
- XLSX
- CSV
- TXT
- PNG
- JPG
- JPEG
- ZIP
- LOG

Features:

- Multiple upload
- Drag and drop
- File size validation
- File type validation
- Download
- Delete based on permission

File storage must be abstracted from the business logic.

Future storage:

- Local/object storage
- AWS S3
- Azure Blob
- Google Cloud Storage

---

# 24. Customer Portal Screens

## 24.1 Login

Components:

- Email
- Password
- Login
- Forgot Password

---

## 24.2 Customer Dashboard

### KPI Cards

- Total Tickets
- Open
- In Progress
- Resolved
- Closed
- Reopened

### Charts

- Tickets by Status
- Tickets by Priority
- Tickets by Severity
- Tickets by Application
- Ticket Trend

---

## 24.3 Create Ticket

Sections:

1. Application
2. Ticket Information
3. Defect Information
4. Environment
5. Business Impact
6. Attachments

Actions:

- Submit
- Cancel
- Save Draft (optional for Phase 1)

---

## 24.4 My Tickets

Columns:

- Ticket Number
- Application
- Summary
- Type
- Priority
- Severity
- Status
- Assigned To
- Created Date
- Updated Date

Functions:

- Search
- Filter
- Sort
- View

---

## 24.5 Ticket Details

Display:

- Ticket number
- Application
- Module
- Summary
- Description
- Priority
- Severity
- Status
- Assigned Engineer
- Comments
- Attachments
- Timeline
- Resolution

Actions:

- Add Comment
- Upload Attachment
- Reopen
- Close/Confirm Resolution

---

# 25. Support Portal Screens

## 25.1 Support Dashboard

### KPI Cards

- Total Tickets
- Unassigned
- My Tickets
- Critical
- High Priority
- Open
- In Progress
- Resolved
- Closed

### Charts

- Ticket Trend
- Priority Distribution
- Severity Distribution
- Application Distribution
- Engineer Workload

---

## 25.2 Ticket Queue

Columns:

- Ticket Number
- Customer
- Application
- Summary
- Priority
- Severity
- Status
- Assigned To
- Created Date
- Updated Date

Filters:

- Customer
- Application
- Status
- Priority
- Severity
- Ticket Type
- Assigned User
- Date

---

## 25.3 Support Ticket Details

Actions:

- Edit
- Assign
- Reassign
- Change Status
- Change Priority
- Change Severity
- Public Comment
- Internal Note
- Upload Attachment
- Resolve
- Close
- Reopen

---

# 26. Administration Screens

## 26.1 Admin Dashboard

Display:

- Customers
- Users
- Applications
- Open Tickets
- Closed Tickets
- Active Support Users

---

## 26.2 Customer Management

Functions:

- Create
- View
- Edit
- Activate
- Deactivate

---

## 26.3 User Management

Functions:

- Create
- View
- Edit
- Assign Role
- Assign Customer
- Activate
- Deactivate
- Reset Password

---

## 26.4 Application Management

Functions:

- Create
- Edit
- Activate
- Deactivate
- Manage Modules

---

## 26.5 Configuration

Manage:

- Ticket Types
- Categories
- Priorities
- Severity
- Statuses

---

# 27. Notifications

Phase 1 notification events:

- Ticket created
- Ticket assigned
- Ticket reassigned
- Ticket updated
- Comment added
- Status changed
- Ticket resolved
- Ticket closed
- Ticket reopened

Channels:

- Email
- In-app

---

# 28. Email Templates

Initial templates:

```text
Ticket Created
Ticket Assigned
Ticket Reassigned
Ticket Updated
Comment Added
Ticket Resolved
Ticket Closed
Ticket Reopened
Password Reset
```

Templates must support variables.

Example:

```text
Hello {{customerName}},

Ticket {{ticketNumber}} has been assigned to
{{assignedEngineer}}.

Application: {{applicationName}}
Summary: {{ticketSummary}}
```

---

# 29. Customer Dashboard Requirements

The dashboard must provide an immediate view of the customer's support status.

## KPI

- Total Tickets
- Open Tickets
- In Progress
- Resolved
- Closed
- Reopened

## Visualizations

- Ticket Status Distribution
- Priority Distribution
- Severity Distribution
- Application Distribution
- Ticket Trend

## Filters

- Application
- Status
- Priority
- Severity
- Date Range

---

# 30. Support Dashboard Requirements

The support dashboard must help the support team prioritize work.

## KPI

- Total Tickets
- Unassigned
- My Tickets
- Critical
- High Priority
- Open
- In Progress
- Resolved
- Closed

## Visualizations

- Ticket Trend
- Priority
- Severity
- Application
- Engineer Workload
- Ticket Aging

---

# 31. Basic Reports

Phase 1 reports:

## Ticket Summary

- Total
- Open
- In Progress
- Resolved
- Closed

## Customer Report

Tickets by customer.

## Application Report

Tickets by application.

## Priority Report

Tickets by priority.

## Severity Report

Tickets by severity.

## Engineer Report

Tickets assigned to engineers.

## Aging Report

Age of open tickets.

---

# 32. Search

Global search:

- Ticket Number
- Summary
- Description

Advanced search:

- Customer
- Application
- Module
- Status
- Priority
- Severity
- Ticket Type
- Assigned User
- Created Date
- Updated Date

---

# 33. Audit Trail

The system must record:

- Login
- Logout
- Ticket creation
- Ticket update
- Assignment
- Reassignment
- Status change
- Priority change
- Severity change
- Comment
- Internal note
- Attachment
- Resolution
- Closure
- Reopen
- User changes
- Configuration changes

Audit record:

```text
User
Action
Entity
Entity ID
Old Value
New Value
Timestamp
IP Address
User Agent
```

---

# 34. Phase 1 Database Entities

Core entities:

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

---

# 35. Core Database Relationships

```text
Customer
  |
  +---- Users
  |
  +---- Tickets
            |
            +---- Application
            |       |
            |       +---- Module
            |
            +---- Ticket Type
            +---- Category
            +---- Priority
            +---- Severity
            +---- Status
            +---- Comments
            +---- Attachments
            +---- History
```

---

# 36. Core Table Definitions

## users

```text
id
customer_id
role_id
first_name
last_name
email
password_hash
phone
status
last_login
created_at
updated_at
```

## roles

```text
id
name
description
status
created_at
updated_at
```

## permissions

```text
id
name
description
module
action
created_at
```

## role_permissions

```text
id
role_id
permission_id
```

## customers

```text
id
name
code
address
country
timezone
email
phone
status
created_at
updated_at
```

## applications

```text
id
name
code
description
version
logo
status
created_at
updated_at
```

## application_modules

```text
id
application_id
name
code
description
status
created_at
updated_at
```

## ticket_types

```text
id
name
description
status
created_at
updated_at
```

## categories

```text
id
application_id
name
description
status
created_at
updated_at
```

## priorities

```text
id
name
code
description
level
status
created_at
updated_at
```

## severities

```text
id
name
code
description
level
status
created_at
updated_at
```

## statuses

```text
id
name
code
description
is_initial
is_resolved
is_closed
status
created_at
updated_at
```

## tickets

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
business_impact
reference_number
resolution
created_at
updated_at
resolved_at
closed_at
```

## ticket_comments

```text
id
ticket_id
user_id
comment_type
comment
created_at
updated_at
```

## ticket_attachments

```text
id
ticket_id
comment_id
file_name
file_path
file_type
file_size
uploaded_by
created_at
```

## ticket_history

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

## notifications

```text
id
user_id
ticket_id
type
title
message
is_read
created_at
```

## email_templates

```text
id
template_name
subject
body
status
created_at
updated_at
```

## audit_logs

```text
id
user_id
action
entity
entity_id
old_value
new_value
ip_address
user_agent
created_at
```

---

# 37. REST API Standards

Base URL:

```text
/api/v1
```

Use:

- REST
- JSON
- HTTP status codes
- JWT authentication
- Consistent error response
- Pagination
- Filtering
- Sorting

---

# 38. Authentication APIs

```http
POST /auth/login
POST /auth/logout
POST /auth/refresh
POST /auth/forgot-password
POST /auth/reset-password
GET  /auth/me
```

---

# 39. User APIs

```http
GET    /users
POST   /users
GET    /users/:id
PUT    /users/:id
DELETE /users/:id
PATCH  /users/:id/status
```

---

# 40. Customer APIs

```http
GET    /customers
POST   /customers
GET    /customers/:id
PUT    /customers/:id
DELETE /customers/:id
```

---

# 41. Application APIs

```http
GET    /applications
POST   /applications
GET    /applications/:id
PUT    /applications/:id
DELETE /applications/:id

GET    /applications/:id/modules
POST   /applications/:id/modules
PUT    /applications/:id/modules/:moduleId
```

---

# 42. Ticket APIs

```http
GET    /tickets
POST   /tickets
GET    /tickets/:id
PUT    /tickets/:id
DELETE /tickets/:id

PATCH  /tickets/:id/status
PATCH  /tickets/:id/priority
PATCH  /tickets/:id/severity
PATCH  /tickets/:id/assign
PATCH  /tickets/:id/reassign

POST   /tickets/:id/comments
GET    /tickets/:id/comments

POST   /tickets/:id/attachments
GET    /tickets/:id/attachments

POST   /tickets/:id/resolve
POST   /tickets/:id/close
POST   /tickets/:id/reopen

GET    /tickets/:id/history
```

---

# 43. Dashboard APIs

```http
GET /dashboard/customer
GET /dashboard/support
GET /dashboard/admin
```

---

# 44. Configuration APIs

```http
GET  /config/ticket-types
POST /config/ticket-types
PUT  /config/ticket-types/:id

GET  /config/categories
POST /config/categories
PUT  /config/categories/:id

GET  /config/priorities
POST /config/priorities
PUT  /config/priorities/:id

GET  /config/severities
POST /config/severities
PUT  /config/severities/:id

GET  /config/statuses
POST /config/statuses
PUT  /config/statuses/:id
```

---

# 45. API Error Format

Standard response:

```json
{
  "success": false,
  "error": {
    "code": "TICKET_NOT_FOUND",
    "message": "Ticket was not found"
  }
}
```

Successful response:

```json
{
  "success": true,
  "data": {}
}
```

---

# 46. Backend Architecture

Recommended Node.js structure:

```text
backend/
|
+-- src/
    |
    +-- config/
    +-- database/
    +-- middleware/
    +-- utils/
    |
    +-- modules/
        |
        +-- auth/
        +-- users/
        +-- roles/
        +-- customers/
        +-- applications/
        +-- configuration/
        +-- tickets/
        +-- comments/
        +-- attachments/
        +-- notifications/
        +-- dashboard/
        +-- reports/
        +-- audit/
```

Each module should preferably contain:

```text
controller
service
repository
routes
validation
types
```

---

# 47. Frontend Architecture

Recommended React structure:

```text
frontend/
|
+-- src/
    |
    +-- components/
    +-- layouts/
    +-- pages/
    |   +-- auth/
    |   +-- customer/
    |   +-- support/
    |   +-- admin/
    |
    +-- modules/
    |   +-- tickets/
    |   +-- users/
    |   +-- customers/
    |   +-- applications/
    |   +-- dashboards/
    |
    +-- services/
    +-- hooks/
    +-- store/
    +-- routes/
    +-- utils/
```

---

# 48. Recommended Frontend Technology

- React
- TypeScript
- React Router
- Axios
- Material UI or Ant Design
- React Hook Form
- Zod/Yup
- Recharts/Chart.js
- State management such as Zustand or Redux Toolkit

---

# 49. Recommended Backend Technology

- Node.js
- TypeScript
- Express.js
- MySQL or PostgreSQL
- Prisma / Sequelize / TypeORM
- JWT
- bcrypt/Argon2
- Nodemailer
- Multer
- Swagger/OpenAPI
- Pino/Winston

---

# 50. Security Requirements

Phase 1 must include:

- HTTPS
- Password hashing
- JWT authentication
- RBAC
- Input validation
- SQL injection protection
- XSS protection
- CSRF protection where applicable
- Rate limiting
- Secure HTTP headers
- File upload validation
- File size limits
- Session/token expiry
- Audit logging
- Secure password reset
- No sensitive data in logs

---

# 51. Non-Functional Requirements

## Performance

Target:

- Normal API response: < 2 seconds
- Dashboard API: < 3 seconds under normal load
- Ticket creation: < 3 seconds excluding file upload

## Availability

Target:

- Production availability: 99.5% or higher

## Scalability

Architecture should support:

- Multiple customers
- Multiple applications
- Thousands of tickets
- Increasing users
- Horizontal scaling in future

## Browser Support

Support current versions of:

- Chrome
- Edge
- Firefox
- Safari

---

# 52. User Stories

## Epic 1 — Authentication

### US-001
As a user, I want to log in so that I can access ProzentCare.

### US-002
As a user, I want to reset my password so that I can regain access.

### US-003
As a user, I want to log out securely.

---

## Epic 2 — Customer Management

### US-004
As an administrator, I want to create a customer.

### US-005
As an administrator, I want to edit customer information.

### US-006
As an administrator, I want to activate/deactivate a customer.

---

## Epic 3 — User Management

### US-007
As an administrator, I want to create users.

### US-008
As an administrator, I want to assign roles.

### US-009
As a customer administrator, I want to manage users in my organization.

---

## Epic 4 — Application Management

### US-010
As an administrator, I want to create an application.

### US-011
As an administrator, I want to create modules under an application.

### US-012
As an administrator, I want to activate/deactivate applications.

---

## Epic 5 — Ticket Creation

### US-013
As a customer, I want to create a defect ticket.

### US-014
As a customer, I want to select the affected application.

### US-015
As a customer, I want to specify priority and severity.

### US-016
As a customer, I want to provide reproduction steps.

### US-017
As a customer, I want to attach screenshots and logs.

---

## Epic 6 — Ticket Processing

### US-018
As a support engineer, I want to view assigned tickets.

### US-019
As a support manager, I want to assign tickets.

### US-020
As a support manager, I want to reassign tickets.

### US-021
As a support engineer, I want to update ticket status.

### US-022
As a support engineer, I want to add an internal note.

### US-023
As a support engineer, I want to communicate with the customer.

---

## Epic 7 — Resolution

### US-024
As a support engineer, I want to resolve a ticket.

### US-025
As a customer, I want to verify the resolution.

### US-026
As a customer, I want to reopen a ticket if the problem remains.

### US-027
As a support user, I want to close a resolved ticket.

---

## Epic 8 — Dashboard

### US-028
As a customer, I want to see my ticket statistics.

### US-029
As a support manager, I want to see critical and high-priority tickets.

### US-030
As a support manager, I want to see engineer workload.

---

## Epic 9 — Notifications

### US-031
As a customer, I want to receive a notification when my ticket is created.

### US-032
As a support engineer, I want to receive a notification when a ticket is assigned.

### US-033
As a customer, I want to receive a notification when my ticket is resolved.

---

# 53. Development Plan

## Sprint 1 — Foundation

Tasks:

- Create Git repository
- Create React project
- Create Node.js project
- Configure TypeScript
- Configure database
- Configure ORM
- Configure environment variables
- Configure logging
- Configure error handling
- Configure API versioning
- Configure Swagger
- Configure CI/CD baseline

---

## Sprint 2 — Authentication & RBAC

Tasks:

- User table
- Role table
- Permission table
- Role-permission mapping
- Login API
- JWT
- Password hashing
- Forgot password
- Reset password
- Authentication middleware
- Authorization middleware
- Login UI
- Protected routes

---

## Sprint 3 — Customer Management

Tasks:

- Customer database
- Customer API
- Customer UI
- Customer users
- Customer activation/deactivation
- Validation

---

## Sprint 4 — Application & Configuration

Tasks:

- Application database
- Application APIs
- Application UI
- Module management
- Ticket type management
- Category management
- Priority management
- Severity management
- Status management

---

## Sprint 5 — Ticket Creation

Tasks:

- Ticket database
- Ticket number generation
- Ticket creation API
- Ticket validation
- Ticket creation UI
- Attachment upload
- File validation
- Customer ticket list
- Ticket details

---

## Sprint 6 — Ticket Processing

Tasks:

- Support queue
- Assignment
- Reassignment
- Status changes
- Priority changes
- Severity changes
- Public comments
- Internal notes
- Ticket history
- Resolution
- Closure
- Reopen

---

## Sprint 7 — Dashboards

Tasks:

- Customer dashboard
- Support dashboard
- Admin dashboard
- KPI cards
- Status charts
- Priority charts
- Severity charts
- Application charts
- Engineer workload
- Ticket aging

---

## Sprint 8 — Notifications

Tasks:

- Notification service
- Email service
- Email templates
- Ticket creation notification
- Assignment notification
- Status notification
- Resolution notification
- Closure notification
- In-app notifications

---

## Sprint 9 — Reports & Audit

Tasks:

- Ticket summary report
- Customer report
- Application report
- Priority report
- Severity report
- Engineer report
- Aging report
- CSV export
- Audit log
- Audit viewer

---

## Sprint 10 — QA & Production Readiness

Tasks:

- Unit testing
- API testing
- Integration testing
- UI testing
- RBAC testing
- Security testing
- File upload testing
- Performance testing
- Cross-browser testing
- Backup/restore testing
- UAT
- Production deployment

---

# 54. Test Strategy

## Functional Testing

Test:

- Authentication
- User management
- Customer management
- Application management
- Ticket creation
- Ticket update
- Assignment
- Comments
- Attachments
- Resolution
- Closure
- Reopen
- Dashboards
- Notifications

## Security Testing

- Authentication bypass
- Authorization bypass
- SQL injection
- XSS
- File upload vulnerabilities
- Session management
- Password security

## Performance Testing

Test:

- Concurrent users
- Concurrent ticket creation
- Dashboard load
- Search performance
- Large ticket history
- Attachment upload

---

# 55. Definition of Done

A feature is complete only when:

- Requirement implemented
- UI implemented
- API implemented
- Database changes completed
- Validation implemented
- Authorization implemented
- Error handling implemented
- Unit tests completed
- API tests completed
- UI tests completed
- Security reviewed
- Code reviewed
- Documentation completed
- Test environment deployment completed
- UAT completed

---

# 56. Phase 1 Release Acceptance Criteria

Phase 1 is ready for production when:

- Customer can securely log in
- Customer can create a ticket
- Customer can upload evidence
- Customer can view ticket status
- Customer can communicate with support
- Support can receive tickets
- Support can assign tickets
- Support can process tickets
- Support can resolve tickets
- Customer can verify resolution
- Customer can reopen tickets where permitted
- Support can close tickets
- Dashboards are operational
- Email notifications work
- RBAC is enforced
- Audit trail is available
- Basic reports work
- Backup is configured
- Security testing is completed
- UAT is completed

---

# 57. Future-Proofing Requirements

Although Phase 1 does not implement advanced capabilities, the architecture must reserve extension points for:

## Phase 2

- SLA Engine
- Response SLA
- Resolution SLA
- SLA countdown
- SLA pause/resume
- SLA warning
- SLA breach
- Escalation
- L1/L2/L3

## Phase 3

- Workflow Designer
- Configurable transitions
- Business Rules
- Advanced assignment

## Phase 4

- Advanced Analytics
- SLA Dashboards
- Executive Dashboard

## Phase 5

- Email-to-Ticket
- Teams
- Slack
- Webhooks

## Phase 6

- Knowledge Base
- Self-Service
- Known Issues
- Suggested Solutions

## Phase 7

- Incident Management
- Problem Management
- Change Management
- Service Request
- Release Management

## Phase 8

- Automation Engine
- Auto Assignment
- Auto Escalation
- Auto Closure

## Phase 9

- AI Classification
- AI Duplicate Detection
- AI Summarization
- AI Solution Recommendation
- AI Root Cause Suggestion
- AI SLA Prediction

## Phase 10

- CMDB
- Asset Management
- Service Catalog
- Vendor Management
- Contract Management
- Enterprise SSO
- Multi-region
- Multi-language

---

# 58. Phase 1 Success Metrics

Initial KPIs:

- Ticket creation success rate
- Average ticket response time
- Average resolution time
- Open ticket backlog
- Reopened ticket percentage
- Customer satisfaction
- Support engineer workload
- Ticket volume by application
- Ticket volume by severity
- Ticket volume by priority

---

# 59. Product Design Principle

The core design principle for ProzentCare is:

> **Simple for the customer. Powerful for the support team. Configurable for the administrator. Extensible for the future.**

Phase 1 should therefore provide a clean and simple ticketing experience while keeping Applications, Categories, Priorities, Severity, Statuses, Roles and Permissions database-driven.

---

# 60. Phase 1 Deliverable

At the end of Phase 1, ProzentCare should provide the following complete flow:

```text
                    CUSTOMER
                       |
                       v
                 Login to Portal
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
                Vendor Support
                       |
                       v
                   Assign
                       |
                       v
                Investigate
                       |
                       v
                Communicate
                       |
                       v
                  Resolve
                       |
                       v
              Customer Verification
                       |
                       v
                    Close
```

The Phase 1 product should be production-ready and capable of supporting real customer tickets for applications such as **Prozent and Prozento**.

---

# 61. Phase 1 Product Statement

**ProzentCare Phase 1**

> A configurable customer-facing ticket management platform that enables customers to report application defects and issues, while allowing vendor support teams to manage, assign, investigate, communicate, resolve and close tickets with complete visibility and auditability.
