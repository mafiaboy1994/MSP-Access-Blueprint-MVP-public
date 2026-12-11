import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { version as appVersion } from "../package.json";
import {
  ACCESS_LEVELS,
  GDAP_ROLES,
  LIGHTHOUSE_ROLES,
  addPersonaAccessGroups,
  addedValidationIssues,
  appendPersonaDraft,
  createLighthouseTemplate,
  createPersona,
  createStarterDraft,
  findGdapRole,
  findLighthouseRole,
  groupUsage,
  lighthouseExportBlocker,
  makeId,
  missingAccessLevels,
  parseBlueprint,
  removeGroup,
  serializeBlueprint,
  groupStaffEligibility,
  listStaffAssurances,
  taskSuggestions,
  unlinkGroup,
  validateBlueprint,
  validationCounts,
  type AccessGroup,
  type AccessLevel,
  type Blueprint,
  type LighthouseAssignment,
  type Persona,
  type PersonaDraft,
  type StaffAssurance,
  type ValidationIssue
} from "./domain";
import { createBlankBlueprint, createManagedAzureBlueprint } from "./domain/blueprint-profiles";
import { createTeamBasedBlueprint } from "./domain/team-based-profile";
import { createGovernedBlueprint } from "./domain/governed-profile";
import { createOperatingModelBlueprint } from "./domain/operating-model-profile";
import { AppearanceSelect } from "./AppearanceSelect";
import { loadSavedBlueprint, saveBlueprint } from "./blueprint-storage";
import { BlueprintProfiles, startingProfiles, type StartingProfile } from "./BlueprintProfiles";
import { AccessReviewWorkspace, CompareWorkspace, CustomersWorkspace, type ComparisonBaseline } from "./ReviewWorkspace";
import { StaffCriteriaFields } from "./StaffCriteriaFields";
import { GdapRolePicker, LighthouseRolePicker } from "./RolePicker";

const workspaceViews = [
  ["designer", "Designer"],
  ["map", "Relationship map"],
  ["compare", "Compare"],
  ["customers", "Customers"],
  ["review", "Access review"]
] as const;

