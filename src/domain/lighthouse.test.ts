import { describe, expect, it } from "vitest";
import { createLighthouseTemplate } from "./lighthouse";
import { freshSample } from "./sample";

describe("createLighthouseTemplate", () => {
  it("emits a parameterised subscription template without a live tenant write", () => {
    const result = createLighthouseTemplate(freshSample());
    const resources = result.template.resources as Array<Record<string, unknown>>;
    const parameters = result.template.parameters as Record<string, Record<string, unknown>>;

    expect(result.includedAssignments).toBe(5);
    expect(result.omittedAssignments).toBe(0);
    expect(parameters.managedByTenantId.defaultValue).toBeUndefined();
    expect(resources).toHaveLength(2);
    expect(resources[0]).toMatchObject({
      type: "Microsoft.ManagedServices/registrationDefinitions",
      apiVersion: "2022-10-01"
    });
    expect(JSON.stringify(result.template)).toContain("00000000-0000-0000-0000-000000000000");
  });

  it("omits assignments outside the reviewed supported role catalogue", () => {
    const blueprint = freshSample();
    blueprint.personas[0].lighthouse.push({
      id: "lh-unsupported-owner",
      groupId: "grp-support-reader",
      roleName: "Owner",
      roleDefinitionId: "8e3af657-a8ff-443c-a75c-2fe8c4bcb635",
      access: "permanent"
    });

    const result = createLighthouseTemplate(blueprint);
    expect(result.includedAssignments).toBe(5);
    expect(result.omittedAssignments).toBe(1);
    expect(JSON.stringify(result.template)).not.toContain("8e3af657-a8ff-443c-a75c-2fe8c4bcb635");
  });

  it("converts eligible policy duration to ISO 8601", () => {
    const result = createLighthouseTemplate(freshSample());
    const resources = result.template.resources as Array<Record<string, unknown>>;
    const definition = resources[0].properties as { eligibleAuthorizations: Array<{ justInTimeAccessPolicy: { maximumActivationDuration: string } }> };
    expect(definition.eligibleAuthorizations.map((assignment) => assignment.justInTimeAccessPolicy.maximumActivationDuration)).toEqual(["PT2H", "PT2H"]);
  });
});
