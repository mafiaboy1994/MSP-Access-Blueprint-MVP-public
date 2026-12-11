import { gdapSetupRoutes, type AccessReview, type GdapSetupRoute } from "./report";
import type { ChecklistSection } from "./setup-groups";

export function buildGdapSetupChecklist(review: AccessReview, route: GdapSetupRoute) {
  const mappings = new Map<string, AccessReview["mappings"][number]>();
  for (const mapping of review.mappings) {
    if (mapping.provider !== "GDAP") continue;
    const key = JSON.stringify([mapping.groupId, (mapping.roleDefinitionId || mapping.role).trim().toLowerCase()]);
    if (!mappings.has(key)) mappings.set(key, mapping);
  }
  if (!mappings.size) return null;

  const groupsById = new Map(review.model.groups.map((group) => [group.id, group]));
  const relevantGroupIds = new Set([...mappings.values()].map(({ groupId }) => groupId));
  for (const id of relevantGroupIds) {
    const group = groupsById.get(id);
    for (const nestedId of group?.nestedGroupIds ?? []) relevantGroupIds.add(nestedId);
    if (group?.pim.approverGroupId) relevantGroupIds.add(group.pim.approverGroupId);
  }

  const groups = review.model.groups.filter(({ id }) => relevantGroupIds.has(id));
  const sections: ChecklistSection[] = [];

  const cipp = route === "cipp";
  const roles: ChecklistSection = {
    title: cipp ? "Set up or verify CIPP Group Mappings" : "Assign approved roles in the customer’s admin relationship",
    items: [...mappings].map(([key, { groupName, groupId, role }]) => ({
      id: `${route}-${key}`,
      label: `${groupName || groupId} → ${role || "Unspecified role"}`
    }))
  };
  if (cipp) {
    sections.push(roles, {
      title: "Prepare the CIPP template and onboard the customer",
      items: [
        { id: "cipp-template", label: "Create or select a Role Template and confirm it resolves to the planned security groups.", detail: "Use Map an existing group (Advanced) to reuse named groups when needed. Check CIPP service permissions separately." },
        { id: "cipp-invite", label: "Generate the invite from the template and get customer approval." },
        { id: "cipp-onboard", label: "Complete onboarding and confirm the relationship and role assignments are active." }
      ]
    });
  } else {
    sections.push({
      title: "Confirm the customer’s GDAP relationship",
      items: [{ id: "partner-center-approval", label: "Confirm an active customer-approved GDAP relationship includes the roles below. Request approval if needed." }]
    }, roles);
  }
  sections.push({
    title: "Verify delegated access",
    items: [{
      id: "verify-roles",
      label: "Test the intended customer tasks with an approved test account.",
      detail: [
        groups.some(({ nestedGroupIds }) => nestedGroupIds.length) ? "Check that the target workloads recognise the nested members." : "",
        groups.some(({ pim }) => pim.enabled || pim.policyUnrecorded) ? "Verify access before activation, during activation and after expiry." : ""
      ].filter(Boolean).join(" ")
    }]
  });

  const rolesPerGroup = new Map<string, number>();
  for (const { groupId } of mappings.values()) rolesPerGroup.set(groupId, (rolesPerGroup.get(groupId) ?? 0) + 1);
  const cippConflicts = cipp ? [...rolesPerGroup].filter(([, count]) => count > 1).map(([id]) =>
    `${groupsById.get(id)?.name || id} has multiple roles. CIPP's advanced existing-group mapping accepts one role per group.`
  ) : [];

  return {
    route: gdapSetupRoutes.find(({ id }) => id === route)!,
    providerSections: sections,
    cippConflicts
  };
}
