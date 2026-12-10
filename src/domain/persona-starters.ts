import { LIGHTHOUSE_ROLES } from "./catalogs";
import { makeId } from "./ids";
import type { AccessGroup, Blueprint, LighthouseAssignment, Persona } from "./types";

type PersonaProfile = Pick<Persona, "name" | "description" | "accessLevel">;

export type PersonaStarter = PersonaProfile & {
  id: string;
  group: { id: string; nameSuffix: string; description: string };
  cippRole?: string;
  gdapRole?: string;
  lighthouse?: Omit<LighthouseAssignment, "groupId">[];
};

export interface PersonaDraft {
  persona: Persona;
  groups: AccessGroup[];
}

const reader = LIGHTHOUSE_ROLES.find((role) => role.name === "Reader")!;
const contributor = LIGHTHOUSE_ROLES.find((role) => role.name === "Contributor")!;

export const personaStarters = {
  serviceDelivery: {
    id: "persona-service-delivery",
    name: "Service Delivery Manager",
    description: "Reviews service health and SLA performance, coordinates escalations, and leads customer service reviews.",
    accessLevel: "Reader",
    group: {
      id: "grp-service-delivery-reader",
      nameSuffix: "Service-Delivery-Reader",
      description: "Read-only service health and reporting intent for service delivery reviews."
    },
    cippRole: "Service Delivery Review"
  },
  cloudEngineering: {
    id: "persona-cloud-engineering",
    name: "Professional Services / Cloud Engineering",
    description: "Designs and delivers cloud projects, reviews Azure resources, and implements approved changes.",
    accessLevel: "Operator",
    group: {
      id: "grp-cloud-engineering",
      nameSuffix: "Cloud-Engineering",
      description: "Standing Azure Reader access with eligible Contributor for approved project work."
    },
    lighthouse: [
      {
        id: "lh-cloud-engineering-reader",
        roleName: reader.name,
        roleDefinitionId: reader.roleDefinitionId,
        access: "permanent"
      },
      {
        id: "lh-cloud-engineering-contributor",
        roleName: contributor.name,
        roleDefinitionId: contributor.roleDefinitionId,
        access: "eligible",
        accessPolicy: { maximumActivationHours: 2, requireMfa: true, requireApproval: true }
      }
    ]
  },
  accountManagement: {
    id: "persona-account-management",
    name: "Account Manager",
    description: "Manages customer relationships and renewals using service, usage, and commercial reports.",
    accessLevel: "Reader",
    group: {
      id: "grp-account-management-reports",
      nameSuffix: "Account-Management-Reports",
      description: "Intended for access to customer reports in a separate reporting system."
    }
  }
} satisfies Record<string, PersonaStarter>;

export function availableName(baseName: string, existing: { name: string }[]): string {
  const existingNames = new Set(existing.map((item) => item.name.trim().toLocaleLowerCase()));
  let name = baseName;
  let suffix = 2;
  while (existingNames.has(name.toLocaleLowerCase())) {
    name = `${baseName} ${suffix}`;
    suffix += 1;
  }
  return name;
}

export function createPersona(existingPersonas: Persona[]): Persona {
  return {
    id: makeId("persona"),
    name: availableName("New persona", existingPersonas),
    description: "",
    accessLevel: "Reader",
    groupIds: [],
    gdap: [],
    lighthouse: []
  };
}

export function createStarterDraft(starter: PersonaStarter, groupPrefix: string, blueprint?: Blueprint): PersonaDraft {
  const groupId = blueprint ? makeId("grp") : starter.group.id;
  const persona: Persona = {
    id: blueprint ? makeId("persona") : starter.id,
    name: availableName(starter.name, blueprint?.personas ?? []),
    description: starter.description,
    accessLevel: starter.accessLevel,
    groupIds: [groupId],
    ...(starter.cippRole && { cipp: { groupId, customRole: starter.cippRole } }),
    gdap: starter.gdapRole ? [{ id: blueprint ? makeId("gdap") : `${starter.id}-gdap`, groupId, role: starter.gdapRole }] : [],
    lighthouse: structuredClone(starter.lighthouse ?? []).map((assignment) => ({
      ...assignment,
      id: blueprint ? makeId("lh") : assignment.id,
      groupId
    }))
  };
  return {
    persona,
    groups: [{
      id: groupId,
      name: availableName(`${groupPrefix}-${starter.group.nameSuffix}`, blueprint?.groups ?? []),
      description: starter.group.description,
      groupType: "security",
      accessLevel: starter.accessLevel,
      membershipType: "assigned",
      roleAssignable: false,
      nestedGroupIds: [],
      pim: { enabled: false, activationHours: 1, requireApproval: false, requireMfa: true, requireJustification: false }
    }]
  };
}

export const taskSuggestions = [
  {
    label: "Review service health",
    why: "Plan a CIPP service-review role for reporting and health checks. Confirm the custom permissions in your CIPP instance.",
    starter: personaStarters.serviceDelivery
  },
  {
    label: "Read basic directory information",
    why: "Plan a GDAP Directory Readers mapping for basic Microsoft Entra directory information.",
    source: "https://learn.microsoft.com/en-us/partner-center/customers/gdap-least-privileged-roles-by-task",
    starter: {
      id: "persona-directory-review",
      name: "Directory Reviewer",
      description: "Reviews basic directory information for support and service reporting.",
      accessLevel: "Reader",
      group: { id: "grp-directory-review", nameSuffix: "Directory-Readers", description: "Basic directory review through GDAP." },
      gdapRole: "Directory Readers"
    }
  },
  {
    label: "Inventory Azure resources",
    why: "Use Azure Lighthouse Reader to view resources in the delegated scope.",
    source: "https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles",
    starter: {
      id: "persona-azure-inventory",
      name: "Azure Inventory Reviewer",
      description: "Checks the inventory of delegated Azure resources.",
      accessLevel: "Reader",
      group: { id: "grp-azure-inventory", nameSuffix: "Azure-Inventory-Readers", description: "Standing read access to delegated Azure resources." },
      lighthouse: [{ id: "lh-azure-inventory", roleName: reader.name, roleDefinitionId: reader.roleDefinitionId, access: "permanent" }]
    }
  },
  {
    label: "Make broad Azure resource changes",
    why: "Review standing Reader and approval-based eligible Contributor when workload-specific roles cannot cover the approved changes.",
    source: "https://learn.microsoft.com/en-us/azure/lighthouse/how-to/create-eligible-authorizations",
    starter: personaStarters.cloudEngineering
  }
] satisfies { label: string; why: string; source?: string; starter: PersonaStarter }[];

export function appendPersonaDraft(blueprint: Blueprint, draft: PersonaDraft): Blueprint {
  return {
    ...blueprint,
    groups: [...blueprint.groups, ...draft.groups],
    personas: [...blueprint.personas, draft.persona]
  };
}
