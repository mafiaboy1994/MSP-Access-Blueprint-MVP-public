import { describe, expect, it } from "vitest";
import { createBlankBlueprint, createManagedAzureBlueprint } from "./blueprint-profiles";
import { resolveCustomerBlueprint } from "./customers";
import { createLighthouseTemplate } from "./lighthouse";
import { listPersonaMappings } from "./mappings";
import { createPersona } from "./persona-starters";
import { validateBlueprint } from "./validation";
import { addWorkloadDraft, createWorkloadDraft, reusableWorkloadGroups, reuseWorkloadGroup, workloads } from "./workloads";

const [sentinelResponse, vmOperations] = workloads;

describe("reusable workloads", () => {
  it.each(workloads)("prepares the single role and matching access group for $name", (option) => {
    const blueprint = createBlankBlueprint();
    const persona = createPersona([]);
    blueprint.personas.push(persona);
    const draft = createWorkloadDraft(option, "SG-FICTIONAL", blueprint);
    const [group] = draft.groups;

    expect(blueprint.groups).toEqual([]);
    expect(draft.groups).toHaveLength(1);
    expect(group).toMatchObject({ nestedGroupIds: [] });
    expect(group.staffEligibility).toBeUndefined();
    expect(listPersonaMappings(draft.persona)).toEqual([
      expect.objectContaining({ groupId: group.id, provider: option.provider, role: option.role, roleDefinitionId: expect.any(String) })
    ]);
    expect(validateBlueprint(addWorkloadDraft(blueprint, persona.id, draft)).filter(({ severity }) => severity === "error")).toEqual([]);
    if (option === sentinelResponse || option === vmOperations) {
      expect(group.pim).toMatchObject({ enabled: true, requireMfa: true, requireApproval: true, requireJustification: true });
      expect(draft.persona.lighthouse[0].access).toBe("permanent");
    }
  });

  it("applies edited mappings to the existing persona and retains customer overrides", () => {
    const blueprint = createManagedAzureBlueprint();
    const target = blueprint.personas.find(({ id }) => id === "persona-general-support")!;
    const [customer] = blueprint.customerProfiles!;
    customer.excludedMappings.push({ personaId: target.id, provider: "CIPP", id: "cipp" });
    const draft = createWorkloadDraft(vmOperations, "SG-FICTIONAL", blueprint);
    draft.groups[0].name = "SG-Fictional-Customer-VM-Operators";
    draft.groups[0].pim.activationHours = 1;

    const updated = addWorkloadDraft(blueprint, target.id, draft);
    expect(updated.customerProfiles).toBe(blueprint.customerProfiles);
    expect(updated.personas).toHaveLength(blueprint.personas.length);
    expect(updated.personas.find(({ id }) => id === target.id)).toEqual({
      ...target,
      groupIds: [...target.groupIds, draft.groups[0].id],
      lighthouse: [...target.lighthouse, ...draft.persona.lighthouse]
    });
    expect(updated.groups.at(-1)).toEqual(draft.groups[0]);
    const scopedTarget = resolveCustomerBlueprint(updated, customer).personas.find(({ id }) => id === target.id);
    expect(scopedTarget?.cipp).toBeUndefined();
    expect(scopedTarget?.lighthouse).toEqual(draft.persona.lighthouse);
    expect(target.lighthouse).toEqual([]);
    expect(addWorkloadDraft(blueprint, target.id, { ...draft, persona: { ...draft.persona, lighthouse: [] } })).toBe(blueprint);
  });

  it("shares compatible existing groups and keeps repeated additions idempotent", () => {
    const blueprint = createBlankBlueprint();
    const first = createPersona([]);
    const second = createPersona([first]);
    blueprint.personas.push(first, second);
    const initial = createWorkloadDraft(sentinelResponse, "SG-FICTIONAL", blueprint);
    const withFirst = addWorkloadDraft(blueprint, first.id, initial);
    const nextDraft = createWorkloadDraft(sentinelResponse, "SG-FICTIONAL", withFirst);
    expect(reusableWorkloadGroups(withFirst, nextDraft)).toEqual(initial.groups);

    const groupId = initial.groups[0].id;
    const reuse = reuseWorkloadGroup(nextDraft, groupId);
    const shared = addWorkloadDraft(withFirst, second.id, reuse);
    expect(shared.groups).toEqual(initial.groups);
    expect(shared.personas[0]).toBe(withFirst.personas[0]);
    expect(shared.personas[1].lighthouse[0]).toMatchObject({ groupId, id: nextDraft.persona.lighthouse[0].id });
    expect(createLighthouseTemplate(shared)).toMatchObject({ includedAssignments: 1, duplicateAssignments: 1 });
    expect(addWorkloadDraft(shared, second.id, reuse)).toBe(shared);

    const eligible = createWorkloadDraft(sentinelResponse, "SG-FICTIONAL", blueprint);
    eligible.persona.lighthouse[0].access = "eligible";
    eligible.persona.lighthouse[0].accessPolicy = { maximumActivationHours: 1, requireApproval: false, requireMfa: true };
    expect(reusableWorkloadGroups(shared, eligible)).toEqual([]);
    expect(reusableWorkloadGroups(shared, createWorkloadDraft(vmOperations, "SG-FICTIONAL", shared))).toEqual([]);
  });
});
