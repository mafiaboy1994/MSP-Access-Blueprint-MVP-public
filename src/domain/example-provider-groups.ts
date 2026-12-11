import { policyCriteria } from "./access-policies";
import { findGdapRole, LIGHTHOUSE_ROLES } from "./catalogs";
import type { AccessGroup, CustomerAccessPolicy, Persona, StaffCriteria } from "./types";

function groupPlan(scope: string, label: string, staff: StaffCriteria) {
  const groups: AccessGroup[] = [];
  const personas: Persona[] = [];

  function group(key: string, name: string, description: string, options: {
    children?: AccessGroup[];
    hours?: number;
    approval?: boolean;
    eligibilityDays?: number;
    reader?: boolean;
  } = {}) {
    const { children, hours, approval = true, eligibilityDays, reader = false } = options;
    const created: AccessGroup = {
      id: `grp-${scope}-${key}`,
      name: `SG-DEMO-${label}-${name}`,
      description,
      accessLevel: reader ? "Reader" : "Administrator",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: false,
      staffEligibility: children ? "nested-only" : structuredClone(staff),
      nestedGroupIds: children?.map(({ id }) => id) ?? [],
      pim: {
        enabled: hours !== undefined, activationHours: hours ?? 1, requireApproval: hours !== undefined && approval,
        requireMfa: hours !== undefined, requireJustification: hours !== undefined,
        ...(hours !== undefined && { requireTicket: true }),
        ...(eligibilityDays !== undefined && { eligibilityDays })
      }
    };
    groups.push(created);
    return created;
  }

  function persona(key: string, name: string, description: string, members: AccessGroup[]): Persona {
    const created: Persona = {
      id: `persona-${scope}-${key}`,
      name: `${name} · ${label}`,
      description,
      accessLevel: members[0].accessLevel ?? "Administrator",
      groupIds: members.map(({ id }) => id),
      gdap: [],
      lighthouse: []
    };
    personas.push(created);
    return created;
  }

  return { groups, personas, group, persona };
}

export function createScopedExampleGroups(scope: string, label: string, policy: CustomerAccessPolicy, includeSpecialistAzure = true) {
  const { groups, personas, group, persona } = groupPlan(scope, label, policyCriteria(policy));
  const standard = scope === "general" || scope === "team-standard";

  const commerce = "Review the approved Sales agent assignment manually in Partner Center.";
  const provisioner = group("csp-commerce-provisioner", "PIM-CSP-Commerce-Provisioner", commerce, { hours: standard ? 2 : 1, approval: !standard });
  persona("csp-commerce-provisioner", "CSP Commerce Provisioner", commerce, [provisioner]);

  const managerGroup = group("csp-azure-manager", "PIM-CSP-Azure-Manager",
    "Eligible CSP subscription setup and onboarding. Verify the approved AdminAgents and AOBO binding manually.", { hours: 1 });
  const helpdeskGroup = group("csp-azure-helpdesk", "PIM-CSP-Azure-Helpdesk",
    "Eligible CSP support. Verify the approved HelpdeskAgents binding manually.", { hours: 1, eligibilityDays: standard ? 365 : 180 });
  for (const [key, name, staffGroup] of [
    ["manager", "CSP Azure Manager", managerGroup],
    ["helpdesk", "CSP Azure Helpdesk", helpdeskGroup]
  ] as const) {
    const target = group(`gdap-csp-${key}`, `GDAP-CSP-${name}-Directory-Readers`,
      "Customer-approved Directory Readers group dedicated to this CSP path.", { children: [staffGroup], reader: true });
    const path = persona(`csp-azure-${key}`, name, staffGroup.description, [staffGroup, target]);
    path.gdap.push({ id: "csp-directory-readers", groupId: target.id, role: "Directory Readers", roleTemplateId: findGdapRole({ role: "Directory Readers" })!.templateId });
  }
  if (!includeSpecialistAzure) return { groups, personas };

  for (const tier of ["Foundation", "Essentials", "Advanced"]) {
    for (const team of ["Support", "Security Operations", "Cloud Engineering"]) {
      const key = `managed-identity-${tier.toLowerCase()}-${team.toLowerCase().replaceAll(" ", "-")}`;
      const description = "Plan User Access Administrator for approved managed identity role assignments only. Review the exact delegated roles and configure separately from the Lighthouse export.";
      const activation = group(`pim-${key}`, `PIM-${tier}-${team}-Managed-Identity-Assigner`, description, { hours: 1 });
      const boundary = group(`azure-${key}`, `Azure-${tier}-${team}-Managed-Identity-Assigner`, description, { children: [activation] });
      persona(key, `${tier} ${team} Managed Identity Assigner`, description, [activation, boundary]);
    }
  }

  for (const [key, role, reader] of [
    ["reader", "Log Analytics Reader", true],
    ["contributor", "Log Analytics Contributor", false]
  ] as const) {
    const description = `Plan the ${role} group for a separately verified access path. The Lighthouse exporter excludes this role because it contains DataActions.`;
    const activation = group(`pim-log-analytics-${key}`, `PIM-Log-Analytics-${key}`, description, { hours: reader ? 8 : 4, approval: !reader, reader });
    const boundary = group(`azure-log-analytics-${key}`, `Azure-Log-Analytics-${key}`, description, { children: [activation], reader });
    persona(`log-analytics-${key}`, role, description, [activation, boundary]);
  }

  return { groups, personas };
}

