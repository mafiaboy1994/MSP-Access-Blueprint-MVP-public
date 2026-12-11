import { defaultAccessPolicies, policyCriteria } from "./access-policies";
import { createBlankBlueprint } from "./blank-blueprint";
import { findGdapRole, LIGHTHOUSE_ROLES } from "./catalogs";
import { explicitCustomerAccess } from "./customers";
import { exampleTeamBundles } from "./example-team-bundles";
import { addExampleApprovers, createSharedExampleGroups, createScopedExampleGroups } from "./example-provider-groups";
import type { AccessGroup, AccessLevel, Blueprint, CustomerAccessPolicy, Persona, PimSettings, StaffCriteria } from "./types";

const audiences = [
  { id: "standard", name: "Standard", policyId: "policy-approved-staff" },
  { id: "restricted", name: "UK-based", policyId: "policy-uk-staff" },
  { id: "secure", name: "Secure", policyId: "policy-uk-sc-staff" }
] as const;

const coverageLevels = ["Core", "Operations", "Security"] as const;
const azureRoles = [
  "Reader", "Monitoring Reader", "Security Reader", "Cost Management Reader", "Support Request Contributor",
  "Monitoring Contributor", "Virtual Machine Contributor", "Backup Contributor", "Network Contributor", "Contributor",
  "Microsoft Sentinel Reader", "Microsoft Sentinel Responder", "Microsoft Sentinel Playbook Operator", "Microsoft Sentinel Contributor"
] as const;
type AzureRole = (typeof azureRoles)[number];
type Tier = "Reader" | "Operator" | "Engineer" | "Admin";

interface Bundle {
  name: string;
  tier: Tier;
  coverage?: (typeof coverageLevels)[number];
  cipp?: "Reader" | "Operator" | "Admin" | "Billing" | "Voice Reader";
  gdap?: readonly string[];
  directGdap?: string;
  lighthouse?: readonly AzureRole[];
  description?: string;
}

export interface ServiceTeam {
  name: string;
  bundles: Bundle[];
}

export const teams: ServiceTeam[] = [
  { name: "Service Desk", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Directory Readers", "Reports Reader"], lighthouse: ["Reader", "Monitoring Reader"] },
    { name: "Operator", tier: "Operator", cipp: "Operator", gdap: ["Helpdesk Administrator", "Service Support Administrator"], lighthouse: ["Support Request Contributor"] },
    { name: "Engineer", tier: "Engineer", cipp: "Operator", gdap: ["User Administrator", "Intune Administrator"], lighthouse: ["Monitoring Contributor"] },
    { name: "Admin", tier: "Admin", cipp: "Admin", gdap: ["Exchange Administrator", "SharePoint Administrator"] }
  ] },
  { name: "Security Operations", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Security Reader"], lighthouse: ["Reader", "Security Reader", "Microsoft Sentinel Reader"] },
    { name: "Operator", tier: "Operator", cipp: "Reader", gdap: ["Security Operator"], lighthouse: ["Microsoft Sentinel Responder"] },
    { name: "Engineer", tier: "Engineer", cipp: "Reader", lighthouse: ["Microsoft Sentinel Playbook Operator"] },
    { name: "Admin", tier: "Admin", cipp: "Reader", gdap: ["Security Administrator"], lighthouse: ["Microsoft Sentinel Contributor"] }
  ] },
  { name: "Cloud Engineering", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Directory Readers"], lighthouse: ["Reader", "Monitoring Reader"] },
    { name: "Engineer", tier: "Engineer", cipp: "Operator", gdap: ["Application Administrator"], lighthouse: ["Virtual Machine Contributor", "Backup Contributor"] },
    { name: "Admin", tier: "Admin", cipp: "Admin", gdap: ["Domain Name Administrator"], lighthouse: ["Network Contributor"] },
    { name: "Privileged Authentication", tier: "Admin", gdap: ["Privileged Authentication Administrator"] },
    { name: "Privileged Role Management", tier: "Admin", gdap: ["Privileged Role Administrator"] }
  ] },
  { name: "FinOps", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Reports Reader"], lighthouse: ["Cost Management Reader"] },
    { name: "Billing Admin", tier: "Admin", cipp: "Reader", gdap: ["Billing Administrator"] }
  ] },
  { name: "Service Delivery", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Reports Reader"], lighthouse: ["Reader", "Monitoring Reader"] }
  ] },
  { name: "Account Management", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Reports Reader"], lighthouse: ["Cost Management Reader"] }
  ] },
  { name: "Pre-Sales", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Reports Reader"], lighthouse: ["Cost Management Reader"] }
  ] },
  { name: "Voice Engineering", bundles: [
    { name: "Reader", tier: "Reader", cipp: "Reader", gdap: ["Reports Reader"] },
    { name: "Operator", tier: "Operator", cipp: "Reader", gdap: ["Teams Communications Support Specialist"] },
    { name: "Engineer", tier: "Engineer", cipp: "Reader", gdap: ["Teams Telephony Administrator", "Teams Devices Administrator"] },
    { name: "Admin", tier: "Admin", cipp: "Reader", gdap: ["Teams Administrator"] }
  ] }
];

