import { createJobFunctionDraft, jobFunctionStarters } from "./job-function-starters";
import { listPersonaMappings, type AccessMapping } from "./mappings";
import type { PersonaDraft } from "./persona-starters";
import type { Blueprint } from "./types";

export const workloads = [
  { name: "Sentinel Response", description: "Investigate and manage Microsoft Sentinel incidents.", job: "azure-security", provider: "Lighthouse", role: "Microsoft Sentinel Responder" },
  { name: "VM Operations", description: "Make approved changes to virtual machines.", job: "engineering", provider: "Lighthouse", role: "Virtual Machine Contributor" },
  { name: "Sentinel Review", description: "Read Microsoft Sentinel incidents and data.", job: "azure-security", provider: "Lighthouse", role: "Microsoft Sentinel Reader" },
  { name: "Sentinel Playbooks", description: "Run approved Microsoft Sentinel playbooks.", job: "azure-security", provider: "Lighthouse", role: "Microsoft Sentinel Playbook Operator" },
  { name: "Azure Monitoring", description: "Make approved changes to monitoring settings.", job: "azure-operations", provider: "Lighthouse", role: "Monitoring Contributor" },
  { name: "Azure Cost Review", description: "Review costs for delegated Azure resources.", job: "azure-cost-review", provider: "Lighthouse", role: "Cost Management Reader" },
  { name: "Azure Support Requests", description: "Create and manage Azure support requests.", job: "azure-operations", provider: "Lighthouse", role: "Support Request Contributor" },
  { name: "GDAP Helpdesk", description: "Perform approved helpdesk tasks for a customer.", job: "support", provider: "GDAP", role: "Helpdesk Administrator" }
] as const;

export type Workload = (typeof workloads)[number];

export function createWorkloadDraft(workload: Workload, groupPrefix: string, blueprint: Blueprint): PersonaDraft {
  const template = jobFunctionStarters.find(({ persona }) => persona.id === `persona-general-${workload.job}`)!;
  const { persona } = template;
  return createJobFunctionDraft({
    ...template,
    persona: {
      ...persona,
      cipp: undefined,
      gdap: workload.provider === "GDAP" ? persona.gdap.filter(({ role }) => role === workload.role) : [],
      lighthouse: workload.provider === "Lighthouse" ? persona.lighthouse.filter(({ roleName }) => roleName === workload.role) : []
    }
  }, groupPrefix, blueprint);
}

function roleKey(mapping: AccessMapping): string {
  const policy = mapping.access === "eligible" ? mapping.policy : undefined;
  return JSON.stringify([
    mapping.provider, (mapping.roleDefinitionId || mapping.role).trim().toLowerCase(), mapping.access,
    policy?.maximumActivationHours, policy?.requireApproval, policy?.requireMfa
  ]);
}

export function reusableWorkloadGroups(blueprint: Blueprint, draft: PersonaDraft) {
  const [planned] = listPersonaMappings(draft.persona);
  if (!planned) return [];
  const match = roleKey(planned);
  const ids = new Set(blueprint.personas.flatMap(listPersonaMappings).filter((mapping) => roleKey(mapping) === match).map(({ groupId }) => groupId));
  return blueprint.groups.filter(({ id }) => ids.has(id));
}

export function reuseWorkloadGroup(draft: PersonaDraft, groupId: string): PersonaDraft {
  return {
    groups: [],
    persona: {
      ...draft.persona,
      groupIds: [groupId],
      gdap: draft.persona.gdap.map((mapping) => ({ ...mapping, groupId })),
      lighthouse: draft.persona.lighthouse.map((assignment) => ({ ...assignment, groupId }))
    }
  };
}

export function addWorkloadDraft(blueprint: Blueprint, personaId: string, draft: PersonaDraft): Blueprint {
  const target = blueprint.personas.find(({ id }) => id === personaId);
  if (!target) return blueprint;

  const existing = new Set(listPersonaMappings(target).map((mapping) => JSON.stringify([mapping.groupId, roleKey(mapping)])));
  const additions = new Set(listPersonaMappings(draft.persona).filter((mapping) => {
    if (mapping.provider === "CIPP") return false;
    const key = JSON.stringify([mapping.groupId, roleKey(mapping)]);
    if (existing.has(key)) return false;
    existing.add(key);
    return true;
  }).map(({ provider, id }) => `${provider}:${id}`));
  if (additions.size === 0) return blueprint;

  const composed = {
    ...target,
    groupIds: [...new Set([...target.groupIds, ...draft.persona.groupIds])],
    gdap: [...target.gdap, ...draft.persona.gdap.filter(({ id }) => additions.has(`GDAP:${id}`))],
    lighthouse: [...target.lighthouse, ...draft.persona.lighthouse.filter(({ id }) => additions.has(`Lighthouse:${id}`))]
  };
  return { ...blueprint, groups: [...blueprint.groups, ...draft.groups], personas: blueprint.personas.map((persona) => persona.id === personaId ? composed : persona) };
}
