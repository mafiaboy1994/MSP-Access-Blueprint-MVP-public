import { describe, expect, it } from "vitest";
import { createBlankBlueprint, createManagedAzureBlueprint } from "./blueprint-profiles";
import { customerPolicyFindings, policyCriteria } from "./access-policies";
import { resolveCustomerBlueprint } from "./customers";
import { createLighthouseTemplate, lighthouseExportBlocker } from "./lighthouse";
import { buildAccessReview } from "./report";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { validateBlueprint } from "./validation";

describe("starting profiles", () => {
  it("creates a blank design with no sample roles, policies or tenant identifiers", () => {
    const blank = createBlankBlueprint();
    expect(blank).toMatchObject({ groups: [], personas: [], customerProfiles: [], accessPolicies: [], settings: { managingTenantId: "" } });
    expect(validateBlueprint(blank).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(parseBlueprint(serializeBlueprint(blank, "yaml"))).toEqual(blank);
  });

  it("creates an independent, importable quick start and directs ARM exports to a customer scope", () => {
    const example = createManagedAzureBlueprint();
    expect(example.settings.managingTenantId).toBe("");
    expect(example.groups).toHaveLength(66);
    expect(validateBlueprint(example).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(lighthouseExportBlocker(example, validateBlueprint(example))).toContain("Choose a customer");
    expect(parseBlueprint(serializeBlueprint(example, "yaml"))).toEqual(example);
    example.groups[0].name = "Edited locally";
    expect(createManagedAzureBlueprint().groups[0].name).not.toBe("Edited locally");
  });

  it.each([
    { audience: "general", countryCodes: [], assuranceIds: [] },
    { audience: "uk", countryCodes: ["GB"], assuranceIds: [] },
    { audience: "uk-sc", countryCodes: ["GB"], assuranceIds: ["assurance-sc-clearance"] }
  ])("scopes routine Azure access to $audience and leaves specialist access opt-in", ({ audience, countryCodes, assuranceIds }) => {
    const example = createManagedAzureBlueprint();
    const profile = example.customerProfiles!.find(({ id }) => id === `customer-example-${audience}`)!;
    const policy = example.accessPolicies!.find(({ id }) => id === profile.accessPolicyId)!;
    const scoped = resolveCustomerBlueprint(example, profile);
    expect(policyCriteria(policy)).toEqual({ countryCodes, assuranceIds });
    expect(customerPolicyFindings(example, profile, scoped)).toEqual([]);
    expect(buildAccessReview(example, profile).sharedAccess).toEqual([]);
    expect(scoped.personas).toHaveLength(4);
    expect(scoped.personas.every(({ gdap, cipp }) => gdap.length === 0 && !cipp)).toBe(true);
    const mappings = scoped.personas.flatMap(({ lighthouse }) => lighthouse);
    expect(mappings.map(({ roleName }) => roleName).sort()).toEqual([
      "Cost Management Reader", "Monitoring Contributor", "Monitoring Reader", "Reader", "Reader",
      "Support Request Contributor", "Virtual Machine Contributor"
    ]);
    const boundary = scoped.groups.find(({ id }) => id === mappings.find(({ roleName }) => roleName === "Monitoring Contributor")!.groupId)!;
    expect(boundary).toMatchObject({ staffEligibility: "nested-only", roleAssignable: false, pim: { enabled: false } });
    const staff = scoped.groups.find(({ id }) => id === boundary.nestedGroupIds[0])!;
    expect(staff).toMatchObject({
      id: `grp-${audience}-azure-monitoring-operator`,
      staffEligibility: { countryCodes, assuranceIds },
      pim: { enabled: true, requireMfa: true, requireApproval: true, requireJustification: true }
    });
    const approver = scoped.groups.find(({ id }) => id === staff.pim.approverGroupId);
    expect(approver).toMatchObject({ staffEligibility: { countryCodes, assuranceIds }, nestedGroupIds: [] });
    expect(example.personas.some(({ id }) => id === `persona-${audience}-azure-delegation`)).toBe(true);
    expect(scoped.personas.some(({ name }) => /CSP|Delegation Administrator/.test(name))).toBe(false);
    expect(createLighthouseTemplate(scoped)).toMatchObject({ includedAssignments: 7, omittedAssignments: 0 });
  });
});
