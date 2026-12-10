import { createJobFunctionTemplates } from "./blueprint-profiles";
import { makeId } from "./ids";
import { listPersonaMappings } from "./mappings";
import { availableName, type PersonaDraft } from "./persona-starters";
import type { AccessGroup, Blueprint } from "./types";

const commonJobOrder = [
  "persona-general-support", "persona-general-azure-security", "persona-general-engineering",
  "persona-service-delivery", "persona-account-management", "persona-general-sentinel-engineering"
];
const jobOrder = new Map(commonJobOrder.map((id, index) => [id, index]));

export const jobFunctionStarters = createJobFunctionTemplates().sort((left, right) =>
  (jobOrder.get(left.persona.id) ?? commonJobOrder.length) - (jobOrder.get(right.persona.id) ?? commonJobOrder.length)
);

export function createJobFunctionDraft(template: PersonaDraft, groupPrefix: string, blueprint: Blueprint): PersonaDraft {
  const mappings = listPersonaMappings(template.persona);
  const ids = new Map<string, string>();
  const groups: AccessGroup[] = [];
  const assignedGroups = mappings.length ? new Set(mappings.map(({ groupId }) => groupId)) : new Set(template.persona.groupIds);
  for (const source of template.groups) {
    if (!assignedGroups.has(source.id)) continue;
    const roles = mappings.filter(({ groupId }) => groupId === source.id).map(({ provider, role }) => `${provider} ${role}`);
    // These curated templates use either direct membership or a single nested staff group.
    const membership = template.groups.find(({ id }) => id === source.nestedGroupIds[0]) ?? source;
    const suffix = source.name.replace(/^SG-EXAMPLE-GENERAL-/, "");
    const group: AccessGroup = {
      id: makeId("grp"),
      name: availableName(`${groupPrefix}-${suffix}`, [...blueprint.groups, ...groups]),
      description: roles.length ? `Planned access for ${roles.join(", ")}.` : source.description,
      groupType: source.groupType,
      membershipType: source.membershipType,
      accessLevel: source.accessLevel,
      roleAssignable: membership.roleAssignable,
      nestedGroupIds: [],
      pim: { ...membership.pim }
    };
    groups.push(group);
    ids.set(source.id, group.id);
  }

  const { name, description, accessLevel, cipp, gdap, lighthouse } = template.persona;
  return {
    groups,
    persona: {
      id: makeId("persona"),
      name: availableName(name, blueprint.personas),
      description,
      accessLevel,
      groupIds: groups.map(({ id }) => id),
      ...(cipp && { cipp: { ...cipp, groupId: ids.get(cipp.groupId)! } }),
      gdap: gdap.map((mapping) => ({ ...mapping, id: makeId("gdap"), groupId: ids.get(mapping.groupId)! })),
      lighthouse: lighthouse.map((assignment) => ({
        ...structuredClone(assignment), id: makeId("lh"), groupId: ids.get(assignment.groupId)!
      }))
    }
  };
}
