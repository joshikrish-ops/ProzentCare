import { Column, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

@Entity("workflow_transitions")
export class WorkflowTransition extends UuidEntity {
  @Column({ name: "workflow_version_id", type: "varchar", length: 36 })
  workflowVersionId!: string;

  @Column({ name: "transition_code", type: "varchar", length: 80 })
  transitionCode!: string;

  @Column({ name: "transition_name", type: "varchar" })
  transitionName!: string;

  @Column({ name: "from_state_id", type: "varchar", length: 36 })
  fromStateId!: string;

  @Column({ name: "to_state_id", type: "varchar", length: 36 })
  toStateId!: string;

  @Column({ name: "is_automatic", type: Boolean })
  isAutomatic!: boolean;

  @Column({ name: "customer_available", type: Boolean })
  customerAvailable!: boolean;

  @Column({ name: "comment_required", type: Boolean })
  commentRequired!: boolean;

  @Column({ name: "guard_definition_json", type: "text", nullable: true })
  guardDefinitionJson?: string | null;

  @Column({ name: "required_fields_json", type: "text", nullable: true })
  requiredFieldsJson?: string | null;

  @Column({ name: "required_roles_json", type: "text", nullable: true })
  requiredRolesJson?: string | null;

  @Column({ name: "required_groups_json", type: "text", nullable: true })
  requiredGroupsJson?: string | null;

  @Column({ name: "approval_definition_id", type: "varchar", length: 36, nullable: true })
  approvalDefinitionId?: string | null;

  @Column({ name: "is_active", type: Boolean })
  isActive!: boolean;
}
