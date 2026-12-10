import { describe, expect, it } from "vitest";
import { buildGdapSetupChecklist } from "./gdap-checklist";
import { createLighthouseTemplate } from "./lighthouse";
import { listPersonaMappings } from "./mappings";
import { buildAccessReview } from "./report";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import { createTeamBasedBlueprint } from "./team-based-profile";
import { validateBlueprint } from "./validation";

describe("Team-based MSP example", () => {
  it("produces a deterministic, editable and valid native blueprint", () => {
    const blueprint = createTeamBasedBlueprint();
    expect(blueprint.settings.managingTenantId).toBe("");
    expect(validateBlueprint(blueprint).filter(({ severity }) => severity === "error")).toEqual([]);
    expect(parseBlueprint(serializeBlueprint(blueprint, "yaml"))).toEqual(blueprint);
    expect(parseBlueprint(serializeBlueprint(blueprint, "json"))).toEqual(blueprint);
    expect(createTeamBasedBlueprint()).toEqual(blueprint);
  });

  it("routes an eligible staff group through its GDAP bundle, with independent CIPP and Azure paths", () => {
    const { personas, groups } = createTeamBasedBlueprint();
    const operator = personas.find(({ name }) => name === "Security Operations · Operator · Secure")!;
    const reader = personas.find(({ name }) => name === "Security Operations · Reader · Secure")!;
    const groupsById = new Map(groups.map((group) => [group.id, group]));
    const [staff, bundle] = operator.groupIds.map((id) => groupsById.get(id)!);
    const [readerStaff] = reader.groupIds.map((id) => groupsById.get(id)!);

    expect(staff).toMatchObject({
      nestedGroupIds: [],
      staffEligibility: { countryCodes: ["GB"], assuranceIds: ["assurance-sc-clearance"] },
      pim: { enabled: true, requireMfa: true, requireApproval: true, requireJustification: true }
    });
    expect(readerStaff).toMatchObject({ nestedGroupIds: [], pim: { enabled: true, requireApproval: false } });
    expect(bundle).toMatchObject({ nestedGroupIds: [staff.id], staffEligibility: "nested-only", pim: { enabled: false } });
    expect(operator.gdap[0].role).toBe("Security Operator");
    expect(groupsById.get(operator.gdap[0].groupId)?.nestedGroupIds).toEqual([bundle.id]);
    expect(operator.lighthouse[0]).toMatchObject({ roleName: "Microsoft Sentinel Responder", access: "permanent" });
    expect(groupsById.get(operator.lighthouse[0].groupId)?.nestedGroupIds).toEqual([staff.id]);
    expect(groupsById.get(operator.cipp!.groupId)?.nestedGroupIds).toContain(staff.id);

    const voice = personas.filter(({ name }) => name.startsWith("Voice Engineering") && name.endsWith("Secure"));
    expect(voice).toHaveLength(4);
    expect(new Set(voice.map(({ groupIds }) => groupIds[0])).size).toBe(voice.length);
    for (const persona of voice) {
      expect(persona.cipp).toEqual(operator.cipp);
      expect(persona.lighthouse).toEqual([]);
    }
  });

  it("keeps one mapped group per GDAP role and audience, and produces a deduplicated checklist", () => {
    const blueprint = createTeamBasedBlueprint();
    const profile = blueprint.customerProfiles!.find(({ id }) => id === "customer-team-standard-core")!;
    const review = buildAccessReview(blueprint, profile);
    const sharedRoleMappings = review.mappings.filter(({ provider, role }) => provider === "GDAP" && role === "Directory Readers");
    expect(sharedRoleMappings.map(({ personaName }) => personaName)).toEqual([
      "Service Desk · Reader · Standard", "Cloud Engineering · Reader · Standard"
    ]);
    expect(new Set(sharedRoleMappings.map(({ groupId }) => groupId)).size).toBe(1);
    const checklist = buildGdapSetupChecklist(review, "cipp")!;
    expect(checklist.cippConflicts).toEqual([]);
    const setup = checklist.sections.find(({ title }) => title === "Set up or verify CIPP Group Mappings")!;
    expect(setup.items.filter(({ label }) => label.endsWith("→ Directory Readers"))).toHaveLength(1);
    expect(checklist.sections.find(({ title }) => title === "Nest groups")?.items.map(({ label }) => label)).toContain(
      "Add SG-DEMO-Standard-Bundle-Service-Desk-Reader as a member of SG-DEMO-Standard-GDAP-Directory-Readers."
    );
  });

  it("keeps Azure coverage independent of staff policy and exports every customer scope", () => {
    const blueprint = createTeamBasedBlueprint();
    const profiles = blueprint.customerProfiles!;
    expect(profiles).toHaveLength(9);

    for (const profile of profiles) {
      const [, audience, coverage] = profile.name.split(" · ");
      const review = buildAccessReview(blueprint, profile);
      expect(review.findings.filter(({ severity }) => severity === "error")).toEqual([]);
      expect(review.sharedAccess).toEqual([]);
      expect(review.model.personas.every(({ name }) => name.endsWith(` · ${audience}`))).toBe(true);
      expect(review.model.groups.every(({ name }) => name.startsWith(`SG-DEMO-${audience}-`))).toBe(true);
      const mappings = review.model.personas.flatMap(listPersonaMappings);
      const azureRoles = new Set(mappings.filter(({ provider }) => provider === "Lighthouse").map(({ role }) => role));
      expect(azureRoles.has("Support Request Contributor")).toBe(true);
      expect(azureRoles.has("Virtual Machine Contributor")).toBe(coverage !== "Core");
      expect(azureRoles.has("Microsoft Sentinel Responder")).toBe(coverage === "Security");
      expect(createLighthouseTemplate(review.model)).toMatchObject({
        includedAssignments: azureRoles.size, omittedAssignments: 0, duplicateAssignments: expect.any(Number)
      });
    }
  });
});
