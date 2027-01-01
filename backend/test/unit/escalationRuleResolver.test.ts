/**
 * Sprint 25 unit coverage for `escalationRuleResolver.ts`'s pure
 * matching/ranking logic — mirrors `slaPolicyResolver.test.ts`'s own shape
 * (mock `AppDataSource.getRepository`, no real DB), since this resolver's
 * interesting behavior (specificity scoring, scope matching, tie-break by
 * recency) is application code, not anything a DB round-trip would exercise
 * differently.
 */
import { escalationRuleResolver } from "../../src/modules/escalation-rules/escalationRuleResolver";
import { AppDataSource } from "../../src/database/data-source";

jest.mock("../../src/database/data-source");

const mockedGetRepository = AppDataSource.getRepository as jest.Mock;

const SCOPE = {
  slaPolicyId: "policy-1",
  fromSupportLevelId: "level-1",
};

function rule(overrides: Record<string, unknown>) {
  return {
    id: "rule-1",
    name: "Rule",
    triggerType: "SLA_BREACH",
    slaPolicy: null,
    fromSupportLevel: null,
    targetSupportGroup: { id: "group-1", name: "Group", supportLevel: { id: "level-2", name: "L2" } },
    notifyEmails: null,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function mockRules(rules: unknown[]) {
  mockedGetRepository.mockImplementation((entity: { name: string }) => {
    if (entity.name === "EscalationRule") {
      return { find: jest.fn().mockResolvedValue(rules) };
    }
    throw new Error(`Unexpected entity in test: ${entity.name}`);
  });
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("escalationRuleResolver.resolve", () => {
  it("returns null when no rule matches the ticket's scope", async () => {
    mockRules([rule({ slaPolicy: { id: "some-other-policy" } })]);

    const result = await escalationRuleResolver.resolve("SLA_BREACH", SCOPE);
    expect(result).toBeNull();
  });

  it("picks the more specific (slaPolicy-scoped) rule over a globally-scoped one", async () => {
    const globalRule = rule({ id: "global" });
    const scopedRule = rule({ id: "scoped", slaPolicy: { id: "policy-1" } });

    mockRules([globalRule, scopedRule]);

    const result = await escalationRuleResolver.resolve("SLA_BREACH", SCOPE);
    expect(result?.id).toBe("scoped");
  });

  it("ranks a slaPolicy match above a fromSupportLevel match when both are present on different candidates", async () => {
    const levelRule = rule({ id: "by-level", fromSupportLevel: { id: "level-1" } }); // score 1
    const policyRule = rule({ id: "by-policy", slaPolicy: { id: "policy-1" } }); // score 2

    mockRules([levelRule, policyRule]);

    const result = await escalationRuleResolver.resolve("SLA_BREACH", SCOPE);
    expect(result?.id).toBe("by-policy");
  });

  it("excludes a rule whose fromSupportLevel doesn't match the ticket's current level, even if its slaPolicy matches", async () => {
    const wrongLevel = rule({ id: "wrong-level", slaPolicy: { id: "policy-1" }, fromSupportLevel: { id: "some-other-level" } });
    const noLevelConstraint = rule({ id: "unconstrained", slaPolicy: { id: "policy-1" } });

    mockRules([wrongLevel, noLevelConstraint]);

    const result = await escalationRuleResolver.resolve("SLA_BREACH", SCOPE);
    expect(result?.id).toBe("unconstrained");
  });

  it("breaks a tie between equally-specific active rules by most-recently-created", async () => {
    const older = rule({ id: "older", createdAt: new Date("2026-01-01T00:00:00Z") });
    const newer = rule({ id: "newer", createdAt: new Date("2026-06-01T00:00:00Z") });

    mockRules([older, newer]);

    const result = await escalationRuleResolver.resolve("SLA_BREACH", SCOPE);
    expect(result?.id).toBe("newer");
  });
});
