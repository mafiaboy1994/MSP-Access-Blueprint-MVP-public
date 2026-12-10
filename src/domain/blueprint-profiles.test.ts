import { describe, expect, it } from "vitest";
import { createBlankBlueprint, createManagedAzureBlueprint } from "./blueprint-profiles";
import { customerPolicyFindings, policyCriteria } from "./access-policies";
import { resolveCustomerBlueprint } from "./customers";
import { createLighthouseTemplate } from "./lighthouse";
import { listPersonaMappings } from "./mappings";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { validateBlueprint } from "./validation";

const recommendedRoles = [
  "Application Administrator", "Authentication Policy Administrator", "Billing Administrator",
  "Cloud App Security Administrator", "Cloud Device Administrator", "Domain Name Administrator",
  "Exchange Administrator", "Global Reader", "Intune Administrator", "Privileged Authentication Administrator",
  "Privileged Role Administrator", "Security Administrator", "SharePoint Administrator", "Teams Administrator", "User Administrator"
];
const additionalGdapRoles = [
  "Directory Readers", "Helpdesk Administrator", "License Administrator", "Reports Reader", "Security Operator", "Security Reader",
  "Service Support Administrator", "Teams Communications Support Engineer", "Teams Communications Support Specialist",
  "Teams Devices Administrator", "Teams Telephony Administrator"
];
const lighthouseRoles = [
  "Backup Contributor", "Contributor", "Cost Management Reader", "Managed Services Registration assignment Delete Role",
  "Microsoft Sentinel Contributor", "Microsoft Sentinel Playbook Operator", "Microsoft Sentinel Reader", "Microsoft Sentinel Responder",
  "Monitoring Contributor", "Monitoring Reader", "Network Contributor", "Reader", "Security Reader", "Support Request Contributor",
  "Virtual Machine Contributor"
];

