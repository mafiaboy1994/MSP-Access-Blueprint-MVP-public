import { findGdapRole, findLighthouseRole } from "./catalogs";
import type { Blueprint, LighthouseAccessPolicy, MappingReference, Persona } from "./types";

export interface AccessMapping extends MappingReference {
  groupId: string;
  role: string;
  roleDefinitionId?: string;
  delegatedRoleDefinitionIds?: string[];
  access?: "permanent" | "eligible";
  policy?: LighthouseAccessPolicy;
}

export function mappingKey({ personaId, provider, id }: MappingReference): string {
  return JSON.stringify([personaId, provider, id]);
}

export function listPersonaMappings(persona: Persona): AccessMapping[] {
  const personaId = persona.id;
  const mappings: AccessMapping[] = [];
  if (persona.cipp) {
    mappings.push({ personaId, provider: "CIPP", id: "cipp", groupId: persona.cipp.groupId, role: persona.cipp.customRole });
  }
  for (const mapping of persona.gdap) {
    const role = findGdapRole(mapping);
    mappings.push({
      personaId, provider: "GDAP", id: mapping.id, groupId: mapping.groupId,
      role: role?.name ?? mapping.role, roleDefinitionId: role?.templateId ?? mapping.roleTemplateId
    });
  }
  for (const { id, groupId, roleName, roleDefinitionId, access, accessPolicy, delegatedRoleDefinitionIds } of persona.lighthouse) {
    const role = findLighthouseRole(roleDefinitionId);
    mappings.push({
      personaId, provider: "Lighthouse", id, groupId, role: role?.name ?? roleName,
      roleDefinitionId: role?.roleDefinitionId ?? roleDefinitionId, access, policy: accessPolicy,
      ...(delegatedRoleDefinitionIds && { delegatedRoleDefinitionIds })
    });
  }
  return mappings;
}

export function groupUsage(blueprint: Blueprint, groupId: string) {
  return blueprint.personas.flatMap((persona) => {
    const mappings = listPersonaMappings(persona).filter((mapping) => mapping.groupId === groupId);
    return persona.groupIds.includes(groupId) || mappings.length ? [{ persona, mappings }] : [];
  });
}

export function accessDescription(mapping: AccessMapping): string {
  if (mapping.delegatedRoleDefinitionIds?.length) {
    const roles = mapping.delegatedRoleDefinitionIds.map((id) => findLighthouseRole(id)?.name ?? id);
    return `Managed identity role assignment only · ${roles.join(", ")}`;
  }
  if (mapping.access === "permanent") return "Permanent";
  if (mapping.access !== "eligible") return mapping.provider === "CIPP" ? "Application role intent" : "Delegated role";
  if (!mapping.policy) return "Eligible · activation policy missing";
  const { maximumActivationHours, requireMfa, requireApproval } = mapping.policy;
  return `Eligible · ${maximumActivationHours} h · MFA ${requireMfa ? "required" : "optional"} · approval ${requireApproval ? "required" : "optional"}`;
}
