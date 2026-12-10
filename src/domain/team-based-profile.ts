import { defaultAccessPolicies, policyCriteria } from "./access-policies";
import { createBlankBlueprint } from "./blueprint-profiles";
import { findGdapRole, LIGHTHOUSE_ROLES } from "./catalogs";
import type { AccessGroup, AccessLevel, Blueprint, Persona, PimSettings, StaffCriteria } from "./types";

const audiences = [
  { id: "standard", name: "Standard", policyId: "policy-approved-staff" },
  { id: "restricted", name: "Restricted", policyId: "policy-uk-staff" },
  { id: "secure", name: "Secure", policyId: "policy-uk-sc-staff" }
] as const;

const coverageLevels = ["Core", "Operations", "Security"] as const;
const lighthouseCoverage = {
  Reader: "Core",
  "Monitoring Reader": "Core",
  "Security Reader": "Core",
  "Cost Management Reader": "Core",
  "Support Request Contributor": "Core",
  "Monitoring Contributor": "Operations",
  "Virtual Machine Contributor": "Operations",
  "Backup Contributor": "Operations",
  "Network Contributor": "Operations",
  "Microsoft Sentinel Reader": "Security",
  "Microsoft Sentinel Responder": "Security",
  "Microsoft Sentinel Playbook Operator": "Security",
  "Microsoft Sentinel Contributor": "Security"
} as const satisfies Record<string, (typeof coverageLevels)[number]>;

type AzureRole = keyof typeof lighthouseCoverage;
type Tier = "Reader" | "Operator" | "Engineer" | "Admin";

interface Bundle {
  name: string;
  tier: Tier;
  cipp?: "Reader" | "Operator" | "Admin";
  gdap?: readonly string[];
  lighthouse?: readonly AzureRole[];
}

const teams: { name: string; bundles: Bundle[] }[] = [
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

function createTeamAudience(audience: (typeof audiences)[number]) {
  const policy = structuredClone(defaultAccessPolicies.find(({ id }) => id === audience.policyId)!);
  const { countryCodes, assuranceIds } = policyCriteria(policy);
  const groups = new Map<string, AccessGroup>();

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

  const personas = teams.flatMap((team) => team.bundles.map((bundle): Persona => {
    const name = `${team.name} · ${bundle.name}`;
    const suffix = `${team.name}-${bundle.name}`;
    const accessLevel = accessLevels[bundle.tier];
    const staff = group(`PIM-${suffix}`, accessLevel, `Eligible staff membership for ${name}.`, { countryCodes, assuranceIds }, {
      enabled: true, activationHours: activationHours[bundle.tier], requireApproval: bundle.tier !== "Reader",
      requireMfa: true, requireJustification: true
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
    const lighthouse = (bundle.lighthouse ?? []).map((roleName) => {
      const target = group(`Azure-${roleName}`, accessLevel, `Shared Azure Lighthouse group for ${roleName}.`);
      const groupId = nest(target, staff);
      const roleDefinitionId = LIGHTHOUSE_ROLES.find(({ name, supported }) => supported && name === roleName)!.roleDefinitionId;
      return { id: `azure-${slug(roleName)}`, groupId, roleName, roleDefinitionId, access: "permanent" as const };
    });
    const cipp = bundle.cipp && {
      groupId: nest(group(`CIPP-${bundle.cipp}`, accessLevels[bundle.cipp], `Example CIPP ${bundle.cipp} application group.`), staff),
      customRole: `Example CIPP ${bundle.cipp}`
    };

    return {
      id: `persona-team-${audience.id}-${slug(suffix)}`, name: `${name} · ${audience.name}`,
      description: `Independent PIM activation for ${name} under the ${policy.name} policy.`,
      accessLevel, groupIds, gdap, lighthouse, ...(cipp && { cipp })
    };
  }));
  return { audience, policy, groups: [...groups.values()], personas };
}

export function createTeamBasedBlueprint(): Blueprint {
  const blueprint = createBlankBlueprint();
  const plans = audiences.map(createTeamAudience);
  const personas = plans.flatMap((plan) => plan.personas);
  return {
    ...blueprint,
    metadata: {
      ...blueprint.metadata,
      name: "team-based-msp-example",
      description: "Fictional managed services design with separate team access bundles, PIM activation, and customer coverage."
    },
    settings: { ...blueprint.settings, offerName: "Example Team-based Managed Service" },
    groups: plans.flatMap((plan) => plan.groups),
    personas,
    accessPolicies: plans.map(({ policy }) => policy),
    customerProfiles: plans.flatMap(({ audience, policy, personas: scopedPersonas }) => {
      const included = new Set(scopedPersonas.map(({ id }) => id));
      return coverageLevels.map((coverage, index) => {
        const coverageIncluded = new Set(coverageLevels.slice(0, index + 1));
        return {
          id: `customer-team-${audience.id}-${slug(coverage)}`,
          name: `Example customer · ${audience.name} · ${coverage}`,
          description: `Uses the ${policy.name} staff policy and the ${coverage} Azure service coverage.`,
          accessPolicyId: policy.id,
          excludedPersonaIds: personas.filter(({ id }) => !included.has(id)).map(({ id }) => id),
          excludedMappings: scopedPersonas.flatMap(({ id: personaId, lighthouse }) => lighthouse
            .filter(({ roleName }) => !coverageIncluded.has(lighthouseCoverage[roleName as AzureRole]))
            .map(({ id }) => ({ personaId, provider: "Lighthouse" as const, id })))
        };
      });
    })
  };
}
