import { useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import {
  accessDescription, accessReviewMarkdown, buildAccessReview, compareBlueprints, createCustomerBlueprintExport, createLighthouseTemplate,
  currentOverrides, customerIncludesPersona, customerPolicyFindings, defaultAccessPolicies, describePolicyCriteria, explicitCustomerAccess, gdapSetupRoutes, lighthouseAccessNote,
  lighthouseExportBlocker, listAccessPolicies, listPersonaMappings, listStaffAssurances,
  makeId, mappingKey, parseBlueprint, policyCriteria, resolveCustomerBlueprint,
  selectedMapping, serializeBlueprint, sharedAccessFindings, staleCustomerReferences, validateBlueprint, validationCounts,
  type Blueprint, type CustomerAccessPolicy, type CustomerProfile
} from "./domain";
import { CountryAssuranceFields, StaffCriteriaFields } from "./StaffCriteriaFields";
import { CustomerSetupChecklist } from "./CustomerSetupChecklist";

export interface ComparisonBaseline {
  blueprint: Blueprint;
  label: string;
}

type Download = (content: string, name: string, mediaType: string) => void;
const blueprintFiles = ".yaml,.yml,.json,application/json,application/yaml";

function WorkspaceHeading({ title, detail, children }: { title: string; detail: string; children?: ReactNode }) {
  return <header className="review-heading">
    <div><h1>{title}</h1><p>{detail}</p></div>
    {children}
  </header>;
}

function ScopeSelect({ profiles, value, onChange, label = "Access scope" }: {
  profiles: CustomerProfile[]; value: string; onChange: (id: string) => void; label?: string;
}) {
  return <label className="field">
    <span>{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Base blueprint</option>
      {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name || "Unnamed customer"}</option>)}
    </select>
  </label>;
}

export function CompareWorkspace({ blueprint, baseline, onBaseline }: {
  blueprint: Blueprint; baseline: ComparisonBaseline | null; onBaseline: (baseline: ComparisonBaseline | null) => void;
}) {
  const [error, setError] = useState("");
  const [scope, setScope] = useState("");
  const [filter, setFilter] = useState("All changes");
  const profiles = blueprint.customerProfiles ?? [];
  const profile = profiles.find(({ id }) => id === scope);
  const current = useMemo(() => resolveCustomerBlueprint(blueprint, profile), [blueprint, profile]);
  const invalidIds = useMemo(() => baseline && (comparisonHasInvalidIds(baseline.blueprint) || comparisonHasInvalidIds(current)), [baseline, current]);
  const changes = useMemo(() => {
    if (!baseline || invalidIds) return [];
    return compareBlueprints(baseline.blueprint, current).filter((change) => !profile || change.category !== "Customers");
  }, [baseline, current, invalidIds, profile]);
  const groups = ["Added", "Removed", "Changed"] as const;
  const visibleChanges = changes.filter((change) => filter === "All changes" || filter === change.kind);
  const readBaseline = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const previous = parseBlueprint(await file.text(), file.name);
      onBaseline({ blueprint: previous, label: file.name });
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not read the baseline.");
    }
  };

  return <div className="review-stack">
    <WorkspaceHeading title="Blueprint Compare" detail="Review access changes against a saved blueprint or a snapshot of the current base." />
    <section className="panel review-panel review-controls">
      <div>
        <h2>Baseline</h2>
        <p>{baseline?.label ?? "Choose an earlier YAML or JSON blueprint."}</p>
        <label className="field"><span>Import comparison file</span><input type="file" accept={blueprintFiles} onChange={readBaseline} /></label>
        <div className="review-actions">
          <button className="button secondary" type="button" onClick={() => {
            onBaseline({ blueprint: structuredClone(blueprint), label: `${blueprint.metadata.name} · base snapshot` });
            setError("");
          }}>Snapshot current base</button>
          {baseline && <button className="button ghost" type="button" onClick={() => { onBaseline(null); setError(""); }}>Clear baseline</button>}
        </div>
        {error && <p className="review-error" role="alert">{error}</p>}
      </div>
      <div>
        <h2>Current blueprint</h2>
        <p>{blueprint.metadata.name} · {blueprint.metadata.version}</p>
        <ScopeSelect profiles={profiles} value={profile?.id ?? ""} onChange={setScope} label="Current comparison scope" />
        {profile && <p className="review-note">Customer comparisons show resolved access. Profile definitions are compared in the base scope.</p>}
      </div>
    </section>
    {invalidIds && <p className="review-error" role="alert">Both blueprints need unique, non-empty IDs for a reliable comparison. Check Validation or the imported baseline file.</p>}
    {baseline && !invalidIds && <section className="panel review-panel">
      <div className="review-section-heading">
        <h2>Access changes</h2>
        <label className="field"><span>Filter changes</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            {["All changes", ...groups].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      <ul className="review-totals">{groups.map((kind) => <li key={kind}><b>{changes.filter((change) => change.kind === kind).length}</b> {kind.toLowerCase()}</li>)}</ul>
      {visibleChanges.length === 0 && <p className="review-empty">{changes.length === 0 ? "No changes between these blueprints." : "No changes match this filter."}</p>}
      <div className="change-list">
        {visibleChanges.map((change) => <article className="change-card" key={change.id}>
          <h3><span className={`change-badge change-${change.kind.toLowerCase()}`}>{change.kind}</span> {change.category} · {change.title}</h3>
          <div className="review-table-wrap">
            <table className="review-table">
              <thead><tr><th scope="col">Field</th>{change.kind !== "Added" && <th scope="col">Before</th>}{change.kind !== "Removed" && <th scope="col">After</th>}</tr></thead>
              <tbody>{change.fields.map((field) => <tr key={field.name}>
                <th scope="row">{field.name}</th>
                {change.kind !== "Added" && <td>{field.before || "—"}</td>}
                {change.kind !== "Removed" && <td>{field.after || "—"}</td>}
              </tr>)}</tbody>
            </table>
          </div>
        </article>)}
      </div>
    </section>}
  </div>;
}

