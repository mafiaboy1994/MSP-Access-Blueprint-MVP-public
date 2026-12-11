import { defaultAccessPolicies, policyCriteria } from "./access-policies";
import { createBlankBlueprint } from "./blank-blueprint";
import { findGdapRole, findLighthouseRole } from "./catalogs";
import { explicitCustomerAccess } from "./customers";
import { addExampleApprovers, createScopedExampleGroups } from "./example-provider-groups";
import { createStarterDraft, personaStarters } from "./persona-starters";
import type { AccessGroup, AccessLevel, Blueprint, GdapMapping, LighthouseAssignment, LighthouseRole, StaffCriteria } from "./types";

export { createBlankBlueprint } from "./blank-blueprint";

const audiences = [
  { id: "general", name: "General", policyId: "policy-approved-staff" },
  { id: "uk", name: "UK-based", policyId: "policy-uk-staff" },
  { id: "uk-sc", name: "UK SC", policyId: "policy-uk-sc-staff" }
] as const;

const azureRoles = {
  reader: findLighthouseRole("acdd72a7-3385-48ef-bd42-f606fba81ae7")!,
  monitoring: findLighthouseRole("749f88d5-cbae-40b8-bcfc-e573ddc772fa")!,
  compute: findLighthouseRole("9980e02c-c2be-4d73-94e8-173b1dc7cf3c")!
};

// Public Entra role names from the CIPP baseline and additional GDAP workloads.
const gdapWorkloads = [
  {
    id: "identity-administration",
    name: "Identity Administrator",
    description: "Handles approved user, authentication policy and privileged identity tasks with separate activation for each role.",
    accessLevel: "Administrator",
    roles: ["User Administrator", "Authentication Policy Administrator", "Privileged Authentication Administrator", "Privileged Role Administrator"]
  },
  {
    id: "application-administration",
    name: "Application and Domain Administrator",
    description: "Manages approved changes to applications and domains.",
    accessLevel: "Administrator",
    roles: ["Application Administrator", "Domain Name Administrator"]
  },
  {
    id: "security-operations",
    name: "Microsoft 365 Security Administrator",
    description: "Manages security settings and cloud app security through dedicated roles.",
    accessLevel: "Administrator",
    roles: ["Security Administrator", "Cloud App Security Administrator"]
  },
  {
    id: "endpoint-management",
    name: "Endpoint Administrator",
    description: "Manages device objects and Intune policies during approved work.",
    accessLevel: "Administrator",
    roles: ["Cloud Device Administrator", "Intune Administrator"]
  },
  {
    id: "collaboration-administration",
    name: "Microsoft 365 Collaboration Administrator",
    description: "Manages Exchange, SharePoint and Teams with separate elevation for each workload.",
    accessLevel: "Administrator",
    roles: ["Exchange Administrator", "SharePoint Administrator", "Teams Administrator", "Teams Telephony Administrator", "Teams Devices Administrator"]
  },
  {
    id: "billing-administration",
    name: "Billing Administrator",
    description: "Handles approved Microsoft 365 billing changes.",
    accessLevel: "Administrator",
    roles: ["Billing Administrator"]
  },
  {
    id: "tenant-review",
    name: "Tenant Reviewer",
    description: "Elevates for approved tenant-wide read access or usage reports.",
    accessLevel: "Reader",
    roles: ["Global Reader", "Reports Reader"]
  },
  {
    id: "licensing-operations",
    name: "Licensing Specialist",
    description: "Makes approved changes to user licence assignments.",
    accessLevel: "Operator",
    roles: ["License Administrator"]
  },
  {
    id: "service-support",
    name: "Microsoft 365 Service Support Specialist",
    description: "Reviews service health and raises support requests for approved cases.",
    accessLevel: "Operator",
    roles: ["Service Support Administrator"]
  },
  {
    id: "security-response",
    name: "Microsoft 365 Incident Responder",
    description: "Elevates for security investigation and response tasks.",
    accessLevel: "Operator",
    roles: ["Security Operator"]
  },
  {
    id: "security-review",
    name: "Microsoft 365 Security Reviewer",
    description: "Elevates to review Microsoft 365 security settings and reports.",
    accessLevel: "Reader",
    roles: ["Security Reader"]
  },
  {
    id: "teams-support",
    name: "Teams Communications Support Specialist",
    description: "Investigates call and meeting quality under separate support roles.",
    accessLevel: "Operator",
    roles: ["Teams Communications Support Engineer", "Teams Communications Support Specialist"]
  }
] satisfies { id: string; name: string; description: string; accessLevel: AccessLevel; roles: string[] }[];

