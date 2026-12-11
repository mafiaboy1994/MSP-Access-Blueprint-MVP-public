import { groupStaffEligibility } from "./access-policies";
import type { AccessReview } from "./report";

export interface ChecklistItem {
  id: string;
  label: string;
  detail?: string;
}

export interface ChecklistSection {
  title: string;
  items: ChecklistItem[];
}

export function buildGroupSetupSections(review: AccessReview, groupIds: ReadonlySet<string>): ChecklistSection[] {
  const groupsById = new Map(review.model.groups.map((group) => [group.id, group]));
  const groups = review.groups.filter(({ id }) => groupIds.has(id) && !groupsById.get(id)?.partnerCenterRole);
  const sections: ChecklistSection[] = [{
    title: "Create or reuse groups in the partner tenant",
    items: groups.map((group) => ({
      id: `group-${group.id}`, label: group.name || group.id, detail: `${group.membership} · ${group.staffAudience}`
    }))
  }];
  const nesting = groups.flatMap((parent) =>
    [...new Set(groupsById.get(parent.id)?.nestedGroupIds)].filter((childId) => !groupsById.get(childId)?.partnerCenterRole)
      .map((childId) => ({
        id: JSON.stringify(["nest", parent.id, childId]),
        label: `Add ${groupsById.get(childId)?.name || childId} as a member of ${parent.name || parent.id}.`
      }))
  );
  if (nesting.length) sections.push({ title: "Nest groups", items: nesting });

  const pim = groups.flatMap((group) => {
    const modelGroup = groupsById.get(group.id)!;
    if (modelGroup.pim.policyUnrecorded) {
      return [{
        id: `pim-unrecorded-${group.id}`,
        label: `Confirm the PIM policy for ${group.name || group.id}.`,
        detail: "The blueprint records an activation group. Agree its membership and activation settings before granting access."
      }];
    }
    if (!modelGroup.pim.enabled) return [];
    return [{
      id: `pim-${group.id}`,
      label: `Configure PIM for Groups membership settings on ${group.name || group.id}.`,
      detail: `${group.pim}. ${groupStaffEligibility(modelGroup) === "nested-only"
        ? "This group is planned for nested membership. Confirm how eligibility will be assigned."
        : "Assign approved staff as eligible members."}${modelGroup.pim.requireApproval ? " Select approvers in Entra." : ""}`
    }];
  });
  if (pim.length) sections.push({ title: "Configure PIM", items: pim });
  return sections.filter(({ items }) => items.length > 0);
}
