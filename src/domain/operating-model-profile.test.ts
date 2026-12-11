import { describe, expect, it } from "vitest";
import { createCustomerBlueprintExport } from "./customers";
import { buildCustomerSetupChecklist, checklistItemKey, customerSetupChecklistMarkdown } from "./customer-setup-checklist";
import { createLighthouseTemplate, lighthouseExportBlocker } from "./lighthouse";
import data from "./operating-model-data.json";
import { createOperatingModelBlueprint } from "./operating-model-profile";
import { accessReviewMarkdown, buildAccessReview } from "./report";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { validateBlueprint } from "./validation";

describe("Managed Services Operating Model", () => {
  it("combines the four platforms, shared agents and separate work for a selected customer", () => {
    const blueprint = createOperatingModelBlueprint();
    const customer = blueprint.customerProfiles!.find(({ id }) => id === "operating-standard-advanced")!;
    const review = buildAccessReview(blueprint, customer);
    const checklist = buildCustomerSetupChecklist(review, "partner-center");
    const title = (prefix: string) => checklist.sections.find((section) => section.title.startsWith(prefix))!;
    expect(title("Entra and PIM · Create").items.length).toBeGreaterThan(0);
    expect(title("GDAP · Confirm").items[0].id).toBe("partner-center-approval");
    const sharedAgents = title("Partner Center · Shared").items.map(({ label }) => label);
    expect(sharedAgents).toEqual(expect.arrayContaining([
      expect.stringContaining("Partner Center Admin agent"), expect.stringContaining("Partner Center Helpdesk agent")
    ]));
    expect(title("Entra and PIM · Create").items.some(({ label }) => /Partner Center.*Target/.test(label))).toBe(false);
    expect(title("CIPP · Application").items.filter(({ id }) => id.startsWith('["cipp-app"'))).toHaveLength(
      new Set(review.mappings.filter(({ provider }) => provider === "CIPP").map(({ groupId, role }) => `${groupId}:${role}`)).size
    );
    const lighthouse = title("Azure Lighthouse · Subscription");
    expect(lighthouse.items.some(({ detail }) => detail?.includes("Allow-list in the template"))).toBe(true);
    expect(title("Azure Lighthouse · Separate").items.map(({ detail }) => detail).join("\n")).toContain("Log Analytics Contributor");
    const download = customerSetupChecklistMarkdown(checklist, new Set([checklistItemKey(lighthouse.items[0])]));
    expect(download).toContain("- [x] Fill in the Lighthouse parameters");
    expect(download).toContain("- [ ] Validate and deploy the supported Lighthouse template");
    expect(download).toContain("## CIPP · Application access");
    expect(download).toContain("## Findings to review");

    const invalidBlueprint = structuredClone(blueprint);
    invalidBlueprint.settings.managingTenantId = "invalid";
    const invalid = buildCustomerSetupChecklist(buildAccessReview(invalidBlueprint, customer), "partner-center");
    const ids = invalid.sections.flatMap(({ items }) => items.map(({ id }) => id));
    expect(ids).toContain("lighthouse-blocker");
    expect(ids).not.toContain("lighthouse-deploy");
    expect(invalid.sections.some(({ title }) => title === "Azure Lighthouse · Separate access setup")).toBe(true);
  });

  it("mirrors the anonymised reference group inventory, edges and activation policies", () => {
    const blueprint = createOperatingModelBlueprint();
    const groups = new Map(blueprint.groups.map((group) => [group.id, group]));
    expect(blueprint.groups).toHaveLength(385);
    expect(blueprint.personas).toHaveLength(131);
    expect(blueprint.settings.managingTenantId).toBe("");
    expect([...groups.values()].flatMap((group) => group.nestedGroupIds.map((child) => [group.id, child]))).toEqual(data.membership);
    expect(data.membership).toHaveLength(523);
    expect(data.activations.filter(({ pim }) => pim)).toHaveLength(126);
    for (const source of data.activations) {
      const persona = blueprint.personas.find(({ id }) => id === `persona-${source.activation}`)!;
      expect(persona.groupIds).toEqual([source.activation, ...source.groups]);
      expect(persona.gdap.map(({ role, groupId }) => [role, groupId])).toEqual(source.gdap);
      expect(persona.cipp && [persona.cipp.groupId, persona.cipp.customRole]).toEqual(source.cipp);
      if (source.pim) expect(groups.get(source.activation)?.pim).toEqual(source.pim);
    }
    expect(new Set(blueprint.personas.flatMap(({ gdap }) => gdap.map(({ role }) => role))).size).toBe(26);
    expect(blueprint.personas.filter(({ name }) => name.includes("· Global"))).toHaveLength(5);
    expect(parseBlueprint(serializeBlueprint(blueprint, "json"))).toEqual(blueprint);
    expect(parseBlueprint(serializeBlueprint(blueprint, "yaml"))).toEqual(blueprint);
    expect(createOperatingModelBlueprint()).toEqual(blueprint);
  });

  it("preserves all nine plan scopes and 97 distinct plan authorizations", () => {
    const blueprint = createOperatingModelBlueprint();
    expect(blueprint.customerProfiles).toHaveLength(9);
    const planCounts: Record<string, number> = {};
    for (const profile of blueprint.customerProfiles!) {
      const model = createCustomerBlueprintExport(blueprint, profile);
      const assignments = new Map(model.personas.flatMap(({ lighthouse }) => lighthouse).map((entry) => [entry.groupId, entry]));
      const plan = profile.name.replace(/^Example /, "").replace(" · ", " ");
      const expected = data.lighthouse.filter(({ plans }) => plans.includes(plan));
      expect([...assignments.keys()].sort()).toEqual(expected.map(({ groupId }) => groupId));
      for (const row of expected) {
        const actual = assignments.get(row.groupId)!;
        expect(actual.roleDefinitionId).toBe(row.roleDefinitionId);
        expect(actual.delegatedRoleDefinitionIds ?? []).toEqual(row.delegatedRoleDefinitionIds);
      }
      planCounts[plan] = assignments.size;
      const findings = validateBlueprint(model);
      expect(lighthouseExportBlocker(model, findings)).toBeUndefined();
      const result = createLighthouseTemplate(model);
      const deployment = JSON.stringify(result.template);
      const directLogAssignments = expected.filter(({ roleName }) => roleName.startsWith("Log Analytics")).length;
      const managedIdentityAssignments = expected.filter(({ delegatedRoleDefinitionIds }) => delegatedRoleDefinitionIds.length).length;
      expect(result.includedAssignments).toBe(expected.length - directLogAssignments);
      expect(result.omittedAssignments).toBe(model.personas.flatMap(({ lighthouse }) => lighthouse)
        .filter(({ roleName }) => roleName.startsWith("Log Analytics")).length);
      expect(result.separateWork).toHaveLength(directLogAssignments + managedIdentityAssignments);
      expect(deployment.match(/"delegatedRoleDefinitionIds":/g)).toHaveLength(managedIdentityAssignments);
      expect(deployment).not.toContain("73c42c96-874c-492b-b04d-ab87d138a893");
      const separateDetails = findings.filter(({ title }) => title === "Separate access setup required").map(({ detail }) => detail);
      expect(new Set(separateDetails).size).toBe(result.separateWork.length);
      expect(parseBlueprint(serializeBlueprint(model, "yaml"))).toEqual(model);
    }
    expect(planCounts).toEqual({
      "Standard Foundation": 9, "Standard Essentials": 15, "Standard Advanced": 19,
      "Restricted Foundation": 5, "Restricted Essentials": 9, "Restricted Advanced": 13,
      "Secure Foundation": 5, "Secure Essentials": 9, "Secure Advanced": 13
    });
  });

  it("keeps the shared Partner Center agent paths and flags their presence in a scoped review", () => {
    const blueprint = createOperatingModelBlueprint();
    const admin = blueprint.groups.find(({ partnerCenterRole }) => partnerCenterRole === "Admin agent")!;
    const helpdesk = blueprint.groups.find(({ partnerCenterRole }) => partnerCenterRole === "Helpdesk agent")!;
    for (const [target, name] of [[admin, "Azure Manager"], [helpdesk, "Azure Helpdesk"]] as const) {
      expect(target.nestedGroupIds).toHaveLength(3);
      for (const { groupIds, gdap } of blueprint.personas.filter((persona) => persona.name.includes(name))) {
        expect(target.nestedGroupIds).toContain(groupIds[0]);
        expect(gdap.map(({ role }) => role)).toEqual(["Directory Readers"]);
      }
    }
    const profile = blueprint.customerProfiles!.find(({ id }) => id === "operating-restricted-advanced")!;
    const review = buildAccessReview(blueprint, profile);
    expect(review.sharedAccess.join("\n")).toContain("Partner Center Admin agent");
    expect(review.sharedAccess.join("\n")).toContain("Partner Center Helpdesk agent");
    const markdown = accessReviewMarkdown(review);
    expect(markdown).toContain("Managed identity role assignment only");
    expect(markdown).toContain("approver justification required");
  });
});