const lighthouseWorkloads = [
  {
    id: "azure-service-review", name: "Azure Service Analyst", accessLevel: "Reader",
    description: "Reviews Azure monitoring for service reporting when direct customer access is approved.",
    roles: [{ id: "43d0d8ad-25c7-4714-9337-8ba259a9fe05", level: "Reader" }] // Monitoring Reader
  },
  {
    id: "azure-operations", name: "Azure Operations Engineer", accessLevel: "Operator",
    description: "Monitors customer resources and activates separately for monitoring changes and support requests.",
    roles: [{ id: "cfd33db0-3dd1-45e3-aa9d-cdbdf3b6f24e", level: "Operator" }] // Support Request Contributor
  },
  {
    id: "azure-security", name: "SOC Analyst", accessLevel: "Operator",
    description: "Reviews security posture and activates separate Sentinel permissions for incident response and running approved playbooks.",
    roles: [
      { id: "39bc4728-0917-49c7-9d2c-d95423bc2eb4", level: "Reader" }, // Security Reader
      { id: "8d289c81-5878-46d4-8554-54e1e3d8b5cb", level: "Reader" }, // Microsoft Sentinel Reader
      { id: "3e150937-b8fe-4cfb-8069-0eaf05ecd056", level: "Operator" }, // Microsoft Sentinel Responder
      { id: "51d6186e-6489-4900-b93f-92e23144cca5", level: "Operator" } // Microsoft Sentinel Playbook Operator
    ]
  },
  {
    id: "sentinel-engineering", name: "Sentinel Engineer", accessLevel: "Administrator",
    description: "Activates separately for approved Sentinel content and configuration changes.",
    roles: [{ id: "ab8e14d6-4a74-4a29-9ba8-549422addade", level: "Administrator" }] // Microsoft Sentinel Contributor
  },
  {
    id: "azure-networking", name: "Azure Network Engineer", accessLevel: "Administrator",
    description: "Makes approved changes to Azure networking resources.",
    roles: [{ id: "4d97b98b-1d4f-4787-a291-c67834d212e7", level: "Administrator" }] // Network Contributor
  },
  {
    id: "azure-recovery", name: "Azure Backup and Recovery Engineer", accessLevel: "Administrator",
    description: "Manages backup configuration and recovery operations during approved work.",
    roles: [{ id: "5e467623-bb1f-42f4-a55d-6e525e11384b", level: "Administrator" }] // Backup Contributor
  },
  {
    id: "azure-cost-review", name: "FinOps Analyst", accessLevel: "Reader",
    description: "Reviews cost data for delegated Azure resources.",
    roles: [{ id: "72fafb9e-0641-4937-9268-a91bfd8191a3", level: "Reader" }] // Cost Management Reader
  },
  {
    id: "azure-resource-changes", name: "Azure Resource Administrator", accessLevel: "Administrator",
    description: "Activates broad resource management rights only for approved work that needs Contributor.",
    roles: [{ id: "b24988ac-6180-42a0-ab88-20f7382dd24c", level: "Administrator" }] // Contributor
  },
  {
    id: "azure-delegation", name: "Azure Delegation Administrator", accessLevel: "Administrator",
    description: "Activates separately to remove an Azure Lighthouse delegation when approved.",
    roles: [{ id: "91c1777a-f3dc-4fae-b103-61d183457e46", level: "Administrator" }] // Registration assignment delete
  }
] satisfies { id: string; name: string; description: string; accessLevel: AccessLevel; roles: { id: string; level: AccessLevel }[] }[];

function lighthouseMapping(group: AccessGroup, role: LighthouseRole): LighthouseAssignment {
  return { id: `lh-${group.id}`, groupId: group.id, roleName: role.name, roleDefinitionId: role.roleDefinitionId, access: "permanent" };
}

function gdapMapping(group: AccessGroup, role: string): GdapMapping {
  return { id: `gdap-${group.id}`, groupId: group.id, role, roleTemplateId: findGdapRole({ role })?.templateId };
}