describe("starting profiles", () => {
  it("creates a blank design with no sample roles, policies or tenant identifiers", () => {
    const blank = createBlankBlueprint();
    expect(blank).toMatchObject({ groups: [], personas: [], customerProfiles: [], accessPolicies: [], settings: { managingTenantId: "" } });
    expect(validateBlueprint(blank).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(parseBlueprint(serializeBlueprint(blank, "yaml"))).toEqual(blank);
  });

  it("creates an independent, importable managed Azure example", () => {
    const example = createManagedAzureBlueprint();
    expect(example.settings.managingTenantId).toBe("");
    expect(validateBlueprint(example).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(parseBlueprint(serializeBlueprint(example, "yaml"))).toEqual(example);
    example.groups[0].name = "Edited locally";
    expect(createManagedAzureBlueprint().groups[0].name).not.toBe("Edited locally");
  });

  it.each([
    { audience: "general", countryCodes: [], assuranceIds: [] },
    { audience: "uk", countryCodes: ["GB"], assuranceIds: [] },
    { audience: "uk-sc", countryCodes: ["GB"], assuranceIds: ["assurance-sc-clearance"] }
  ])("scopes the full GDAP and Lighthouse role lists to the $audience audience", ({ audience, countryCodes, assuranceIds }) => {
    const example = createManagedAzureBlueprint();
    const profile = example.customerProfiles?.find(({ id }) => id === `customer-example-${audience}`)!;
    const policy = example.accessPolicies?.find(({ id }) => id === profile.accessPolicyId)!;
    const scoped = resolveCustomerBlueprint(example, profile);
    expect(policyCriteria(policy)).toEqual({ countryCodes, assuranceIds });
    expect(customerPolicyFindings(example, profile, scoped)).toEqual([]);
    expect(scoped.personas.filter(({ id }) => !id.startsWith(`persona-${audience}-`)).map(({ id }) => id)).toEqual([
      ...(audience === "general" ? ["persona-service-delivery", "persona-account-management"] : [])
    ]);

    const support = scoped.personas[0];
    const mappings = listPersonaMappings(support);
    expect(support.name).toBe(`Service Desk Analyst · ${profile.name.split(" · ")[1]}`);
    expect(support.lighthouse).toEqual([]);
    const operations = scoped.personas.find(({ id }) => id === `persona-${audience}-azure-operations`)!;
    const azureMapping = listPersonaMappings(operations).find(({ role }) => role === "Monitoring Contributor")!;
    const boundary = scoped.groups.find(({ id }) => id === azureMapping.groupId)!;
    expect(boundary).toMatchObject({ staffEligibility: "nested-only", roleAssignable: false, pim: { enabled: false } });
    expect(azureMapping.access).toBe("permanent");
    const [operator] = boundary.nestedGroupIds.map((id) => scoped.groups.find((group) => group.id === id));
    const approval = { enabled: true, requireApproval: true, requireMfa: true, requireJustification: true };
    expect(operator).toMatchObject({ staffEligibility: { countryCodes, assuranceIds }, pim: approval });
    expect(operator?.id).toBe(`grp-${audience}-azure-monitoring-operator`);

    const groupsById = new Map(scoped.groups.map((group) => [group.id, group]));
    const directoryReaders = mappings.find(({ provider, role }) => provider === "GDAP" && role === "Directory Readers")!;
    const helpdesk = mappings.find(({ provider, role }) => provider === "GDAP" && role === "Helpdesk Administrator")!;
    expect(groupsById.get(directoryReaders.groupId)).toMatchObject({
      staffEligibility: "nested-only", roleAssignable: false, nestedGroupIds: [`grp-${audience}-support-reader`]
    });
    expect(groupsById.get(helpdesk.groupId)).toMatchObject({
      staffEligibility: "nested-only", roleAssignable: false, nestedGroupIds: [`grp-${audience}-support-operator`], pim: { enabled: false }
    });
    expect(groupsById.get(`grp-${audience}-support-operator`)?.pim).toMatchObject(approval);
    const cipp = mappings.find(({ provider }) => provider === "CIPP")!;
    expect(groupsById.get(cipp.groupId)).toMatchObject({ nestedGroupIds: [], pim: approval });
    const gdap = scoped.personas.flatMap(listPersonaMappings).filter(({ provider }) => provider === "GDAP");
    expect(gdap.map(({ role }) => role).sort()).toEqual([...recommendedRoles, ...additionalGdapRoles].sort());
    expect(new Set(gdap.map(({ groupId }) => groupId)).size).toBe(gdap.length);
    const workloadStaffGroups = gdap.filter(({ groupId }) => groupId !== directoryReaders.groupId && groupId !== helpdesk.groupId).map((mapping) => {
      expect(mapping.roleDefinitionId).toBeTruthy();
      const boundary = groupsById.get(mapping.groupId)!;
      expect(boundary).toMatchObject({ staffEligibility: "nested-only", roleAssignable: false, pim: { enabled: false } });
      expect(boundary.nestedGroupIds).toHaveLength(1);
      const staff = groupsById.get(boundary.nestedGroupIds[0])!;
      expect(staff).toMatchObject({ staffEligibility: { countryCodes, assuranceIds }, pim: approval });
      return staff.id;
    });
    expect(new Set(workloadStaffGroups).size).toBe(gdap.length - 2);
    expect(workloadStaffGroups).not.toContain(operator?.id);
    const gdapFindings = validateBlueprint(scoped).filter(({ title }) => title === "Verify nested GDAP access");
    expect(gdapFindings.map(({ path }) => path)).toEqual(gdap.map(({ groupId }) => `groups.${groupId}.nestedGroupIds`));
    const lighthouse = scoped.personas.flatMap(listPersonaMappings).filter(({ provider }) => provider === "Lighthouse");
    expect(lighthouse.map(({ role }) => role).sort()).toEqual([...lighthouseRoles, "Reader"].sort());
    for (const role of ["Contributor", "Managed Services Registration assignment Delete Role"]) {
      const mapping = lighthouse.find((entry) => entry.role === role)!;
      const target = groupsById.get(mapping.groupId)!;
      expect(target.staffEligibility).toBe("nested-only");
      expect(groupsById.get(target.nestedGroupIds[0])?.pim).toMatchObject(approval);
    }
    expect(createLighthouseTemplate(scoped)).toMatchObject({ includedAssignments: 16, omittedAssignments: 0 });
  });

  it("keeps routine SOC and cloud engineering access at Reader and Operator levels", () => {
    const example = createManagedAzureBlueprint();
    const scoped = resolveCustomerBlueprint(example, example.customerProfiles![0]);
    const soc = scoped.personas.find(({ id }) => id === "persona-general-azure-security")!;
    const engineering = scoped.personas.find(({ id }) => id === "persona-general-engineering")!;
    const sentinelEngineering = scoped.personas.find(({ id }) => id === "persona-general-sentinel-engineering")!;
    const serviceReview = scoped.personas.find(({ id }) => id === "persona-general-azure-service-review")!;
    expect(soc.lighthouse.map(({ roleName }) => roleName)).toEqual([
      "Security Reader", "Microsoft Sentinel Reader", "Microsoft Sentinel Responder", "Microsoft Sentinel Playbook Operator"
    ]);
    expect(sentinelEngineering.lighthouse.map(({ roleName }) => roleName)).toEqual(["Microsoft Sentinel Contributor"]);
    expect(serviceReview.lighthouse.map(({ roleName }) => roleName)).toEqual(["Monitoring Reader"]);
    for (const persona of [soc, engineering, serviceReview]) {
      expect(scoped.groups.filter(({ id }) => persona.groupIds.includes(id)).every(({ accessLevel }) => accessLevel !== "Administrator")).toBe(true);
    }
    expect(scoped.groups.find(({ id }) => id === "grp-general-engineering-operator")?.pim.enabled).toBe(true);
  });
});