function AccessPolicyEditor({ blueprint, onChange }: {
  blueprint: Blueprint;
  onChange: (blueprint: Blueprint) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [assuranceName, setAssuranceName] = useState("");
  const policies = listAccessPolicies(blueprint);
  const assurances = listStaffAssurances(blueprint);
  const policy = policies.find(({ id }) => id === selectedId) ?? policies[0];
  const criteria = policy && policyCriteria(policy);
  const customAssurances = blueprint.staffAssurances ?? [];
  const savePolicies = (accessPolicies: CustomerAccessPolicy[]) => onChange({ ...blueprint, accessPolicies });
  const update = (next: CustomerAccessPolicy) => {
    savePolicies(policies.map((item) => item.id === next.id ? next : item));
  };
  const inUse = (blueprint.customerProfiles ?? []).filter((profile) => policy && profile.accessPolicyId === policy.id);
  const add = (preset?: CustomerAccessPolicy) => {
    const id = makeId("policy");
    const names = new Set(policies.map((policy) => policy.name.trim().toLowerCase()));
    const baseName = preset?.name ?? "New access policy";
    let name = baseName;
    for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) name = `${baseName} ${suffix}`;
    const criteria = preset ? structuredClone(policyCriteria(preset)) : { countryCodes: [], assuranceIds: [] };
    savePolicies([...policies, { id, name, criteria }]);
    setSelectedId(id);
  };
  const newAssuranceName = assuranceName.trim();
  const assuranceNameTaken = assurances.some(({ name }) => name.trim().toLowerCase() === newAssuranceName.toLowerCase());

  return <details className="panel review-panel access-policy-editor">
    <summary>Manage access policies</summary>
    <p>Policy names are editable. Requirement changes apply to every customer using the policy.</p>
    {policy && criteria && <div className="review-controls">
      <label className="field"><span>Policy to edit</span>
        <select value={policy.id} onChange={(event) => setSelectedId(event.target.value)}>
          {policies.map((item) => <option key={item.id} value={item.id}>{item.name || "Unnamed policy"}</option>)}
        </select>
      </label>
      <label className="field"><span>Policy name</span><input value={policy.name} onChange={(event) => update({ ...policy, name: event.target.value })} /></label>
      <div className="field-wide">
        <p>Staff must be based in one of the selected countries and meet every selected assurance.</p>
        <StaffCriteriaFields criteria={criteria} assurances={assurances}
          onChange={({ countryCodes, assuranceIds }) => {
            const countryRequirements = criteria.countryRequirements?.filter(({ countryCode }) => countryCodes.includes(countryCode));
            update({ id: policy.id, name: policy.name, criteria: { countryCodes, assuranceIds, ...(countryRequirements && { countryRequirements }) } });
          }} />
        <CountryAssuranceFields key={policy.id} criteria={criteria} assurances={assurances}
          onChange={(criteria) => update({ id: policy.id, name: policy.name, criteria })} />
      </div>
    </div>}
    <div className="review-actions">
      <button type="button" className="button secondary" onClick={() => add()}>Add access policy</button>
      <label className="field">
        <span>Add policy from preset</span>
        <select value="" onChange={(event) => {
          const preset = defaultAccessPolicies.find(({ id }) => id === event.target.value);
          if (preset) add(preset);
        }}>
          <option value="">Choose a preset…</option>
          {defaultAccessPolicies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {policy && <button type="button" className="button ghost danger-text" disabled={inUse.length > 0} onClick={() => {
        if (window.confirm(`Remove the ${policy.name || "unnamed"} access policy?`)) savePolicies(policies.filter(({ id }) => id !== policy.id));
      }}>Remove access policy</button>}
      {inUse.length > 0 && <span className="muted">Used by {inUse.length} customer {inUse.length === 1 ? "profile" : "profiles"}</span>}
    </div>
    <details className="assurance-editor">
      <summary>Manage staff assurances</summary>
      <p>Create reusable requirements, such as customer training or an approved vetting level.</p>
      <div className="review-controls">
        {customAssurances.map((item) => <label className="field" key={item.id}>
          <span>Assurance name</span>
          <input value={item.name} onChange={(event) => onChange({
            ...blueprint, staffAssurances: customAssurances.map((assurance) => assurance.id === item.id ? { ...assurance, name: event.target.value } : assurance)
          })} />
        </label>)}
        <label className="field">
          <span>New assurance name</span>
          <input value={assuranceName} onChange={(event) => setAssuranceName(event.target.value)} placeholder="e.g. Customer induction complete" />
        </label>
      </div>
      <div className="review-actions">
        <button type="button" className="button secondary" disabled={!newAssuranceName || assuranceNameTaken} onClick={() => {
          onChange({ ...blueprint, staffAssurances: [...customAssurances, { id: makeId("assurance"), name: newAssuranceName }] });
          setAssuranceName("");
        }}>Add assurance</button>
        {assuranceNameTaken && <span className="muted">This assurance already exists.</span>}
      </div>
    </details>
  </details>;
}

export function CustomersWorkspace({ blueprint, onChange, selectedId, onSelect, onReview }: {
  blueprint: Blueprint;
  onChange: (blueprint: Blueprint) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  onReview: (id: string) => void;
}) {
  const profiles = blueprint.customerProfiles ?? [];
  const policies = listAccessPolicies(blueprint);
  const profile = profiles.find(({ id }) => id === selectedId) ?? profiles[0];
  const selectedPolicy = policies.find(({ id }) => id === profile?.accessPolicyId);
  const groups = new Map(blueprint.groups.map(({ id, name }) => [id, name]));
  const update = (patch: Partial<CustomerProfile>) => {
    onChange({
      ...blueprint,
      ...(patch.accessPolicyId ? { accessPolicies: [...policies] } : {}),
      customerProfiles: profiles.map((item) => item.id === profile?.id ? { ...item, ...patch } : item)
    });
  };
  const addProfile = () => {
    const id = makeId("customer");
    onChange({
      ...blueprint,
      customerProfiles: [...profiles, {
        id, name: "New customer", description: "", accessSelection: explicitCustomerAccess([]), excludedPersonaIds: [], excludedMappings: []
      }]
    });
    onSelect(id);
  };
  const removeProfile = () => {
    if (!profile || !window.confirm(`Remove the ${profile.name || "unnamed"} customer profile and its access selections?`)) return;
    const remaining = profiles.filter(({ id }) => id !== profile.id);
    onChange({ ...blueprint, customerProfiles: remaining });
    onSelect(remaining[0]?.id ?? "");
  };
  const shared = profile ? sharedAccessFindings(blueprint, profile) : [];
  const policyFindings = useMemo(
    () => profile?.accessPolicyId ? customerPolicyFindings(blueprint, profile, resolveCustomerBlueprint(blueprint, profile)) : [],
    [blueprint, profile]
  );
  const validOverrides = profile ? currentOverrides(blueprint, profile) : undefined;
  const hasStale = profile && validOverrides && staleCustomerReferences(profile, validOverrides) > 0;
  const selection = profile?.accessSelection;

  return <div className="review-stack">
    <WorkspaceHeading title="Customer profiles" detail="Choose the personas and provider mappings each customer needs.">
      <button type="button" className="button primary" onClick={addProfile}>Add customer</button>
    </WorkspaceHeading>
    <AccessPolicyEditor blueprint={blueprint} onChange={onChange} />
    {profile ? <>
      <section className="panel review-panel review-controls">
        <label className="field"><span>Customer profile</span>
          <select value={profile.id} onChange={(event) => onSelect(event.target.value)}>
            {profiles.map((item) => <option key={item.id} value={item.id}>{item.name || "Unnamed customer"}</option>)}
          </select>
        </label>
        <label className="field"><span>Customer name</span><input value={profile.name} onChange={(event) => update({ name: event.target.value })} /></label>
        <label className="field field-wide"><span>Customer access policy</span>
          <select value={profile.accessPolicyId ?? ""} onChange={(event) => update({ accessPolicyId: event.target.value || undefined })}>
            <option value="">No policy selected</option>
            {profile.accessPolicyId && !selectedPolicy && <option value={profile.accessPolicyId}>Unavailable policy</option>}
            {policies.map((policy) => <option key={policy.id} value={policy.id}>{policy.name || "Unnamed policy"}</option>)}
          </select>
          {selectedPolicy && <small>Required audience · {describePolicyCriteria(policyCriteria(selectedPolicy), listStaffAssurances(blueprint))}</small>}
        </label>
        <label className="field field-wide"><span>Profile notes</span><textarea rows={2} value={profile.description} onChange={(event) => update({ description: event.target.value })} /></label>
        <div className="field-wide">
          <p>{selection ? "This profile includes only the selected personas and provider mappings."
            : "This profile inherits new personas and mappings from the base blueprint."}</p>
          {!selection && <button type="button" className="button secondary" onClick={() => update({
            accessSelection: explicitCustomerAccess(resolveCustomerBlueprint(blueprint, profile).personas),
            excludedPersonaIds: [], excludedMappings: []
          })}>Keep current access as an explicit selection</button>}
        </div>
        <div className="review-actions field-wide">
          <button type="button" className="button primary" onClick={() => onReview(profile.id)}>Review customer access</button>
          <button type="button" className="button ghost danger-text" onClick={removeProfile}>Remove profile</button>
        </div>
      </section>
      {policyFindings.length > 0 && <section className="panel review-panel review-warning" aria-live="polite">
        <h2>Access policy findings</h2>
        <ul>{policyFindings.map(({ id, detail }) => <li key={id}>{detail}</li>)}</ul>
      </section>}
      {(hasStale || shared.length > 0) && <section className="panel review-panel review-warning" aria-live="polite">
        <h2>Customer findings</h2>
        {hasStale && <p>Some saved access selections refer to unavailable personas or mappings. <button className="button ghost" type="button" onClick={() => update(validOverrides)}>Clear unavailable selections</button></p>}
        {shared.length > 0 && <ul>{shared.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
      </section>}
      <section className="panel review-panel">
        <h2>{selection ? "Selected access" : "Inherited access"}</h2>
        {blueprint.personas.length === 0 && <p className="review-empty">Add a persona in the Designer to configure customer access.</p>}
        <div className="customer-personas">
          {blueprint.personas.map((persona) => {
            const included = customerIncludesPersona(profile, persona.id);
            const mappings = listPersonaMappings(persona);
            return <fieldset className="customer-persona" key={persona.id}>
              <legend>{persona.name}</legend>
              <label className="review-checkbox">
                <input type="checkbox" aria-label={`Include ${persona.name}`} checked={included} onChange={(event) => {
                  const checked = event.target.checked;
                  const excludedPersonaIds = profile.excludedPersonaIds.filter((id) => id !== persona.id);
                  update(selection ? {
                    accessSelection: { ...selection, personaIds: [...selection.personaIds.filter((id) => id !== persona.id), ...(checked ? [persona.id] : [])] },
                    excludedPersonaIds
                  } : { excludedPersonaIds: checked ? excludedPersonaIds : [...excludedPersonaIds, persona.id] });
                }} />
                <span><strong>Include persona</strong><small>{persona.accessLevel} · {persona.groupIds.length} groups</small></span>
              </label>
              {mappings.map((mapping) => {
                const key = mappingKey(mapping);
                const selected = selectedMapping(mapping);
                const configured = (selection?.mappings.some((item) => mappingKey(item) === key && item.assignmentKey === selected.assignmentKey) ?? true) &&
                  !profile.excludedMappings.some((item) => mappingKey(item) === key);
                return <label className="review-checkbox customer-mapping" key={key}>
                  <input type="checkbox" checked={included && configured} disabled={!included} onChange={(event) => {
                    const checked = event.target.checked;
                    const { personaId, provider, id } = mapping;
                    const reference = { personaId, provider, id };
                    const excludedMappings = profile.excludedMappings.filter((item) => mappingKey(item) !== key);
                    update(selection ? {
                      accessSelection: { ...selection, mappings: [...selection.mappings.filter((item) => mappingKey(item) !== key), ...(checked ? [selected] : [])] },
                      excludedMappings
                    } : { excludedMappings: checked ? excludedMappings : [...excludedMappings, reference] });
                  }} />
                  <span><strong>{mapping.provider} · {mapping.role}</strong><small>{groups.get(mapping.groupId) ?? mapping.groupId} · {accessDescription(mapping)}</small></span>
                </label>;
              })}
              {mappings.length === 0 && <p className="review-empty">No provider mappings.</p>}
            </fieldset>;
          })}
        </div>
      </section>
    </> : <div className="panel review-panel"><p className="review-empty">Add a customer profile to choose its access.</p></div>}
  </div>;
}

function ReviewTable({ headings, rows }: { headings: string[]; rows: { id: string; cells: string[] }[] }) {
  if (rows.length === 0) return <p className="review-empty">None in scope.</p>;
  return <div className="review-table-wrap"><table className="review-table">
    <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => (
      index === 0 ? <th key={headings[index]} scope="row">{cell || "—"}</th> : <td key={headings[index]}>{cell || "—"}</td>
    ))}</tr>)}</tbody>
  </table></div>;
}

