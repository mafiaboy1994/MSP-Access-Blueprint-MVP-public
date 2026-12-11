export const API_VERSION = "accessblueprint.dev/v1" as const;
export const LEGACY_API_VERSION = "accessblueprint.dev/v1alpha1" as const;
export const BLUEPRINT_KIND = "MSPAccessBlueprint" as const;

export const ACCESS_LEVELS = ["Reader", "Operator", "Administrator"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export type GroupType = "security" | "microsoft365";
export type MembershipType = "assigned" | "dynamic";
export type CloudEnvironment = "public" | "us-gov" | "china";
export type AssignmentAccess = "permanent" | "eligible";

export const STAFF_AUDIENCES = ["approved", "uk-based", "sc-cleared", "uk-based-sc", "nested-only"] as const;
export type StaffAudience = (typeof STAFF_AUDIENCES)[number];

export interface StaffCriteria {
  countryCodes: string[];
  assuranceIds: string[];
}

export interface CountryAssuranceRequirement {
  countryCode: string;
  assuranceIds: string[];
}

export interface CustomerAccessCriteria extends StaffCriteria {
  countryRequirements?: CountryAssuranceRequirement[];
}

export interface StaffAssurance {
  id: string;
  name: string;
}

export type CustomerAccessPolicy = {
  id: string;
  name: string;
} & (
  | { criteria: CustomerAccessCriteria; requireUkBasedStaff?: never; requireScClearance?: never }
  | { criteria?: never; requireUkBasedStaff: boolean; requireScClearance: boolean }
);

export interface PimSettings {
  enabled: boolean;
  activationHours: number;
  requireApproval: boolean;
  requireMfa: boolean;
  requireJustification: boolean;
  requireTicket?: boolean;
  eligibilityDays?: number;
  approverGroupId?: string;
  approvalTimeoutDays?: number;
  requireApproverJustification?: boolean;
  allowPermanentEligibility?: boolean;
  allowPermanentActiveAssignment?: boolean;
  activeAssignmentDays?: number;
  policyUnrecorded?: boolean;
}

export interface AccessGroup {
  id: string;
  name: string;
  description: string;
  groupType: GroupType;
  membershipType: MembershipType;
  roleAssignable: boolean;
  nestedGroupIds: string[];
  pim: PimSettings;
  staffAudience?: StaffAudience;
  staffEligibility?: StaffCriteria | "nested-only";
  accessLevel?: AccessLevel;
  partnerCenterRole?: "Admin agent" | "Helpdesk agent";
}

export interface CippMapping {
  groupId: string;
  customRole: string;
}

export interface GdapMapping {
  id: string;
  groupId: string;
  role: string;
  roleTemplateId?: string;
}

export interface LighthouseAccessPolicy {
  maximumActivationHours: number;
  requireMfa: boolean;
  requireApproval: boolean;
}

export interface LighthouseAssignment {
  id: string;
  groupId: string;
  roleName: string;
  roleDefinitionId: string;
  access: AssignmentAccess;
  accessPolicy?: LighthouseAccessPolicy;
  delegatedRoleDefinitionIds?: string[];
}

export interface Persona {
  id: string;
  name: string;
  description: string;
  accessLevel: AccessLevel;
  groupIds: string[];
  cipp?: CippMapping;
  gdap: GdapMapping[];
  lighthouse: LighthouseAssignment[];
}

export interface MappingReference {
  personaId: string;
  provider: "CIPP" | "GDAP" | "Lighthouse";
  id: string;
}

export interface SelectedMapping extends MappingReference {
  assignmentKey: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  description: string;
  accessPolicyId?: string;
  accessSelection?: {
    personaIds: string[];
    mappings: SelectedMapping[];
  };
  excludedPersonaIds: string[];
  excludedMappings: MappingReference[];
}

export interface Blueprint {
  apiVersion: typeof API_VERSION;
  kind: typeof BLUEPRINT_KIND;
  metadata: {
    name: string;
    description: string;
    version: string;
  };
  settings: {
    offerName: string;
    offerDescription: string;
    managingTenantId: string;
    cloud: CloudEnvironment;
  };
  groups: AccessGroup[];
  personas: Persona[];
  customerProfiles?: CustomerProfile[];
  accessPolicies?: CustomerAccessPolicy[];
  staffAssurances?: StaffAssurance[];
}

export interface LighthouseRole {
  name: string;
  roleDefinitionId: string;
  category: string;
  status: "supported" | "blocked" | "limited" | "unreviewed";
  supported: boolean;
  grantsPortalRead: boolean;
  reason?: string;
}

