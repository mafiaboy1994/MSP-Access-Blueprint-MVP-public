import { policyCriteria } from "./access-policies";
import { createBlankBlueprint } from "./blank-blueprint";
import { explicitCustomerAccess } from "./customers";
import { addExampleApprovers } from "./example-provider-groups";
import { createTeamAudience, teams, type ServiceTeam } from "./team-based-profile";
import type { Blueprint, CustomerAccessPolicy } from "./types";

const restrictedCustomers = [
  { id: "restricted-north", name: "Example North" },
  { id: "restricted-south", name: "Example South" }
];

const restrictedScopes = restrictedCustomers.map(({ id, name }) => {
  const assurance = { id: `approval-${id}`, name: `Named approval for ${name}` };
  const policy: CustomerAccessPolicy = {
    id: `policy-${id}`,
    name: assurance.name,
    criteria: { countryCodes: [], assuranceIds: [assurance.id] }
  };
  return { id, name: `Restricted ${name}`, policyId: policy.id, policy, assurance };
});

const csp: ServiceTeam = {
  name: "CSP Operations",
  bundles: [
    {
      name: "Commerce Provisioning", tier: "Operator",
      description: "Plan separate commerce elevation. Verify the approved customer scope and the Sales agent assignment manually in Partner Center."
    },
    {
      name: "Azure Helpdesk", tier: "Operator",
      description: "Plan separate Azure helpdesk elevation. Verify the approved customer scope and helpdesk role manually in Partner Center."
    },
    {
      name: "Azure Manager", tier: "Admin",
      description: "Plan separate privileged Azure provisioning elevation. Verify the approved customer scope and the Azure manager access path manually in Partner Center."
    }
  ]
};

const governedTeams: ServiceTeam[] = teams.map((team) => ({
  ...team,
  bundles: team.bundles.map((bundle) => {
    if (team.name === "Service Desk" && bundle.name === "Operator") return { ...bundle, cipp: "Reader" };
    if (team.name === "Security Operations" && bundle.name === "Operator") {
      return { ...bundle, cipp: undefined };
    }
    if (team.name === "FinOps" && bundle.name === "Billing Admin") {
      return { ...bundle, cipp: "Billing",
        description: "Billing administration. Use the Entra Billing Administrator role and verify a billing-only CIPP role before binding the app group." };
    }
    return bundle;
  })
}));

const normalHours = { Reader: 8, Operator: 2, Engineer: 4, Admin: 2 };

export function createGovernedBlueprint(): Blueprint {
  const blueprint = createBlankBlueprint();
  const scopes = [
    { id: "governed-standard", name: "Governed Standard", policyId: "policy-approved-staff" },
    { id: "governed-secure", name: "Governed Secure", policyId: "policy-uk-sc-staff" },
    ...restrictedScopes
  ];
  const plans = scopes.map((scope) => {
    const standard = scope.id === "governed-standard";
    const plan = createTeamAudience(scope, {
      policy: "policy" in scope ? scope.policy : undefined,
      teams: [...governedTeams, csp],
      pim: ({ name, tier }, team) => {
        const privilegedDirectoryRole = name === "Privileged Authentication" || name === "Privileged Role Management";
        const supportOperator = tier === "Operator" && (team.name === "Voice Engineering" || team.name === "Service Desk");
        const incidentResponse = tier === "Operator" && team.name === "Security Operations";
        const cspPath = team === csp;
        const commerce = cspPath && name === "Commerce Provisioning";
        const helpdesk = cspPath && name === "Azure Helpdesk";
        const limitedEligibility = privilegedDirectoryRole || supportOperator || helpdesk;
        let activationHours = normalHours[tier];
        if (incidentResponse) activationHours = 4;
        if (privilegedDirectoryRole || (supportOperator && !standard) || (cspPath && (!commerce || !standard))) {
          activationHours = 1;
        }

        return {
          activationHours,
          requireTicket: true,
          requireApproval: privilegedDirectoryRole || supportOperator || (cspPath && !commerce) ||
            tier === "Admin",
          ...(limitedEligibility && { eligibilityDays: helpdesk && standard ? 365 : 180 })
        };
      }
    });
    addExampleApprovers(plan.groups, scope.id, scope.name, policyCriteria(plan.policy), (group) =>
      group.id.includes("-csp-") ? "CSP provisioning" : group.accessLevel === "Administrator" ? "Privileged access" : "Service");
    return plan;
  });
  const personas = plans.flatMap((plan) => plan.personas);

  return {
    ...blueprint,
    metadata: {
      ...blueprint.metadata,
      name: "governed-msp-example",
      description: "Fictional access design with named Restricted customer approvals, separate PIM elevations and reviewable provisioning paths."
    },
    settings: { ...blueprint.settings, offerName: "Example Governed Managed Service" },
    groups: plans.flatMap((plan) => plan.groups),
    personas,
    staffAssurances: restrictedScopes.map(({ assurance }) => assurance),
    accessPolicies: plans.map(({ policy }) => policy),
    customerProfiles: plans.map(({ audience, policy, personas: included }) => ({
        id: `customer-${audience.id}`,
        name: audience.name,
        description: "Only the groups for this scope are included. Verify named staff approvals, provider bindings and any Partner Center access separately.",
        accessPolicyId: policy.id,
        accessSelection: explicitCustomerAccess(included),
        excludedPersonaIds: [],
        excludedMappings: []
    }))
  };
}
