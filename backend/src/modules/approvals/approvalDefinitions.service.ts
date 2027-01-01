import { AppDataSource } from "../../database/data-source";
import { ApprovalDefinition } from "../../entities/master/ApprovalDefinition";
import { ApprovalStep } from "../../entities/master/ApprovalStep";
import { BusinessCalendar } from "../../entities/master/BusinessCalendar";
import { AppError } from "../../utils/AppError";
import type { DefinitionInput } from "./approvals.validation";

const repo = () => AppDataSource.getRepository(ApprovalDefinition);
const steps = () => AppDataSource.getRepository(ApprovalStep);

async function check(input: DefinitionInput): Promise<void> {
  if (input.steps.some((s) => s.approverType !== "customer" && !s.approverId)) throw AppError.badRequest("APPROVER_REQUIRED", "Choose who approves each step");
  if (input.calendarBasis === "business" && (!input.businessCalendarId || !(await AppDataSource.getRepository(BusinessCalendar).findOneBy({ id: input.businessCalendarId })))) {
    throw AppError.badRequest("CALENDAR_REQUIRED", "Choose the business calendar for due dates");
  }
  if (input.expiryAction === "ESCALATE" && !input.escalationUserId) throw AppError.badRequest("ESCALATION_USER_REQUIRED", "Choose who is told when the approval expires");
}

export const approvalDefinitionsService = {
  async list() {
    const [definitions, all] = await Promise.all([repo().find({ order: { name: "ASC" } }), steps().find({ order: { stepOrder: "ASC" } })]);
    return definitions.map((d) => ({ ...d, steps: all.filter((s) => s.definitionId === d.id) }));
  },

  async get(id: string) {
    const definition = await repo().findOneBy({ id });
    if (!definition) throw AppError.notFound("APPROVAL_DEFINITION_NOT_FOUND", "Approval definition not found");
    return { ...definition, steps: await steps().find({ where: { definitionId: id }, order: { stepOrder: "ASC" } }) };
  },

  /** Running approvals keep the snapshot they started with, so editing here never changes them. */
  async save(id: string | null, input: DefinitionInput) {
    await check(input);
    if (id) await approvalDefinitionsService.get(id);
    const { steps: stepInputs, ...fields } = input;
    const saved = await AppDataSource.transaction(async (manager) => {
      const definition = await manager.getRepository(ApprovalDefinition).save(manager.getRepository(ApprovalDefinition).create({ ...fields, ...(id ? { id } : {}) }));
      await manager.getRepository(ApprovalStep).delete({ definitionId: definition.id });
      for (const step of stepInputs) {
        await manager.getRepository(ApprovalStep).save(manager.getRepository(ApprovalStep).create({ ...step, definitionId: definition.id }));
      }
      return definition;
    });
    return approvalDefinitionsService.get(saved.id);
  },
};
