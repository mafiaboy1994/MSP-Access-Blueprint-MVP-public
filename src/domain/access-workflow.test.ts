import { describe, expect, it } from "vitest";
import { compareBlueprints } from "./compare";
import { createCustomerBlueprintExport, explicitCustomerAccess, resolveCustomerBlueprint, sharedAccessFindings } from "./customers";
import { unlinkGroup } from "./groups";
import { createLighthouseTemplate } from "./lighthouse";
import { groupUsage } from "./mappings";
import { createStarterDraft, taskSuggestions } from "./persona-starters";
import { accessReviewMarkdown, buildAccessReview } from "./report";
import { freshSample } from "./sample";
import { parseBlueprint, serializeBlueprint } from "./serialization";

describe("access review workflow", () => {
  it("compares entitlement and policy changes by ID and ignores ordering", () => {
    const previous = freshSample();
    const current = freshSample();
    current.groups.reverse();
    current.personas[0].groupIds.reverse();
    expect(compareBlueprints(previous, current)).toEqual([]);

    current.personas[0].lighthouse[1].accessPolicy!.requireApproval = false;
    current.personas[0].gdap.pop();
    current.personas[0].name = "Service Desk";
    const changes = compareBlueprints(previous, current);
    expect(changes).toHaveLength(3);
    expect(changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ category: "Personas", kind: "Changed", fields: [{ name: "Name", before: "Support", after: "Service Desk" }] }),
      expect.objectContaining({ category: "GDAP", kind: "Removed" }),
      expect.objectContaining({ category: "Lighthouse", kind: "Changed", fields: [{ name: "Approval", before: "Required", after: "Optional" }] })
    ]));
  });

  it("round-trips customer overrides and materializes them without changing the base", () => {
    const blueprint = parseBlueprint(serializeBlueprint(freshSample(), "yaml"), "review.yaml");
    const profile = blueprint.customerProfiles![0];
    const resolved = resolveCustomerBlueprint(blueprint, profile);
    const engineering = resolved.personas.find(({ id }) => id === "persona-cloud-engineering")!;
    expect(engineering.lighthouse.map(({ roleName }) => roleName)).toEqual(["Reader"]);
    expect(createLighthouseTemplate(resolved).includedAssignments).toBe(4);
    expect(resolved.customerProfiles).toBeUndefined();
    expect(blueprint).toEqual(freshSample());
    const legacy = freshSample();
    delete legacy.customerProfiles;
    expect(parseBlueprint(serializeBlueprint(legacy, "json"), "older.json")).toEqual(legacy);
  });

  it("tracks shared access and keeps other personas' mappings when a group is unlinked", () => {
    const blueprint = freshSample();
    const engineering = blueprint.personas.find(({ id }) => id === "persona-cloud-engineering")!;
    const account = blueprint.personas.find(({ id }) => id === "persona-account-management")!;
    const groupId = engineering.groupIds[0];
    account.groupIds.push(groupId);
    account.lighthouse = engineering.lighthouse.map((assignment) => ({ ...assignment, id: `shared-${assignment.id}` }));
    const profile = blueprint.customerProfiles![0];
    expect(groupUsage(blueprint, groupId).map(({ persona }) => persona.id)).toEqual([engineering.id, account.id]);
    expect(createLighthouseTemplate(blueprint).duplicateAssignments).toBe(2);
    expect(sharedAccessFindings(blueprint, profile)).toEqual([expect.stringContaining("Contributor remains")]);

    const unlinked = unlinkGroup(blueprint, account.id, groupId);
    expect(unlinked.groups).toContainEqual(blueprint.groups.find(({ id }) => id === groupId));
    expect(groupUsage(unlinked, groupId)).toEqual([{ persona: engineering, mappings: expect.any(Array) }]);
    expect(sharedAccessFindings(unlinked, profile)).toEqual([]);
  });

  it("keeps explicit customer selections closed to new and changed grants and flags shared paths", () => {
    const blueprint = freshSample();
    const profile = blueprint.customerProfiles![0];
    const scoped = resolveCustomerBlueprint(blueprint, profile);
    profile.accessSelection = explicitCustomerAccess(scoped.personas.filter(({ id }) => id !== "persona-soc"));
    profile.excludedMappings = [];
    const engineering = blueprint.personas.find(({ id }) => id === "persona-cloud-engineering")!;
    const reader = engineering.lighthouse[0];
    const soc = blueprint.personas.find(({ id }) => id === "persona-soc")!;
    const group = blueprint.groups.find(({ id }) => id === reader.groupId)!;
    group.nestedGroupIds.push(soc.groupIds[0]);
    expect(sharedAccessFindings(blueprint, profile)).toContainEqual(expect.stringContaining("Lighthouse Reader"));
    const exportModel = createCustomerBlueprintExport(blueprint, profile);
    expect(parseBlueprint(serializeBlueprint(exportModel, "yaml"))).toEqual(exportModel);
    expect(resolveCustomerBlueprint(exportModel, exportModel.customerProfiles![0]).personas).toEqual(exportModel.personas);

    Object.assign(reader, { ...engineering.lighthouse[1], id: reader.id });
    const review = buildAccessReview(blueprint, profile);
    expect(review.model.personas.find(({ id }) => id === engineering.id)?.lighthouse).toEqual([]);
    expect(review.findings).toContainEqual(expect.objectContaining({ title: "Customer overrides reference removed items" }));
  });

  it("reports customer access and PIM, escaping names from imported files", () => {
    const blueprint = freshSample();
    const profile = blueprint.customerProfiles![0];
    profile.name = "Juniper | <Harbour>";
    const report = buildAccessReview(blueprint, profile);
    const text = accessReviewMarkdown(report);
    expect(report.mappings.filter(({ personaId }) => personaId === "persona-cloud-engineering").map(({ role }) => role)).toEqual(["Reader"]);
    expect(text).toContain("Juniper \\| &#60;Harbour&#62;");
    expect(text).toContain("## Provider mappings");
    expect(text).toContain("For Lighthouse, Permanent describes the role on the mapped group.");
    expect(text).toContain("### Using these GDAP mappings");
    expect(text).toContain("**Partner Center**");
    expect(text).toContain("**CIPP**");
    expect(text).toContain("## Group membership and PIM");
    expect(text).toContain("approval required");
  });

  it("flags a removed override and an excluded persona's still-active shared group", () => {
    const blueprint = freshSample();
    const profile = blueprint.customerProfiles![0];
    const account = blueprint.personas.find(({ id }) => id === "persona-account-management")!;
    account.groupIds.push("grp-support-reader");
    profile.excludedPersonaIds.push(account.id, "persona-deleted");
    const report = buildAccessReview(blueprint, profile);

    expect(report.personas.some(({ id }) => id === account.id)).toBe(false);
    expect(report.findings).toContainEqual(expect.objectContaining({ title: "Customer overrides reference removed items" }));
    expect(report.sharedAccess).toContainEqual(expect.stringContaining("SG-FICTIONAL-Support-Reader still carries customer access"));
  });

  it("reports a nested path from a retained provider group to an excluded persona", () => {
    const blueprint = freshSample();
    const [reader, intermediate, staff] = blueprint.groups;
    reader.nestedGroupIds = [intermediate.id];
    intermediate.nestedGroupIds = [staff.id];
    staff.nestedGroupIds = [reader.id];
    const profile = blueprint.customerProfiles![0];
    profile.excludedPersonaIds.push("persona-soc");
    const report = buildAccessReview(blueprint, profile);

    const warning = report.sharedAccess.find((message) => message.includes("Lighthouse Reader"));
    expect(warning).toContain(`${reader.name} → ${intermediate.name} → ${staff.name}`);
    expect(warning).toContain("GDAP Directory Readers");
    expect(warning).toContain("Verify nested membership and access");
    expect(accessReviewMarkdown(report)).toContain(`${reader.name} → ${intermediate.name} → ${staff.name}`);

    intermediate.nestedGroupIds = [];
    expect(buildAccessReview(blueprint, profile).sharedAccess).toEqual([]);
  });

  it("uses the existing review draft for task suggestions", () => {
    const suggestion = taskSuggestions.find(({ label }) => label === "Read basic directory information")!;
    const draft = createStarterDraft(suggestion.starter, "SG-TEST", freshSample());
    expect(draft.persona.gdap).toEqual([expect.objectContaining({ groupId: draft.groups[0].id, role: "Directory Readers" })]);
    expect(draft.persona.lighthouse).toEqual([]);
  });
});
