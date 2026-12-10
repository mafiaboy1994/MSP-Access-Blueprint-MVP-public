import { describe, expect, it } from "vitest";
import { findGdapRole, findLighthouseRole, GDAP_ROLES, LIGHTHOUSE_ROLES } from "./catalogs";
import { addPersonaAccessGroups, missingAccessLevels } from "./groups";
import { createLighthouseTemplate } from "./lighthouse";
import { freshSample } from "./sample";
import { ACCESS_LEVELS } from "./types";
import { validateBlueprint } from "./validation";

describe("role catalogues and group access levels", () => {
  it("resolves Entra role templates and older name-only GDAP mappings", () => {
    expect(GDAP_ROLES.length).toBeGreaterThan(100);
    expect(findGdapRole({ role: "groups administrator" })).toMatchObject({
      name: "Groups Administrator", templateId: "fdd7a751-b60b-444a-984c-02652fe8fa1c", gdapDocumented: true
    });
    expect(findGdapRole({ role: "", roleTemplateId: "4D6AC14F-3453-41D0-BEF9-A3E0C569773A" })?.name).toBe("License Administrator");
    expect(findGdapRole({ role: "Global Administrator" })?.privileged).toBe(true);
  });

  it("exports a workload role and excludes incompatible, limited and unknown roles", () => {
    expect(LIGHTHOUSE_ROLES.length).toBeGreaterThan(500);
    const blueprint = freshSample();
    const groupId = blueprint.personas[0].groupIds[0];
    const names = [
      "Virtual Machine Contributor",
      "Storage Blob Data Reader",
      "Role Based Access Control Administrator",
      "User Access Administrator"
    ];
    for (const name of names) {
      const { roleDefinitionId } = LIGHTHOUSE_ROLES.find((role) => role.name === name)!;
      blueprint.personas[0].lighthouse.push({ id: name, groupId, roleName: name, roleDefinitionId, access: "permanent" });
    }
    blueprint.personas[0].lighthouse.push({ id: "custom-role", groupId, roleName: "Unreviewed", roleDefinitionId: "custom-role", access: "permanent" });
    expect(findLighthouseRole("9980e02c-c2be-4d73-94e8-173b1dc7cf3c")?.supported).toBe(true);
    const result = createLighthouseTemplate(blueprint);
    expect(result.includedAssignments).toBe(6);
    expect(result.omittedAssignments).toBe(4);
    const validation = validateBlueprint(blueprint);
    expect(validation.filter(({ provider, severity }) => provider === "Lighthouse" && severity === "error")).toHaveLength(4);
    expect(JSON.stringify(result.template)).toContain("9980e02c-c2be-4d73-94e8-173b1dc7cf3c");
  });

  it("adds missing access-level groups with review settings and no new grants", () => {
    const blueprint = freshSample();
    const finance = blueprint.personas.find(({ id }) => id === "persona-finance")!;
    const missing = missingAccessLevels(blueprint, finance);
    expect(missing).toEqual(["Operator", "Administrator"]);

    const updated = addPersonaAccessGroups(blueprint, finance, missing);
    const updatedFinance = updated.personas.find(({ id }) => id === finance.id)!;
    expect(updatedFinance).toMatchObject({ cipp: finance.cipp, gdap: [], lighthouse: [] });
    expect(missingAccessLevels(updated, updatedFinance)).toEqual([]);
    expect(updated.groups.slice(-2).map((group) => group.accessLevel)).toEqual(missing);
    expect(updated.groups.slice(-2).every((group) => group.pim.enabled && group.pim.requireApproval && group.pim.requireMfa)).toBe(true);
    expect(ACCESS_LEVELS).toEqual(["Reader", "Operator", "Administrator"]);
    expect(blueprint).toEqual(freshSample());
  });
});
