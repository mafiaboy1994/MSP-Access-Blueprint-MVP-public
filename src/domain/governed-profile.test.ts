import { describe, expect, it } from "vitest";
import { createCustomerBlueprintExport } from "./customers";
import { createGovernedBlueprint } from "./governed-profile";
import { createLighthouseTemplate } from "./lighthouse";
import { buildAccessReview } from "./report";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { validateBlueprint } from "./validation";
import type { Blueprint } from "./types";

function activation(blueprint: Blueprint, personaId: string) {
  const persona = blueprint.personas.find(({ id }) => id === personaId)!;
  return blueprint.groups.find(({ id }) => id === persona.groupIds[0])!;
}

describe("Governed MSP example", () => {
  it("produces deterministic blueprints and valid, isolated customer exports", () => {
    const blueprint = createGovernedBlueprint();
    expect(blueprint.settings.managingTenantId).toBe("");
    expect(createGovernedBlueprint()).toEqual(blueprint);
    expect(validateBlueprint(blueprint).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(validateBlueprint(blueprint).some(({ title }) => title === "PIM approval setup incomplete")).toBe(false);
    expect(parseBlueprint(serializeBlueprint(blueprint, "yaml"))).toEqual(blueprint);
    expect(parseBlueprint(serializeBlueprint(blueprint, "json"))).toEqual(blueprint);
    for (const profile of blueprint.customerProfiles!) {
      const review = buildAccessReview(blueprint, profile);
      expect(review.findings.filter(({ severity }) => severity === "error")).toEqual([]);
      expect(review.sharedAccess).toEqual([]);
      expect(createLighthouseTemplate(review.model).omittedAssignments).toBe(0);
      const scoped = createCustomerBlueprintExport(blueprint, profile);
      expect(parseBlueprint(serializeBlueprint(scoped, "yaml"))).toEqual(scoped);
      expect(validateBlueprint(scoped).filter(({ severity }) => severity === "error")).toEqual([]);
    }
  });

  it("flags a foreign Restricted group even when it is nested under a local role group", () => {
    const blueprint = createGovernedBlueprint();
    const north = blueprint.customerProfiles!.find(({ id }) => id === "customer-restricted-north")!;
    const south = blueprint.customerProfiles!.find(({ id }) => id === "customer-restricted-south")!;
    const northModel = buildAccessReview(blueprint, north).model;
    const southModel = buildAccessReview(blueprint, south).model;
    expect(northModel.groups.some((group) => southModel.groups.some(({ id }) => group.id === id))).toBe(false);
    expect(createCustomerBlueprintExport(blueprint, north).staffAssurances?.map(({ id }) => id))
      .toEqual(["approval-restricted-north"]);
    const northTargetId = northModel.personas.flatMap(({ gdap }) => gdap)[0].groupId;
    const southStaff = activation(blueprint, "persona-team-restricted-south-service-desk-reader");
    expect(southStaff.staffEligibility).toEqual({ countryCodes: [], assuranceIds: ["approval-restricted-south"] });
    blueprint.groups.find(({ id }) => id === northTargetId)!.nestedGroupIds.push(southStaff.id);
    const review = buildAccessReview(blueprint, north);
    expect(review.findings).toContainEqual(expect.objectContaining({
      provider: "Customer policy", severity: "error", path: `groups.${southStaff.id}.staffEligibility`
    }));
    expect(review.sharedAccess.some((finding) => finding.includes("Restricted Example South"))).toBe(true);
  });

  it("checks reference-backed PIM differences across roles and classifications", () => {
    const blueprint = createGovernedBlueprint();
    const policies = [
      ["governed-standard-service-desk-reader", 8, false, undefined],
      ["governed-standard-service-desk-operator", 2, true, 180],
      ["restricted-north-service-desk-operator", 1, true, 180],
      ["governed-secure-voice-engineering-operator", 1, true, 180],
      ["governed-standard-voice-engineering-engineer", 4, false, undefined],
      ["governed-standard-security-operations-operator", 4, false, undefined],
      ["governed-standard-cloud-engineering-privileged-authentication", 1, true, 180],
      ["governed-standard-csp-operations-azure-helpdesk", 1, true, 365],
      ["restricted-north-csp-operations-azure-helpdesk", 1, true, 180]
    ] as const;
    for (const [id, activationHours, requireApproval, eligibilityDays] of policies) {
      const group = activation(blueprint, `persona-team-${id}`);
      expect(group.pim).toMatchObject({ enabled: true, activationHours, requireApproval, requireMfa: true, requireJustification: true, requireTicket: true });
      expect(group.pim.eligibilityDays).toBe(eligibilityDays);
    }
  });

  it("keeps the manual CSP paths out of provider assignments", () => {
    const blueprint = createGovernedBlueprint();
    const personas = blueprint.personas.filter(({ name }) => name.startsWith("CSP Operations"));
    expect(personas).toHaveLength(12);
    for (const persona of personas) {
      expect(persona.description).toContain("manually in Partner Center");
      expect(persona.cipp).toBeUndefined();
      expect(persona.gdap).toEqual([]);
      expect(persona.lighthouse).toEqual([]);
      expect(persona.groupIds).toHaveLength(1);
      expect(blueprint.groups.some(({ nestedGroupIds }) => nestedGroupIds.includes(persona.groupIds[0]))).toBe(false);
    }
  });

  it("uses billing-specific CIPP intent with independent customer approvers", () => {
    const blueprint = createGovernedBlueprint();
    const north = blueprint.personas.find(({ id }) => id === "persona-team-restricted-north-finops-billing-admin")!;
    const south = blueprint.personas.find(({ id }) => id === "persona-team-restricted-south-finops-billing-admin")!;
    expect(north.cipp?.customRole).toBe("Example CIPP Billing");
    expect(north.gdap.map(({ role }) => role)).toEqual(["Billing Administrator"]);
    for (const [persona, scope] of [[north, "north"], [south, "south"]] as const) {
      const staff = activation(blueprint, persona.id);
      expect(staff.pim.requireApproval).toBe(true);
      const approver = blueprint.groups.find(({ id }) => id === staff.pim.approverGroupId)!;
      expect(approver.nestedGroupIds).toEqual([]);
      expect(approver.staffEligibility).toMatchObject({ assuranceIds: [`approval-restricted-${scope}`] });
    }
    expect(activation(blueprint, north.id).pim.approverGroupId).not.toBe(activation(blueprint, south.id).pim.approverGroupId);
  });
});
