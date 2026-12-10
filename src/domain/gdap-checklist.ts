import { groupStaffEligibility } from "./access-policies";
import { gdapSetupRoutes, markdownText, type AccessReview, type GdapSetupRoute } from "./report";

interface ChecklistItem {
  id: string;
  label: string;
  detail?: string;
}

interface ChecklistSection {
  title: string;
  items: ChecklistItem[];
}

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
    for (const nestedId of groupsById.get(id)?.nestedGroupIds ?? []) relevantGroupIds.add(nestedId);
  }

  const groups = review.groups.filter(({ id }) => relevantGroupIds.has(id));
  const sections: ChecklistSection[] = [{
    title: "Create or reuse groups in the partner tenant",
    items: groups.map((group) => ({
      id: `group-${group.id}`,
      label: group.name || group.id,
      detail: `${group.membership} · ${group.staffAudience}`
    }))
  }];

  const nesting = groups.flatMap((parent) =>
    [...new Set(groupsById.get(parent.id)?.nestedGroupIds)].map((childId) => ({
      id: JSON.stringify(["nest", parent.id, childId]),
      label: `Add ${groupsById.get(childId)?.name || childId} as a member of ${parent.name || parent.id}.`
    }))
  );
  if (nesting.length) sections.push({ title: "Nest groups", items: nesting });

  const pim = groups.filter(({ id }) => groupsById.get(id)?.pim.enabled).map((group) => {
    const modelGroup = groupsById.get(group.id)!;
    return {
      id: `pim-${group.id}`,
      label: `Configure PIM for Groups membership settings on ${group.name || group.id}.`,
      detail: `${group.pim}. ${groupStaffEligibility(modelGroup) === "nested-only"
        ? "This group is planned for nested membership. Confirm how eligibility will be assigned."
        : "Assign approved staff as eligible members."}${modelGroup.pim.requireApproval ? " Select approvers in Entra." : ""}`
    };
  });
  if (pim.length) sections.push({ title: "Configure PIM", items: pim });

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
        nesting.length ? "Check that the target workloads recognise the nested members." : "",
        pim.length ? "Verify access before activation, during activation and after expiry." : ""
      ].filter(Boolean).join(" ")
    }]
  });

  const groupPaths = new Set([...relevantGroupIds].flatMap((id) => [
    `groups.${id}`, `groups.${id}.nestedGroupIds`, `groups.${id}.staffEligibility`
  ]));
  const findings = review.findings.filter((issue) => issue.severity !== "info" && (
    issue.provider === "GDAP" || groupPaths.has(issue.path ?? "") ||
    (issue.provider === "Customer policy" && !issue.path?.startsWith("groups."))
  ));
  const rolesPerGroup = new Map<string, number>();
  for (const { groupId } of mappings.values()) rolesPerGroup.set(groupId, (rolesPerGroup.get(groupId) ?? 0) + 1);
  const cippConflicts = cipp ? [...rolesPerGroup].filter(([, count]) => count > 1).map(([id]) =>
    `${groupsById.get(id)?.name || id} has multiple roles. CIPP's advanced existing-group mapping accepts one role per group.`
  ) : [];

  return {
    scope: review.scope,
    blueprintName: review.model.metadata.name,
    staffPolicy: review.staffPolicy,
    route: gdapSetupRoutes.find(({ id }) => id === route)!,
    sections: sections.filter(({ items }) => items.length > 0),
    findings,
    cippConflicts
  };
}

export function gdapChecklistMarkdown(checklist: NonNullable<ReturnType<typeof buildGdapSetupChecklist>>, completed: ReadonlySet<string>): string {
  const { scope, blueprintName, staffPolicy, route, sections, findings, cippConflicts } = checklist;
  return [
    `# GDAP setup checklist · ${markdownText(scope)}`,
    "",
    `**Blueprint** ${markdownText(blueprintName)}`,
    `**Setup path** ${route.name}`,
    ...(staffPolicy ? [`**Customer access policy** ${markdownText(staffPolicy)}`] : []),
    "",
    ...(findings.length || cippConflicts.length ? [
      "## Findings to review before setup",
      "",
      ...findings.map(({ severity, title, detail }) => `- **${severity}** · ${markdownText(`${title}. ${detail}`)}`),
      ...cippConflicts.map((detail) => `- **CIPP** · ${markdownText(detail)}`),
      ""
    ] : []),
    ...sections.flatMap(({ title, items }) => [
      `## ${title}`,
      "",
      ...items.map(({ id, label, detail }) => `- [${completed.has(id) ? "x" : " "}] ${markdownText(label)}${detail ? ` · ${markdownText(detail)}` : ""}`),
      ""
    ]),
    `[${route.sourceLabel}](${route.source})`,
    ""
  ].join("\n");
}
