import { makeId } from "./ids";
import { ACCESS_LEVELS, type AccessLevel, type Blueprint, type Persona } from "./types";

export function missingAccessLevels(blueprint: Blueprint, persona: Persona): AccessLevel[] {
  const assignedLevels = new Set(blueprint.groups.filter((group) => persona.groupIds.includes(group.id)).map((group) => group.accessLevel));
  return ACCESS_LEVELS.filter((level) => !assignedLevels.has(level));
}

export function addPersonaAccessGroups(blueprint: Blueprint, persona: Persona, levels: AccessLevel[]): Blueprint {
  const slug = (value: string) => value.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  const prefix = ["SG", slug(blueprint.metadata.name).toUpperCase(), slug(persona.name) || "Persona"].filter(Boolean).join("-");
  const names = new Set(blueprint.groups.map((group) => group.name.trim().toLowerCase()));
  const groups = levels.map((accessLevel) => {
    const baseName = `${prefix}-${accessLevel}`;
    let name = baseName;
    for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) name = `${baseName}-${suffix}`;
    names.add(name.toLowerCase());
    const elevated = accessLevel !== "Reader";
    return {
      id: makeId("grp"),
      name,
      description: elevated ? `${accessLevel} access for approved ${persona.name} tasks.` : `Read access for ${persona.name}.`,
      groupType: "security" as const,
      membershipType: "assigned" as const,
      roleAssignable: false,
      nestedGroupIds: [],
      accessLevel,
      pim: { enabled: elevated, activationHours: 1, requireApproval: elevated, requireMfa: true, requireJustification: true }
    };
  });
  return {
    ...blueprint,
    groups: [...blueprint.groups, ...groups],
    personas: blueprint.personas.map((item) => item.id === persona.id
      ? { ...item, groupIds: [...item.groupIds, ...groups.map(({ id }) => id)] } : item)
  };
}

function unlink(persona: Persona, groupId: string): Persona {
  return {
    ...persona,
    groupIds: persona.groupIds.filter((id) => id !== groupId),
    cipp: persona.cipp?.groupId === groupId ? undefined : persona.cipp,
    gdap: persona.gdap.filter((mapping) => mapping.groupId !== groupId),
    lighthouse: persona.lighthouse.filter((mapping) => mapping.groupId !== groupId)
  };
}

export function unlinkGroup(blueprint: Blueprint, personaId: string, groupId: string): Blueprint {
  return { ...blueprint, personas: blueprint.personas.map((persona) => persona.id === personaId ? unlink(persona, groupId) : persona) };
}

export function removeGroup(blueprint: Blueprint, groupId: string): Blueprint {
  return {
    ...blueprint,
    groups: blueprint.groups.filter(({ id }) => id !== groupId).map((group) => ({
      ...group,
      nestedGroupIds: group.nestedGroupIds.filter((id) => id !== groupId)
    })),
    personas: blueprint.personas.map((persona) => unlink(persona, groupId))
  };
}
