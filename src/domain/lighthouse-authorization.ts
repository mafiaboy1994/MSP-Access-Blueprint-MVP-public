import { findLighthouseRole } from "./catalogs";
import type { LighthouseAssignment } from "./types";

const userAccessAdministrator = "18d7d88d-d35e-4fb5-a5c3-7773c20a72d9";
const logAnalyticsReader = "73c42c96-874c-492b-b04d-ab87d138a893";
const logAnalyticsContributor = "92aaf0da-9dab-42b6-94a3-d43ce8d16293";

export function planLighthouseAuthorization(assignment: LighthouseAssignment) {
  const role = findLighthouseRole(assignment.roleDefinitionId);
  const delegated = assignment.delegatedRoleDefinitionIds ?? [];
  if (!role) return { error: `${assignment.roleName} is outside the role catalogue.` };
  if (role.roleDefinitionId === userAccessAdministrator) {
    if (assignment.access !== "permanent" || !delegated.length) {
      return { error: "User Access Administrator requires a permanent authorization with an explicit managed identity role allow-list." };
    }
    const delegatedIds = [...new Set(delegated.map((id) => id.trim().toLowerCase()))].sort();
    // Microsoft documents Log Analytics Contributor for managed identities, separately from direct authorizations.
    const rejected = delegatedIds.filter((id) =>
      !findLighthouseRole(id)?.supported && id !== logAnalyticsContributor && id !== logAnalyticsReader);
    if (rejected.length) {
      return { error: `Review unsupported managed identity role definitions: ${rejected.map((id) => findLighthouseRole(id)?.name ?? (id || "(blank)")).join(", ")}.` };
    }
    const verifiedIds = delegatedIds.filter((id) => id !== logAnalyticsReader);
    if (!verifiedIds.length) {
      return { error: "At least one reviewed managed identity role is required before this authorization can be exported." };
    }
    return {
      authorization: { ...assignment, roleDefinitionId: role.roleDefinitionId, delegatedRoleDefinitionIds: verifiedIds },
      ...(verifiedIds.length < delegatedIds.length && {
        separateWork: "Log Analytics Reader is recorded for managed identities. Verify support separately before adding it to the allow-list."
      })
    };
  }
  if (delegated.length) return { error: "Only User Access Administrator can record delegated role definitions." };
  if (role.roleDefinitionId === logAnalyticsReader || role.roleDefinitionId === logAnalyticsContributor) {
    return { separateWork: `${role.name} requires a separate customer-approved access path. Azure Lighthouse excludes direct roles with DataActions.` };
  }
  if (!role.supported) return { error: role.reason ?? `${role.name} is not supported.` };
  return { authorization: { ...assignment, roleDefinitionId: role.roleDefinitionId } };
}