const activationHours: Record<Tier, number> = { Reader: 4, Operator: 2, Engineer: 2, Admin: 1 };
const accessLevels: Record<Tier, AccessLevel> = { Reader: "Reader", Operator: "Operator", Engineer: "Operator", Admin: "Administrator" };
const disabledPim: PimSettings = { enabled: false, activationHours: 1, requireApproval: false, requireMfa: false, requireJustification: false };

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function createTeamAudience(
  audience: { id: string; name: string; policyId: string },
  options: {
    teams?: ServiceTeam[];
    policy?: CustomerAccessPolicy;
    pim?: (bundle: Bundle, team: ServiceTeam) => Partial<PimSettings>;
  } = {}
) {
  const policy = structuredClone(options.policy ?? defaultAccessPolicies.find(({ id }) => id === audience.policyId)!);
  const { countryCodes, assuranceIds } = policyCriteria(policy);
  const groups = new Map<string, AccessGroup>();
  const coverageByPersona = new Map<string, NonNullable<Bundle["coverage"]>>();

  function group(suffix: string, accessLevel: AccessLevel, description: string, staff?: StaffCriteria, pim = disabledPim) {
    const id = `grp-team-${audience.id}-${slug(suffix)}`;
    const previous = groups.get(id);
    if (previous) return previous;
    const created: AccessGroup = {
      id, name: `SG-DEMO-${audience.name}-${suffix.replaceAll(" ", "-")}`, description, accessLevel,
      groupType: "security", membershipType: "assigned", roleAssignable: false,
      staffEligibility: staff ? structuredClone(staff) : "nested-only", nestedGroupIds: [], pim: { ...pim }
    };
    groups.set(id, created);
    return created;
  }

  const personas = (options.teams ?? teams).flatMap((team) => team.bundles.map((bundle): Persona => {
    const name = `${team.name} · ${bundle.name}`;
    const suffix = `${team.name}-${bundle.name}`;
    const accessLevel = accessLevels[bundle.tier];
    const staff = group(`PIM-${suffix}`, accessLevel, `Eligible staff membership for ${name}.`, { countryCodes, assuranceIds }, {
      enabled: true, activationHours: activationHours[bundle.tier], requireApproval: bundle.tier !== "Reader",
      requireMfa: true, requireJustification: true, ...options.pim?.(bundle, team)
    });
    const groupIds = [staff.id];

    function nest(parent: AccessGroup, child: AccessGroup) {
      parent.nestedGroupIds.push(child.id);
      groupIds.push(parent.id);
      return parent.id;
    }

    const gdapRoles = bundle.gdap ?? [];
    const gdapBundle = gdapRoles.length ? group(`Bundle-${suffix}`, accessLevel, `Routes ${name} to its assigned GDAP role groups.`) : undefined;
    if (gdapBundle) nest(gdapBundle, staff);
    const gdap = gdapBundle ? gdapRoles.map((role) => {
      const target = group(`GDAP-${role}`, accessLevel, `Shared group for the customer-approved ${role} role.`);
      const groupId = nest(target, gdapBundle);
      return { id: `gdap-${slug(role)}`, groupId, role, roleTemplateId: findGdapRole({ role })!.templateId };
    }) : [];
    if (bundle.directGdap) {
      const role = bundle.directGdap;
      gdap.push({ id: `gdap-${slug(role)}`, groupId: staff.id, role, roleTemplateId: findGdapRole({ role })!.templateId });
    }
    const lighthouse = (bundle.lighthouse ?? []).map((roleName) => {
      const target = group(`Azure-${roleName}`, accessLevel, `Shared Azure Lighthouse group for ${roleName}.`);
      const groupId = nest(target, staff);
      const roleDefinitionId = LIGHTHOUSE_ROLES.find(({ name, supported }) => supported && name === roleName)!.roleDefinitionId;
      return { id: `azure-${slug(roleName)}`, groupId, roleName, roleDefinitionId, access: "permanent" as const };
    });
    const cippRead = bundle.cipp === "Reader" || bundle.cipp === "Voice Reader";
    const cipp = bundle.cipp && {
      groupId: nest(group(`CIPP-${bundle.cipp}`, cippRead ? "Reader" : bundle.cipp === "Admin" ? "Administrator" : "Operator",
        `Example CIPP ${bundle.cipp} application group. Verify allowed actions and customer scope in CIPP.`), staff),
      customRole: `Example CIPP ${bundle.cipp}`
    };

    if (bundle.coverage) coverageByPersona.set(`persona-team-${audience.id}-${slug(suffix)}`, bundle.coverage);
    return {
      id: `persona-team-${audience.id}-${slug(suffix)}`, name: `${name} · ${audience.name}`,
      description: bundle.description ?? `Independent PIM activation for ${name} under the ${policy.name} policy.`,
      accessLevel, groupIds, gdap, lighthouse, ...(cipp && { cipp })
    };
  }));
  return { audience, policy, groups: [...groups.values()], personas, coverageByPersona };
}

