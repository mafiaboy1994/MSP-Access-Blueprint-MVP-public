import { groupStaffEligibility } from "./access-policies";
import { listPersonaMappings, mappingKey } from "./mappings";
import type { Blueprint, CustomerProfile } from "./types";

export function resolveCustomerBlueprint(blueprint: Blueprint, profile?: CustomerProfile): Blueprint {
  if (!profile) return blueprint;
  const excludedPersonas = new Set(profile.excludedPersonaIds);
  const excludedMappings = new Set(profile.excludedMappings.map(mappingKey));
  const personas = blueprint.personas.filter((persona) => !excludedPersonas.has(persona.id)).map((persona) => {
    const allowed = (provider: "CIPP" | "GDAP" | "Lighthouse", id: string) =>
      !excludedMappings.has(mappingKey({ personaId: persona.id, provider, id }));
    const filtered = { ...persona };
    if (!allowed("CIPP", "cipp")) delete filtered.cipp;
    filtered.gdap = persona.gdap.filter(({ id }) => allowed("GDAP", id));
    filtered.lighthouse = persona.lighthouse.filter(({ id }) => allowed("Lighthouse", id));
    return filtered;
  });

  const groupsById = new Map(blueprint.groups.map((group) => [group.id, group]));
  const relevant = new Set(personas.flatMap((persona) => [
    ...persona.groupIds,
    ...listPersonaMappings(persona).map((mapping) => mapping.groupId)
  ]));
  for (const id of relevant) {
    for (const nested of groupsById.get(id)?.nestedGroupIds ?? []) relevant.add(nested);
  }
  const { customerProfiles: _profiles, accessPolicies: _policies, staffAssurances, ...base } = blueprint;
  const groups = blueprint.groups.filter(({ id }) => relevant.has(id));
  const usedAssurances = new Set(groups.flatMap((group) => {
    const audience = groupStaffEligibility(group);
    return audience && audience !== "nested-only" ? audience.assuranceIds : [];
  }));
  return {
    ...base, personas, groups,
    ...(staffAssurances && { staffAssurances: staffAssurances.filter(({ id }) => usedAssurances.has(id)) })
  };
}

export function currentOverrides(blueprint: Blueprint, profile: CustomerProfile) {
  const personaIds = new Set(blueprint.personas.map(({ id }) => id));
  const mappingIds = new Set(blueprint.personas.flatMap(listPersonaMappings).map(mappingKey));
  return {
    excludedPersonaIds: profile.excludedPersonaIds.filter((id) => personaIds.has(id)),
    excludedMappings: profile.excludedMappings.filter((mapping) => mappingIds.has(mappingKey(mapping)))
  };
}

export function sharedAccessFindings(blueprint: Blueprint, profile: CustomerProfile): string[] {
  const effective = resolveCustomerBlueprint(blueprint, profile);
  const active = effective.personas.flatMap(listPersonaMappings);
  const activeIds = new Set(active.map(mappingKey));
  const groupNames = new Map(blueprint.groups.map(({ id, name }) => [id, name]));
  const findings = new Set<string>();
  const excludedIds = new Set(profile.excludedPersonaIds);
  for (const persona of blueprint.personas) {
    if (excludedIds.has(persona.id)) {
      for (const groupId of persona.groupIds) {
        if (active.some((mapping) => mapping.groupId === groupId)) {
          findings.add(`${persona.name} is excluded, but ${groupNames.get(groupId) ?? groupId} still carries customer access. Review group membership.`);
        }
      }
    }
    for (const mapping of listPersonaMappings(persona)) {
      if (activeIds.has(mappingKey(mapping))) continue;
      const shared = active.some((other) => other.groupId === mapping.groupId && other.provider === mapping.provider &&
        (other.roleDefinitionId ?? other.role).toLowerCase() === (mapping.roleDefinitionId ?? mapping.role).toLowerCase());
      if (shared) {
        findings.add(`${mapping.provider} ${mapping.role} remains on ${groupNames.get(mapping.groupId) ?? mapping.groupId} through another persona.`);
      }
    }
  }
  return [...findings];
}
