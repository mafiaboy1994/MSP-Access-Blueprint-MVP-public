import { defaultAccessPolicies, policyCriteria } from "./access-policies";
import { createBlankBlueprint } from "./blank-blueprint";
import { findGdapRole } from "./catalogs";
import { explicitCustomerAccess } from "./customers";
import data from "./operating-model-data.json";
import type { AccessLevel, Blueprint, CustomerAccessPolicy, Persona, PimSettings } from "./types";

const restrictedApproval = { id: "operating-named-approval", name: "Named approval for the example Restricted customer" };
const restrictedPolicy: CustomerAccessPolicy = {
  id: "operating-restricted-policy",
  name: restrictedApproval.name,
  criteria: { countryCodes: [], assuranceIds: [restrictedApproval.id] }
};
const policies = {
  Standard: defaultAccessPolicies.find(({ id }) => id === "policy-approved-staff")!,
  Restricted: restrictedPolicy,
  Secure: defaultAccessPolicies.find(({ id }) => id === "policy-uk-sc-staff")!
};
const serviceLevels = ["Foundation", "Essentials", "Advanced"];
const disabledPim: PimSettings = { enabled: false, activationHours: 1, requireApproval: false, requireMfa: false, requireJustification: false };
const authorizations = new Map(data.lighthouse.map((authorization) => [authorization.groupId, authorization]));

export function createOperatingModelBlueprint(): Blueprint {
  const blank = createBlankBlueprint();
  const activations = new Map(data.activations.map((activation) => [activation.activation, activation]));
  const groupScopes = new Map(data.groups.map(({ id, scope }) => [id, scope]));
  const children = new Map<string, string[]>();
  for (const [parentId, childId] of data.membership) {
    const members = children.get(parentId) ?? [];
    members.push(childId);
    children.set(parentId, members);
  }
  const groups: Blueprint["groups"] = data.groups.map(({ id, name, scope, description }) => {
    const activation = activations.get(id);
    const policy = policies[scope as keyof typeof policies];
    const partnerCenterRole = name.endsWith("Partner Center | Administration Target") ? "Admin agent"
      : name.endsWith("Partner Center | Helpdesk Target") ? "Helpdesk agent" : undefined;
    return {
      id, name, description: description ?? activation?.description ?? "",
      groupType: "security", membershipType: "assigned", roleAssignable: false,
      nestedGroupIds: children.get(id) ?? [],
      pim: { ...(activation?.pim ?? disabledPim), ...(activation && !activation.pim && { policyUnrecorded: true }) },
      ...(activation && policy ? { staffEligibility: structuredClone(policyCriteria(policy)) }
        : activation ? {} : { staffEligibility: "nested-only" as const }),
      ...(partnerCenterRole && { partnerCenterRole })
    };
  });
  const personas: Persona[] = data.activations.map((entry) => {
    const [cippGroup, cippRole] = entry.cipp ?? [];
    return {
      id: `persona-${entry.activation}`,
      name: `${entry.name} · ${entry.scope}`,
      description: entry.description ?? (entry.pim ? "Independent PIM activation." : "The membership path is recorded. The PIM policy requires separate evidence."),
      accessLevel: entry.level as AccessLevel,
      groupIds: [entry.activation, ...entry.groups],
      ...(cippGroup && { cipp: { groupId: cippGroup, customRole: cippRole } }),
      gdap: entry.gdap.map(([role, groupId]) => ({
        id: `gdap-${groupId}`, groupId, role, roleTemplateId: findGdapRole({ role })?.templateId
      })),
      lighthouse: entry.lighthouse.map((groupId) => {
        const { roleName, roleDefinitionId, delegatedRoleDefinitionIds } = authorizations.get(groupId)!;
        return {
          id: `lighthouse-${groupId}`, groupId, roleName, roleDefinitionId, access: "permanent",
          ...(delegatedRoleDefinitionIds.length && { delegatedRoleDefinitionIds: [...delegatedRoleDefinitionIds] })
        };
      })
    };
  });

  return {
    ...blank,
    metadata: {
      ...blank.metadata,
      name: "managed-services-operating-model",
      description: "Fictional operating model with service-team, platform and Partner Center access paths."
    },
    settings: {
      ...blank.settings, offerName: "Example Managed Services", offerDescription: "Review the customer-specific plan and documented authorization requirements."
    },
    groups,
    personas,
    accessPolicies: structuredClone(Object.values(policies)),
    staffAssurances: [{ ...restrictedApproval }],
    customerProfiles: Object.entries(policies).flatMap(([scope, policy]) => serviceLevels.map((tier) => {
      const plan = `${scope} ${tier}`;
      const included = personas.filter(({ groupIds }) => groupScopes.get(groupIds[0]) === scope);
      return {
        id: `operating-${scope.toLowerCase()}-${tier.toLowerCase()}`,
        name: `Example ${scope} · ${tier}`,
        description: "Review this service plan in isolation. Confirm customer bindings, named approvals and any shared Partner Center role paths before granting access.",
        accessPolicyId: policy.id,
        accessSelection: explicitCustomerAccess(included.map((persona) => ({
          ...persona,
          lighthouse: persona.lighthouse.filter(({ groupId }) => authorizations.get(groupId)!.plans.includes(plan))
        }))),
        excludedPersonaIds: [],
        excludedMappings: []
      };
    }))
  };
}
