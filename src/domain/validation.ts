import { findGdapRole, findLighthouseRole } from "./catalogs";
import { customerPolicyFindings, groupStaffEligibility, listAccessPolicies, listStaffAssurances, policyCriteria, policyCriteriaProblems, staffCriteriaProblems } from "./access-policies";
import { currentOverrides, resolveCustomerBlueprint, staleCustomerReferences } from "./customers";
import { planLighthouseAuthorization } from "./lighthouse-authorization";
import { listPersonaMappings, mappingKey } from "./mappings";
import { API_VERSION, BLUEPRINT_KIND, type Blueprint, type LighthouseAssignment } from "./types";

export type ValidationSeverity = "error" | "warning" | "info";

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  provider: "Blueprint" | "Entra" | "PIM" | "CIPP" | "GDAP" | "Lighthouse" | "Customer policy";
  title: string;
  detail: string;
  path?: string;
}

export function addedValidationIssues(existing: ValidationIssue[], proposed: ValidationIssue[]): ValidationIssue[] {
  const issueKey = ({ provider, severity, title, detail, path }: ValidationIssue) =>
    JSON.stringify([provider, severity, title, detail, path]);
  const previous = new Set(existing.map(issueKey));
  return proposed.filter((issue) => issue.severity !== "info" && !previous.has(issueKey(issue)));
}