function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 44 44" aria-hidden="true">
      <path d="M22 3 38 11v12c0 9.6-6.6 15.1-16 18C12.6 38.1 6 32.6 6 23V11L22 3Z" fill="currentColor" opacity=".18" />
      <path d="m14 23 5 5 11-12" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Field({ label, hint, children, wide = false }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field ${wide ? "field-wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="toggle-row">
      <button
        type="button"
        className={`toggle ${checked ? "is-on" : ""}`}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
      <span>{label}</span>
    </label>
  );
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">◇</div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}

function BlueprintSetup({ blueprint, onChange }: { blueprint: Blueprint; onChange: (next: Blueprint) => void }) {
  const updateMetadata = (patch: Partial<Blueprint["metadata"]>) =>
    onChange({ ...blueprint, metadata: { ...blueprint.metadata, ...patch } });
  const updateSettings = (patch: Partial<Blueprint["settings"]>) =>
    onChange({ ...blueprint, settings: { ...blueprint.settings, ...patch } });

  return (
    <section className="panel setup-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Blueprint settings</p>
          <h2>Customer-review context</h2>
        </div>
        <span className="local-badge">Stored in this browser</span>
      </div>
      <div className="form-grid setup-grid">
        <Field label="Blueprint name">
          <input value={blueprint.metadata.name} onChange={(event) => updateMetadata({ name: event.target.value })} />
        </Field>
        <Field label="Version">
          <input value={blueprint.metadata.version} onChange={(event) => updateMetadata({ version: event.target.value })} />
        </Field>
        <Field label="Offer name">
          <input value={blueprint.settings.offerName} onChange={(event) => updateSettings({ offerName: event.target.value })} />
        </Field>
        <Field label="Cloud">
          <select value={blueprint.settings.cloud} onChange={(event) => updateSettings({ cloud: event.target.value as Blueprint["settings"]["cloud"] })}>
            <option value="public">Azure public cloud</option>
            <option value="us-gov">Azure US Government</option>
            <option value="china">Microsoft Azure operated by 21Vianet</option>
          </select>
        </Field>
        <Field label="Managing tenant ID" hint="Optional. Leave blank to keep the Lighthouse export parameterised." wide>
          <input
            value={blueprint.settings.managingTenantId}
            placeholder="00000000-0000-0000-0000-000000000000"
            onChange={(event) => updateSettings({ managingTenantId: event.target.value.trim() })}
          />
        </Field>
        <Field label="Description" wide>
          <textarea value={blueprint.metadata.description} onChange={(event) => updateMetadata({ description: event.target.value })} rows={2} />
        </Field>
      </div>
    </section>
  );
}

function GroupCard({
  group,
  allGroups,
  onChange,
  onDelete,
  onUnlink,
  assurances,
  usage = []
}: {
  group: AccessGroup;
  allGroups: AccessGroup[];
  onChange: (patch: Partial<AccessGroup>) => void;
  onDelete: () => void;
  onUnlink?: () => void;
  assurances: readonly StaffAssurance[];
  usage?: ReturnType<typeof groupUsage>;
}) {
  const availableNested = allGroups.filter((candidate) => candidate.id !== group.id && !group.nestedGroupIds.includes(candidate.id));
  const eligibility = groupStaffEligibility(group);
  return (
    <article className="group-card">
      <div className="group-card-title">
        <div className="group-avatar">G</div>
        <div>
          <strong>{group.name || "Unnamed group"}</strong>
          <span>{group.partnerCenterRole ? `Partner Center · ${group.partnerCenterRole}` : group.roleAssignable ? "Role-assignable" : "Standard security group"}</span>
        </div>
        {onUnlink
          ? <button type="button" className="icon-button" title="Unlink from this persona" aria-label={`Unlink ${group.name}`} onClick={onUnlink}>×</button>
          : <button type="button" className="icon-button danger" aria-label={`Delete ${group.name}`} onClick={onDelete}>×</button>}
      </div>
      {onUnlink && <details className="group-impact">
        <summary>Group usage · {usage.length} {usage.length === 1 ? "persona" : "personas"} · {usage.reduce((total, item) => total + item.mappings.length, 0)} mappings</summary>
        <ul>{usage.map(({ persona, mappings }) => (
          <li key={persona.id}><strong>{persona.name}</strong>{mappings.length > 0 && ` · ${mappings.map(({ provider, role }) => `${provider} ${role}`).join(", ")}`}</li>
        ))}</ul>
        <p>Group edits apply to every persona using this group.</p>
        <button type="button" className="text-button danger-text" onClick={onDelete}>Delete group from blueprint</button>
      </details>}
      <div className="form-grid compact-grid">
        <Field label="Display name" wide>
          <input value={group.name} onChange={(event) => onChange({ name: event.target.value })} />
        </Field>
        <Field label="Group purpose" wide>
          <input value={group.description} onChange={(event) => onChange({ description: event.target.value })} />
        </Field>
        <Field label="Group type">
          <select value={group.groupType} onChange={(event) => onChange({ groupType: event.target.value as AccessGroup["groupType"] })}>
            <option value="security">Security</option>
            <option value="microsoft365">Microsoft 365</option>
          </select>
        </Field>
        <Field label="Membership">
          <select value={group.membershipType} onChange={(event) => onChange({ membershipType: event.target.value as AccessGroup["membershipType"] })}>
            <option value="assigned">Assigned</option>
            <option value="dynamic">Dynamic</option>
          </select>
        </Field>
        <Field label="Group access level" hint="A planning label. The mapped provider roles determine what this group can do." wide>
          <select value={group.accessLevel ?? ""} onChange={(event) => onChange({
            accessLevel: event.target.value ? event.target.value as AccessLevel : undefined
          })}>
            <option value="">Unspecified</option>
            {ACCESS_LEVELS.map((level) => <option key={level}>{level}</option>)}
          </select>
        </Field>
        <Field label="Direct staff eligibility" hint="Includes staff who can activate PIM membership. Choose Nested groups only for a group with no direct staff assignments." wide>
          <select value={eligibility === "nested-only" ? eligibility : eligibility ? "declared" : ""} onChange={(event) => {
            const mode = event.target.value;
            onChange({
              staffAudience: undefined,
              staffEligibility: mode === "nested-only" ? mode : mode === "declared" ? { countryCodes: [], assuranceIds: [] } : undefined
            });
          }}>
            <option value="">Unrecorded</option>
            <option value="nested-only">Nested groups only</option>
            <option value="declared">Declare staff eligibility</option>
          </select>
        </Field>
      </div>
      {eligibility && eligibility !== "nested-only" && <StaffCriteriaFields criteria={eligibility} assurances={assurances}
        onChange={(staffEligibility) => onChange({ staffEligibility, staffAudience: undefined })} />}
      <div className="toggle-grid">
        <Toggle checked={group.roleAssignable} onChange={(roleAssignable) => onChange({ roleAssignable })} label="Assignable to Entra roles" />
        <Toggle checked={group.pim.enabled} onChange={(enabled) => onChange({ pim: { ...group.pim, enabled, policyUnrecorded: undefined } })} label="Managed with PIM for Groups" />
      </div>
      {group.pim.policyUnrecorded && <p>The reference records the activation group. Its PIM policy is unrecorded.</p>}
      {group.pim.enabled && (
        <div className="subpanel pim-panel">
          <div className="form-grid compact-grid">
            <Field label="Activation hours">
              <input type="number" min="0.5" max="24" step="0.5" value={group.pim.activationHours} onChange={(event) => onChange({ pim: { ...group.pim, activationHours: Number(event.target.value) } })} />
            </Field>
            <div className="stacked-toggles">
              <Toggle checked={group.pim.requireApproval} onChange={(requireApproval) => onChange({ pim: { ...group.pim, requireApproval } })} label="Require approval" />
              <Toggle checked={group.pim.requireMfa} onChange={(requireMfa) => onChange({ pim: { ...group.pim, requireMfa } })} label="Require MFA" />
              <Toggle checked={group.pim.requireJustification} onChange={(requireJustification) => onChange({ pim: { ...group.pim, requireJustification } })} label="Require justification" />
              <Toggle checked={group.pim.requireTicket ?? false} onChange={(requireTicket) => onChange({ pim: { ...group.pim, requireTicket } })} label="Require ticket reference" />
            </div>
            <Field label="Eligibility limit in days">
              <input type="number" min="1" step="1" value={group.pim.eligibilityDays ?? ""} placeholder="Unspecified"
                onChange={(event) => onChange({ pim: { ...group.pim, eligibilityDays: event.target.value ? Number(event.target.value) : undefined } })} />
            </Field>
            {(group.pim.requireApproval || group.pim.approverGroupId) && <Field label="Approver group">
              <select value={group.pim.approverGroupId ?? ""}
                onChange={(event) => onChange({ pim: { ...group.pim, approverGroupId: event.target.value || undefined } })}>
                <option value="">No approver group recorded</option>
                {group.pim.approverGroupId && !allGroups.some(({ id }) => id === group.pim.approverGroupId) &&
                  <option value={group.pim.approverGroupId}>Missing approver group</option>}
                {allGroups.filter(({ id }) => id !== group.id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </Field>}
          </div>
        </div>
      )}
      <div className="nested-editor">
        <span className="mini-label">Active nested groups</span>
        {group.nestedGroupIds.length > 0 && (
          <div className="chip-list">
            {group.nestedGroupIds.map((nestedId) => (
              <button type="button" className="chip removable" key={nestedId} onClick={() => onChange({ nestedGroupIds: group.nestedGroupIds.filter((id) => id !== nestedId) })}>
                {allGroups.find((candidate) => candidate.id === nestedId)?.name ?? nestedId} <span>×</span>
              </button>
            ))}
          </div>
        )}
        <select
          aria-label="Add nested group"
          value=""
          onChange={(event) => event.target.value && onChange({ nestedGroupIds: [...group.nestedGroupIds, event.target.value] })}
        >
          <option value="">Add nested group…</option>
          {availableNested.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
        </select>
      </div>
    </article>
  );
}

function ProviderMappings({
  persona,
  groups,
  showCipp = true,
  onPersonaChange
}: {
  persona: Persona;
  groups: AccessGroup[];
  showCipp?: boolean;
  onPersonaChange: (patch: Partial<Persona>) => void;
}) {
  const personaGroups = groups.filter((group) => persona.groupIds.includes(group.id));
  const firstGroupId = personaGroups[0]?.id ?? "";
  const groupOptions = personaGroups.map((group) => <option value={group.id} key={group.id}>
    {group.name}{group.accessLevel ? ` · ${group.accessLevel}` : ""}
  </option>);

  const updateLighthouse = (id: string, patch: Partial<LighthouseAssignment>) =>
    onPersonaChange({ lighthouse: persona.lighthouse.map((assignment) => assignment.id === id ? { ...assignment, ...patch } : assignment) });

  return (
    <div className="provider-stack">
      {showCipp && <section className="panel provider-panel cipp-panel">
        <div className="provider-heading">
          <div className="provider-logo">C</div>
          <div><h3>CIPP</h3><p>Custom application role intent</p></div>
          <span className="plan-pill">Plan only</span>
        </div>
        {persona.cipp ? (
          <div className="mapping-row two-column">
            <Field label="Partner group">
              <select value={persona.cipp.groupId} onChange={(event) => onPersonaChange({ cipp: { ...persona.cipp!, groupId: event.target.value } })}>
                {groupOptions}
              </select>
            </Field>
            <Field label="Custom role name">
              <input value={persona.cipp.customRole} onChange={(event) => onPersonaChange({ cipp: { ...persona.cipp!, customRole: event.target.value } })} />
            </Field>
            <button type="button" className="icon-button danger row-delete" aria-label="Remove CIPP mapping" onClick={() => onPersonaChange({ cipp: undefined })}>×</button>
          </div>
        ) : (
          <button type="button" className="text-button" disabled={!firstGroupId} onClick={() => onPersonaChange({ cipp: { groupId: firstGroupId, customRole: "" } })}>+ Add CIPP mapping</button>
        )}
      </section>}

      <section className="panel provider-panel gdap-panel">
        <div className="provider-heading">
          <div className="provider-logo">G</div>
          <div><h3>GDAP</h3><p>{GDAP_ROLES.length} Entra built-in roles for Partner Center or CIPP setup</p></div>
          <span className="count-pill">{persona.gdap.length}</span>
        </div>
        <div className="mapping-list">
          {persona.gdap.map((mapping) => (
            <div className="mapping-row two-column" key={mapping.id}>
              <Field label="Partner group">
                <select value={mapping.groupId} onChange={(event) => onPersonaChange({ gdap: persona.gdap.map((item) => item.id === mapping.id ? { ...item, groupId: event.target.value } : item) })}>
                  {groupOptions}
                </select>
              </Field>
              <GdapRolePicker mapping={mapping} onSelect={(role) => onPersonaChange({
                gdap: persona.gdap.map((item) => item.id === mapping.id ? { ...item, role: role.name, roleTemplateId: role.templateId } : item)
              })} />
              <button type="button" className="icon-button danger row-delete" aria-label="Remove GDAP mapping" onClick={() => onPersonaChange({ gdap: persona.gdap.filter((item) => item.id !== mapping.id) })}>×</button>
            </div>
          ))}
        </div>
        <button type="button" className="text-button" disabled={!firstGroupId} onClick={() => onPersonaChange({
          gdap: [...persona.gdap, { id: makeId("gdap"), groupId: firstGroupId, role: "Directory Readers", roleTemplateId: findGdapRole({ role: "Directory Readers" })?.templateId }]
        })}>+ Add GDAP mapping</button>
      </section>

      <section className="panel provider-panel lighthouse-panel">
        <div className="provider-heading">
          <div className="provider-logo">L</div>
          <div><h3>Azure Lighthouse</h3><p>{LIGHTHOUSE_ROLES.length} Azure built-in roles with Lighthouse status</p></div>
          <span className="count-pill">{persona.lighthouse.length}</span>
        </div>
        <p className="lighthouse-mapping-note">
          <strong>Nested PIM access.</strong> Select the parent group and set <strong>Access</strong> to <strong>Permanent</strong>.
          Enable <strong>PIM for Groups</strong> on the staff group nested inside it.
        </p>
        <div className="mapping-list">
          {persona.lighthouse.map((assignment) => (
            <div className="mapping-row lighthouse-row" key={assignment.id}>
              <Field label="Partner group">
                <select value={assignment.groupId} onChange={(event) => updateLighthouse(assignment.id, { groupId: event.target.value })}>
                  {groupOptions}
                </select>
              </Field>
              <LighthouseRolePicker assignment={assignment} onSelect={(role) => updateLighthouse(assignment.id, role)} />
              <Field label="Access" hint="Eligible activates the Lighthouse role itself.">
                <select
                  value={assignment.access}
                  onChange={(event) => {
                    const access = event.target.value as LighthouseAssignment["access"];
                    updateLighthouse(assignment.id, {
                      access,
                      accessPolicy: access === "eligible"
                        ? assignment.accessPolicy ?? { maximumActivationHours: 1, requireMfa: true, requireApproval: false }
                        : undefined
                    });
                  }}
                >
                  <option value="permanent">Permanent</option>
                  <option value="eligible">Eligible</option>
                </select>
              </Field>
              <button type="button" className="icon-button danger row-delete" aria-label="Remove Lighthouse assignment" onClick={() => onPersonaChange({ lighthouse: persona.lighthouse.filter((item) => item.id !== assignment.id) })}>×</button>
              {assignment.access === "eligible" && assignment.accessPolicy && (
                <div className="eligible-policy">
                  <Field label="Max activation (hours)">
                    <input type="number" min="0.5" max="8" step="0.5" value={assignment.accessPolicy.maximumActivationHours} onChange={(event) => updateLighthouse(assignment.id, { accessPolicy: { ...assignment.accessPolicy!, maximumActivationHours: Number(event.target.value) } })} />
                  </Field>
                  <Toggle checked={assignment.accessPolicy.requireMfa} onChange={(requireMfa) => updateLighthouse(assignment.id, { accessPolicy: { ...assignment.accessPolicy!, requireMfa } })} label="Require MFA" />
                  <Toggle checked={assignment.accessPolicy.requireApproval} onChange={(requireApproval) => updateLighthouse(assignment.id, { accessPolicy: { ...assignment.accessPolicy!, requireApproval } })} label="Require approval" />
                </div>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          className="text-button"
          disabled={!firstGroupId}
          onClick={() => onPersonaChange({
            lighthouse: [...persona.lighthouse, {
              id: makeId("lh"),
              groupId: firstGroupId,
              roleName: "Reader",
              roleDefinitionId: "acdd72a7-3385-48ef-bd42-f606fba81ae7",
              access: "permanent"
            }]
          })}
        >+ Add Lighthouse assignment</button>
      </section>
    </div>
  );
}

function PersonaEditor({
  persona,
  blueprint,
  onBlueprintChange,
  onDeletePersona,
  onAddWorkload,
  workloadDraft = false
}: {
  persona: Persona;
  blueprint: Blueprint;
  onBlueprintChange: (next: Blueprint) => void;
  onDeletePersona?: () => void;
  onAddWorkload?: () => void;
  workloadDraft?: boolean;
}) {
  const updatePersona = (patch: Partial<Persona>) =>
    onBlueprintChange({ ...blueprint, personas: blueprint.personas.map((item) => item.id === persona.id ? { ...item, ...patch } : item) });
  const updateGroup = (groupId: string, patch: Partial<AccessGroup>) =>
    onBlueprintChange({ ...blueprint, groups: blueprint.groups.map((group) => group.id === groupId ? { ...group, ...patch } : group) });
  const addGroup = () => onBlueprintChange(addPersonaAccessGroups(blueprint, persona, [persona.accessLevel]));
  const missingLevels = missingAccessLevels(blueprint, persona);
  const deleteGroup = (group: AccessGroup) => {
    if (onDeletePersona && !window.confirm(`Delete ${group.name} from the blueprint and remove its mappings from every persona?`)) return;
    onBlueprintChange(removeGroup(blueprint, group.id));
  };
  const personaGroups = blueprint.groups.filter((group) => persona.groupIds.includes(group.id));
  const availableGroups = blueprint.groups.filter((group) => !persona.groupIds.includes(group.id));
  const assurances = listStaffAssurances(blueprint);

  return (
    <div className="editor-stack">
      {!workloadDraft && <section className="panel persona-summary">
        <div className="persona-title-row">
          <div className="persona-big-avatar">{persona.name.slice(0, 2).toUpperCase() || "P"}</div>
          <div className="persona-title-fields">
            <p className="eyebrow">Persona</p>
            <input className="title-input" aria-label="Persona name" value={persona.name} onChange={(event) => updatePersona({ name: event.target.value })} />
          </div>
          {onDeletePersona && <button type="button" className="button ghost danger-text" onClick={onDeletePersona}>Delete persona</button>}
        </div>
        <div className="form-grid persona-grid">
          <Field label="Default persona level">
            <select value={persona.accessLevel} onChange={(event) => updatePersona({ accessLevel: event.target.value as Persona["accessLevel"] })}>
              {ACCESS_LEVELS.map((level) => <option key={level}>{level}</option>)}
            </select>
          </Field>
          <Field label="Purpose" wide>
            <input value={persona.description} onChange={(event) => updatePersona({ description: event.target.value })} />
          </Field>
        </div>
      </section>}

      <section className="section-block">
        <div className="section-title">
          <div><p className="eyebrow">Identity layer</p><h2>Entra groups & PIM</h2><p>Create groups for the access this persona needs, then map each group to its provider roles.</p></div>
          <div className="group-actions">
            {onAddWorkload && <button type="button" className="button secondary" onClick={onAddWorkload}>Add workload</button>}
            {onDeletePersona && availableGroups.length > 0 && <select aria-label="Link existing group" value="" onChange={(event) => {
              if (event.target.value) updatePersona({ groupIds: [...persona.groupIds, event.target.value] });
            }}>
              <option value="">Link existing group…</option>
              {availableGroups.map((group) => <option value={group.id} key={group.id}>{group.name}</option>)}
            </select>}
            <button type="button" className="button secondary" onClick={addGroup}>+ Add group</button>
            {!workloadDraft && missingLevels.length > 0 && <button type="button" className="button secondary"
              onClick={() => onBlueprintChange(addPersonaAccessGroups(blueprint, persona, missingLevels))}>
              Add missing access levels
            </button>}
          </div>
        </div>
        <div className="group-grid">
          {personaGroups.map((group) => (
            <GroupCard key={group.id} group={group} allGroups={blueprint.groups} assurances={assurances}
              onChange={(patch) => updateGroup(group.id, patch)} onDelete={() => deleteGroup(group)}
              onUnlink={onDeletePersona && (() => {
                const mappings = groupUsage(blueprint, group.id).find((item) => item.persona.id === persona.id)?.mappings ?? [];
                if (mappings.length > 0 && !window.confirm(`Unlink ${group.name} from ${persona.name} and remove this persona’s ${mappings.length} mapping(s)?`)) return;
                onBlueprintChange(unlinkGroup(blueprint, persona.id, group.id));
              })}
              usage={onDeletePersona ? groupUsage(blueprint, group.id) : []}
            />
          ))}
        </div>
        {personaGroups.length === 0 && <EmptyState title="No groups assigned" detail="Add a partner security group before mapping provider roles." action={<button type="button" className="button secondary" onClick={addGroup}>Add first group</button>} />}
      </section>

      <section className="section-block">
        <div className="section-title">
          <div><p className="eyebrow">Provider layer</p><h2>Role mappings</h2><p>Describe intent separately for each access-control plane.</p></div>
        </div>
        <ProviderMappings persona={persona} groups={blueprint.groups} showCipp={!workloadDraft} onPersonaChange={updatePersona} />
      </section>
    </div>
  );
}

function MapView({ blueprint }: { blueprint: Blueprint }) {
  const groupsById = new Map(blueprint.groups.map((group) => [group.id, group]));
  if (blueprint.personas.length === 0) return <EmptyState title="Nothing to map" detail="Add a persona to see its groups and provider roles." />;
  return (
    <div className="map-view">
      <div className="map-legend"><span>Persona</span><i>→</i><span>Partner groups</span><i>→</i><span>Access planes</span></div>
      {blueprint.personas.map((persona) => (
        <article className="map-row" key={persona.id}>
          <div className="map-persona">
            <span className="map-avatar">{persona.name.slice(0, 2).toUpperCase()}</span>
            <div><strong>{persona.name}</strong><small>{persona.accessLevel}</small></div>
          </div>
          <div className="map-arrow">→</div>
          <div className="map-groups">
            {persona.groupIds.map((id) => <span className="map-group" key={id}>{groupsById.get(id)?.name ?? id}</span>)}
          </div>
          <div className="map-arrow">→</div>
          <div className="map-providers">
            {persona.cipp && <div className="map-provider cipp"><b>CIPP</b><span>{persona.cipp.customRole || "Unspecified role"}</span></div>}
            {persona.gdap.length > 0 && <div className="map-provider gdap"><b>GDAP</b><span>{persona.gdap.map((item) => findGdapRole(item)?.name ?? item.role).join(" · ")}</span></div>}
            {persona.lighthouse.length > 0 && <div className="map-provider lighthouse"><b>Lighthouse</b><span>{persona.lighthouse.map((item) => `${findLighthouseRole(item.roleDefinitionId)?.name ?? item.roleName} (${item.access})`).join(" · ")}</span></div>}
            {!persona.cipp && persona.gdap.length === 0 && persona.lighthouse.length === 0 && <span className="muted">No provider mappings</span>}
          </div>
        </article>
      ))}
    </div>
  );
}

function ValidationPanel({ issues }: { issues: ValidationIssue[] }) {
  const counts = validationCounts(issues);
  return (
    <aside className="validation-panel">
      <div className="validation-sticky">
        <div className="validation-heading">
          <div><p className="eyebrow">Continuous review</p><h2>Validation</h2></div>
          <div className={`health-orb ${counts.error ? "has-errors" : counts.warning ? "has-warnings" : "is-clear"}`}>{counts.error || counts.warning || "✓"}</div>
        </div>
        <div className="validation-counts">
          <span className="error-count"><b>{counts.error}</b> errors</span>
          <span className="warning-count"><b>{counts.warning}</b> warnings</span>
          <span className="info-count"><b>{counts.info}</b> notes</span>
        </div>
        <div className="issue-list">
          {issues.map((issue) => (
            <article className={`issue ${issue.severity}`} key={issue.id}>
              <div className="issue-symbol">{issue.severity === "error" ? "!" : issue.severity === "warning" ? "△" : "i"}</div>
              <div><span className="provider-tag">{issue.provider}</span><strong>{issue.title}</strong><p>{issue.detail}</p></div>
            </article>
          ))}
          {issues.length === 0 && <EmptyState title="Ready for review" detail="No model findings were detected." />}
        </div>
        <a className="limitations-link" href="./provider-limitations.html" target="_blank" rel="noreferrer">Read documented provider limitations ↗</a>
      </div>
    </aside>
  );
}

const WorkloadDialog = lazy(() => import("./WorkloadDialog"));
const profileFactories = {
  managedAzure: createManagedAzureBlueprint,
  teamBased: createTeamBasedBlueprint,
  governed: createGovernedBlueprint,
  operatingModel: createOperatingModelBlueprint,
  custom: createBlankBlueprint
} satisfies Record<StartingProfile, () => Blueprint>;

function App() {
  const [loaded] = useState(loadSavedBlueprint);
  const [activeBlueprint, setBlueprint] = useState(loaded.blueprint);
  const [lastSave, setLastSave] = useState(() => ({ blueprint: loaded.blueprint, succeeded: Boolean(loaded.blueprint) }));
  const blank = useMemo(createBlankBlueprint, []);
  const blueprint = activeBlueprint ?? blank;
  const [selectedPersonaId, setSelectedPersonaId] = useState("");
  const [view, setView] = useState<(typeof workspaceViews)[number][0]>("designer");
  const [baseline, setBaseline] = useState<ComparisonBaseline | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [reviewScope, setReviewScope] = useState("");
  const [pickerTab, setPickerTab] = useState<"jobs" | "tasks">("jobs");
  const [jobSearch, setJobSearch] = useState("");
  const [jobLibrary, setJobLibrary] = useState<typeof import("./domain/job-function-starters")>();
  const [jobLoadError, setJobLoadError] = useState(false);
  const [toast, setToast] = useState<string>("");
  const [draft, setDraft] = useState<PersonaDraft | null>(null);
  const [workloadPersonaId, setWorkloadPersonaId] = useState<string | null>(null);
  const [pendingProfile, setPendingProfile] = useState<StartingProfile | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const personaDialog = useRef<HTMLDialogElement>(null);
  const profileDialog = useRef<HTMLDialogElement>(null);
  const issues = useMemo(() => validateBlueprint(blueprint), [blueprint]);
  const counts = useMemo(() => validationCounts(issues), [issues]);
  const lighthouseBlocker = lighthouseExportBlocker(blueprint, issues);
  const lighthouseSeparateWork = issues.some(({ provider, title }) => provider === "Lighthouse" && title === "Separate access setup required");
  const selectedPersona = blueprint.personas.find((persona) => persona.id === selectedPersonaId) ?? blueprint.personas[0];
  const workloadPersona = blueprint.personas.find((persona) => persona.id === workloadPersonaId);
  const modelSlug = blueprint.metadata.name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  const groupPrefix = modelSlug ? `SG-${modelSlug}` : "SG";
  const reviewView = view === "compare" || view === "customers" || view === "review";
  const reviewingDraft = draft !== null;
  const jobQuery = jobSearch.trim().toLowerCase();
  const visibleJobs = jobLibrary?.jobFunctionStarters.filter(({ persona }) => `${persona.name} ${persona.description}`.toLowerCase().includes(jobQuery)) ?? [];
  const draftIssues = useMemo(() => {
    return draft ? addedValidationIssues(issues, validateBlueprint(appendPersonaDraft(blueprint, draft))) : [];
  }, [blueprint, draft, issues]);
  const hasDraftErrors = draftIssues.some((issue) => issue.severity === "error");
  const autosaveFailed = lastSave.blueprint !== null && !lastSave.succeeded;

  useEffect(() => {
    if (reviewingDraft) personaDialog.current?.querySelector<HTMLInputElement>(".title-input")?.focus();
  }, [reviewingDraft]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);
  useEffect(() => {
    if (activeBlueprint) setLastSave({ blueprint: activeBlueprint, succeeded: saveBlueprint(activeBlueprint) });
  }, [activeBlueprint]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const download = (content: string, fileName: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const safeName = blueprint.metadata.name.replace(/[^a-z0-9-_]+/gi, "-") || "msp-access-blueprint";
  const exportBlueprint = (format: "json" | "yaml") => {
    download(serializeBlueprint(blueprint, format), `${safeName}.${format === "yaml" ? "yaml" : "json"}`, format === "yaml" ? "application/yaml" : "application/json");
    setToast(`${format.toUpperCase()} blueprint downloaded locally.`);
  };
  const exportLighthouse = () => {
    if (lighthouseBlocker) return;
    const result = createLighthouseTemplate(blueprint);
    download(`${JSON.stringify(result.template, null, 2)}\n`, `${safeName}.lighthouse.template.json`, "application/json");
    setToast([
      `Template downloaded with ${result.includedAssignments} assignment(s).`,
      result.omittedAssignments ? `${result.omittedAssignments} unsupported assignment(s) omitted.` : "",
      result.duplicateAssignments ? `${result.duplicateAssignments} repeated assignment(s) combined.` : ""
    ].filter(Boolean).join(" "));
  };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const imported = parseBlueprint(await file.text(), file.name);
      setBlueprint(imported);
      setSelectedPersonaId(imported.personas[0]?.id ?? "");
      setCustomerId("");
      setReviewScope("");
      setToast(`${file.name} imported. Review validation findings before export.`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Import failed.");
    }
  };
  const openPersonaDialog = () => {
    setPickerTab("jobs");
    setJobSearch("");
    personaDialog.current?.showModal();
    if (!jobLibrary) {
      setJobLoadError(false);
      void import("./domain/job-function-starters").then(setJobLibrary).catch(() => setJobLoadError(true));
    }
  };
  const reviewStarter = (prepareDraft: (groupPrefix: string) => PersonaDraft) => {
    setDraft(prepareDraft(groupPrefix));
  };
  const addPersona = (addition: PersonaDraft) => {
    setBlueprint((current) => current && appendPersonaDraft(current, addition));
    setSelectedPersonaId(addition.persona.id);
    setView("designer");
    personaDialog.current?.close();
  };
  const deletePersona = () => {
    if (!selectedPersona || !window.confirm(`Delete the ${selectedPersona.name} persona? Shared groups will remain available to other personas.`)) return;
    const nextPersonas = blueprint.personas.filter((persona) => persona.id !== selectedPersona.id);
    setBlueprint({ ...blueprint, personas: nextPersonas });
    setSelectedPersonaId(nextPersonas[0]?.id ?? "");
  };
  const startProfile = (profile: StartingProfile) => {
    const next = profileFactories[profile]();
    profileDialog.current?.close();
    setBlueprint(next);
    setSelectedPersonaId("");
    setView("designer");
    setBaseline(null);
    setCustomerId("");
    setReviewScope("");
    setToast(profile === "custom" ? "Blank blueprint started." : `${startingProfiles[profile].title} loaded.`);
  };

  return (
    <div className="app-shell">
      <header className={`app-header ${activeBlueprint ? "" : "app-header-welcome"}`}>
        <div className="brand"><LogoMark /><div><strong>MSP Access Blueprint</strong><span>Community preview · v{appVersion}</span></div></div>
        {activeBlueprint && <nav className="view-switch" aria-label="Workspace view">
          {workspaceViews.map(([id, label]) => <button type="button" key={id} aria-pressed={view === id}
            className={view === id ? "active" : ""} onClick={() => setView(id)}>{label}</button>)}
        </nav>}
        <div className="header-actions">
          <AppearanceSelect />
          <input ref={fileInput} type="file" hidden accept=".json,.yaml,.yml,application/json,application/yaml" onChange={importFile} />
          <button type="button" className="button ghost" onClick={() => fileInput.current?.click()}>Import</button>
          {activeBlueprint && <div className="export-menu">
            <button type="button" className="button primary" onClick={() => exportBlueprint("yaml")}>Export YAML</button>
            <details>
              <summary aria-label="More export options">⌄</summary>
              <div className="menu-popover">
                <button type="button" onClick={() => exportBlueprint("json")}><b>Blueprint JSON</b><span>Machine-readable model</span></button>
                <button type="button" disabled={Boolean(lighthouseBlocker)} onClick={exportLighthouse}
                  aria-describedby={lighthouseBlocker ? "base-lighthouse-blocker" : undefined}>
                  <b>{lighthouseSeparateWork && !lighthouseBlocker ? "Lighthouse ARM template for supported access" : "Lighthouse ARM template"}</b>
                  <span>{lighthouseSeparateWork && !lighthouseBlocker ? "Review the separate setup items in Access review" : "Base blueprint before customer selections"}</span>
                </button>
                {lighthouseBlocker && <small id="base-lighthouse-blocker">{lighthouseBlocker}</small>}
              </div>
            </details>
          </div>}
        </div>
      </header>

      {activeBlueprint ? <div className={`workspace ${reviewView ? "workspace-review" : ""}`}>
        <aside className="persona-sidebar">
          <button type="button" className="profile-launch" onClick={() => profileDialog.current?.showModal()}>Starting profiles</button>
          <div className="sidebar-heading"><span>Personas</span><button type="button" aria-label="Add persona" onClick={openPersonaDialog}>+</button></div>
          <div className="persona-list">
            {blueprint.personas.map((persona) => (
              <button type="button" className={`persona-item ${selectedPersona?.id === persona.id ? "active" : ""}`} key={persona.id} onClick={() => { setSelectedPersonaId(persona.id); setView("designer"); }}>
                <span className="persona-avatar">{persona.name.slice(0, 2).toUpperCase()}</span>
                <span><strong>{persona.name || "Unnamed persona"}</strong><small>{persona.accessLevel} · {persona.groupIds.length} group{persona.groupIds.length === 1 ? "" : "s"}</small></span>
              </button>
            ))}
          </div>
          <div className="sidebar-summary">
            <div><span>Groups</span><b>{blueprint.groups.length}</b></div>
            <div><span>Mappings</span><b>{blueprint.personas.reduce((total, persona) => total + (persona.cipp ? 1 : 0) + persona.gdap.length + persona.lighthouse.length, 0)}</b></div>
          </div>
          <div className="privacy-note"><span>◉</span><p><b>Local by design</b>Your model stays in this browser until you export it.</p></div>
        </aside>

        <main className="main-canvas">
          <div role="status">
            {autosaveFailed && <div className="storage-notice">
              <div><strong>Autosave failed</strong><p>Your edits are still open in this tab. Export a copy before closing it.</p></div>
              <button className="button secondary" type="button" onClick={() => exportBlueprint("yaml")}>Export a copy</button>
            </div>}
          </div>
          {!reviewView && <div className="canvas-banner">
            <div><span className={`status-dot${autosaveFailed ? " save-failed" : ""}`} aria-hidden="true" /><span>{safeName}</span>
              {!autosaveFailed && <small>{lastSave.blueprint === activeBlueprint ? "Autosaved locally" : "Saving locally…"}</small>}
            </div>
            <div className={`review-status ${counts.error ? "blocked" : "ready"}`}>{counts.error ? `${counts.error} error${counts.error === 1 ? "" : "s"} blocking ARM export` : "Ready for peer review"}</div>
          </div>}
          {!reviewView && <BlueprintSetup blueprint={blueprint} onChange={setBlueprint} />}
          {view === "compare" ? <CompareWorkspace blueprint={blueprint} baseline={baseline} onBaseline={setBaseline} />
          : view === "customers" ? <CustomersWorkspace blueprint={blueprint} onChange={setBlueprint} selectedId={customerId} onSelect={setCustomerId}
              onReview={(id) => { setReviewScope(id); setView("review"); }} />
          : view === "review" ? <AccessReviewWorkspace blueprint={blueprint} scope={reviewScope} onScope={setReviewScope} download={download} />
          : view === "map" ? <MapView blueprint={blueprint} /> : selectedPersona ? (
            <PersonaEditor persona={selectedPersona} blueprint={blueprint} onBlueprintChange={setBlueprint} onDeletePersona={deletePersona}
              onAddWorkload={() => setWorkloadPersonaId(selectedPersona.id)} />
          ) : (
            <EmptyState title="Create your first persona" detail="Start with a job function, then add the groups and provider roles it needs." action={<button type="button" className="button primary" onClick={openPersonaDialog}>Add persona</button>} />
          )}
          <footer className="app-footer"><span>No live tenant connection · No deployment action</span><span>Schema {blueprint.apiVersion}</span></footer>
        </main>
        {!reviewView && <ValidationPanel issues={issues} />}
      </div> : <main className="profile-welcome">
        <h1>Choose a starting profile</h1>
        <p>Start from an example or build your own access blueprint. You can also import an existing YAML or JSON file.</p>
        {loaded.error === "unavailable" && <div className="storage-notice" role="status">
          <div><strong>Browser storage unavailable</strong><p>You can start or import a blueprint and export it to save your work.</p></div>
        </div>}
        {loaded.error === "unreadable" && <div className="storage-notice" role="status">
          <div><strong>Saved blueprint couldn’t be loaded</strong><p>Import a backup or choose a starting profile.</p></div>
        </div>}
        <BlueprintProfiles onSelect={startProfile} />
      </main>}
      <dialog className="persona-dialog profile-dialog" ref={profileDialog} aria-labelledby="profile-dialog-title" aria-describedby="profile-dialog-description" onClose={() => setPendingProfile(null)}>
        <div className="persona-dialog-header">
          <h2 id="profile-dialog-title">{pendingProfile ? "Replace your current blueprint?" : "Choose a starting profile"}</h2>
          <p id="profile-dialog-description">{pendingProfile
            ? `Starting ${startingProfiles[pendingProfile].title.toLowerCase()} replaces your active blueprint. Download your current YAML to keep a copy.`
            : "Choose an editable reference design or start from an empty blueprint."}</p>
        </div>
        {!pendingProfile && <div className="persona-dialog-body"><BlueprintProfiles onSelect={setPendingProfile} /></div>}
        <div className="persona-dialog-actions profile-dialog-actions">
          {pendingProfile ? <>
            <button type="button" className="button ghost" onClick={() => setPendingProfile(null)}>Back</button>
            <button type="button" className="button secondary" onClick={() => exportBlueprint("yaml")}>Download current YAML</button>
            <button type="button" className="button primary" onClick={() => startProfile(pendingProfile)}>Replace blueprint</button>
          </> : <form method="dialog"><button type="submit" className="button ghost">Cancel</button></form>}
        </div>
      </dialog>
      <dialog
        className={`persona-dialog ${reviewingDraft ? "persona-dialog-review" : ""}`}
        ref={personaDialog}
        aria-labelledby="persona-dialog-title"
        aria-describedby="persona-dialog-description"
        onClose={() => setDraft(null)}
      >
        <div className="persona-dialog-header">
          <h2 id="persona-dialog-title">{reviewingDraft ? "Review persona starter" : "Add persona"}</h2>
          <p id="persona-dialog-description">
            {reviewingDraft
              ? "Edit the suggested groups and mappings. Your blueprint updates when you choose Add to blueprint."
              : "Choose a job function or start from a specific task."}
          </p>
        </div>
        <div className="persona-dialog-body">
          {draft ? (
            <PersonaEditor
              persona={draft.persona}
              blueprint={{ ...blueprint, personas: [draft.persona], groups: draft.groups }}
              onBlueprintChange={(edited) => setDraft({ persona: edited.personas[0], groups: edited.groups })}
            />
          ) : (
            <div className="persona-starters">
              <div className="view-switch persona-picker-switch" aria-label="Starter choices">
                <button type="button" className={pickerTab === "jobs" ? "active" : ""} aria-pressed={pickerTab === "jobs"} onClick={() => setPickerTab("jobs")}>By job function</button>
                <button type="button" className={pickerTab === "tasks" ? "active" : ""} aria-pressed={pickerTab === "tasks"} onClick={() => setPickerTab("tasks")}>By task</button>
              </div>
              {pickerTab === "jobs" ? (jobLibrary ? <>
                <Field label="Search job functions"><input type="search" value={jobSearch} onChange={(event) => setJobSearch(event.target.value)} /></Field>
                {visibleJobs.map((template) => (
                  <button className="persona-starter" type="button" key={template.persona.id}
                    onClick={() => reviewStarter((prefix) => jobLibrary.createJobFunctionDraft(template, prefix, blueprint))}>
                    <strong>{template.persona.name}</strong>
                    <span>{template.persona.description}</span>
                  </button>
                ))}
                {visibleJobs.length === 0 && <span className="muted">No matching job functions.</span>}
              </> : <span className="muted" role="status">{jobLoadError ? "Job functions couldn’t load. Reload the page to try again." : "Loading job functions…"}</span>) : taskSuggestions.map((task) => (
                <div className="task-choice" key={task.label}>
                  <button className="persona-starter" type="button" onClick={() => reviewStarter((prefix) => createStarterDraft(task.starter, prefix, blueprint))}>
                    <strong>{task.label}</strong>
                    <span>{task.why}</span>
                  </button>
                  {task.source && <a href={task.source} target="_blank" rel="noreferrer">Microsoft Learn ↗</a>}
                </div>
              ))}
            </div>
          )}
        </div>
        {draftIssues.length > 0 && (
          <div className="persona-draft-findings" aria-live="polite">
            <strong>{hasDraftErrors ? "Resolve errors before adding" : "Review warnings before adding"}</strong>
            <ul>
              {draftIssues.map((issue) => (
                <li key={issue.id}><b>{issue.provider} {issue.severity}</b> · {issue.detail}</li>
              ))}
            </ul>
          </div>
        )}
        <form method="dialog" className="persona-dialog-actions">
          <button type="submit" className="button ghost">Cancel</button>
          {draft ? (
            <button type="button" className="button primary" disabled={hasDraftErrors} onClick={() => addPersona(draft)}>Add to blueprint</button>
          ) : (
            <button type="button" className="button secondary" onClick={() => addPersona({ persona: createPersona(blueprint.personas), groups: [] })}>Blank persona</button>
          )}
        </form>
      </dialog>
      {workloadPersona && <Suspense fallback={<div className="toast" role="status">Loading workloads…</div>}>
        <WorkloadDialog
          blueprint={blueprint}
          persona={workloadPersona}
          groupPrefix={groupPrefix}
          onClose={() => setWorkloadPersonaId(null)}
          onApply={(apply) => {
            setBlueprint((current) => current && apply(current));
            setToast(`Workload added to ${workloadPersona.name}.`);
          }}
          renderDraft={(workload, onChange) => (
            <PersonaEditor workloadDraft persona={workload.persona}
              blueprint={{ ...blueprint, personas: [workload.persona], groups: workload.groups }}
              onBlueprintChange={(edited) => onChange({ persona: edited.personas[0], groups: edited.groups })} />
          )}
        />
      </Suspense>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export default App;
