import catalogue from "./role-catalogue.json";
import type { GdapMapping, LighthouseRole } from "./types";

export const GDAP_ROLES = catalogue.entra;
export type GdapRole = (typeof GDAP_ROLES)[number];
export const LIGHTHOUSE_ROLES: LighthouseRole[] = catalogue.azure.map((role) => ({
  ...role,
  status: role.status as LighthouseRole["status"],
  supported: role.status === "supported"
}));

const gdapById = new Map(GDAP_ROLES.map((role) => [role.templateId, role]));
const gdapByName = new Map(GDAP_ROLES.map((role) => [role.name.toLowerCase(), role]));
const lighthouseById = new Map(LIGHTHOUSE_ROLES.map((role) => [role.roleDefinitionId, role]));

export function findGdapRole(mapping: Pick<GdapMapping, "role" | "roleTemplateId">): GdapRole | undefined {
  return mapping.roleTemplateId
    ? gdapById.get(mapping.roleTemplateId.trim().toLowerCase())
    : gdapByName.get(mapping.role.trim().toLowerCase());
}

export function findLighthouseRole(roleDefinitionId: string): LighthouseRole | undefined {
  return lighthouseById.get(roleDefinitionId.trim().toLowerCase());
}
