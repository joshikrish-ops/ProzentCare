import { AppDataSource } from "../../database/data-source";
import { BusinessRule } from "../../entities/master/BusinessRule";
import { BusinessRuleVersion } from "../../entities/master/BusinessRuleVersion";
import { AppError } from "../../utils/AppError";
import { Condition, parseJson } from "../workflow/conditions";
import type { BusinessRuleInput, RuleAction } from "./rules.validation";

const rules = () => AppDataSource.getRepository(BusinessRule);
const versions = () => AppDataSource.getRepository(BusinessRuleVersion);

const view = (rule: BusinessRule) => {
  const { conditionsJson, actionsJson, ...rest } = rule;
  return { ...rest, conditions: parseJson<Condition>(conditionsJson), actions: parseJson<RuleAction[]>(actionsJson) ?? [] };
};

async function find(id: string): Promise<BusinessRule> {
  const rule = await rules().findOneBy({ id });
  if (!rule) throw AppError.notFound("BUSINESS_RULE_NOT_FOUND", "Business rule not found");
  return rule;
}

/** §12.6 — tell the author when another active rule on the same event writes the same field. */
async function warnings(rule: BusinessRule): Promise<string[]> {
  const mine = (parseJson<RuleAction[]>(rule.actionsJson) ?? []).map((a) => a.type).filter((t) => t.startsWith("set_") || t === "assign" || t === "transition");
  const others = (await rules().findBy({ triggerEvent: rule.triggerEvent, isActive: true })).filter((r) => r.id !== rule.id);
  return others.flatMap((other) => {
    const shared = (parseJson<RuleAction[]>(other.actionsJson) ?? []).map((a) => a.type).filter((t) => mine.includes(t));
    return shared.length ? [`"${other.name}" also uses ${[...new Set(shared)].join(", ")} on ${rule.triggerEvent}; the one with the lower order wins`] : [];
  });
}

export const businessRulesService = {
  async list() {
    return (await rules().find({ order: { triggerEvent: "ASC", priorityOrder: "ASC" } })).map(view);
  },

  async get(id: string) {
    const rule = await find(id);
    return { ...view(rule), warnings: await warnings(rule), versions: (await versions().find({ where: { ruleId: id }, order: { versionNumber: "DESC" } })).map(({ snapshotJson, ...v }) => ({ ...v, snapshot: parseJson(snapshotJson) })) };
  },

  /** New rules start inactive; every save keeps the version it produced. */
  async save(id: string | null, input: BusinessRuleInput, userId: string) {
    const existing = id ? await find(id) : null;
    const { conditions, actions, ...fields } = input;
    const saved = await rules().save(
      rules().create({
        ...(existing ?? { isActive: false }),
        ...fields,
        conditionsJson: conditions ? JSON.stringify(conditions) : null,
        actionsJson: JSON.stringify(actions),
        versionNumber: (existing?.versionNumber ?? 0) + 1,
      }),
    );
    await versions().save(versions().create({ ruleId: saved.id, versionNumber: saved.versionNumber, snapshotJson: JSON.stringify(input), createdBy: userId }));
    return businessRulesService.get(saved.id);
  },

  async validate(id: string) {
    const rule = await find(id);
    return { valid: true, errors: [] as string[], warnings: await warnings(rule) };
  },

  async setActive(id: string, isActive: boolean) {
    await find(id);
    await rules().update(id, { isActive });
    return businessRulesService.get(id);
  },
};
