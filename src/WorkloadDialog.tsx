import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { describeStaffEligibility, groupStaffEligibility, listStaffAssurances } from "./domain/access-policies";
import { customerIncludesPersona } from "./domain/customers";
import { accessDescription, listPersonaMappings } from "./domain/mappings";
import type { PersonaDraft } from "./domain/persona-starters";
import { describeGroupPim } from "./domain/report";
import type { AccessGroup, Blueprint, Persona } from "./domain/types";
import { addedValidationIssues, validateBlueprint, type ValidationIssue } from "./domain/validation";
import { addWorkloadDraft, createWorkloadDraft, reusableWorkloadGroups, reuseWorkloadGroup, workloads, type Workload } from "./domain/workloads";

interface Props {
  blueprint: Blueprint;
  persona: Persona;
  groupPrefix: string;
  onClose: () => void;
  onApply: (apply: (current: Blueprint) => Blueprint) => void;
  renderDraft: (draft: PersonaDraft, onChange: (draft: PersonaDraft) => void) => ReactNode;
}

function reachableGroupIds(start: string, neighbors: (id: string) => readonly string[]): Set<string> {
  const ids = new Set([start]);
  for (const id of ids) {
    for (const next of neighbors(id)) ids.add(next);
  }
  return ids;
}

function SharedGroupReview({ blueprint, group }: { blueprint: Blueprint; group: AccessGroup }) {
  const nameById = new Map(blueprint.groups.map(({ id, name }) => [id, name]));
  const groupsById = new Map(blueprint.groups.map((item) => [item.id, item]));
  const parentIds = reachableGroupIds(group.id, (id) => blueprint.groups.filter(({ nestedGroupIds }) => nestedGroupIds.includes(id)).map((item) => item.id));
  const memberIds = reachableGroupIds(group.id, (id) => groupsById.get(id)?.nestedGroupIds ?? []);
  const assurances = listStaffAssurances(blueprint);
  const currentRoles = new Set(blueprint.personas.flatMap(listPersonaMappings)
    .filter(({ groupId }) => parentIds.has(groupId))
    .map((mapping) => `${mapping.provider} · ${mapping.role} · ${accessDescription(mapping)} · ${nameById.get(mapping.groupId)}`));

  return <section className="panel workload-review">
    <h3>Existing roles on this group and its parent groups</h3>
    <ul>{[...currentRoles].map((role) => <li key={role}>{role}</li>)}</ul>
    <h3>Existing group membership and PIM</h3>
    <ul>{blueprint.groups.filter(({ id }) => memberIds.has(id)).map((member) => (
      <li key={member.id}>
        <strong>{member.name}</strong> · {describeStaffEligibility(groupStaffEligibility(member), assurances)} · PIM {describeGroupPim(member)}
      </li>
    ))}</ul>
  </section>;
}

export default function WorkloadDialog({ blueprint, persona, groupPrefix, onClose, onApply, renderDraft }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [workload, setWorkload] = useState<Workload | null>(null);
  const [suggestion, setSuggestion] = useState<PersonaDraft | null>(null);
  const [draft, setDraft] = useState<PersonaDraft | null>(null);
  const [sharedGroupId, setSharedGroupId] = useState("");
  const reviewing = workload !== null;
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { title.current?.focus(); }, [reviewing]);

  const reusableGroups = suggestion ? reusableWorkloadGroups(blueprint, suggestion) : [];
  const sharedGroup = reusableGroups.find(({ id }) => id === sharedGroupId);
  const effectiveDraft = sharedGroup && suggestion ? reuseWorkloadGroup(suggestion, sharedGroup.id) : draft;
  const proposed = effectiveDraft ? addWorkloadDraft(blueprint, persona.id, effectiveDraft) : blueprint;
  const existingIssues = useMemo(() => validateBlueprint(blueprint), [blueprint]);
  const findings: ValidationIssue[] = proposed !== blueprint ? addedValidationIssues(existingIssues, validateBlueprint(proposed)) : [];
  const hasErrors = findings.some(({ severity }) => severity === "error");
  const customers = blueprint.customerProfiles?.filter((profile) => customerIncludesPersona(profile, persona.id)) ?? [];

  return <dialog ref={dialog} className={`persona-dialog${reviewing ? " persona-dialog-review" : ""}`}
    aria-labelledby="workload-dialog-title" aria-describedby="workload-dialog-description" onClose={onClose}>
    <div className="persona-dialog-header">
      <h2 id="workload-dialog-title" ref={title} tabIndex={-1}>{workload ? `Review ${workload.name}` : "Add workload"}</h2>
      <p id="workload-dialog-description">{workload ? <>Review the group and role mappings for <strong>{persona.name}</strong>.</>
        : <>Choose a workload for <strong>{persona.name}</strong>.</>}</p>
    </div>
    <div className="persona-dialog-body">
      {workload && draft ? (
        <div className="editor-stack">
          <section className="panel workload-review">
            {reusableGroups.length > 0 && <label className="field">
              <span>Workload group</span>
              <select value={sharedGroupId} onChange={(event) => setSharedGroupId(event.target.value)}>
                <option value="">Create a new group</option>
                {reusableGroups.map(({ id, name }) => <option value={id} key={id}>Reuse {name}</option>)}
              </select>
            </label>}
            {sharedGroup ? <p>Reusing this group shares its membership and PIM settings with the personas that already use it.</p>
              : <p>Edit the new groups, PIM settings, and role mappings before adding them.</p>}
            {customers.length > 0 && <details>
              <summary>{customers.length} customer {customers.length === 1 ? "profile includes" : "profiles include"} this persona</summary>
              <p>Profiles with explicit access require you to select the new mappings in Customers. Profiles that inherit base access include the new mappings automatically.</p>
              <ul>{customers.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>
            </details>}
            {proposed === blueprint && <p role="status">{sharedGroup ? "This persona already has the workload mapping on this group." : "Add a role mapping to continue."}</p>}
          </section>
          {sharedGroup ? <SharedGroupReview blueprint={blueprint} group={sharedGroup} /> : renderDraft(draft, setDraft)}
        </div>
      ) : (
        <div className="persona-starters">
          {workloads.map((option) => <button key={option.name} type="button" className="persona-starter" onClick={() => {
            const next = createWorkloadDraft(option, groupPrefix, blueprint);
            setWorkload(option);
            setSuggestion(next);
            setDraft(next);
            setSharedGroupId("");
          }}>
            <strong>{option.name}</strong>
            <span>{option.provider} · {option.role}</span>
            <span>{option.description}</span>
          </button>)}
        </div>
      )}
    </div>
    {findings.length > 0 && <div className="persona-draft-findings" aria-live="polite">
      <strong>{hasErrors ? "Resolve errors before adding" : "Review warnings before adding"}</strong>
      <ul>{findings.map(({ id, provider, severity, detail }) => <li key={id}><b>{provider} {severity}</b> · {detail}</li>)}</ul>
    </div>}
    <form method="dialog" className="persona-dialog-actions">
      {reviewing && <button type="button" className="button ghost" onClick={() => {
        setWorkload(null);
        setSuggestion(null);
        setDraft(null);
        setSharedGroupId("");
      }}>Back</button>}
      <button type="submit" className="button ghost">Cancel</button>
      {reviewing && <button type="button" className="button primary" disabled={proposed === blueprint || hasErrors} onClick={() => {
        if (!effectiveDraft) return;
        onApply((current) => addWorkloadDraft(current, persona.id, effectiveDraft));
        dialog.current?.close();
      }}>Add to persona</button>}
    </form>
  </dialog>;
}
