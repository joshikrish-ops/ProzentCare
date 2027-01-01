import { RuleExecution } from "../entities/tenant/RuleExecution";
import { TicketFieldValue } from "../entities/tenant/TicketFieldValue";
import { ApprovalInstance } from "../entities/tenant/ApprovalInstance";
import { ApprovalAssignment } from "../entities/tenant/ApprovalAssignment";
import { ApprovalDecision } from "../entities/tenant/ApprovalDecision";
import { TicketLink } from "../entities/tenant/TicketLink";
import { WorkflowInstance } from "../entities/tenant/WorkflowInstance";
import { WorkflowTransitionHistory } from "../entities/tenant/WorkflowTransitionHistory";
import { OutboxEvent } from "../entities/tenant/OutboxEvent";
import { DueWork } from "../entities/tenant/DueWork";
import { DataSource, DataSourceOptions } from "typeorm";
import { env } from "../config/env";
import { TenantUser } from "../entities/tenant/TenantUser";
import { Ticket } from "../entities/tenant/Ticket";
import { TicketAttachment } from "../entities/tenant/TicketAttachment";
import { TicketHistory } from "../entities/tenant/TicketHistory";
import { TicketComment } from "../entities/tenant/TicketComment";
import { AuditLog } from "../entities/tenant/AuditLog";
import { TenantNotification } from "../entities/tenant/Notification";
import { SlaInstance } from "../entities/tenant/SlaInstance";
import { SlaPause } from "../entities/tenant/SlaPause";
import { SlaEvent } from "../entities/tenant/SlaEvent";
import { TicketEscalation } from "../entities/tenant/TicketEscalation";

/**
 * Everything a tenant DataSource needs (development plan §1.1). What a
 * tenant store physically *is* stays entirely inside this file and
 * tenant-connection-manager.ts — no other module ever branches on
 * `DB_ENGINE` to reach tenant data.
 */
const tenantEntities = [
  TenantUser,
  Ticket,
  TicketAttachment,
  TicketHistory,
  TicketComment,
  AuditLog,
  TenantNotification,
  // Phase 2 — SLA Management & Escalation (development plan §1.1, Sprint 19).
  SlaInstance,
  SlaPause,
  SlaEvent,
  TicketEscalation,
  RuleExecution,
  TicketFieldValue,
  ApprovalInstance,
  ApprovalAssignment,
  ApprovalDecision,
  TicketLink,
  WorkflowInstance,
  WorkflowTransitionHistory,
  OutboxEvent,
  DueWork,
];
const tenantMigrationsGlob = __dirname + "/migrations/tenant/*.{ts,js}";

export interface TenantIdentity {
  /**
   * Already sanitized (TenantConnectionManager.tenantKeyForCode) —
   * lowercase, `[a-z0-9_]` only, `tenant_`-prefixed. Used as a Postgres/
   * MSSQL schema name inside the shared database, or as a standalone MySQL
   * database name.
   */
  tenantKey: string;
}

/**
 * Builds connection options for one customer's tenant store.
 *
 * Postgres and MSSQL both have a real schema namespace inside a single
 * database, with working cross-schema FKs if a future sprint ever needs
 * one — so the tenant store there is `schema: tenantKey` inside the same
 * `DB_DATABASE` the master store uses. MySQL has no schema concept
 * distinct from "database", so the tenant store there is a second,
 * separate `database: tenantKey` on the same server instead.
 */
export function buildTenantConnectionOptions(identity: TenantIdentity): DataSourceOptions {
  const common = {
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    entities: tenantEntities,
    migrations: [tenantMigrationsGlob],
    synchronize: false,
    logging: (env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]) as ("error" | "warn")[],
  };

  switch (env.DB_ENGINE) {
    case "postgres":
      return {
        type: "postgres",
        ...common,
        database: env.DB_DATABASE,
        schema: identity.tenantKey,
        ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
      };
    case "mysql":
      return {
        type: "mysql",
        ...common,
        database: identity.tenantKey,
        // Same reasoning as the master DataSource (database/data-source.ts):
        // omit `ssl` entirely rather than set it `undefined` when disabled.
        ...(env.DB_SSL ? { ssl: { rejectUnauthorized: false } } : {}),
      };
    case "mssql":
      return {
        type: "mssql",
        ...common,
        database: env.DB_DATABASE,
        schema: identity.tenantKey,
        options: {
          encrypt: env.MSSQL_ENCRYPT,
          trustServerCertificate: env.MSSQL_TRUST_SERVER_CERTIFICATE,
        },
      };
    default: {
      const _exhaustive: never = env.DB_ENGINE;
      throw new Error(`Unsupported DB_ENGINE: ${_exhaustive}`);
    }
  }
}

export function createTenantDataSource(identity: TenantIdentity): DataSource {
  return new DataSource(buildTenantConnectionOptions(identity));
}
