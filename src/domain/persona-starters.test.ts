import { describe, expect, it } from "vitest";
import { appendPersonaDraft, createStarterDraft, personaStarters } from "./persona-starters";
import { freshSample } from "./sample";
import { validateBlueprint } from "./validation";

describe("persona starters", () => {
  it("suggests service review and keeps the reporting starter free of provider mappings", () => {
    const blueprint = freshSample();
    const delivery = createStarterDraft(personaStarters.serviceDelivery, "SG-MSP", blueprint);
    const account = createStarterDraft(personaStarters.accountManagement, "SG-MSP", blueprint);

    expect(delivery.persona.cipp).toEqual({ groupId: delivery.groups[0].id, customRole: "Service Delivery Review" });
    expect(account.groups[0].name).toBe("SG-MSP-Account-Management-Reports");
    expect(account.persona).toMatchObject({ groupIds: [account.groups[0].id], gdap: [], lighthouse: [] });
    expect(account.persona.cipp).toBeUndefined();
  });

  it("prepares an isolated draft with new group and assignment identities", () => {
    const blueprint = freshSample();
    const starter = personaStarters.cloudEngineering;
    const draft = createStarterDraft(starter, "SG-FICTIONAL", blueprint);
    const group = draft.groups[0];

    expect(draft.persona.id).not.toBe(starter.id);
    expect(draft.persona.name).toBe(`${starter.name} 2`);
    expect(group.name).toBe("SG-FICTIONAL-Cloud-Engineering 2");
    expect(draft.persona.groupIds).toEqual([group.id]);
    expect(draft.persona.lighthouse).toEqual([
      expect.objectContaining({ groupId: group.id, roleName: "Reader", access: "permanent" }),
      expect.objectContaining({
        groupId: group.id,
        roleName: "Contributor",
        access: "eligible",
        accessPolicy: { maximumActivationHours: 2, requireMfa: true, requireApproval: true }
      })
    ]);
    expect(draft.persona.lighthouse.map((assignment) => assignment.id))
      .not.toEqual(starter.lighthouse.map((assignment) => assignment.id));

    draft.persona.lighthouse[1].accessPolicy!.maximumActivationHours = 3;
    expect(blueprint).toEqual(freshSample());
    expect(createStarterDraft(starter, "SG-FICTIONAL", blueprint).persona.lighthouse[1].accessPolicy?.maximumActivationHours).toBe(2);
  });

  it("appends the edited groups and mappings together without overwriting existing data", () => {
    const blueprint = freshSample();
    const draft = createStarterDraft(personaStarters.cloudEngineering, "SG-MSP", blueprint);
    draft.groups[0].name = "SG-MSP-Project-Delivery";
    draft.persona.lighthouse = draft.persona.lighthouse.filter((assignment) => assignment.access === "permanent");

    const updated = appendPersonaDraft(blueprint, draft);
    expect(updated.groups).toEqual([...blueprint.groups, draft.groups[0]]);
    expect(updated.personas).toEqual([...blueprint.personas, draft.persona]);
    expect(updated.personas.at(-1)?.lighthouse.map((item) => item.roleName)).toEqual(["Reader"]);
    expect(validateBlueprint(updated).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(blueprint).toEqual(freshSample());
  });

  it("accepts identical eligible access policies even if the imported fields are in a different order", () => {
    const blueprint = freshSample();
    blueprint.personas[0].lighthouse[1].accessPolicy = {
      requireApproval: true,
      maximumActivationHours: 2,
      requireMfa: true
    };
    const draft = createStarterDraft(personaStarters.cloudEngineering, "SG-MSP", blueprint);

    expect(validateBlueprint(appendPersonaDraft(blueprint, draft)).filter((issue) => issue.severity === "error")).toEqual([]);
  });
});
