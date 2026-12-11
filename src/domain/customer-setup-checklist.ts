import { findLighthouseRole } from "./catalogs";
import { buildGdapSetupChecklist } from "./gdap-checklist";
import { createLighthouseTemplate, lighthouseExportBlocker } from "./lighthouse";
import { planLighthouseAuthorization } from "./lighthouse-authorization";
import { markdownText, type AccessReview, type GdapSetupRoute } from "./report";
import { buildGroupSetupSections, type ChecklistItem, type ChecklistSection } from "./setup-groups";

export function checklistItemKey({ id, label, detail }: ChecklistItem) {
  return JSON.stringify([id, label, detail]);
}

export function buildCustomerSetupChecklist(review: AccessReview, route: GdapSetupRoute) {
  const { model } = review;
  const groups = new Map(model.groups.map((group) => [group.id, group]));
  const groupIds = new Set([
    ...model.personas.flatMap(({ groupIds }) => groupIds),
    ...review.mappings.map(({ groupId }) => groupId)
  ]);
  for (const id of groupIds) {
    const group = groups.get(id);
    if (!group || group.partnerCenterRole) continue;
    for (const child of group.nestedGroupIds) groupIds.add(child);
    if (group.pim.approverGroupId) groupIds.add(group.pim.approverGroupId);
  }
  const gdap = buildGdapSetupChecklist(review, route);
  const sections: ChecklistSection[] = [];
  if (model.personas.length > 0 || review.mappings.length > 0) {
    sections.push({
      title: "Confirm customer scope and approvals",
      items: [{
        id: "customer-scope",
        label: "Confirm the approved customer, service coverage and target tenants.",
        detail: review.staffPolicy || "Confirm which staff and approvers the customer has authorised."
      }, {
        id: "customer-findings",
        label: "Review the findings and any groups that could grant access across customer scopes.",
        detail: "Resolve validation errors and record how separate setup items and shared memberships will be handled."
      }]
    });
  }
  sections.push(...buildGroupSetupSections(review, groupIds).map((section) => ({
    ...section, title: `Entra and PIM · ${section.title}`
  })));
  if (groupIds.size) sections.push({
    title: "Entra and PIM · Verify membership",
    items: [{
      id: "entra-membership",
      label: "Verify group ownership, approved staff and live membership.",
      detail: "Confirm standing access, eligible membership and approvers against the customer’s staff policy."
    }]
  });
  if (gdap) {
    sections.push(...gdap.providerSections.map((section) => ({ ...section, title: `GDAP · ${section.title}` })));
  }

  const partnerItems: ChecklistItem[] = model.groups.filter((group) => groupIds.has(group.id) && group.partnerCenterRole)
    .map((group) => ({
      id: `partner-center-${group.id}`,
      label: `Verify the existing Partner Center ${group.partnerCenterRole} path for ${group.name}.`,
      detail: "Confirm live customer bindings, approved membership and access to other customers before making changes."
    }));
  if (partnerItems.length) sections.push({ title: "Partner Center · Shared agent access", items: partnerItems });

  const unbound = model.personas.filter(({ cipp, gdap, lighthouse }) => !cipp && !gdap.length && !lighthouse.length);
  if (unbound.length) sections.push({
    title: "Access plans without provider mappings",
    items: unbound.map(({ id, name, description }) => ({
      id: `unbound-${id}`,
      label: `Confirm how ${name} will be set up.`,
      detail: description || "Agree the target platform, required permissions and approved scope before assigning access."
    }))
  });

  const cippMappings = new Map(review.mappings.filter(({ provider }) => provider === "CIPP")
    .map((mapping) => [JSON.stringify(["cipp-app", mapping.groupId, mapping.role]), mapping]));
  if (cippMappings.size) sections.push({
    title: "CIPP · Application access",
    items: [
      ...[...cippMappings].map(([id, { groupName, role }]) => ({
        id,
        label: `Verify the permissions and bind ${groupName} to ${role} in CIPP.`,
        detail: "Confirm the allowed actions and customer scope before binding the partner group."
      })),
      {
        id: "cipp-verify",
        label: "Test access in CIPP with an approved account.",
        detail: "Check permitted actions and confirm that access outside the approved customer scope is denied."
      }
    ]
  });

  const lighthouseMappings = model.personas.flatMap(({ lighthouse }) => lighthouse);
  if (lighthouseMappings.length) {
    const result = createLighthouseTemplate(model);
    const blocker = lighthouseExportBlocker(model, review.findings);
    const items: ChecklistItem[] = blocker ? [{
      id: "lighthouse-blocker",
      label: "Resolve the Lighthouse template export blocker.",
      detail: blocker
    }] : [{
      id: "lighthouse-parameters",
      label: "Fill in the Lighthouse parameters and confirm the target customer subscription.",
      detail: "Use the managing tenant ID and the live partner group object IDs. Supply an approver object ID if the template requests one."
    }, {
      id: "lighthouse-deploy",
      label: "Validate and deploy the supported Lighthouse template.",
      detail: `Review the ${result.includedAssignments} authorizations in the export and use an authorised identity in the customer tenant.`
    }];
    const managedIdentities = new Map<string, ChecklistItem>();
    for (const assignment of lighthouseMappings) {
      const authorization = planLighthouseAuthorization(assignment).authorization;
      if (!authorization?.delegatedRoleDefinitionIds?.length) continue;
      const id = JSON.stringify(["lighthouse-identities", assignment.groupId, authorization.delegatedRoleDefinitionIds]);
      managedIdentities.set(id, {
        id,
        label: `Confirm the approved managed identities and role assignments for ${groups.get(assignment.groupId)?.name ?? assignment.groupId}.`,
        detail: `Review the target identities and scopes before assigning any roles. Allow-list in the template: ${authorization.delegatedRoleDefinitionIds
          .map((roleId) => findLighthouseRole(roleId)?.name ?? roleId).join(", ")}.`
      });
    }
    sections.push({ title: "Azure Lighthouse · Subscription delegation", items: [...items, ...managedIdentities.values()] });
    if (result.separateWork.length) sections.push({
      title: "Azure Lighthouse · Separate access setup",
      items: result.separateWork.map(({ group, role, detail }) => ({
        id: JSON.stringify(["lighthouse-separate", group, role, detail]),
        label: `Resolve the separate access requirement for ${group}.`,
        detail
      }))
    });
    sections.push({
      title: "Azure Lighthouse · Verify access",
      items: [{
        id: "lighthouse-verify",
        label: "Verify the approved Azure tasks at the agreed scope.",
        detail: "Test standing access and any temporary access before activation, while active and after expiry."
      }]
    });
  }

  return {
    scope: review.scope,
    blueprintName: model.metadata.name,
    staffPolicy: review.staffPolicy,
    sections,
    gdap,
    findings: review.findings.filter(({ severity }) => severity !== "info"),
    sharedAccess: review.sharedAccess
  };
}

