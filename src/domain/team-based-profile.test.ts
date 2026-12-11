import { describe, expect, it } from "vitest";
import { createCustomerBlueprintExport } from "./customers";
import { buildGdapSetupChecklist } from "./gdap-checklist";
import { createLighthouseTemplate, lighthouseExportBlocker } from "./lighthouse";
import { buildAccessReview } from "./report";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { createTeamBasedBlueprint } from "./team-based-profile";
import { validateBlueprint } from "./validation";

describe("Team-based MSP example", () => {
  it("produces a deterministic, editable blueprint with approvers and opt-in exceptions", () => {
    const blueprint = createTeamBasedBlueprint();
    expect(blueprint.settings.managingTenantId).toBe("");
    expect(validateBlueprint(blueprint).filter(({ severity, title }) => severity === "error" || title === "PIM approval setup incomplete")).toEqual([]);
    expect(parseBlueprint(serializeBlueprint(blueprint, "yaml"))).toEqual(blueprint);
    expect(parseBlueprint(serializeBlueprint(blueprint, "json"))).toEqual(blueprint);
    expect(createTeamBasedBlueprint()).toEqual(blueprint);
    expect(blueprint.personas.filter(({ name }) => /^(Account Management|Pre-Sales)/.test(name)).every(({ cipp }) => !cipp)).toBe(true);
    expect(blueprint.personas.filter(({ lighthouse }) => lighthouse.some(({ roleName }) => roleName === "Contributor"))).toHaveLength(3);
    expect(lighthouseExportBlocker(blueprint, [])).toContain("Choose a customer");
  });

  it("separates direct password support, workload administration and SOC elevation", () => {
    const { personas, groups } = createTeamBasedBlueprint();
    const prefix = "persona-team-secure-";
    const passwordSupport = personas.find(({ id }) => id === prefix + "service-desk-password-support")!;
    expect(passwordSupport.gdap).toEqual([expect.objectContaining({ role: "Helpdesk Administrator", groupId: passwordSupport.groupIds[0] })]);
    const staff = groups.find(({ id }) => id === passwordSupport.groupIds[0])!;
    expect(staff).toMatchObject({
      nestedGroupIds: [], staffEligibility: { countryCodes: ["GB"], assuranceIds: ["assurance-sc-clearance"] },
      pim: { enabled: true, requireMfa: true, requireApproval: true, requireJustification: true, approverGroupId: expect.any(String) }
    });
    for (const [task, role] of [["user-administration", "User Administrator"], ["endpoint-policy", "Intune Administrator"],
      ["exchange-administration", "Exchange Administrator"], ["sharepoint-administration", "SharePoint Administrator"]]) {
      const persona = personas.find(({ id }) => id === prefix + "service-desk-" + task)!;
      expect(persona.gdap.map((mapping) => mapping.role)).toEqual([role]);
    }
    const soc = personas.find(({ id }) => id === prefix + "security-operations-operator")!;
    expect(soc.gdap.map(({ role }) => role)).toEqual(["Security Operator"]);
    expect(soc.lighthouse).toEqual([expect.objectContaining({ roleName: "Microsoft Sentinel Responder", access: "permanent" })]);
    const groupsById = new Map(groups.map((group) => [group.id, group]));
    expect(groupsById.get(soc.gdap[0].groupId)?.nestedGroupIds).toEqual([soc.groupIds[1]]);
    expect(groupsById.get(soc.groupIds[1])?.nestedGroupIds).toEqual([soc.groupIds[0]]);
  });

  it("deduplicates a shared reporting role and keeps CSP targets independent", () => {
    const blueprint = createTeamBasedBlueprint();
    const profile = blueprint.customerProfiles!.find(({ id }) => id === "customer-team-standard-core")!;
    const review = buildAccessReview(blueprint, profile);
    const reports = review.mappings.filter(({ provider, role }) => provider === "GDAP" && role === "Reports Reader");
    expect(reports).toHaveLength(2);
    expect(new Set(reports.map(({ groupId }) => groupId)).size).toBe(1);
    const checklist = buildGdapSetupChecklist(review, "cipp")!;
    expect(checklist.cippConflicts).toEqual([]);
    const setup = checklist.providerSections.find(({ title }) => title === "Set up or verify CIPP Group Mappings")!;
    expect(setup.items.filter(({ label }) => label.endsWith("Reports Reader"))).toHaveLength(1);
    const csp = ["manager", "helpdesk"].map((role) => blueprint.personas.find(({ id }) => id === `persona-team-standard-csp-azure-${role}`)!);
    for (const persona of csp) {
      const target = blueprint.groups.find(({ id }) => id === persona.gdap[0].groupId)!;
      expect(target.nestedGroupIds).toEqual([persona.groupIds[0]]);
      expect(review.model.groups.some(({ id }) => id === target.id)).toBe(false);
    }
  });

  it("limits provider coverage by service plan and exports all nine selected scopes", () => {
    const blueprint = createTeamBasedBlueprint();
    expect(blueprint.customerProfiles).toHaveLength(9);
    for (const profile of blueprint.customerProfiles!) {
      const [, audience, coverage] = profile.name.split(" · ");
      const review = buildAccessReview(blueprint, profile);
      expect(review.findings.filter(({ severity }) => severity === "error")).toEqual([]);
      expect(review.sharedAccess).toEqual([]);
      expect(review.model.personas.every(({ name }) => name.endsWith(` · ${audience}`))).toBe(true);
      const roles = (provider: string) => new Set(review.mappings.filter((entry) => entry.provider === provider).map(({ role }) => role));
      const azure = roles("Lighthouse");
      const gdap = roles("GDAP");
      expect([...roles("CIPP")]).toEqual(["Example CIPP Reader"]);
      expect(azure.has("Support Request Contributor")).toBe(true);
      expect(azure.has("Virtual Machine Contributor")).toBe(coverage !== "Core");
      expect(azure.has("Microsoft Sentinel Responder")).toBe(coverage === "Security");
      expect(azure.has("Contributor")).toBe(false);
      expect(gdap.size).toBe(coverage === "Core" ? 3 : coverage === "Operations" ? 6 : 8);
      expect(gdap.has("Intune Administrator")).toBe(coverage !== "Core");
      expect(gdap.has("Security Operator")).toBe(coverage === "Security");
      expect(review.model.personas.some(({ id }) => /managed-identity|csp-/.test(id))).toBe(false);
      expect(createLighthouseTemplate(review.model)).toMatchObject({ includedAssignments: azure.size, omittedAssignments: 0 });
      const scoped = createCustomerBlueprintExport(blueprint, profile);
      expect(lighthouseExportBlocker(scoped, validateBlueprint(scoped))).toBeUndefined();
    }
  });
});
