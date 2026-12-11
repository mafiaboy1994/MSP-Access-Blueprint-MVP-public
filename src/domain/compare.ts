import { describeStaffEligibility, groupStaffEligibility, listAccessPolicies, listStaffAssurances, policyCriteria } from "./access-policies";
import { countryName } from "./countries";
import { listPersonaMappings, mappingKey } from "./mappings";
import type { Blueprint } from "./types";

type Category = "Blueprint" | "Personas" | "Groups" | "CIPP" | "GDAP" | "Lighthouse" | "Customers";
type Fields = Record<string, string | { value: string; label: string }>;
interface Entry {
  category: Category;
  title: string;
  fields: Fields;
}
export interface BlueprintChange {
  id: string;
  category: Category;
  title: string;
  kind: "Added" | "Removed" | "Changed";
  fields: { name: string; before?: string; after?: string }[];
}

const required = (value: boolean) => value ? "Required" : "Optional";
const enabled = (value: boolean) => value ? "Enabled" : "Disabled";

function snapshot(blueprint: Blueprint): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  const groupNames = new Map(blueprint.groups.map(({ id, name }) => [id, name]));
  const personaNames = new Map(blueprint.personas.map(({ id, name }) => [id, name]));
  const policies = listAccessPolicies(blueprint);
  const assurances = listStaffAssurances(blueprint);
  const assuranceNames = new Map(assurances.map(({ id, name }) => [id, name]));
  const mappingNames = new Map<string, string>();
  const refs = (ids: string[], names: Map<string, string>) => {
    const sorted = [...new Set(ids)].sort();
    return { value: JSON.stringify(sorted), label: sorted.map((id) => names.get(id) ?? id).join(", ") || "None" };
  };

  entries.set("blueprint", {
    category: "Blueprint",
    title: "Blueprint settings",
    fields: {
      Name: blueprint.metadata.name,
      Description: blueprint.metadata.description,
      Version: blueprint.metadata.version,
      Offer: blueprint.settings.offerName,
      "Offer description": blueprint.settings.offerDescription,
      "Managing tenant ID": blueprint.settings.managingTenantId,
      Cloud: blueprint.settings.cloud
    }
  });

  for (const group of blueprint.groups) {
    const audience = groupStaffEligibility(group);
    entries.set(`group:${group.id}`, {
      category: "Groups",
      title: group.name || group.id,
      fields: {
        Name: group.name,
        Purpose: group.description,
        "Group access level": group.accessLevel ?? "Unspecified",
        Type: group.groupType === "security" ? "Security" : "Microsoft 365",
        Membership: group.membershipType,
        "Role assignability": enabled(group.roleAssignable),
        ...(group.partnerCenterRole && { "Partner Center role": group.partnerCenterRole }),
        "Nested groups": refs(group.nestedGroupIds, groupNames),
        "Direct staff eligibility": audience && audience !== "nested-only"
          ? {
            value: JSON.stringify([[...new Set(audience.countryCodes)].sort(), [...new Set(audience.assuranceIds)].sort()]),
            label: describeStaffEligibility(audience, assurances)
          }
          : describeStaffEligibility(audience, assurances),
        "PIM for Groups": group.pim.policyUnrecorded ? "Policy unrecorded" : enabled(group.pim.enabled),
        ...(group.pim.enabled && {
          "Group activation duration": `${group.pim.activationHours} h`,
          "Group approval": required(group.pim.requireApproval),
          "Group MFA": required(group.pim.requireMfa),
          "Group justification": required(group.pim.requireJustification),
          ...(group.pim.requireTicket !== undefined && { "Group ticket": required(group.pim.requireTicket) }),
          ...(group.pim.eligibilityDays !== undefined && { "Group eligibility duration": `${group.pim.eligibilityDays} days` }),
          ...(group.pim.approverGroupId && { "Group approvers": refs([group.pim.approverGroupId], groupNames) }),
          ...(group.pim.approvalTimeoutDays !== undefined && { "Approval deadline": `${group.pim.approvalTimeoutDays} days` }),
          ...(group.pim.requireApproverJustification !== undefined && { "Approver justification": required(group.pim.requireApproverJustification) }),
          ...(group.pim.allowPermanentEligibility !== undefined && { "Allow permanent eligibility": enabled(group.pim.allowPermanentEligibility) }),
          ...(group.pim.allowPermanentActiveAssignment !== undefined && { "Allow permanent active assignment": enabled(group.pim.allowPermanentActiveAssignment) }),
          ...(group.pim.activeAssignmentDays !== undefined && { "Active assignment limit": `${group.pim.activeAssignmentDays} days` })
        })
      }
    });
  }

  for (const persona of blueprint.personas) {
    entries.set(`persona:${persona.id}`, {
      category: "Personas",
      title: persona.name || persona.id,
      fields: { Name: persona.name, Purpose: persona.description, "Access level": persona.accessLevel, Groups: refs(persona.groupIds, groupNames) }
    });
    for (const mapping of listPersonaMappings(persona)) {
      const id = mappingKey(mapping);
      const title = `${persona.name} · ${mapping.role || "Unnamed role"}`;
      mappingNames.set(id, title);
      entries.set(id, {
        category: mapping.provider,
        title,
        fields: {
          Role: mapping.role,
          Group: { value: mapping.groupId, label: groupNames.get(mapping.groupId) ?? mapping.groupId },
          ...(mapping.roleDefinitionId && {
            [mapping.provider === "GDAP" ? "Role template ID" : "Role definition ID"]: mapping.roleDefinitionId
          }),
          ...(mapping.access && { Access: mapping.access }),
          ...(mapping.delegatedRoleDefinitionIds && { "Managed identity role definitions": mapping.delegatedRoleDefinitionIds.join(", ") }),
          ...(mapping.access === "eligible" && mapping.policy && {
            "Activation duration": `${mapping.policy.maximumActivationHours} h`,
            Approval: required(mapping.policy.requireApproval),
            MFA: required(mapping.policy.requireMfa)
          })
        }
      });
    }
  }

  for (const policy of policies) {
    const criteria = policyCriteria(policy);
    entries.set(`access-policy:${policy.id}`, {
      category: "Customers",
      title: `Access policy · ${policy.name || policy.id}`,
      fields: {
        Name: policy.name,
        "Staff location / countries": {
          value: JSON.stringify([...new Set(criteria.countryCodes)].sort()),
          label: criteria.countryCodes.length ? describeStaffEligibility({ ...criteria, assuranceIds: [] }, []) : "Any country"
        },
        "Required staff assurances": refs(criteria.assuranceIds, assuranceNames),
        ...Object.fromEntries((criteria.countryRequirements ?? [])
          .filter(({ assuranceIds }) => assuranceIds.length > 0)
          .map(({ countryCode, assuranceIds }) => [
            `${countryName(countryCode)} (${countryCode}) assurances`, refs(assuranceIds, assuranceNames)
          ]))
      }
    });
  }

  for (const assurance of blueprint.staffAssurances ?? []) {
    entries.set(`staff-assurance:${assurance.id}`, {
      category: "Customers",
      title: `Staff assurance · ${assurance.name || assurance.id}`,
      fields: { Name: assurance.name }
    });
  }

  for (const profile of blueprint.customerProfiles ?? []) {
    entries.set(`customer:${profile.id}`, {
      category: "Customers",
      title: profile.name || profile.id,
      fields: {
        Name: profile.name,
        Description: profile.description,
        "Access policy": {
          value: profile.accessPolicyId ?? "",
          label: policies.find(({ id }) => id === profile.accessPolicyId)?.name || profile.accessPolicyId || "No policy selected"
        },
        "Access selection": profile.accessSelection ? "Explicit selection" : "Inherit base access",
        ...(profile.accessSelection && {
          "Included personas": refs(profile.accessSelection.personaIds, personaNames),
          "Included mappings": refs(profile.accessSelection.mappings.map(mappingKey), mappingNames)
        }),
        "Excluded personas": refs(profile.excludedPersonaIds, personaNames),
        "Excluded mappings": refs(profile.excludedMappings.map(mappingKey), mappingNames)
      }
    });
  }
  return entries;
}

export function compareBlueprints(previous: Blueprint, current: Blueprint): BlueprintChange[] {
  const before = snapshot(previous);
  const after = snapshot(current);
  const label = (field: Fields[string] | undefined) => typeof field === "string" ? field : field?.label;
  const value = (field: Fields[string] | undefined) => typeof field === "string" ? field : field?.value;
  const changes: BlueprintChange[] = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const oldEntry = before.get(id);
    const newEntry = after.get(id);
    const entry = newEntry ?? oldEntry!;
    const oldFields = oldEntry?.fields ?? {};
    const newFields = newEntry?.fields ?? {};
    const fields = [...new Set([...Object.keys(oldFields), ...Object.keys(newFields)])]
      .filter((name) => value(oldFields[name]) !== value(newFields[name]))
      .map((name) => ({ name, before: label(oldFields[name]), after: label(newFields[name]) }));
    if (fields.length) {
      changes.push({
        id,
        category: entry.category,
        title: entry.title,
        kind: !oldEntry ? "Added" : !newEntry ? "Removed" : "Changed",
        fields
      });
    }
  }
  return changes;
}