export function createTeamBasedBlueprint(): Blueprint {
  const blueprint = createBlankBlueprint();
  const plans = audiences.map((audience) => {
    const plan = createTeamAudience(audience, { teams: exampleTeamBundles });
    const provider = createScopedExampleGroups(`team-${audience.id}`, audience.name, plan.policy);
    const groups = [...plan.groups, ...provider.groups];
    addExampleApprovers(groups, `team-${audience.id}`, audience.name, policyCriteria(plan.policy), (group) =>
      group.id.includes("-csp-") ? "CSP provisioning" : group.accessLevel === "Administrator" ? "Privileged access" : "Service");
    return { ...plan, groups, personas: [...plan.personas, ...provider.personas] };
  });
  const shared = createSharedExampleGroups(plans.flatMap(({ groups }) => groups));
  addExampleApprovers(shared.groups, "platform", "Platform", { countryCodes: [], assuranceIds: [] }, () => "Platform administration");
  return {
    ...blueprint,
    metadata: {
      ...blueprint.metadata,
      name: "team-based-msp-example",
      description: "Fictional managed service with task-based team activations and explicit coverage per customer."
    },
    settings: { ...blueprint.settings, offerName: "Example Team-based Managed Service" },
    groups: [...plans.flatMap((plan) => plan.groups), ...shared.groups],
    personas: [...plans.flatMap((plan) => plan.personas), ...shared.personas],
    accessPolicies: plans.map(({ policy }) => policy),
    customerProfiles: plans.flatMap(({ audience, policy, personas, coverageByPersona }) =>
      coverageLevels.map((coverage, index) => {
        const coverageIncluded = new Set(coverageLevels.slice(0, index + 1));
        const included = personas.filter(({ id }) => {
          const required = coverageByPersona.get(id);
          return required !== undefined && coverageIncluded.has(required);
        });
        return {
          id: `customer-team-${audience.id}-${slug(coverage)}`,
          name: `Example customer · ${audience.name} · ${coverage}`,
          description: `Uses the ${policy.name} staff policy and the ${coverage} managed service coverage.`,
          accessPolicyId: policy.id,
          accessSelection: explicitCustomerAccess(included),
          excludedPersonaIds: [],
          excludedMappings: []
        };
      }))
  };
}
