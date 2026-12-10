import { describe, expect, it } from "vitest";
import { createBlankBlueprint } from "./blueprint-profiles";
import { createJobFunctionDraft, jobFunctionStarters } from "./job-function-starters";
import { appendPersonaDraft } from "./persona-starters";
import { validateBlueprint } from "./validation";

describe("job function starters", () => {
  it("offers every job function in the example as an audience-neutral draft with valid mappings", () => {
    const blueprint = createBlankBlueprint();
    expect(jobFunctionStarters).toHaveLength(25);
    for (const template of jobFunctionStarters) {
      const draft = createJobFunctionDraft(template, "SG-TEST", blueprint);
      expect(draft.persona.name).not.toMatch(/ · (General|UK-based|UK SC)$/);
      expect(draft.groups.map(({ id }) => id)).toEqual(draft.persona.groupIds);
      expect(draft.groups.every(({ nestedGroupIds, staffEligibility }) => nestedGroupIds.length === 0 && staffEligibility === undefined)).toBe(true);
      expect(validateBlueprint(appendPersonaDraft(blueprint, draft)).filter(({ severity }) => severity === "error")).toEqual([]);
    }
    expect(blueprint.personas).toEqual([]);
    expect(blueprint.groups).toEqual([]);
  });

  it("previews stand-alone GDAP helpdesk and compute access with separate PIM groups", () => {
    const blank = createBlankBlueprint();
    const desk = createJobFunctionDraft(jobFunctionStarters.find(({ persona }) => persona.name === "Service Desk Analyst")!, "SG-TEST", blank);
    const helpdesk = desk.persona.gdap.find(({ role }) => role === "Helpdesk Administrator")!;
    expect(desk.persona.lighthouse).toEqual([]);
    expect(desk.groups.find(({ id }) => id === helpdesk.groupId)?.pim).toMatchObject({ enabled: true, requireApproval: true });
    expect(desk.persona.cipp?.groupId).not.toBe(helpdesk.groupId);

    const template = jobFunctionStarters.find(({ persona }) => persona.name === "Cloud Engineer")!;
    const cloud = createJobFunctionDraft(template, "SG-TEST", blank);
    expect(cloud.persona.lighthouse.map(({ roleName }) => roleName)).toEqual(["Reader", "Virtual Machine Contributor"]);
    expect(cloud.groups.map(({ pim }) => pim.enabled)).toEqual([false, true]);
    const next = createJobFunctionDraft(template, "SG-TEST", appendPersonaDraft(blank, cloud));
    expect(next.persona.name).toBe("Cloud Engineer 2");
    expect(next.groups.every(({ id, name }) => !cloud.groups.some((group) => group.id === id || group.name === name))).toBe(true);
  });
});
