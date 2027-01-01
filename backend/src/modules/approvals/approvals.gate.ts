import { ApprovalInstance } from "../../entities/tenant/ApprovalInstance";
import { registerTransitionGate } from "../workflow/gates";
import { registerDefinitionCheck } from "../workflow/workflow.service";
import { AppDataSource } from "../../database/data-source";
import { ApprovalDefinition } from "../../entities/master/ApprovalDefinition";

/** A guarded transition needs an approved, unused approval requested for it. */
registerTransitionGate(async ({ ds, ticket, definition, transition, fromStatusId, targetStatusId, override }) => {
  const from = definition.states.find((s) => s.statusId === fromStatusId);
  const target = definition.states.find((s) => s.statusId === targetStatusId);
  // An override may not reach a state whose approval-guarded route has not been approved.
  const guarded = (override ? definition.transitions.filter((t) => t.isActive && t.fromStateId === from?.id && t.toStateId === target?.id) : [transition]).filter(
    (t) => t?.approvalDefinitionId,
  );
  for (const t of guarded) {
    const rows = await ds.getRepository(ApprovalInstance).findBy({ subjectType: "ticket", subjectId: ticket.id, transitionId: t!.id });
    if (!rows.some((r) => r.status === "APPROVED" && !r.consumedAt && r.fromStatusId === fromStatusId)) {
      return rows.some((r) => r.status === "PENDING") ? "Waiting for approval" : "This step needs approval first";
    }
  }
  return null;
});

registerDefinitionCheck(async ({ transitions }) => {
  const errors: string[] = [];
  for (const t of transitions.filter((x) => x.approvalDefinitionId)) {
    const found = await AppDataSource.getRepository(ApprovalDefinition).findOneBy({ id: t.approvalDefinitionId! });
    if (!found?.isActive) errors.push(`"${t.transitionName}" requires an approval that does not exist or is inactive`);
  }
  return errors;
});