export function customerSetupChecklistMarkdown(checklist: ReturnType<typeof buildCustomerSetupChecklist>, completed: ReadonlySet<string>): string {
  const { scope, blueprintName, staffPolicy, sections, gdap, findings, sharedAccess } = checklist;
  const reviewNotes = [...new Set([
    ...findings.map(({ severity, title, detail }) => `${severity} · ${title}. ${detail}`),
    ...sharedAccess,
    ...(gdap?.cippConflicts ?? [])
  ])];
  return [
    `# Customer setup checklist · ${markdownText(scope)}`, "",
    `**Blueprint** ${markdownText(blueprintName)}`,
    ...(staffPolicy ? [`**Staff policy** ${markdownText(staffPolicy)}`] : []),
    ...(gdap ? [`**GDAP setup route** ${gdap.route.name}`] : []), "",
    ...(reviewNotes.length ? ["## Findings to review", "", ...reviewNotes.map((note) => `- ${markdownText(note)}`), ""] : []),
    ...sections.flatMap(({ title, items }) => [
      `## ${title}`, "",
      ...items.map((item) =>
        `- [${completed.has(checklistItemKey(item)) ? "x" : " "}] ${markdownText(item.label)}${item.detail ? ` · ${markdownText(item.detail)}` : ""}`),
      ""
    ]),
    ...(gdap ? [`[${gdap.route.sourceLabel}](${gdap.route.source})`, ""] : [])
  ].join("\n");
}
