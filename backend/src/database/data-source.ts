import { BusinessRule } from "../entities/master/BusinessRule";
import { BusinessRuleVersion } from "../entities/master/BusinessRuleVersion";
import { CustomField } from "../entities/master/CustomField";
import { TicketForm } from "../entities/master/TicketForm";
import { TicketFormVersion } from "../entities/master/TicketFormVersion";
import { PriorityMatrix } from "../entities/master/PriorityMatrix";
import { ApprovalDefinition } from "../entities/master/ApprovalDefinition";
import { ApprovalStep } from "../entities/master/ApprovalStep";
import { ApprovalDelegation } from "../entities/master/ApprovalDelegation";
import { ApprovalIndex } from "../entities/master/ApprovalIndex";
import { RoutingRule } from "../entities/master/RoutingRule";
import { RoutingSetting } from "../entities/master/RoutingSetting";
import { Workflow } from "../entities/master/Workflow";
import { WorkflowVersion } from "../entities/master/WorkflowVersion";
import { WorkflowState } from "../entities/master/WorkflowState";
import { WorkflowTransition } from "../entities/master/WorkflowTransition";
import { AutoCloseSetting } from "../entities/master/AutoCloseSetting";
import "reflect-metadata";
import { DataSource, DataSourceOptions } from "typeorm";
import { env } from "../config/env";
import { Role } from "../entities/master/Role";
import { Permission } from "../entities/master/Permission";
import { RolePermission } from "../entities/master/RolePermission";
import { User } from "../entities/master/User";
import { SeedTombstone } from "../entities/master/SeedTombstone";
import { Customer } from "../entities/master/Customer";
import { Application } from "../entities/master/Application";
import { ApplicationModule } from "../entities/master/ApplicationModule";
import { TicketType } from "../entities/master/TicketType";
import { Category } from "../entities/master/Category";
import { Priority } from "../entities/master/Priority";
import { Severity } from "../entities/master/Severity";
import { Status } from "../entities/master/Status";
import { TicketNumberCounter } from "../entities/master/TicketNumberCounter";
import { SupportTicketIndex } from "../entities/master/SupportTicketIndex";
import { Notification } from "../entities/master/Notification";
import { AuditLog } from "../entities/master/AuditLog";
import { EmailTemplate } from "../entities/master/EmailTemplate";
import { SupportLevel } from "../entities/master/SupportLevel";
import { SupportGroup } from "../entities/master/SupportGroup";
import { SupportGroupMember } from "../entities/master/SupportGroupMember";
import { BusinessCalendar } from "../entities/master/BusinessCalendar";
import { BusinessCalendarHours } from "../entities/master/BusinessCalendarHours";
import { BusinessCalendarHoliday } from "../entities/master/BusinessCalendarHoliday";
import { SlaPolicy } from "../entities/master/SlaPolicy";
import { SlaPolicyVersion } from "../entities/master/SlaPolicyVersion";
import { SlaPolicyRule } from "../entities/master/SlaPolicyRule";
import { EscalationRule } from "../entities/master/EscalationRule";
import { SlaInstanceIndex } from "../entities/master/SlaInstanceIndex";
import { EmailDelivery } from "../entities/master/EmailDelivery";

/**
 * The master store — customer registry, applications/modules, global
 * reference data, and vendor-side users/roles/permissions (development plan
 * §1.1). Everything below `entities` and `migrations` must stay portable
 * across all three engines (§1.9): no engine-specific column types in the
 * entities, no stored procedures/triggers in the migrations. Only this
 * connection-options block is allowed to know which engine is in use.
 */
const masterEntities = [
  Role,
  Permission,
  RolePermission,
  User,
  SeedTombstone,
  Customer,
  Application,
  ApplicationModule,
  TicketType,
  Category,
  Priority,
  Severity,
  Status,
  TicketNumberCounter,
  SupportTicketIndex,
  Notification,
  AuditLog,
  EmailTemplate,
  // Phase 2 — SLA Management & Escalation (development plan §1.1, Sprint 19).
  SupportLevel,
  SupportGroup,
  SupportGroupMember,
  BusinessCalendar,
  BusinessCalendarHours,
  BusinessCalendarHoliday,
  SlaPolicy,
  SlaPolicyVersion,
  SlaPolicyRule,
  EscalationRule,
  SlaInstanceIndex,
  EmailDelivery,
  BusinessRule,
  BusinessRuleVersion,
  CustomField,
  TicketForm,
  TicketFormVersion,
  PriorityMatrix,
  ApprovalDefinition,
  ApprovalStep,
  ApprovalDelegation,
  ApprovalIndex,
  RoutingRule,
  RoutingSetting,
  Workflow,
  WorkflowVersion,
  WorkflowState,
  WorkflowTransition,
  AutoCloseSetting,
];

function buildConnectionOptions(): DataSourceOptions {
  const common = {
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    entities: masterEntities,
    migrations: [__dirname + "/migrations/master/*.{ts,js}"],
    // Never true outside a throwaway local sandbox: entity-driven schema
    // sync behaves subtly differently per engine (see UuidEntity.ts for why
    // that matters), and a real Definition-of-Done requires an explicit,
    // reviewed migration for every schema change anyway.
    synchronize: false,
    logging: (env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]) as ("error" | "warn")[],
  };

  switch (env.DB_ENGINE) {
    case "postgres":
      return {
        type: "postgres",
        ...common,
        ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
      };
    case "mysql":
      // Deliberately omit `ssl` entirely rather than set it to `undefined`
      // when DB_SSL is false — mysql2 negotiates SSL differently depending
      // on whether the key is present at all vs. present-but-undefined,
      // and a local/dev server without SSL configured rejects the
      // handshake if the key is present in any form (HANDSHAKE_NO_SSL_SUPPORT).
      return {
        type: "mysql",
        ...common,
        ...(env.DB_SSL ? { ssl: { rejectUnauthorized: false } } : {}),
      };
    case "mssql":
      return {
        type: "mssql",
        ...common,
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

export const AppDataSource = new DataSource(buildConnectionOptions());
