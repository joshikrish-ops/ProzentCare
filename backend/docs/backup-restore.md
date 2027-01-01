# Backup / restore (Sprint 10)

PRD §56's Phase 1 release criteria requires "Backup is configured," and
Sprint 10's own task list requires it to be *tested*, not just documented.
This file records the actual procedure and the result of really running it
in this sandbox — a genuine restore into a freshly-named database, with
row counts compared before and after, not just "the dump command ran with
no errors."

## Why this is more than "run pg_dump" for this app specifically

The tenancy model (development plan §1.1) puts every tenant's data in its
own **schema** on Postgres/MSSQL, but its own separate **database** on
MySQL (MySQL has no distinct schema/database concept). That difference
changes what "back up everything" actually means per engine:

- **Postgres / MSSQL**: one database-level backup already captures the
  master store AND every tenant schema inside it — nothing extra to
  enumerate.
- **MySQL**: a backup that only dumps `prozentcare_master` **silently
  misses every tenant's tickets, comments, and attachments metadata** —
  each tenant is a separate database (`tenant_<key>`) that has to be
  named explicitly (or discovered by pattern) and included in the same
  backup job.

## Postgres

```bash
# Backup — custom format (-F c) so pg_restore can do a full or partial
# restore later; captures every schema in the database, including every
# tenant_* schema, in one file.
pg_dump -U prozentcare -h <host> -d prozentcare_master -F c -f prozentcare_master.dump

# Restore, into a NEW database (never restore over a live one without a
# maintenance window and a separate plan):
psql -U prozentcare -h <host> -d postgres -c "CREATE DATABASE prozentcare_restore_test OWNER prozentcare;"
pg_restore -U prozentcare -h <host> -d prozentcare_restore_test prozentcare_master.dump
```

**Verified in this sandbox:** backed up the live sandbox's
`prozentcare_master` (10 schemas: `public` + 9 accumulated tenant schemas
from Sprint 9/10 testing), restored into a freshly-created
`prozentcare_restore_test`, and confirmed exact row-count matches on
`public.users` (4), `public.customers` (9), `public.audit_logs` (64), and
`tenant_acme.tickets` (2) between the original and the restored copy. The
test database was dropped afterward.

## MySQL / MariaDB

```bash
# Backup — --databases (not a single positional db name) so the dump is
# self-contained with its own CREATE DATABASE/USE statements, and
# explicitly NAMES every database that needs to travel together: the
# master store plus every tenant_* database. In production, generate this
# list from `customers` (WHERE provisioning_status = 'provisioned') rather
# than hand-typing it, since it changes every time a customer is added.
mysqldump -u <user> -p --databases prozentcare_master tenant_acme tenant_other > backup.sql

# Restore, into freshly-named databases (rename inside the dump first, or
# restore to a throwaway server/instance):
mysql -u <user> -p < backup.sql
```

**Verified in this sandbox:** dumped `prozentcare_master` + `tenant_acme`
together, renamed both databases inside the dump file (a plain `sed` on
the backtick-quoted database names) to `..._restore_test` variants, loaded
the renamed dump, and confirmed exact row-count matches on `users` (2),
`customers` (4), `audit_logs` (38), and `tenant_acme.tickets` (2) — the
sandbox's MySQL leg has different absolute counts than the Postgres leg
above because the two engines' sandboxes accumulated different test data
across sprints, not because anything is wrong; the restore is checked
against its OWN pre-backup snapshot, not against the other engine's
numbers. Test databases were dropped afterward.

**Operational note this test surfaced:** because tenant provisioning can
happen at any time, a MySQL backup job needs to (re-)discover the current
tenant database list on every run — a cron job hardcoding today's list of
`tenant_*` databases will silently stop backing up newly-provisioned
tenants. A production backup script should query
`SELECT tenant_key FROM customers WHERE provisioning_status = 'provisioned'`
against the master store immediately before building its `mysqldump
--databases` argument list.

## MSSQL

Not executed against a real server in this sandbox (no MSSQL instance is
reachable here — the same gap this sprint's CI change closes for
*functional* verification does not extend to backup tooling, which has no
equivalent of the integration suite). The standard, portable equivalent —
recorded here for completeness and as the basis for whoever runs this for
real against the project's MSSQL server:

```sql
BACKUP DATABASE prozentcare_master TO DISK = '/var/opt/mssql/backup/prozentcare_master.bak';
RESTORE DATABASE prozentcare_master_restore_test FROM DISK = '/var/opt/mssql/backup/prozentcare_master.bak'
  WITH MOVE 'prozentcare_master' TO '/var/opt/mssql/data/prozentcare_master_restore_test.mdf',
       MOVE 'prozentcare_master_log' TO '/var/opt/mssql/data/prozentcare_master_restore_test_log.ldf';
```

Like Postgres, MSSQL has real schemas, so one `BACKUP DATABASE` already
covers every tenant schema — no MySQL-style per-tenant enumeration needed.

## What "backup is configured" means for a real deployment (not yet done — a production readiness item, see docs/deployment.md)

This sprint verified the mechanism works and is well understood; it did
not stand up a scheduled backup job, off-site storage, or a retention
policy, since those are properties of the target production environment
(which host, which storage, whose compliance requirements) rather than
something the application itself can pre-decide. See `docs/deployment.md`'s
checklist for what a real rollout still needs to configure.
