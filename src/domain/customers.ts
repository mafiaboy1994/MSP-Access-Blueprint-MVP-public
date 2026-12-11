import { groupStaffEligibility, listAccessPolicies, policyCriteria } from "./access-policies";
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

export function createCustomerBlueprintExport(blueprint: Blueprint, profile: CustomerProfile): Blueprint {
  const scoped = resolveCustomerBlueprint(blueprint, profile);
  const accessPolicies = listAccessPolicies(blueprint).filter(({ id }) => id === profile.accessPolicyId);
  const assuranceIds = new Set(scoped.staffAssurances?.map(({ id }) => id));
  for (const policy of accessPolicies) {
    const criteria = policyCriteria(policy);
    for (const id of criteria.assuranceIds) assuranceIds.add(id);
    for (const { assuranceIds: countryAssuranceIds } of criteria.countryRequirements ?? []) {
      for (const id of countryAssuranceIds) assuranceIds.add(id);
    }
  }

  return {
    ...scoped,
    customerProfiles: [{ ...profile, excludedPersonaIds: [], excludedMappings: [] }],
    accessPolicies,
    ...(blueprint.staffAssurances && {
      staffAssurances: blueprint.staffAssurances.filter(({ id }) => assuranceIds.has(id))
    })
  };
}

export function sharedAccessFindings(blueprint: Blueprint, profile: CustomerProfile): string[] {
  const effective = resolveCustomerBlueprint(blueprint, profile);
  const active = effective.personas.flatMap(listPersonaMappings);
  const activeIds = new Set(active.map(mappingKey));
  const groups = new Map(blueprint.groups.map((group) => [group.id, group]));
  const groupName = (id: string) => groups.get(id)?.name || id;
  const findings = new Set<string>();
  const excludedIds = new Set(profile.excludedPersonaIds);
  const excludedPersonasByGroup = new Map<string, Set<string>>();
  for (const persona of blueprint.personas) {
    if (excludedIds.has(persona.id)) {
      for (const groupId of persona.groupIds) {
        const names = excludedPersonasByGroup.get(groupId) ?? new Set<string>();
        names.add(persona.name);
        excludedPersonasByGroup.set(groupId, names);
      }
    }
    for (const mapping of listPersonaMappings(persona)) {
      if (activeIds.has(mappingKey(mapping))) continue;
      const shared = active.some((other) => other.groupId === mapping.groupId && other.provider === mapping.provider &&
        (other.roleDefinitionId ?? other.role).toLowerCase() === (mapping.roleDefinitionId ?? mapping.role).toLowerCase());
      if (shared) {
        findings.add(`${mapping.provider} ${mapping.role} remains on ${groupName(mapping.groupId)} through another persona.`);
      }
    }
  }

  if (excludedPersonasByGroup.size === 0) return [...findings];

  const mappingsByGroup = new Map<string, Set<string>>();
  for (const mapping of active) {
    const roles = mappingsByGroup.get(mapping.groupId) ?? new Set<string>();
    roles.add(`${mapping.provider} ${mapping.role}`);
    mappingsByGroup.set(mapping.groupId, roles);
  }
  for (const [rootId, roles] of mappingsByGroup) {
    const pending = [{ id: rootId, path: [groupName(rootId)] }];
    const visited = new Set([rootId]);
    for (const { id, path } of pending) {
      for (const persona of excludedPersonasByGroup.get(id) ?? []) {
        if (id === rootId) {
          findings.add(`${persona} is excluded, but ${groupName(id)} still carries customer access. Review group membership.`);
        } else {
          findings.add(`${persona} is excluded, but ${[...roles].join(", ")} may still be available through ${path.join(" → ")}. Verify nested membership and access in the intended workloads.`);
        }
      }
      for (const child of groups.get(id)?.nestedGroupIds ?? []) {
        if (visited.has(child)) continue;
        visited.add(child);
        pending.push({ id: child, path: [...path, groupName(child)] });
      }
    }
  }
  return [...findings];
}
