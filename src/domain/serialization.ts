import { dump, load } from "js-yaml";
import { ACCESS_LEVELS, API_VERSION, BLUEPRINT_KIND, STAFF_AUDIENCES, type Blueprint } from "./types";

export type BlueprintFormat = "json" | "yaml";

export function serializeBlueprint(blueprint: Blueprint, format: BlueprintFormat): string {
  if (format === "json") return `${JSON.stringify(blueprint, null, 2)}\n`;
  return dump(blueprint, {
    noRefs: true,
    lineWidth: 110,
    sortKeys: false
  });
}

export function parseBlueprint(source: string, fileName = "blueprint.yaml"): Blueprint {
  let candidate: unknown;
  try {
    candidate = fileName.toLocaleLowerCase().endsWith(".json") ? JSON.parse(source) : load(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown syntax error";
    throw new Error(`Could not parse ${fileName}: ${detail}`);
  }
  assertBlueprint(candidate);
  return structuredClone(candidate);
}

export function assertBlueprint(candidate: unknown): asserts candidate is Blueprint {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) throw new Error("Blueprint must be a JSON or YAML object.");
  const value = candidate as Record<string, unknown>;
  if (value.apiVersion !== API_VERSION) throw new Error(`Expected apiVersion ${API_VERSION}.`);
  if (value.kind !== BLUEPRINT_KIND) throw new Error(`Expected kind ${BLUEPRINT_KIND}.`);
  const record = (input: unknown, path: string): Record<string, unknown> => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error(`${path} must be an object.`);
    return input as Record<string, unknown>;
  };
  const string = (input: unknown, path: string) => {
    if (typeof input !== "string") throw new Error(`${path} must be a string.`);
  };
  const boolean = (input: unknown, path: string) => {
    if (typeof input !== "boolean") throw new Error(`${path} must be true or false.`);
  };
  const number = (input: unknown, path: string) => {
    if (typeof input !== "number" || !Number.isFinite(input)) throw new Error(`${path} must be a finite number.`);
  };
  const stringArray = (input: unknown, path: string) => {
    if (!Array.isArray(input) || input.some((item) => typeof item !== "string")) throw new Error(`${path} must be an array of strings.`);
  };
  const staffCriteria = (input: unknown, path: string, allowCountryRequirements = false) => {
    const criteria = record(input, path);
    stringArray(criteria.countryCodes, `${path}.countryCodes`);
    stringArray(criteria.assuranceIds, `${path}.assuranceIds`);
    if (criteria.countryRequirements === undefined) return;
    if (!allowCountryRequirements || !Array.isArray(criteria.countryRequirements)) {
      throw new Error(`${path}.countryRequirements must be an array on a customer access policy.`);
    }
    criteria.countryRequirements.forEach((input, index) => {
      const branchPath = `${path}.countryRequirements[${index}]`;
      const branch = record(input, branchPath);
      string(branch.countryCode, `${branchPath}.countryCode`);
      stringArray(branch.assuranceIds, `${branchPath}.assuranceIds`);
    });
  };

  const metadata = record(value.metadata, "metadata");
  string(metadata.name, "metadata.name");
  string(metadata.description, "metadata.description");
  string(metadata.version, "metadata.version");
  const settings = record(value.settings, "settings");
  string(settings.offerName, "settings.offerName");
  string(settings.offerDescription, "settings.offerDescription");
  string(settings.managingTenantId, "settings.managingTenantId");
  if (!["public", "us-gov", "china"].includes(String(settings.cloud))) throw new Error("settings.cloud is not supported.");
  if (!Array.isArray(value.groups)) throw new Error("Blueprint groups must be an array.");
  if (!Array.isArray(value.personas)) throw new Error("Blueprint personas must be an array.");

  value.groups.forEach((input, index) => {
    const path = `groups[${index}]`;
    const group = record(input, path);
    string(group.id, `${path}.id`);
    string(group.name, `${path}.name`);
    string(group.description, `${path}.description`);
    if (!["security", "microsoft365"].includes(String(group.groupType))) throw new Error(`${path}.groupType is not supported.`);
    if (!["assigned", "dynamic"].includes(String(group.membershipType))) throw new Error(`${path}.membershipType is not supported.`);
    boolean(group.roleAssignable, `${path}.roleAssignable`);
    if (group.accessLevel !== undefined && !ACCESS_LEVELS.some((level) => level === group.accessLevel)) {
      throw new Error(`${path}.accessLevel is not supported.`);
    }
    stringArray(group.nestedGroupIds, `${path}.nestedGroupIds`);
    if (group.staffAudience !== undefined && !STAFF_AUDIENCES.some((audience) => audience === group.staffAudience)) {
      throw new Error(`${path}.staffAudience is not supported.`);
    }
    if (group.staffEligibility !== undefined) {
      if (group.staffAudience !== undefined) throw new Error(`${path} mixes legacy and current staff eligibility.`);
      if (group.staffEligibility !== "nested-only") staffCriteria(group.staffEligibility, `${path}.staffEligibility`);
    }
    const pim = record(group.pim, `${path}.pim`);
    boolean(pim.enabled, `${path}.pim.enabled`);
    number(pim.activationHours, `${path}.pim.activationHours`);
    boolean(pim.requireApproval, `${path}.pim.requireApproval`);
    boolean(pim.requireMfa, `${path}.pim.requireMfa`);
    boolean(pim.requireJustification, `${path}.pim.requireJustification`);
  });

  value.personas.forEach((input, index) => {
    const path = `personas[${index}]`;
    const persona = record(input, path);
    string(persona.id, `${path}.id`);
    string(persona.name, `${path}.name`);
    string(persona.description, `${path}.description`);
    if (!ACCESS_LEVELS.some((level) => level === persona.accessLevel)) throw new Error(`${path}.accessLevel is not supported.`);
    stringArray(persona.groupIds, `${path}.groupIds`);
    if (persona.cipp !== undefined) {
      const cipp = record(persona.cipp, `${path}.cipp`);
      string(cipp.groupId, `${path}.cipp.groupId`);
      string(cipp.customRole, `${path}.cipp.customRole`);
    }
    if (!Array.isArray(persona.gdap)) throw new Error(`${path}.gdap must be an array.`);
    persona.gdap.forEach((mappingInput, mappingIndex) => {
      const mappingPath = `${path}.gdap[${mappingIndex}]`;
      const mapping = record(mappingInput, mappingPath);
      string(mapping.id, `${mappingPath}.id`);
      string(mapping.groupId, `${mappingPath}.groupId`);
      string(mapping.role, `${mappingPath}.role`);
      if (mapping.roleTemplateId !== undefined) string(mapping.roleTemplateId, `${mappingPath}.roleTemplateId`);
    });
    if (!Array.isArray(persona.lighthouse)) throw new Error(`${path}.lighthouse must be an array.`);
    persona.lighthouse.forEach((assignmentInput, assignmentIndex) => {
      const assignmentPath = `${path}.lighthouse[${assignmentIndex}]`;
      const assignment = record(assignmentInput, assignmentPath);
      string(assignment.id, `${assignmentPath}.id`);
      string(assignment.groupId, `${assignmentPath}.groupId`);
      string(assignment.roleName, `${assignmentPath}.roleName`);
      string(assignment.roleDefinitionId, `${assignmentPath}.roleDefinitionId`);
      if (!["permanent", "eligible"].includes(String(assignment.access))) throw new Error(`${assignmentPath}.access is not supported.`);
      if (assignment.accessPolicy !== undefined) {
        const policy = record(assignment.accessPolicy, `${assignmentPath}.accessPolicy`);
        number(policy.maximumActivationHours, `${assignmentPath}.accessPolicy.maximumActivationHours`);
        boolean(policy.requireMfa, `${assignmentPath}.accessPolicy.requireMfa`);
        boolean(policy.requireApproval, `${assignmentPath}.accessPolicy.requireApproval`);
      }
    });
  });

  if (value.customerProfiles !== undefined) {
    if (!Array.isArray(value.customerProfiles)) throw new Error("customerProfiles must be an array.");
    value.customerProfiles.forEach((input, index) => {
      const path = `customerProfiles[${index}]`;
      const profile = record(input, path);
      string(profile.id, `${path}.id`);
      string(profile.name, `${path}.name`);
      string(profile.description, `${path}.description`);
      if (profile.accessPolicyId !== undefined) string(profile.accessPolicyId, `${path}.accessPolicyId`);
      stringArray(profile.excludedPersonaIds, `${path}.excludedPersonaIds`);
      if (!Array.isArray(profile.excludedMappings)) throw new Error(`${path}.excludedMappings must be an array.`);
      profile.excludedMappings.forEach((input, mappingIndex) => {
        const mappingPath = `${path}.excludedMappings[${mappingIndex}]`;
        const mapping = record(input, mappingPath);
        string(mapping.personaId, `${mappingPath}.personaId`);
        string(mapping.id, `${mappingPath}.id`);
        if (mapping.provider !== "CIPP" && mapping.provider !== "GDAP" && mapping.provider !== "Lighthouse") {
          throw new Error(`${mappingPath}.provider is not supported.`);
        }
      });
    });
  }

  if (value.accessPolicies !== undefined) {
    if (!Array.isArray(value.accessPolicies)) throw new Error("accessPolicies must be an array.");
    value.accessPolicies.forEach((input, index) => {
      const path = `accessPolicies[${index}]`;
      const policy = record(input, path);
      string(policy.id, `${path}.id`);
      string(policy.name, `${path}.name`);
      if (policy.criteria !== undefined) {
        if (policy.requireUkBasedStaff !== undefined || policy.requireScClearance !== undefined) {
          throw new Error(`${path} mixes legacy and current access policy requirements.`);
        }
        staffCriteria(policy.criteria, `${path}.criteria`, true);
      } else {
        boolean(policy.requireUkBasedStaff, `${path}.requireUkBasedStaff`);
        boolean(policy.requireScClearance, `${path}.requireScClearance`);
      }
    });
  }

  if (value.staffAssurances !== undefined) {
    if (!Array.isArray(value.staffAssurances)) throw new Error("staffAssurances must be an array.");
    value.staffAssurances.forEach((input, index) => {
      const path = `staffAssurances[${index}]`;
      const assurance = record(input, path);
      string(assurance.id, `${path}.id`);
      string(assurance.name, `${path}.name`);
    });
  }
}

