import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type CalendarBasis = "24x7" | "business";
export type ExpiryAction = "NOTIFY" | "ESCALATE" | "REJECT";

@Entity("approval_definitions")
export class ApprovalDefinition extends UuidEntity {
  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "description", type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ name: "calendar_basis", type: "varchar", length: 30 })
  calendarBasis!: CalendarBasis;

  @Column({ name: "business_calendar_id", type: "varchar", length: 36, nullable: true })
  businessCalendarId?: string | null;

  @Column({ name: "due_minutes", type: "int", nullable: true })
  dueMinutes?: number | null;

  @Column({ name: "reminder_minutes", type: "int", nullable: true })
  reminderMinutes?: number | null;

  @Column({ name: "expiry_action", type: "varchar", length: 30 })
  expiryAction!: ExpiryAction;

  @Column({ name: "escalation_user_id", type: "varchar", length: 36, nullable: true })
  escalationUserId?: string | null;

  @Column({ name: "comment_required", type: Boolean })
  commentRequired!: boolean;

  @Column({ name: "allow_self_approval", type: Boolean })
  allowSelfApproval!: boolean;

  @Column({ name: "allow_delegation", type: Boolean })
  allowDelegation!: boolean;

  @Column({ name: "rejection_status_id", type: "varchar", length: 36, nullable: true })
  rejectionStatusId?: string | null;

  @Column({ name: "changes_status_id", type: "varchar", length: 36, nullable: true })
  changesStatusId?: string | null;

  @Column({ name: "is_active", type: Boolean })
  isActive!: boolean;

  @Column({ name: "effective_from", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveFrom?: Date | null;

  @Column({ name: "effective_to", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveTo?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
