import { resolveCustomerBlueprint } from "./customers";
import { planLighthouseAuthorization } from "./lighthouse-authorization";
import type { Blueprint, LighthouseAssignment } from "./types";
import type { ValidationIssue } from "./validation";

type JsonObject = Record<string, unknown>;

function parameterKey(groupId: string, used: Set<string>): string {
  const base = groupId.replace(/[^a-zA-Z0-9_]/g, "_").replace(/^[^a-zA-Z_]/, "group_") || "group";
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) candidate = `${base}_${suffix++}`;
  used.add(candidate);
  return candidate;
}

function isoDuration(hours: number): string {
  const minutes = Math.round(hours * 60);
  const wholeHours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `PT${wholeHours ? `${wholeHours}H` : ""}${remainingMinutes ? `${remainingMinutes}M` : ""}`;
}

export interface LighthouseExport {
  template: JsonObject;
  includedAssignments: number;
  omittedAssignments: number;
  duplicateAssignments: number;
  separateWork: LighthouseSeparateWork[];
}

interface LighthouseSeparateWork {
  group: string;
  role: string;
  detail: string;
}

export function lighthouseExportBlocker(blueprint: Blueprint, findings: readonly ValidationIssue[]): string | undefined {
  const error = findings.find(({ severity }) => severity === "error");
  if (error) return `Resolve validation errors before downloading the template. ${error.title}.`;
  if (!blueprint.personas.some(({ lighthouse }) => lighthouse.some((assignment) =>
      planLighthouseAuthorization(assignment).authorization))) {
    return "Add a supported Lighthouse authorization before downloading the template.";
  }
  const assignments = blueprint.personas.flatMap(({ lighthouse }) => lighthouse).length;
  if (blueprint.customerProfiles?.some((profile) => profile.accessSelection &&
      resolveCustomerBlueprint(blueprint, profile).personas.flatMap(({ lighthouse }) => lighthouse).length < assignments)) {
    return "Choose a customer in Access review to download its selected Lighthouse assignments.";
  }
}

