import { describe, expect, it } from "vitest";
import { createManagedAzureBlueprint } from "./blueprint-profiles";
import { buildGdapSetupChecklist, gdapChecklistMarkdown } from "./gdap-checklist";
import { buildAccessReview } from "./report";

describe("customer GDAP setup checklist", () => {
  it("shows only the selected customer's GDAP boundaries, nested groups and PIM policies", () => {
    const blueprint = createManagedAzureBlueprint();
    const profile = blueprint.customerProfiles!.find(({ id }) => id === "customer-example-uk-sc")!;
    const checklist = buildGdapSetupChecklist(buildAccessReview(blueprint, profile), "partner-center")!;
    const [create, nest, pim, approve, roles] = checklist.sections;

    expect(checklist.scope).toBe("Example customer · UK SC");
    expect(create.items).toHaveLength(52);
    expect(create.items.slice(0, 4).map(({ label }) => label)).toEqual([
      "SG-EXAMPLE-UK-SC-Support-Reader", "SG-EXAMPLE-UK-SC-Support-Operator",
      "SG-EXAMPLE-UK-SC-GDAP-Directory-Readers", "SG-EXAMPLE-UK-SC-GDAP-Helpdesk"
    ]);
    expect(nest.items.map(({ label }) => label)).toContain("Add SG-EXAMPLE-UK-SC-Support-Operator as a member of SG-EXAMPLE-UK-SC-GDAP-Helpdesk.");
    expect(pim.items).toHaveLength(25);
    expect(pim.items).toContainEqual(expect.objectContaining({
      label: "Configure PIM for Groups membership settings on SG-EXAMPLE-UK-SC-Support-Operator.",
      detail: expect.stringContaining("2 h · approval required · MFA required · justification required")
    }));
    expect(approve.items[0].id).toBe("partner-center-approval");
    expect(roles.items).toHaveLength(26);
    expect(roles.items.slice(0, 2).map(({ label }) => label)).toEqual([
      "SG-EXAMPLE-UK-SC-GDAP-Directory-Readers → Directory Readers",
      "SG-EXAMPLE-UK-SC-GDAP-Helpdesk → Helpdesk Administrator"
    ]);
    expect(checklist.findings.some(({ title }) => title === "Verify nested GDAP access")).toBe(true);
    const markdown = gdapChecklistMarkdown(checklist, new Set([create.items[0].id]));
    expect(markdown).toContain("- [x] SG-EXAMPLE-UK-SC-Support-Reader");
    expect(markdown).toContain("- [ ] SG-EXAMPLE-UK-SC-Support-Operator");
    expect(markdown).not.toMatch(/SG-EXAMPLE-(GENERAL|UK-SC-CIPP|UK-SC-LH)-/);
  });

  it("drops a customer's excluded mapping and GDAP groups while retaining its Azure assignments", () => {
    const blueprint = createManagedAzureBlueprint();
    const profile = blueprint.customerProfiles![0];
    const support = blueprint.personas[0];
    const helpdesk = support.gdap.find(({ role }) => role === "Helpdesk Administrator")!;
    profile.excludedMappings.push({ personaId: support.id, provider: "GDAP", id: helpdesk.id });
    const review = buildAccessReview(blueprint, profile);
    expect(review.mappings.some(({ role }) => role === "Monitoring Contributor")).toBe(true);
    const checklist = buildGdapSetupChecklist(review, "cipp")!;
    const markdown = gdapChecklistMarkdown(checklist, new Set());
    expect(markdown).not.toMatch(/Helpdesk|Support-Operator/);
    expect(markdown).toContain("## Prepare the CIPP template and onboard the customer");
    profile.excludedPersonaIds.push(...blueprint.personas.filter(({ gdap }) => gdap.length > 0).map(({ id }) => id));
    expect(buildGdapSetupChecklist(buildAccessReview(blueprint, profile), "cipp")).toBeNull();
  });

  it("follows deeper nesting, deduplicates role assignments and flags CIPP's existing-group mapping limit", () => {
    const blueprint = createManagedAzureBlueprint();
    const profile = blueprint.customerProfiles![0];
    const support = blueprint.personas[0];
    const [reader, helpdesk] = support.gdap;
    support.gdap.push({ ...helpdesk, id: "repeated-helpdesk" });
    support.gdap.push({ ...reader, id: "extra-read-on-helpdesk", groupId: helpdesk.groupId });
    const helpdeskGroup = blueprint.groups.find(({ id }) => id === helpdesk.groupId)!;
    const operatorId = helpdeskGroup.nestedGroupIds[0];
    blueprint.groups.push({ ...structuredClone(helpdeskGroup), id: "grp-intermediate", name: "Intermediate", nestedGroupIds: [operatorId] });
    helpdeskGroup.nestedGroupIds = ["grp-intermediate"];

    const review = buildAccessReview(blueprint, profile);
    const cipp = buildGdapSetupChecklist(review, "cipp")!;
    const roleSection = cipp.sections.find(({ title }) => title === "Set up or verify CIPP Group Mappings")!;
    expect(roleSection.items).toHaveLength(27);
    expect(cipp.sections.flatMap(({ items }) => items.map(({ label }) => label))).toContain("Add SG-EXAMPLE-GENERAL-Support-Operator as a member of Intermediate.");
    expect(cipp.cippConflicts).toEqual([expect.stringContaining("SG-EXAMPLE-GENERAL-GDAP-Helpdesk has multiple roles")]);
    expect(buildGdapSetupChecklist(review, "partner-center")?.cippConflicts).toEqual([]);
  });
});