function createAudienceAccess(audience: (typeof audiences)[number]) {
  const policy = structuredClone(defaultAccessPolicies.find(({ id }) => id === audience.policyId)!);
  const { countryCodes, assuranceIds } = policyCriteria(policy);
  const criteria: StaffCriteria = { countryCodes, assuranceIds };

  function group(suffix: string, accessLevel: AccessLevel, description: string, {
    nestedGroup, eligible = accessLevel !== "Reader" && nestedGroup === undefined
  }: { nestedGroup?: AccessGroup; eligible?: boolean } = {}): AccessGroup {
    return {
      id: `grp-${audience.id}-${suffix.toLowerCase()}`,
      name: `SG-EXAMPLE-${audience.id.toUpperCase()}-${suffix}`,
      description,
      accessLevel,
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: eligible,
      staffEligibility: nestedGroup ? "nested-only" : structuredClone(criteria),
      nestedGroupIds: nestedGroup ? [nestedGroup.id] : [],
      pim: { enabled: eligible, activationHours: eligible ? 2 : 1, requireApproval: eligible, requireMfa: true, requireJustification: eligible }
    };
  }

  const supportReader = group("Support-Reader", "Reader", "Standing basic directory visibility for approved service desk staff.");
  const supportOperator = group("Support-Operator", "Operator", "Eligible membership for approved GDAP helpdesk work.");
  const operationsReader = group("Azure-Operations-Reader", "Reader", "Standing Azure inventory access for approved operations staff.");
  const monitoringOperator = group("Azure-Monitoring-Operator", "Operator", "Eligible membership for approved Azure monitoring changes.");
  const monitorBoundary = group("LH-Monitoring", "Operator", "Lighthouse boundary. Staff activate membership in Azure-Monitoring-Operator through PIM.", { nestedGroup: monitoringOperator });
  const directoryReaders = group("GDAP-Directory-Readers", "Reader", "Partner Center group for Directory Readers. Support-Reader is its nested member.", { nestedGroup: supportReader });
  const helpdesk = group("GDAP-Helpdesk", "Operator", "Partner Center group for Helpdesk Administrator. Support-Operator is its nested member.", { nestedGroup: supportOperator });
  const cippSupport = group("CIPP-Support", "Operator", "Dedicated group for the example CIPP support role. Staff activate membership through PIM.");
  const engineeringReader = group("Engineering-Reader", "Reader", "Standing Azure inventory access for approved project staff.");
  const engineeringOperator = group("Engineering-Operator", "Operator", "Eligible membership for approved Azure compute changes.");
  const computeBoundary = group("LH-Compute", "Operator", "Lighthouse boundary. Staff activate membership in Engineering-Operator through PIM.", { nestedGroup: engineeringOperator });

  const gdapDrafts = gdapWorkloads.map(({ id, name, description, accessLevel, roles }) => {
    const assignments = roles.map((role) => {
      const roleSlug = role.replaceAll(" ", "-");
      const staff = group(`${roleSlug}-Elevated`, accessLevel, `Eligible membership for approved ${role} tasks.`, { eligible: true });
      const boundary = group(`GDAP-${roleSlug}`, accessLevel, `Partner Center group for ${role}. Staff activate membership in ${staff.name} through PIM.`, { nestedGroup: staff });
      return { groups: [staff, boundary], mapping: gdapMapping(boundary, role) };
    });
    const groups = assignments.flatMap((assignment) => assignment.groups);
    return {
      groups,
      persona: {
        id: `persona-${audience.id}-${id}`,
        name: `${name} · ${audience.name}`,
        description,
        accessLevel,
        groupIds: groups.map(({ id }) => id),
        gdap: assignments.map(({ mapping }) => mapping),
        lighthouse: []
      }
    };
  });

  const lighthouseDrafts = lighthouseWorkloads.map(({ id, name, description, accessLevel, roles }) => {
    const assignments = roles.map(({ id: roleId, level }) => {
      const role = findLighthouseRole(roleId)!;
      const roleSlug = role.name.replaceAll(" ", "-");
      const staff = group(`Azure-${roleSlug}-${level === "Reader" ? "Standing" : "Elevated"}`, level,
        `${level === "Reader" ? "Standing" : "Eligible"} membership for ${role.name}.`);
      const boundary = group(`LH-${roleSlug}`, level, `Lighthouse group for ${role.name}.`, { nestedGroup: staff });
      return { groups: [staff, boundary], assignment: lighthouseMapping(boundary, role) };
    });
    const groups = assignments.flatMap((assignment) => assignment.groups);
    const lighthouse = assignments.map(({ assignment }) => assignment);
    if (id === "azure-operations") {
      groups.push(operationsReader, monitoringOperator, monitorBoundary);
      lighthouse.unshift(lighthouseMapping(operationsReader, azureRoles.reader), lighthouseMapping(monitorBoundary, azureRoles.monitoring));
    }
    return {
      groups,
      persona: {
        id: `persona-${audience.id}-${id}`,
        name: `${name} · ${audience.name}`,
        description,
        accessLevel,
        groupIds: groups.map(({ id }) => id),
        gdap: [],
        lighthouse
      }
    };
  });
  const workloadDrafts = [...gdapDrafts, ...lighthouseDrafts];

  return {
    audience,
    policy,
    groups: [
      supportReader, supportOperator, directoryReaders, helpdesk, cippSupport, engineeringReader, engineeringOperator, computeBoundary,
      ...workloadDrafts.flatMap((draft) => draft.groups)
    ],
    personas: [
      {
        id: `persona-${audience.id}-support`,
        name: `Service Desk Analyst · ${audience.name}`,
        description: "Reviews directory information and activates separately for approved GDAP helpdesk and CIPP support work.",
        accessLevel: "Operator",
        groupIds: [supportReader.id, supportOperator.id, directoryReaders.id, helpdesk.id, cippSupport.id],
        cipp: { groupId: cippSupport.id, customRole: "Example Support Operator" },
        gdap: [gdapMapping(directoryReaders, "Directory Readers"), gdapMapping(helpdesk, "Helpdesk Administrator")],
        lighthouse: []
      },
      {
        id: `persona-${audience.id}-engineering`,
        name: `Cloud Engineer · ${audience.name}`,
        description: "Inspect deployed resources and elevate for approved virtual machine changes during project delivery.",
        accessLevel: "Operator",
        groupIds: [engineeringReader.id, engineeringOperator.id, computeBoundary.id],
        gdap: [],
        lighthouse: [lighthouseMapping(engineeringReader, azureRoles.reader), lighthouseMapping(computeBoundary, azureRoles.compute)]
      },
      ...workloadDrafts.map(({ persona }) => persona)
    ] satisfies Blueprint["personas"]
  };
}

