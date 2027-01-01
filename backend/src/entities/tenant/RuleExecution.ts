import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type ExecutionResult = "SUCCESS" | "FAILED" | "NOT_MATCHED" | "SKIPPED";

@Entity("rule_executions")
export class RuleExecution extends UuidEntity {
  @Column({ name: "event_id", type: "varchar", length: 36 })
  eventId!: string;

  @Column({ name: "rule_id", type: "varchar", length: 36 })
  ruleId!: string;

  @Column({ name: "rule_name", type: "varchar", length: 200 })
  ruleName!: string;

  @Column({ name: "rule_version", type: "int" })
  ruleVersion!: number;

  @Column({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Column({ name: "trigger_event", type: "varchar", length: 40 })
  triggerEvent!: string;

  @Column({ name: "result", type: "varchar", length: 30 })
  result!: ExecutionResult;

  @Column({ name: "actions_json", type: "text", nullable: true })
  actionsJson?: string | null;

  @Column({ name: "failure_reason", type: "varchar", length: 500, nullable: true })
  failureReason?: string | null;

  @Column({ name: "attempts", type: "int" })
  attempts!: number;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