export function createLighthouseTemplate(blueprint: Blueprint): LighthouseExport {
  const allAssignments = blueprint.personas.flatMap((persona) => persona.lighthouse);
  const groupsById = new Map(blueprint.groups.map((group) => [group.id, group]));
  const separateWork = new Map<string, LighthouseSeparateWork>();
  const supported = allAssignments.flatMap((assignment) => {
    const plan = planLighthouseAuthorization(assignment);
    if (plan.separateWork) {
      separateWork.set(JSON.stringify([assignment.groupId, assignment.roleDefinitionId, plan.separateWork]), {
        group: groupsById.get(assignment.groupId)?.name ?? assignment.groupId,
        role: assignment.roleName,
        detail: plan.separateWork
      });
    }
    return plan.authorization ? [plan.authorization] : [];
  });
  const seen = new Set<string>();
  const assignments = supported.filter(({ groupId, roleDefinitionId, access, accessPolicy, delegatedRoleDefinitionIds }) => {
    const policy = access === "eligible" ? accessPolicy : undefined;
    const key = JSON.stringify([groupId, roleDefinitionId, access, policy?.maximumActivationHours, policy?.requireMfa, policy?.requireApproval, delegatedRoleDefinitionIds]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const usedKeys = new Set<string>();
  const groupKeys = new Map<string, string>();
  for (const assignment of assignments) {
    if (!groupKeys.has(assignment.groupId)) groupKeys.set(assignment.groupId, parameterKey(assignment.groupId, usedKeys));
  }

  const principalDefaults = Object.fromEntries([...groupKeys.entries()].map(([, key]) => [key, "00000000-0000-0000-0000-000000000000"]));
  const toAuthorization = (assignment: LighthouseAssignment): JsonObject => {
    const key = groupKeys.get(assignment.groupId)!;
    return {
      principalId: `[parameters('principalIds').${key}]`,
      principalIdDisplayName: groupsById.get(assignment.groupId)?.name ?? assignment.groupId,
      roleDefinitionId: assignment.roleDefinitionId,
      ...(assignment.delegatedRoleDefinitionIds && { delegatedRoleDefinitionIds: assignment.delegatedRoleDefinitionIds })
    };
  };

  const authorizations = assignments.filter((assignment) => assignment.access === "permanent").map(toAuthorization);
  const eligibleAuthorizations = assignments
    .filter((assignment) => assignment.access === "eligible")
    .map((assignment) => ({
      ...toAuthorization(assignment),
      justInTimeAccessPolicy: {
        multiFactorAuthProvider: assignment.accessPolicy?.requireMfa === false ? "None" : "Azure",
        maximumActivationDuration: isoDuration(assignment.accessPolicy?.maximumActivationHours ?? 1),
        ...(assignment.accessPolicy?.requireApproval
          ? {
              managedByTenantApprovers: [
                {
                  principalId: "[parameters('approverPrincipalId')]",
                  principalIdDisplayName: "Managing tenant approver"
                }
              ]
            }
          : {})
      }
    }));

  const requiresApprover = assignments.some(
    (assignment) => assignment.access === "eligible" && assignment.accessPolicy?.requireApproval
  );
  const parameters: JsonObject = {
    mspOfferName: {
      type: "string",
      defaultValue: blueprint.settings.offerName,
      metadata: { description: "Unique customer-visible name for this delegation." }
    },
    mspOfferDescription: {
      type: "string",
      defaultValue: blueprint.settings.offerDescription,
      metadata: { description: "Customer-visible description of the managed service." }
    },
    managedByTenantId: {
      type: "string",
      ...(blueprint.settings.managingTenantId ? { defaultValue: blueprint.settings.managingTenantId } : {}),
      metadata: { description: "Microsoft Entra tenant ID of the managing service provider." }
    },
    principalIds: {
      type: "object",
      defaultValue: principalDefaults,
      metadata: {
        description: "Replace each placeholder with the object ID of the named security group in the managing tenant."
      }
    },
    ...(requiresApprover
      ? {
          approverPrincipalId: {
            type: "string",
            defaultValue: "00000000-0000-0000-0000-000000000000",
            metadata: { description: "Object ID of a user or group that can approve eligible-role activation." }
          }
        }
      : {})
  };

  const template: JsonObject = {
    $schema: "https://schema.management.azure.com/schemas/2019-08-01/subscriptionDeploymentTemplate.json#",
    contentVersion: "1.0.0.0",
    parameters,
    variables: {
      mspRegistrationName: "[guid(parameters('mspOfferName'))]",
      mspAssignmentName: "[guid(parameters('mspOfferName'))]"
    },
    resources: [
      {
        type: "Microsoft.ManagedServices/registrationDefinitions",
        apiVersion: "2022-10-01",
        name: "[variables('mspRegistrationName')]",
        properties: {
          registrationDefinitionName: "[parameters('mspOfferName')]",
          description: "[parameters('mspOfferDescription')]",
          managedByTenantId: "[parameters('managedByTenantId')]",
          authorizations,
          eligibleAuthorizations
        }
      },
      {
        type: "Microsoft.ManagedServices/registrationAssignments",
        apiVersion: "2022-10-01",
        name: "[variables('mspAssignmentName')]",
        dependsOn: [
          "[resourceId('Microsoft.ManagedServices/registrationDefinitions', variables('mspRegistrationName'))]"
        ],
        properties: {
          registrationDefinitionId:
            "[resourceId('Microsoft.ManagedServices/registrationDefinitions', variables('mspRegistrationName'))]"
        }
      }
    ],
    outputs: {
      reviewSummary: {
        type: "object",
        value: {
          blueprint: blueprint.metadata.name,
          permanentAuthorizations: authorizations.length,
          eligibleAuthorizations: eligibleAuthorizations.length,
          note: "Generated locally by MSP Access Blueprint. Review and replace every zero GUID before deployment.",
          ...(separateWork.size > 0 && { separateWork: [...separateWork.values()] })
        }
      }
    }
  };

  return {
    template,
    includedAssignments: assignments.length,
    omittedAssignments: allAssignments.length - supported.length,
    duplicateAssignments: supported.length - assignments.length,
    separateWork: [...separateWork.values()]
  };
}

