import { countryName, isCountryCode } from "./countries";
import { listPersonaMappings } from "./mappings";
import type { AccessGroup, Blueprint, CustomerAccessCriteria, CustomerAccessPolicy, CustomerProfile, StaffAssurance, StaffCriteria } from "./types";
import type { ValidationIssue } from "./validation";

// Keep the original SC ID so saved UK policies and group declarations still match.
const ukSc = { id: "assurance-sc-clearance", name: "UK Security Check (SC)" };
const usSecret = { id: "assurance-us-secret", name: "US Secret clearance" };
const usTopSecret = { id: "assurance-us-top-secret", name: "US Top Secret clearance" };
const clearanceAssurances: readonly StaffAssurance[] = [
  ukSc,
  { id: "assurance-uk-dv", name: "UK Developed Vetting (DV)" },
  { id: "assurance-us-confidential", name: "US Confidential clearance" },
  usSecret,
  usTopSecret
];

export const defaultAccessPolicies: CustomerAccessPolicy[] = [
  { id: "policy-approved-staff", name: "Any approved staff", criteria: { countryCodes: [], assuranceIds: [] } },
  { id: "policy-uk-staff", name: "UK-based staff", criteria: { countryCodes: ["GB"], assuranceIds: [] } },
  { id: "policy-uk-sc-staff", name: "UK-based staff with SC clearance", criteria: { countryCodes: ["GB"], assuranceIds: [ukSc.id] } },
  { id: "policy-us-secret-staff", name: "US-based staff with Secret clearance", criteria: { countryCodes: ["US"], assuranceIds: [usSecret.id] } },
  { id: "policy-us-top-secret-staff", name: "US-based staff with Top Secret clearance", criteria: { countryCodes: ["US"], assuranceIds: [usTopSecret.id] } }
];

export function listAccessPolicies(blueprint: Blueprint): readonly CustomerAccessPolicy[] {
  return blueprint.accessPolicies ?? defaultAccessPolicies;
}

export function listStaffAssurances(blueprint: Blueprint): StaffAssurance[] {
  return [...clearanceAssurances, ...(blueprint.staffAssurances ?? [])];
}

export function policyCriteria(policy: CustomerAccessPolicy): CustomerAccessCriteria {
  return policy.criteria ?? {
    countryCodes: policy.requireUkBasedStaff ? ["GB"] : [],
    assuranceIds: policy.requireScClearance ? [ukSc.id] : []
  };
}

export function groupStaffEligibility(group: AccessGroup): AccessGroup["staffEligibility"] {
  if (group.staffEligibility !== undefined) return group.staffEligibility;
  const audience = group.staffAudience;
  if (audience === undefined || audience === "nested-only") return audience;
  return {
    countryCodes: audience === "uk-based" || audience === "uk-based-sc" ? ["GB"] : [],
    assuranceIds: audience === "sc-cleared" || audience === "uk-based-sc" ? [ukSc.id] : []
  };
}

export function describeStaffEligibility(criteria: AccessGroup["staffEligibility"], assurances: readonly StaffAssurance[]): string {
  if (criteria === undefined) return "Staff eligibility unrecorded";
  if (criteria === "nested-only") return "Nested groups only";
  const countries = [...new Set(criteria.countryCodes)].map(countryName).sort();
  const location = countries.length ? `Staff based in ${countries.join(", ")}` : "Any approved staff";
  const names = [...new Set(criteria.assuranceIds)].map((id) => assurances.find((item) => item.id === id)?.name || id).sort();
  return names.length ? `${location} · ${names.join(" + ")}` : location;
}

export function describePolicyCriteria(criteria: CustomerAccessCriteria, assurances: readonly StaffAssurance[]): string {
  const common = describeStaffEligibility(criteria, assurances);
  const routes = (criteria.countryRequirements ?? []).filter((item) => item.assuranceIds.length);
  if (routes.length === 0) return common;
  const countries = [...new Set([...criteria.countryCodes, ...routes.map(({ countryCode }) => countryCode)])];
  return [
    common,
    ...countries.map((code) => {
      const ids = routes.filter(({ countryCode }) => countryCode === code).flatMap(({ assuranceIds }) => assuranceIds);
      const names = [...new Set(ids)].map((id) => assurances.find((item) => item.id === id)?.name || id);
      return `${countryName(code)} — ${names.join(" + ") || "no additional assurances"}`;
    })
  ].join(" · ");
}

export function staffCriteriaProblems(criteria: StaffCriteria, assurances: readonly StaffAssurance[]): string[] {
  const invalidCodes = [...new Set(criteria.countryCodes)].filter((code) => !isCountryCode(code));
  const invalidAssurances = [...new Set(criteria.assuranceIds)].filter((id) => {
    const [assurance, duplicate] = assurances.filter((item) => item.id === id);
    return !assurance?.name.trim() || Boolean(duplicate);
  });
  return [
    ...invalidCodes.map((code) => `Invalid staff country code ${code || "(blank)"}.`),
    ...invalidAssurances.map((id) => `Unavailable staff assurance ${id || "(blank)"}.`)
  ];
}

