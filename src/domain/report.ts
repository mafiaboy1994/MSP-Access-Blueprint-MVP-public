import { customerPolicyFindings, describePolicyCriteria, describeStaffEligibility, groupStaffEligibility, listAccessPolicies, listStaffAssurances, policyCriteria } from "./access-policies";
import { currentOverrides, resolveCustomerBlueprint, sharedAccessFindings, staleCustomerReferences } from "./customers";
import { accessDescription, listPersonaMappings } from "./mappings";
import type { AccessGroup, Blueprint, CustomerProfile } from "./types";
import { validateBlueprint } from "./validation";

export const gdapSetupRoutes = [
  {
    id: "partner-center",
    name: "Partner Center",
    guidance: "Request the roles for the customer’s GDAP relationship and get their approval. In that relationship, assign the approved roles to the partner security groups listed here.",
    source: "https://learn.microsoft.com/en-us/partner-center/customers/gdap-assign-microsoft-entra-roles",
    sourceLabel: "Partner Center group assignments"
  },
  {
    id: "cipp",
    name: "CIPP",
    guidance: "Build a Role Template and check its Group Mappings. Use Map an existing group (Advanced) to reuse partner groups, with one role per group. Use the template for the customer invite, then complete onboarding after approval.",
    source: "https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates",
    sourceLabel: "CIPP role templates"
  }
] as const;

export type GdapSetupRoute = (typeof gdapSetupRoutes)[number]["id"];

export const lighthouseAccessNote = "For Lighthouse, Permanent describes the role on the mapped group. Check Group membership and PIM below to see whether staff activate temporary membership in that group or one of its nested groups.";

export function describeGroupPim(group: AccessGroup, names?: ReadonlyMap<string, string>): string {
  const { enabled, activationHours, requireApproval, requireMfa, requireJustification, requireTicket, eligibilityDays } = group.pim;
  if (group.pim.policyUnrecorded) return "Policy unrecorded";
  if (!enabled) return "Disabled";
  const extra = [
    requireTicket === undefined ? undefined : `ticket ${requireTicket ? "required" : "optional"}`,
    eligibilityDays === undefined ? undefined : `eligibility ${eligibilityDays} days`,
    group.pim.approverGroupId && `approver ${names?.get(group.pim.approverGroupId) ?? group.pim.approverGroupId}`,
    group.pim.approvalTimeoutDays && `approval deadline ${group.pim.approvalTimeoutDays} days`,
    group.pim.requireApproverJustification && "approver justification required",
    group.pim.allowPermanentEligibility !== undefined && `permanent eligibility ${group.pim.allowPermanentEligibility ? "allowed" : "disallowed"}`,
    group.pim.allowPermanentActiveAssignment !== undefined && `permanent active assignment ${group.pim.allowPermanentActiveAssignment ? "allowed" : "disallowed"}`,
    group.pim.activeAssignmentDays && `active assignment limit ${group.pim.activeAssignmentDays} days`
  ].filter(Boolean);
  return [
    `${activationHours} h · approval ${requireApproval ? "required" : "optional"} · MFA ${requireMfa ? "required" : "optional"} · justification ${requireJustification ? "required" : "optional"}`,
    ...extra
  ].join(" · ");
}