function createReportingDrafts() {
  return [personaStarters.serviceDelivery, personaStarters.accountManagement]
    .map((starter) => createStarterDraft(starter, "SG-EXAMPLE-GENERAL"));
}

export function createJobFunctionTemplates() {
  const { personas, groups } = createAudienceAccess(audiences[0]);
  return [
    ...personas.map((persona) => ({
      persona: { ...persona, name: persona.name.replace(/ · General$/, "") },
      groups: groups.filter(({ id }) => persona.groupIds.includes(id))
    })),
    ...createReportingDrafts()
  ];
}

export function createManagedAzureBlueprint(): Blueprint {
  const blueprint = createBlankBlueprint();
  const quickStart = new Set(["engineering", "azure-operations", "azure-service-review", "azure-cost-review"]);
  const plans = audiences.map((audience) => {
    const workloads = createAudienceAccess(audience);
    const included = workloads.personas.filter(({ id }) => quickStart.has(id.slice(`persona-${audience.id}-`.length)));
    const offboarding = workloads.personas.find(({ id }) => id === `persona-${audience.id}-azure-delegation`)!;
    const provider = createScopedExampleGroups(audience.id, audience.name, workloads.policy, false);
    const personas = [...included, offboarding, ...provider.personas];
    const groupIds = new Set(personas.flatMap((persona) => persona.groupIds));
    const groups = [...workloads.groups.filter(({ id }) => groupIds.has(id)), ...provider.groups];
    addExampleApprovers(groups, `quick-${audience.id}`, audience.name, policyCriteria(workloads.policy), (group) =>
      group.id.includes("-csp-") ? "CSP provisioning" : group.id.includes("registration-assignment-delete") ? "Offboarding" : "Azure changes");
    return { audience, policy: workloads.policy, groups, personas, included };
  });

  return {
    ...blueprint,
    metadata: {
      ...blueprint.metadata,
      name: "azure-operations-quick-start",
      description: "Fictional Azure operations design with standing reads and targeted elevation. Choose a customer scope to review its selected access."
    },
    settings: {
      ...blueprint.settings,
      offerName: "Example Managed Azure Service",
      offerDescription: "Fictional delegation for review. Configure and verify the group's PIM and membership controls separately."
    },
    groups: plans.flatMap((plan) => plan.groups),
    personas: plans.flatMap((plan) => plan.personas),
    accessPolicies: plans.map(({ policy }) => policy),
    customerProfiles: plans.map(({ audience, policy, included }) => ({
        id: `customer-example-${audience.id}`,
        name: `Example customer · ${audience.name}`,
        description: `Azure operations access under the ${policy.name} policy. Add separately approved workloads, CSP access or delegation removal in Customers.`,
        accessPolicyId: policy.id,
        accessSelection: explicitCustomerAccess(included),
        excludedPersonaIds: [],
        excludedMappings: []
    }))
  };
}