export function policyCriteriaProblems(criteria: CustomerAccessCriteria, assurances: readonly StaffAssurance[]): string[] {
  const branches = criteria.countryRequirements ?? [];
  const problems = staffCriteriaProblems({
    countryCodes: criteria.countryCodes,
    assuranceIds: [...criteria.assuranceIds, ...branches.flatMap(({ assuranceIds }) => assuranceIds)]
  }, assurances);
  const seen = new Set<string>();
  for (const { countryCode } of branches) {
    if (!criteria.countryCodes.includes(countryCode)) problems.push(`Add ${countryName(countryCode)} to the allowed staff countries or remove its requirements.`);
    if (seen.has(countryCode)) problems.push(`Use one set of country-specific requirements for ${countryName(countryCode)}.`);
    seen.add(countryCode);
  }
  return problems;
}

function meetsPolicy(audience: StaffCriteria | undefined, policy: CustomerAccessCriteria): boolean {
  if (!audience) return false;
  const locationMatches = policy.countryCodes.length === 0 ||
    (audience.countryCodes.length > 0 && audience.countryCodes.every((code) => policy.countryCodes.includes(code)));
  return locationMatches
    && policy.assuranceIds.every((id) => audience.assuranceIds.includes(id))
    && (policy.countryRequirements ?? []).every(({ countryCode, assuranceIds }) =>
      !audience.countryCodes.includes(countryCode) || assuranceIds.every((id) => audience.assuranceIds.includes(id)));
}

export function customerPolicyFindings(blueprint: Blueprint, profile: CustomerProfile, scoped: Blueprint): ValidationIssue[] {
  const baseIssue = {
    provider: "Customer policy",
    path: `customerProfiles.${profile.id}.accessPolicyId`
  } as const;
  if (!profile.accessPolicyId) return [];
  const [policy, duplicate] = listAccessPolicies(blueprint).filter(({ id }) => id === profile.accessPolicyId);
  if (!policy || duplicate || !policy.name.trim()) {
    return [{
      ...baseIssue, id: "customer-policy-invalid", severity: "error",
      title: "Customer access policy is unavailable",
      detail: "Select a named policy in Customers before preparing the customer’s access template."
    }];
  }
  const requirements = policyCriteria(policy);
  const assurances = listStaffAssurances(blueprint);
  const problems = policyCriteriaProblems(requirements, assurances);
  if (problems.length > 0) {
    return [{
      ...baseIssue, id: "customer-policy-requirements-invalid", severity: "error",
      title: "Customer access policy has unavailable requirements",
      detail: problems.join(" ")
    }];
  }
  if (requirements.countryCodes.length === 0 && requirements.assuranceIds.length === 0) return [];

  const groups = new Map(scoped.groups.map((group) => [group.id, group]));
  const mappingsByGroup = new Map<string, Set<string>>();
  for (const mapping of scoped.personas.flatMap(listPersonaMappings)) {
    const roles = mappingsByGroup.get(mapping.groupId) ?? new Set<string>();
    roles.add(`${mapping.provider} ${mapping.role}`);
    mappingsByGroup.set(mapping.groupId, roles);
  }
  const findings: ValidationIssue[] = [];

  // Every mapped group can carry direct staff access as well as staff access through children.
  for (const [boundaryId, roles] of mappingsByGroup) {
    const pending: { id: string; path: string[] }[] = [{ id: boundaryId, path: [] }];
    const visited = new Set([boundaryId]);
    for (const { id, path } of pending) {
      const group = groups.get(id);
      if (!group) continue; // Missing group references are reported by blueprint validation.
      const groupPath = [...path, group.name || id];
      for (const child of group.nestedGroupIds) {
        if (visited.has(child)) continue;
        visited.add(child);
        pending.push({ id: child, path: groupPath });
      }
      const audience = groupStaffEligibility(group);
      if (audience === "nested-only") continue;
      if (meetsPolicy(audience, requirements)) continue;
      const declared = describeStaffEligibility(audience, assurances);
      findings.push({
        ...baseIssue,
        id: JSON.stringify(["staff-audience", profile.id, boundaryId, id]),
        severity: "error",
        title: audience ? "Group audience does not meet the customer policy" : "Group audience is unrecorded",
        detail: `${[...roles].join(", ")} via ${groupPath.join(" → ")}. ${declared}. Policy requires ${describePolicyCriteria(requirements, assurances)}.`,
        path: `groups.${id}.staffEligibility`
      });
    }
  }
  return findings;
}