export function AccessReviewWorkspace({ blueprint, scope, onScope, download }: {
  blueprint: Blueprint; scope: string; onScope: (id: string) => void; download: Download;
}) {
  const profiles = blueprint.customerProfiles ?? [];
  const profile = profiles.find(({ id }) => id === scope);
  const report = useMemo(() => buildAccessReview(blueprint, profile), [blueprint, profile]);
  const [visualExportError, setVisualExportError] = useState(false);
  const baseName = [blueprint.metadata.name, profile?.name].filter(Boolean).join("-").replace(/[^a-z0-9_-]+/gi, "-") || "access-blueprint";
  const counts = validationCounts(report.findings);
  const hasGdap = report.mappings.some(({ provider }) => provider === "GDAP");
  const hasLighthouse = report.mappings.some((mapping) => mapping.provider === "Lighthouse");
  const lighthouseBlocker = lighthouseExportBlocker(report.model, report.findings);
  const armExport = useMemo(() => profile && !lighthouseBlocker ? createLighthouseTemplate(report.model) : undefined,
    [profile, lighthouseBlocker, report.model]);
  const exportVisual = async () => {
    setVisualExportError(false);
    try {
      const { accessReviewHtml } = await import("./domain/visual-report");
      download(accessReviewHtml(report), `${baseName}.access-overview.html`, "text/html;charset=utf-8");
    } catch {
      setVisualExportError(true);
    }
  };
  const exportArm = () => {
    if (!armExport) return;
    download(`${JSON.stringify(armExport.template, null, 2)}\n`, `${baseName}.lighthouse.template.json`, "application/json");
  };
  return <div className="review-stack">
    <WorkspaceHeading title="Access review" detail="Review planned access for the base blueprint or a customer profile.">
      <div className="review-actions" role="group" aria-label="Report downloads">
        <button className="button primary" type="button" onClick={() => void exportVisual()}>Download visual report</button>
        <button className="button secondary" type="button" onClick={() => download(accessReviewMarkdown(report), `${baseName}.access-review.md`, "text/markdown")}>Download Markdown report</button>
      </div>
    </WorkspaceHeading>
    {visualExportError && <p className="review-note" role="alert">Couldn’t download the visual report. Reload the page and try again.</p>}
    <section className="panel review-panel">
      <div className="review-controls">
        <ScopeSelect profiles={profiles} value={profile?.id ?? ""} onChange={onScope} />
        <ul className="review-totals">
          <li><b>{report.personas.length}</b> personas</li>
          <li><b>{report.groups.length}</b> groups</li>
          <li><b>{report.mappings.length}</b> mappings</li>
        </ul>
      </div>
      {profile && <div className="review-actions">
        <button className="button secondary" type="button" onClick={() => download(serializeBlueprint(createCustomerBlueprintExport(blueprint, profile), "yaml"), `${baseName}.yaml`, "application/yaml")}>Download customer YAML</button>
        <button className="button secondary" type="button" disabled={Boolean(lighthouseBlocker)} onClick={exportArm}
          aria-describedby={lighthouseBlocker ? "customer-lighthouse-blocker" : armExport?.separateWork.length ? "customer-lighthouse-separate-work" : undefined}>
          {armExport?.separateWork.length ? "Download Lighthouse template for supported access" : "Download customer Lighthouse template"}
        </button>
      </div>}
      {profile && lighthouseBlocker && <p className="review-note" id="customer-lighthouse-blocker">{lighthouseBlocker}</p>}
      {!!armExport?.separateWork.length && <details className="review-note">
        <summary id="customer-lighthouse-separate-work">Review {armExport.separateWork.length} access items that need separate setup</summary>
        <ul>{armExport.separateWork.map(({ group, role, detail }) => (
          <li key={JSON.stringify([group, role, detail])}><strong>{group}</strong> · {detail}</li>
        ))}</ul>
      </details>}
      {report.staffPolicy && <p className="review-note"><strong>Customer access policy</strong> · {report.staffPolicy}</p>}
      {report.scopeNotes && <p className="review-note">{report.scopeNotes}</p>}
      <p className="review-note">Provider roles apply to the assigned group wherever it is reused. Confirm actual group membership separately.</p>
    </section>
    <CustomerSetupChecklist profileId={profile?.id} review={report}
      onDownload={(content) => download(content, `${baseName}.customer-setup-checklist.md`, "text/markdown")} />
    <section className="panel review-panel provider-review">
      <h2>Provider mappings</h2>
      <ReviewTable headings={["Persona", "Group", "Provider", "Role", "Access and activation", "Group also used by"]}
        rows={report.mappings.map((row) => ({ id: mappingKey(row), cells: [row.personaName, row.groupName, row.provider, row.role, row.activation, row.sharedWith.join(", ")] }))} />
      {hasLighthouse && <p className="review-note">{lighthouseAccessNote}</p>}
      {hasGdap && !profile && <details className="gdap-setup">
        <summary>Using these GDAP mappings</summary>
        {!profile && profiles.length > 0 && <p>Select a customer scope to see the mappings for that relationship.</p>}
        <dl>{gdapSetupRoutes.map(({ name, guidance, source, sourceLabel }) => <div key={name}>
          <dt>{name}</dt>
          <dd>{guidance} <a href={source} target="_blank" rel="noreferrer">{sourceLabel}</a></dd>
        </div>)}</dl>
      </details>}
    </section>
    <section className="panel review-panel">
      <h2>Personas</h2>
      <ReviewTable headings={["Persona", "Purpose", "Level", "Partner groups"]}
        rows={report.personas.map((row) => ({ id: row.id, cells: [row.name, row.purpose, row.level, row.groups.join(", ")] }))} />
    </section>
    <section className="panel review-panel">
      <h2>Group membership and PIM</h2>
      <ReviewTable headings={["Group", "Purpose", "Access level", "Membership", "Nested groups", "Direct staff eligibility", "PIM for Groups"]}
        rows={report.groups.map((row) => ({ id: row.id, cells: [row.name, row.intent, row.level, row.membership, row.nested.join(", "), row.staffAudience, row.pim] }))} />
    </section>
    <section className="panel review-panel">
      <h2>Findings for {report.scope}</h2>
      <ul className="review-totals"><li><b>{counts.error}</b> errors</li><li><b>{counts.warning + report.sharedAccess.length}</b> warnings</li><li><b>{counts.info}</b> notes</li></ul>
      <ReviewTable headings={["Severity", "Provider", "Finding", "Details"]} rows={[
        ...report.findings.map((issue) => ({ id: issue.id, cells: [issue.severity, issue.provider, issue.title, issue.detail] })),
        ...report.sharedAccess.map((detail) => ({ id: detail, cells: ["warning", "Customer", "Shared group access", detail] }))
      ]} />
    </section>
  </div>;
}

function comparisonHasInvalidIds(blueprint: Blueprint): boolean {
  return validateBlueprint(blueprint).some((issue) => issue.severity === "error" && /^Invalid .+ ID$/.test(issue.title));
}
