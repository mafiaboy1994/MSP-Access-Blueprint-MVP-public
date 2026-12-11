import { describe, expect, it } from "vitest";
import { explicitCustomerAccess, resolveCustomerBlueprint } from "./customers";
import { buildCustomerSetupChecklist, checklistItemKey, customerSetupChecklistMarkdown } from "./customer-setup-checklist";
import { buildAccessReview } from "./report";
import { createTeamBasedBlueprint } from "./team-based-profile";

describe("customer GDAP setup checklist", () => {
  it("shows the selected customer's direct and nested groups, PIM and approvers", () => {
    const blueprint = createTeamBasedBlueprint();
    const profile = blueprint.customerProfiles!.find(({ id }) => id === "customer-team-secure-core")!;
    const checklist = buildCustomerSetupChecklist(buildAccessReview(blueprint, profile), "partner-center");
    const section = (title: string) => checklist.sections.find((item) => item.title.endsWith(title))!;
    const create = section("Create or reuse groups in the partner tenant");
    const nest = section("Nest groups");
    const pim = section("Configure PIM");
    const approve = checklist.sections.find(({ items }) => items.some(({ id }) => id === "partner-center-approval"))!;
    const roles = checklist.gdap!.providerSections.find(({ items }) => items.some(({ label }) => label.endsWith("Helpdesk Administrator")))!;

    expect(checklist.scope).toBe("Example customer · Secure · Core");
    expect(create.items.map(({ label }) => label)).toContain("SG-DEMO-Secure-Service-PIM-Approvers");
    expect(nest.items.map(({ label }) => label)).toContain("Add SG-DEMO-Secure-Bundle-Service-Desk-Reader as a member of SG-DEMO-Secure-GDAP-Directory-Readers.");
    expect(pim.items).toContainEqual(expect.objectContaining({
      label: "Configure PIM for Groups membership settings on SG-DEMO-Secure-PIM-Service-Desk-Password-Support.",
      detail: expect.stringContaining("SG-DEMO-Secure-Service-PIM-Approvers")
    }));
    expect(approve.items[0].id).toBe("partner-center-approval");
    expect(roles.items).toHaveLength(3);
    expect(roles.items.some(({ label }) => label.includes("Password-Support") && label.endsWith("Helpdesk Administrator"))).toBe(true);
    expect(checklist.findings.some(({ title }) => title === "Verify nested GDAP access")).toBe(true);
    const markdown = customerSetupChecklistMarkdown(checklist, new Set([checklistItemKey(create.items[0])]));
    expect(markdown).toContain(`- [x] ${create.items[0].label}`);
    expect(markdown).not.toMatch(/SG-DEMO-(Standard|UK-based)-/);
    expect(markdown).toContain("Verify access before activation, during activation and after expiry.");
  });

  it("drops an unselected GDAP mapping while retaining Azure assignments", () => {
    const blueprint = createTeamBasedBlueprint();
    const profile = blueprint.customerProfiles![0];
    const selection = profile.accessSelection!;
    selection.mappings = selection.mappings.filter(({ id }) => id !== "gdap-helpdesk-administrator");
    const review = buildAccessReview(blueprint, profile);
    expect(review.mappings.some(({ role }) => role === "Support Request Contributor")).toBe(true);
    const checklist = buildCustomerSetupChecklist(review, "cipp");
    expect(checklist.gdap?.providerSections.flatMap(({ items }) => items).some(({ label }) => label.includes("Password-Support"))).toBe(false);
    const markdown = customerSetupChecklistMarkdown(checklist, new Set());
    expect(markdown).toContain("## GDAP · Prepare the CIPP template and onboard the customer");
    selection.mappings = selection.mappings.filter(({ provider }) => provider !== "GDAP");
    expect(buildCustomerSetupChecklist(buildAccessReview(blueprint, profile), "cipp").gdap).toBeNull();
  });

  it("follows deeper nesting, deduplicates assignments and flags CIPP's mapping limit", () => {
    const blueprint = createTeamBasedBlueprint();
    const profile = blueprint.customerProfiles![0];
    const scoped = resolveCustomerBlueprint(blueprint, profile);
    const support = scoped.personas.find(({ id }) => id.endsWith("service-desk-reader"))!;
    const [directory] = support.gdap;
    support.gdap.push({ ...directory, id: "repeated-reader" });
    support.gdap.push({ ...directory, id: "extra-role", role: "Global Reader", roleTemplateId: undefined });
    const boundary = scoped.groups.find(({ id }) => id === directory.groupId)!;
    const [bundleId] = boundary.nestedGroupIds;
    scoped.groups.push({ ...structuredClone(boundary), id: "grp-intermediate", name: "Intermediate", nestedGroupIds: [bundleId] });
    boundary.nestedGroupIds = ["grp-intermediate"];

    const review = buildAccessReview(scoped, { ...profile, accessSelection: explicitCustomerAccess(scoped.personas) });
    const cipp = buildCustomerSetupChecklist(review, "cipp");
    const roleSection = cipp.gdap!.providerSections.find(({ title }) => title === "Set up or verify CIPP Group Mappings")!;
    expect(roleSection.items).toHaveLength(4);
    expect(cipp.sections.flatMap(({ items }) => items.map(({ label }) => label))).toContain(
      "Add SG-DEMO-Standard-Bundle-Service-Desk-Reader as a member of Intermediate."
    );
    expect(cipp.gdap?.cippConflicts).toEqual([expect.stringContaining("SG-DEMO-Standard-GDAP-Directory-Readers has multiple roles")]);
    expect(buildCustomerSetupChecklist(review, "partner-center").gdap?.cippConflicts).toEqual([]);
  });
});