const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateBlueprint(blueprint: Blueprint): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (
    severity: ValidationSeverity,
    provider: ValidationIssue["provider"],
    title: string,
    detail: string,
    path?: string
  ) => issues.push({ id: `${provider}-${issues.length}-${title}`, severity, provider, title, detail, path });

  if (blueprint.apiVersion !== API_VERSION || blueprint.kind !== BLUEPRINT_KIND) {
    add("error", "Blueprint", "Unsupported document shape", `Use ${API_VERSION} and kind ${BLUEPRINT_KIND}.`);
  }
  if (!blueprint.metadata.name.trim()) {
    add("error", "Blueprint", "Blueprint name is required", "Give the model a stable, Git-friendly name.", "metadata.name");
  }
  if (!blueprint.settings.offerName.trim()) {
    add("error", "Lighthouse", "Offer name is required", "The Lighthouse registration definition needs a reviewable offer name.", "settings.offerName");
  }
  if (blueprint.settings.managingTenantId && !guidPattern.test(blueprint.settings.managingTenantId)) {
    add("error", "Lighthouse", "Managing tenant ID is not a GUID", "Leave it blank for a parameterised export or enter a valid tenant GUID.", "settings.managingTenantId");
  }

  const groupsById = new Map(blueprint.groups.map((group) => [group.id, group]));
  const checkIds = (entities: { id: string }[], kind: string) => {
    const seen = new Set<string>();
    for (const { id } of entities) {
      if (!id.trim() || seen.has(id)) add("error", "Blueprint", `Invalid ${kind} ID`, `Each ${kind} needs a unique, non-empty ID. Check ${id || "(blank)"}.`);
      seen.add(id);
    }
  };
  checkIds(blueprint.groups, "group");
  checkIds(blueprint.personas, "persona");
  checkIds(blueprint.customerProfiles ?? [], "customer profile");
  const policies = listAccessPolicies(blueprint);
  const assurances = listStaffAssurances(blueprint);
  checkIds(assurances, "staff assurance");
  checkIds([...policies], "customer access policy");
  for (const policy of policies) {
    if (!policy.name.trim()) {
      add("error", "Customer policy", "Access policy name is required", "Enter a name for the access policy.", `accessPolicies.${policy.id}.name`);
    }
    const problems = policyCriteriaProblems(policyCriteria(policy), assurances);
    if (problems.length > 0) add("error", "Customer policy", "Invalid access policy requirements", `${policy.name}. ${problems.join(" ")}`, `accessPolicies.${policy.id}.criteria`);
  }
  for (const profile of blueprint.customerProfiles ?? []) {
    if (!profile.name.trim()) add("error", "Blueprint", "Customer profile name is required", "Enter a name for the customer profile.", `customerProfiles.${profile.id}.name`);
    const current = currentOverrides(blueprint, profile);
    if (profile.accessPolicyId && !policies.some(({ id }) => id === profile.accessPolicyId)) {
      add("error", "Customer policy", "Customer access policy is missing", `${profile.name} references an unavailable policy.`, `customerProfiles.${profile.id}.accessPolicyId`);
    }
    const stale = staleCustomerReferences(profile, current);
    if (stale) {
      add("warning", "Blueprint", "Customer overrides reference removed items", `${profile.name} has ${stale} unavailable access selection(s). Review the profile before exporting customer access.`, `customerProfiles.${profile.id}`);
    }
  }
  const [wholeBlueprintProfile] = blueprint.customerProfiles ?? [];
  if (blueprint.customerProfiles?.length === 1 && wholeBlueprintProfile &&
      !wholeBlueprintProfile.excludedPersonaIds.length && !wholeBlueprintProfile.excludedMappings.length) {
    const scoped = resolveCustomerBlueprint(blueprint, wholeBlueprintProfile);
    const coversBase = scoped.personas.length === blueprint.personas.length &&
      scoped.personas.flatMap(listPersonaMappings).length === blueprint.personas.flatMap(listPersonaMappings).length;
    if (coversBase) {
      issues.push(...customerPolicyFindings(blueprint, wholeBlueprintProfile, blueprint)
        .filter(({ path }) => path?.startsWith("groups.")));
    }
  }
  const normalizedNames = new Map<string, string>();
  for (const group of blueprint.groups) {
    const path = `groups.${group.id}`;
    const audience = groupStaffEligibility(group);
    if (audience && audience !== "nested-only") {
      const problems = staffCriteriaProblems(audience, assurances);
      if (problems.length > 0) add("error", "Customer policy", "Invalid group eligibility", `${group.name}. ${problems.join(" ")}`, `${path}.staffEligibility`);
    }
    if (!group.name.trim()) {
      add("error", "Entra", "Group name is required", "Every group needs a reviewable display name.", `${path}.name`);
    }
    const normalized = group.name.trim().toLocaleLowerCase();
    const duplicate = normalizedNames.get(normalized);
    if (duplicate) {
      add("error", "Entra", "Duplicate group name", `${group.name} is also used by group ${duplicate}.`, `${path}.name`);
    } else {
      normalizedNames.set(normalized, group.id);
    }
    if (group.roleAssignable && group.groupType !== "security") {
      add("error", "Entra", "Role-assignable group must be a security group", `${group.name} is modelled as ${group.groupType}.`, path);
    }
    if (group.roleAssignable && group.membershipType === "dynamic") {
      add("error", "Entra", "Role-assignable groups cannot be dynamic", `${group.name} must use assigned membership.`, path);
    }
    if (group.roleAssignable && group.nestedGroupIds.length > 0) {
      add("error", "Entra", "Nested active groups are not supported", `${group.name} is role-assignable and cannot contain other groups as active members.`, `${path}.nestedGroupIds`);
    }
    if (group.pim.enabled && group.membershipType === "dynamic") {
      add("error", "PIM", "Dynamic groups cannot be managed by PIM for Groups", `${group.name} must use assigned membership or have group PIM disabled.`, path);
    }
    if (group.pim.enabled) {
      for (const field of ["eligibilityDays", "approvalTimeoutDays", "activeAssignmentDays"] as const) {
        const days = group.pim[field];
        if (days !== undefined && (!Number.isInteger(days) || days < 1)) {
          add("error", "PIM", "Invalid PIM duration", "Enter a positive number of whole days.", `${path}.pim.${field}`);
        }
      }
      if (group.pim.requireApproval && !group.pim.approverGroupId) {
        add("warning", "PIM", "PIM approval setup incomplete", `Select a separate approver group for ${group.name} and verify its approvers in Entra.`, `${path}.pim.approverGroupId`);
      } else if (group.pim.approverGroupId && (!groupsById.has(group.pim.approverGroupId) || group.pim.approverGroupId === group.id)) {
        add("error", "PIM", "Invalid PIM approver group", "Select a separate existing group for approvers.", `${path}.pim.approverGroupId`);
      }
    }
    if (group.pim.policyUnrecorded) {
      add("warning", "PIM", "PIM policy unrecorded", `Confirm the activation controls for ${group.name} before granting membership.`, `${path}.pim`);
    }
    for (const nestedId of group.nestedGroupIds) {
      if (!groupsById.has(nestedId)) {
        add("error", "Entra", "Nested group does not exist", `${group.name} references missing group ${nestedId}.`, `${path}.nestedGroupIds`);
      }
      if (nestedId === group.id) {
        add("error", "Entra", "Group cannot contain itself", `${group.name} has a self-referencing membership.`, `${path}.nestedGroupIds`);
      }
    }
  }

  const visitedGroups = new Set<string>();
  const activePath = new Set<string>();
  const reportedCycles = new Set<string>();
  const visitGroup = (groupId: string) => {
    if (visitedGroups.has(groupId)) return;
    if (activePath.has(groupId)) return;
    activePath.add(groupId);
    for (const nestedId of groupsById.get(groupId)?.nestedGroupIds ?? []) {
      if (activePath.has(nestedId)) {
        const cycleKey = [...activePath, nestedId].sort().join(":");
        if (!reportedCycles.has(cycleKey)) {
          add("error", "Entra", "Cyclic group nesting is not valid", `${groupsById.get(groupId)?.name ?? groupId} creates a membership cycle through ${groupsById.get(nestedId)?.name ?? nestedId}.`, `groups.${groupId}.nestedGroupIds`);
          reportedCycles.add(cycleKey);
        }
      } else {
        visitGroup(nestedId);
      }
    }
    activePath.delete(groupId);
    visitedGroups.add(groupId);
  };
  for (const group of blueprint.groups) visitGroup(group.id);

  const roleAssignableCount = blueprint.groups.filter((group) => group.roleAssignable).length;
  if (roleAssignableCount > 500) {
    add("error", "Entra", "Role-assignable group tenant limit exceeded", `${roleAssignableCount} groups are marked role-assignable; Microsoft documents a 500-group tenant limit.`);
  } else if (roleAssignableCount >= 450) {
    add("warning", "Entra", "Approaching role-assignable group tenant limit", `${roleAssignableCount} of the documented 500 role-assignable groups are modelled.`);
  }

  const personaNames = new Set<string>();
  const eligibleByRole = new Map<string, { signature: string; assignment: LighthouseAssignment }>();
  const gdapGroups = new Set<string>();
  const lighthouseAssignments = blueprint.personas.flatMap((persona) => persona.lighthouse);
  const managedIdentityLists = new Map<string, string>();

  for (const persona of blueprint.personas) {
    const personaPath = `personas.${persona.id}`;
    const normalizedPersona = persona.name.trim().toLocaleLowerCase();
    checkIds(listPersonaMappings(persona).map((mapping) => ({ id: mapping.id.trim() ? mappingKey(mapping) : "" })), "mapping");
    if (!persona.name.trim()) {
      add("error", "Blueprint", "Persona name is required", "Every persona needs a human-readable name.", `${personaPath}.name`);
    } else if (personaNames.has(normalizedPersona)) {
      add("error", "Blueprint", "Duplicate persona name", `${persona.name} is defined more than once.`, `${personaPath}.name`);
    }
    personaNames.add(normalizedPersona);

    for (const groupId of persona.groupIds) {
      if (!groupsById.has(groupId)) {
        add("error", "Blueprint", "Persona references a missing group", `${persona.name} references ${groupId}.`, `${personaPath}.groupIds`);
      }
    }

    if (persona.cipp) {
      if (!groupsById.has(persona.cipp.groupId)) {
        add("error", "CIPP", "CIPP mapping references a missing group", `${persona.name} references ${persona.cipp.groupId}.`, `${personaPath}.cipp`);
      }
      if (!persona.cipp.customRole.trim()) {
        add("warning", "CIPP", "CIPP custom role is blank", "The MVP records role intent but cannot verify a role against a live CIPP instance.", `${personaPath}.cipp.customRole`);
      }
    }

    const gdapPairs = new Set<string>();
    for (const mapping of persona.gdap) {
      const group = groupsById.get(mapping.groupId);
      if (!group) {
        add("error", "GDAP", "GDAP mapping references a missing group", `${persona.name} references ${mapping.groupId}.`, `${personaPath}.gdap`);
      } else {
        if (group.nestedGroupIds.length > 0 && !gdapGroups.has(group.id)) {
          add("warning", "GDAP", "Verify nested GDAP access", `${group.name} holds GDAP roles and has nested groups. Check that the customer workloads recognise the nested membership, including after any PIM activation and expiry.`, `groups.${group.id}.nestedGroupIds`);
        }
        gdapGroups.add(group.id);
        if (group.groupType !== "security") {
          add("error", "GDAP", "GDAP requires a security group", `${group.name} is modelled as ${group.groupType}.`, `${personaPath}.gdap`);
        }
      }
      if (!mapping.role.trim()) {
        add("error", "GDAP", "GDAP role is required", `${persona.name} has an empty delegated role mapping.`, `${personaPath}.gdap`);
      }
      const directoryRole = findGdapRole(mapping);
      if (directoryRole && directoryRole.name.toLowerCase() !== mapping.role.trim().toLowerCase()) {
        add("warning", "GDAP", "Role name differs from template ID", `The selected template identifies ${directoryRole.name}. The review uses that role.`, `${personaPath}.gdap`);
      }
      if (!directoryRole || !directoryRole.gdapDocumented) {
        add("warning", "GDAP", "Verify GDAP role availability", `${mapping.role || "This role"} is not confirmed by the bundled Partner Center references. Check the relationship and workload before approval.`, `${personaPath}.gdap`);
      }
      if (directoryRole?.privileged) {
        add("warning", "GDAP", "Privileged Entra role", `${directoryRole.name} grants privileged permissions. Review the customer-approved scope and least-privileged alternatives.`, `${personaPath}.gdap`);
      }
      const key = `${mapping.groupId}:${directoryRole?.templateId ?? mapping.role.trim().toLowerCase()}`;
      if (gdapPairs.has(key)) {
        add("warning", "GDAP", "Duplicate GDAP mapping", `${mapping.role} is mapped to the same group more than once for ${persona.name}.`, `${personaPath}.gdap`);
      }
      gdapPairs.add(key);
    }

    for (const assignment of persona.lighthouse) {
      const group = groupsById.get(assignment.groupId);
      if (!group) {
        add("error", "Lighthouse", "Lighthouse assignment references a missing group", `${persona.name} references ${assignment.groupId}.`, `${personaPath}.lighthouse`);
      } else if (group.groupType !== "security") {
        add("error", "Lighthouse", "Lighthouse group must be a security group", `${group.name} is modelled as ${group.groupType}.`, `${personaPath}.lighthouse`);
      }

      const role = findLighthouseRole(assignment.roleDefinitionId);
      if (role && role.name.toLowerCase() !== assignment.roleName.trim().toLowerCase()) {
        add("warning", "Lighthouse", "Role name differs from definition ID", `The selected ID identifies ${role.name}. The review uses that role.`, `${personaPath}.lighthouse`);
      }
      const auth = planLighthouseAuthorization(assignment);
      if (auth.error) {
        add("error", "Lighthouse", role ? "Unsupported Lighthouse role" : "Role is outside the role catalogue", auth.error, `${personaPath}.lighthouse`);
      }
      if (auth.separateWork) {
        add("warning", "Lighthouse", "Separate access setup required", `${group?.name ?? assignment.groupId}. ${auth.separateWork}`, `${personaPath}.lighthouse`);
      }
      if (auth.authorization?.delegatedRoleDefinitionIds) {
        const signature = JSON.stringify(auth.authorization.delegatedRoleDefinitionIds);
        const previous = managedIdentityLists.get(assignment.groupId);
        if (previous && previous !== signature) {
          add("error", "Lighthouse", "Conflicting managed identity allow-lists",
            "Use one reviewed set of delegated role definitions per group in a customer plan.", `${personaPath}.lighthouse`);
        }
        managedIdentityLists.set(assignment.groupId, signature);
      }

      if (assignment.access === "eligible") {
        if (blueprint.settings.cloud !== "public") {
          add("error", "Lighthouse", "Eligible authorizations require the public cloud", "Microsoft does not currently support Lighthouse eligible authorizations in national clouds.", `${personaPath}.lighthouse`);
        }
        const policy = assignment.accessPolicy;
        if (!policy) {
          add("error", "Lighthouse", "Eligible assignment needs an access policy", `${assignment.roleName} has no activation policy.`, `${personaPath}.lighthouse`);
        } else {
          if (policy.maximumActivationHours < 0.5 || policy.maximumActivationHours > 8) {
            add("error", "Lighthouse", "Activation duration is outside the supported range", "Use 0.5 to 8 hours for eligible authorizations.", `${personaPath}.lighthouse`);
          }
          const signature = JSON.stringify([policy.maximumActivationHours, policy.requireMfa, policy.requireApproval]);
          const previous = eligibleByRole.get(assignment.roleDefinitionId);
          if (previous && previous.signature !== signature) {
            add("error", "Lighthouse", "Eligible policies differ for the same role", `All eligible ${assignment.roleName} authorizations must use identical access policy settings.`, `${personaPath}.lighthouse`);
          } else {
            eligibleByRole.set(assignment.roleDefinitionId, { signature, assignment });
          }
        }
        const hasStandingRead = lighthouseAssignments.some((candidate) => {
          if (candidate.groupId !== assignment.groupId || candidate.access !== "permanent" || candidate.roleDefinitionId === assignment.roleDefinitionId) return false;
          const standingRole = findLighthouseRole(candidate.roleDefinitionId);
          return standingRole?.supported && standingRole.grantsPortalRead;
        });
        if (!hasStandingRead) {
          add("warning", "Lighthouse", "Eligible assignment needs standing read access", `Add a permanent Reader-equivalent role for ${group?.name ?? assignment.groupId} so users can elevate in the Azure portal.`, `${personaPath}.lighthouse`);
        }
      }
    }
  }

  if (blueprint.customerProfiles?.length && gdapGroups.size >= 80) {
    add("info", "GDAP", "Combined blueprint GDAP groups", `${gdapGroups.size} unique groups are mapped across the base blueprint. Select a customer in Access review to check the 100-group limit for that scope.`);
  } else if (gdapGroups.size > 100) {
    add("error", "GDAP", "Customer security-group limit exceeded", `${gdapGroups.size} unique groups are mapped; Partner Center documents a maximum of 100 per customer.`);
  } else if (gdapGroups.size >= 80) {
    add("warning", "GDAP", "Approaching customer security-group limit", `${gdapGroups.size} of the documented 100 groups per customer are mapped.`);
  }

  if (blueprint.personas.length === 0) {
    add("warning", "Blueprint", "No personas yet", "Add a persona to start modelling access.");
  }
  if (!blueprint.settings.managingTenantId) {
    add("info", "Lighthouse", "Tenant ID remains parameterised", "The exported template will request the managing tenant ID at review or deployment time.");
  }
  if (eligibleByRole.size > 0) {
    add("info", "PIM", "Licence prerequisite", "Lighthouse eligible authorizations require a managing-tenant licence that supports Microsoft Entra Privileged Identity Management.");
  }
  if (blueprint.personas.some((persona) => persona.cipp)) {
    add("info", "CIPP", "Planning output only", "CIPP custom-role names are documented intent; this MVP does not query, verify or write to a CIPP instance.");
  }

  const order: Record<ValidationSeverity, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((left, right) => order[left.severity] - order[right.severity]);
}

export function validationCounts(issues: ValidationIssue[]) {
  return issues.reduce(
    (counts, issue) => ({ ...counts, [issue.severity]: counts[issue.severity] + 1 }),
    { error: 0, warning: 0, info: 0 }
  );
}