export function addExampleApprovers(
  groups: AccessGroup[], scope: string, label: string, staff: StaffCriteria,
  categoryFor: (group: AccessGroup) => string
) {
  const plan = groupPlan(scope, label, staff);
  const approvers = new Map<string, AccessGroup>();
  for (const group of groups) {
    if (!group.pim.enabled || !group.pim.requireApproval || group.pim.approverGroupId) continue;
    const category = categoryFor(group);
    let approver = approvers.get(category);
    if (!approver) {
      approver = plan.group(`approvers-${category.toLowerCase().replaceAll(" ", "-")}`, `${category.replaceAll(" ", "-")}-PIM-Approvers`,
        "Designated independent approvers. Confirm membership and assign at least two approvers in Entra.");
      approvers.set(category, approver);
    }
    group.pim.approverGroupId = approver.id;
  }
  groups.push(...plan.groups);
}

export function createSharedExampleGroups(scopedGroups: AccessGroup[]) {
  const { groups, personas, group, persona } = groupPlan("platform", "Platform", { countryCodes: [], assuranceIds: [] });
  for (const [role, hours] of [["Reader", 8], ["Editor", 4], ["Admin", 2], ["Super Admin", 1]] as const) {
    const key = role.toLowerCase().replaceAll(" ", "-");
    const reader = role === "Reader";
    const description = "Platform-wide CIPP access. Review the global app role outside individual customer scopes.";
    const activation = group(`pim-cipp-${key}`, `PIM-CIPP-${role}`, description, { hours, approval: !reader, reader });
    const target = group(`cipp-${key}`, `CIPP-${role}`, description, { children: [activation], reader });
    const path = persona(`cipp-${key}`, `Global CIPP ${role}`, description, [activation, target]);
    path.cipp = { groupId: target.id, customRole: `Example Global CIPP ${role}` };
  }

  const role = LIGHTHOUSE_ROLES.find(({ name }) => name === "Managed Services Registration assignment Delete Role")!;
  const description = "Platform-wide offboarding path. Review delegation removal separately from routine customer access.";
  const activation = group("pim-lighthouse-delegation-delete", "PIM-Lighthouse-Delegation-Delete", description, { hours: 2 });
  const target = group("azure-lighthouse-delegation-delete", "Azure-Lighthouse-Delegation-Delete", description, { children: [activation] });
  const offboarding = persona("lighthouse-delegation-delete", "Lighthouse Delegation Removal", description, [activation, target]);
  offboarding.lighthouse.push({ id: "platform-delegation-delete", groupId: target.id, roleName: role.name, roleDefinitionId: role.roleDefinitionId, access: "permanent" });

  for (const [key, name, staff] of [
    ["adminagents", "AdminAgents", "manager"],
    ["helpdeskagents", "HelpdeskAgents", "helpdesk"]
  ] as const) {
    const description = `Manual Partner Center review. This placeholder represents the existing ${name} group. Verify approved membership and customer scope before changing the actual group.`;
    const targetGroup = group(`partner-center-${key}`, `Partner-Center-${name}-Reference`, description,
      { children: scopedGroups.filter(({ id }) => id.endsWith(`-csp-azure-${staff}`)) });
    persona(`partner-center-${key}`, `Partner Center ${name} Reference`, description, [targetGroup]);
  }

  const governance = [
    ["standard-pim-approvers", "Standard PIM Approvers"],
    ["high-risk-pim-approvers", "High Risk PIM Approvers"],
    ["soc-approvers", "SOC Approvers"],
    ["csp-provisioning-approvers", "CSP Provisioning Approvers"],
    ["gdap-relationship-owners", "GDAP Relationship Owners"]
  ].map(([id, name]) => group(id, name, `Review membership and wire up ${name} in the relevant provider separately.`));
  persona("access-governance", "Access Governance", "Group inventory for approval and relationship ownership.", governance);
  return { groups, personas };
}
