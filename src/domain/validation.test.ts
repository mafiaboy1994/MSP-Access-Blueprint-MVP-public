import { describe, expect, it } from "vitest";
import { freshSample } from "./sample";
import { buildAccessReview } from "./report";
import { validateBlueprint } from "./validation";
import type { AccessGroup } from "./types";

describe("validateBlueprint", () => {
  it("keeps the fictional sample free of errors", () => {
    const errors = validateBlueprint(freshSample()).filter((issue) => issue.severity === "error");
    expect(errors).toEqual([]);
  });

  it("rejects active nesting in a role-assignable group", () => {
    const blueprint = freshSample();
    blueprint.groups[0].nestedGroupIds = [blueprint.groups[1].id];

    expect(validateBlueprint(blueprint)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "Entra", title: "Nested active groups are not supported", severity: "error" })
      ])
    );
  });

  it("detects cyclic group nesting", () => {
    const blueprint = freshSample();
    blueprint.groups[2].roleAssignable = false;
    blueprint.groups[3].roleAssignable = false;
    blueprint.groups[2].nestedGroupIds = [blueprint.groups[3].id];
    blueprint.groups[3].nestedGroupIds = [blueprint.groups[2].id];

    expect(validateBlueprint(blueprint)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "Entra", title: "Cyclic group nesting is not valid", severity: "error" })
      ])
    );
  });

  it("rejects unsupported Lighthouse roles", () => {
    const blueprint = freshSample();
    blueprint.personas[0].lighthouse[0] = {
      ...blueprint.personas[0].lighthouse[0],
      roleName: "Owner",
      roleDefinitionId: "8e3af657-a8ff-443c-a75c-2fe8c4bcb635"
    };

    expect(validateBlueprint(blueprint)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "Lighthouse", title: "Unsupported Lighthouse role", severity: "error" })
      ])
    );
  });

  it("warns when an eligible Lighthouse principal lacks standing read access", () => {
    const blueprint = freshSample();
    blueprint.personas[0].lighthouse = blueprint.personas[0].lighthouse.filter((assignment) => assignment.access === "eligible");

    expect(validateBlueprint(blueprint)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "Lighthouse", title: "Eligible assignment needs standing read access", severity: "warning" })
      ])
    );
  });

  it("enforces the GDAP 100-security-group customer limit", () => {
    const blueprint = freshSample();
    const groups: AccessGroup[] = Array.from({ length: 101 }, (_, index) => ({
      id: `gdap-group-${index}`,
      name: `SG-FICTIONAL-${index}`,
      description: "Fictional generated test group",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: false,
      nestedGroupIds: [],
      pim: { enabled: false, activationHours: 1, requireApproval: false, requireMfa: true, requireJustification: true }
    }));
    blueprint.groups = groups;
    blueprint.personas = [{
      id: "persona-generated",
      name: "Generated test persona",
      description: "",
      accessLevel: "Reader",
      groupIds: groups.map((group) => group.id),
      gdap: groups.map((group, index) => ({ id: `mapping-${index}`, groupId: group.id, role: "Directory Readers" })),
      lighthouse: []
    }];

    const persona = blueprint.personas[0];
    const limit = expect.objectContaining({ provider: "GDAP", title: "Customer security-group limit exceeded", severity: "error" });
    const full = { id: "full", name: "Full", description: "", excludedMappings: [], excludedPersonaIds: [] };
    const markExcluded = ({ id }: { id: string }) => ({ id, personaId: persona.id, provider: "GDAP" as const });
    const first = { ...full, id: "first", name: "First", excludedMappings: persona.gdap.slice(51).map(markExcluded) };
    const second = { ...full, id: "second", name: "Second", excludedMappings: persona.gdap.slice(0, 51).map(markExcluded) };

    delete blueprint.customerProfiles;
    expect(validateBlueprint(blueprint)).toContainEqual(limit);
    blueprint.customerProfiles = [first, second, full];
    expect(validateBlueprint(blueprint)).not.toContainEqual(limit);
    expect(validateBlueprint(blueprint)).toContainEqual(expect.objectContaining({ title: "Combined blueprint GDAP groups", severity: "info" }));
    expect(buildAccessReview(blueprint, first).findings).not.toContainEqual(limit);
    expect(buildAccessReview(blueprint, second).findings).not.toContainEqual(limit);
    expect(buildAccessReview(blueprint, full).findings).toContainEqual(limit);
  });
});