export function buildAccessReview(blueprint: Blueprint, profile?: CustomerProfile) {
  const model = resolveCustomerBlueprint(blueprint, profile);
  const names = new Map(model.groups.map(({ id, name }) => [id, name]));
  const findings = validateBlueprint(model);
  const policy = profile && listAccessPolicies(blueprint).find(({ id }) => id === profile.accessPolicyId);
  const assurances = listStaffAssurances(blueprint);
  if (profile) {
    findings.unshift(...customerPolicyFindings(blueprint, profile, model));
    const current = currentOverrides(blueprint, profile);
    if (staleCustomerReferences(profile, current)) {
      findings.unshift({
        id: "stale-customer-overrides", severity: "warning", provider: "Blueprint",
        title: "Customer overrides reference removed items",
        detail: "Review the saved access selections before approving customer access."
      });
    }
  }
  const mappings = model.personas.flatMap(listPersonaMappings);
  const personasById = new Map(model.personas.map((persona) => [persona.id, persona]));
  return {
    scope: profile?.name || (profile ? "Unnamed customer" : "Base blueprint"),
    scopeNotes: profile?.description ?? "",
    staffPolicy: policy ? `${policy.name} · ${describePolicyCriteria(policyCriteria(policy), assurances)}` : profile?.accessPolicyId ? "Unavailable policy" : profile ? "No policy selected" : "",
    model,
    findings,
    sharedAccess: profile ? sharedAccessFindings(blueprint, profile) : [],
    personas: model.personas.map((persona) => ({
      id: persona.id,
      name: persona.name,
      purpose: persona.description,
      level: persona.accessLevel,
      groups: persona.groupIds.map((id) => names.get(id) ?? id)
    })),
    groups: model.groups.map((group) => ({
      id: group.id,
      name: group.name,
      intent: group.description,
      level: group.accessLevel ?? "Unspecified",
      membership: `${group.groupType === "security" ? "Security" : "Microsoft 365"} · ${group.membershipType}${group.roleAssignable ? " · role-assignable" : ""}`,
      nested: group.nestedGroupIds.map((id) => names.get(id) ?? id),
      staffAudience: describeStaffEligibility(groupStaffEligibility(group), assurances),
      pim: describeGroupPim(group, names)
    })),
    mappings: mappings.map((mapping) => ({
      ...mapping,
      personaName: personasById.get(mapping.personaId)?.name ?? mapping.personaId,
      groupName: names.get(mapping.groupId) ?? mapping.groupId,
      activation: accessDescription(mapping),
      sharedWith: model.personas.filter((persona) => persona.id !== mapping.personaId && persona.groupIds.includes(mapping.groupId)).map((persona) => persona.name)
    }))
  };
}

export type AccessReview = ReturnType<typeof buildAccessReview>;

// Treat imported names and descriptions as plain table text.
export const markdownText = (value: string) => value.replace(/[&<>:]/g, (character) => `&#${character.charCodeAt(0)};`)
  .replace(/[\\|`*_\[\]~!]/g, "\\$&").replace(/\s+/g, " ").trim();

function table(headers: string[], rows: string[][]) {
  if (rows.length === 0) return ["None in scope."];
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map((cell) => markdownText(cell) || "—").join(" | ")} |`)
  ];
}

export function accessReviewMarkdown(review: AccessReview): string {
  const { model, scope, scopeNotes, staffPolicy, personas, groups, mappings, findings, sharedAccess } = review;
  return [
    "# Access review",
    "",
    `**Blueprint** ${markdownText(model.metadata.name)} · ${markdownText(model.metadata.version)}`,
    "",
    `**Scope** ${markdownText(scope)} · ${markdownText(model.settings.cloud)}`,
    "",
    ...(staffPolicy ? [`**Customer access policy** ${markdownText(staffPolicy)}`, ""] : []),
    ...(scopeNotes ? [markdownText(scopeNotes), ""] : []),
    "This report describes planned access. Confirm actual group membership and tenant access separately. Provider roles apply to the assigned group, including wherever that group is reused.",
    "",
    "## Personas",
    "",
    ...table(["Persona", "Purpose", "Level", "Partner groups"], personas.map((row) => [row.name, row.purpose, row.level, row.groups.join(", ")])),
    "",
    "## Provider mappings",
    "",
    ...table(["Persona", "Group", "Provider", "Role", "Access and activation", "Group also used by"], mappings.map((row) => [
      row.personaName, row.groupName, row.provider, row.role, row.activation, row.sharedWith.join(", ")
    ])),
    "",
    ...(mappings.some(({ provider }) => provider === "Lighthouse") ? [lighthouseAccessNote, ""] : []),
    ...(mappings.some(({ provider }) => provider === "GDAP") ? [
      "### Using these GDAP mappings",
      "",
      ...gdapSetupRoutes.map(({ name, guidance, source, sourceLabel }) => `- **${name}** — ${guidance} [${sourceLabel}](${source})`),
      ""
    ] : []),
    "## Group membership and PIM",
    "",
    ...table(["Group", "Purpose", "Access level", "Membership", "Nested groups", "Direct staff eligibility", "PIM for Groups"], groups.map((row) => [
      row.name, row.intent, row.level, row.membership, row.nested.join(", "), row.staffAudience, row.pim
    ])),
    "",
    "## Findings",
    "",
    ...table(["Severity", "Provider", "Finding", "Details"], [
      ...findings.map((issue) => [issue.severity, issue.provider, issue.title, issue.detail]),
      ...sharedAccess.map((detail) => ["warning", "Customer", "Shared group access", detail])
    ]),
    ""
  ].join("\n");
}
