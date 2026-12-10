import { createStarterDraft, personaStarters } from "./persona-starters";
import { API_VERSION, BLUEPRINT_KIND, type Blueprint } from "./types";

const sampleStarters = Object.values(personaStarters).map((starter) => createStarterDraft(starter, "SG-FICTIONAL"));

export const fictionalSample: Blueprint = {
  apiVersion: API_VERSION,
  kind: BLUEPRINT_KIND,
  metadata: {
    name: "aster-quay-access-model",
    description: "Fictional access architecture for a small cloud services provider.",
    version: "0.1.0"
  },
  settings: {
    offerName: "Aster Quay Managed Service",
    offerDescription: "Fictional example delegation for customer review.",
    managingTenantId: "",
    cloud: "public"
  },
  groups: [
    {
      id: "grp-support-reader",
      name: "SG-FICTIONAL-Support-Reader",
      accessLevel: "Reader",
      description: "Standing read access for the fictional support team.",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: true,
      nestedGroupIds: [],
      pim: {
        enabled: false,
        activationHours: 1,
        requireApproval: false,
        requireMfa: true,
        requireJustification: true
      }
    },
    {
      id: "grp-support-elevated",
      name: "SG-FICTIONAL-Support-Elevated",
      accessLevel: "Operator",
      description: "Eligible operational access for approved support work.",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: true,
      nestedGroupIds: [],
      pim: {
        enabled: true,
        activationHours: 2,
        requireApproval: true,
        requireMfa: true,
        requireJustification: true
      }
    },
    {
      id: "grp-soc-reader",
      name: "SG-FICTIONAL-SOC-Reader",
      accessLevel: "Reader",
      description: "Read-only security posture access.",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: true,
      nestedGroupIds: [],
      pim: {
        enabled: false,
        activationHours: 1,
        requireApproval: false,
        requireMfa: true,
        requireJustification: true
      }
    },
    {
      id: "grp-finance-reader",
      name: "SG-FICTIONAL-Finance-Reader",
      accessLevel: "Reader",
      description: "Read-only service information for billing operations.",
      groupType: "security",
      membershipType: "assigned",
      roleAssignable: false,
      nestedGroupIds: [],
      pim: {
        enabled: false,
        activationHours: 1,
        requireApproval: false,
        requireMfa: true,
        requireJustification: false
      }
    },
    ...sampleStarters.flatMap((draft) => draft.groups)
  ],
  personas: [
    {
      id: "persona-support",
      name: "Support",
      description: "Handles customer support and approved remediation.",
      accessLevel: "Operator",
      groupIds: ["grp-support-reader", "grp-support-elevated"],
      cipp: {
        groupId: "grp-support-elevated",
        customRole: "Customer Support Operator"
      },
      gdap: [
        {
          id: "gdap-support-reader",
          groupId: "grp-support-reader",
          role: "Directory Readers"
        },
        {
          id: "gdap-support-helpdesk",
          groupId: "grp-support-elevated",
          role: "Helpdesk Administrator"
        }
      ],
      lighthouse: [
        {
          id: "lh-support-reader",
          groupId: "grp-support-reader",
          roleName: "Reader",
          roleDefinitionId: "acdd72a7-3385-48ef-bd42-f606fba81ae7",
          access: "permanent"
        },
        {
          id: "lh-support-contributor",
          groupId: "grp-support-reader",
          roleName: "Contributor",
          roleDefinitionId: "b24988ac-6180-42a0-ab88-20f7382dd24c",
          access: "eligible",
          accessPolicy: {
            maximumActivationHours: 2,
            requireMfa: true,
            requireApproval: true
          }
        }
      ]
    },
    {
      id: "persona-soc",
      name: "Security Operations",
      description: "Reviews security posture and triages alerts.",
      accessLevel: "Reader",
      groupIds: ["grp-soc-reader"],
      cipp: {
        groupId: "grp-soc-reader",
        customRole: "Security Review"
      },
      gdap: [
        {
          id: "gdap-soc-reader",
          groupId: "grp-soc-reader",
          role: "Security Reader"
        }
      ],
      lighthouse: [
        {
          id: "lh-soc-security-reader",
          groupId: "grp-soc-reader",
          roleName: "Security Reader",
          roleDefinitionId: "39bc4728-0917-49c7-9d2c-d95423bc2eb4",
          access: "permanent"
        }
      ]
    },
    {
      id: "persona-finance",
      name: "Finance",
      description: "Reviews service information without administrative access.",
      accessLevel: "Reader",
      groupIds: ["grp-finance-reader"],
      cipp: {
        groupId: "grp-finance-reader",
        customRole: "Billing Review"
      },
      gdap: [],
      lighthouse: []
    },
    ...sampleStarters.map((draft) => draft.persona)
  ],
  customerProfiles: [{
    id: "customer-juniper-harbour",
    name: "Juniper Harbour",
    description: "Fictional customer profile. Cloud Engineering can read Azure resources.",
    excludedPersonaIds: [],
    excludedMappings: [{ personaId: "persona-cloud-engineering", provider: "Lighthouse", id: "lh-cloud-engineering-contributor" }]
  }]
};

export function freshSample(): Blueprint {
  return structuredClone(fictionalSample);
}
