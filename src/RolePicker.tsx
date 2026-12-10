import { useState } from "react";
import { findGdapRole, findLighthouseRole, GDAP_ROLES, LIGHTHOUSE_ROLES, type GdapRole, type LighthouseAssignment, type GdapMapping } from "./domain";

interface RoleOption {
  id: string;
  name: string;
  detail: string;
  category?: string;
}

const gdapOptions: RoleOption[] = GDAP_ROLES.map((role) => ({
  id: role.templateId,
  name: role.name,
  detail: [role.gdapDocumented ? "Partner Center reference" : "Verify GDAP availability", role.privileged ? "Privileged" : ""].filter(Boolean).join(" · ")
}));
const azureOptions: RoleOption[] = LIGHTHOUSE_ROLES.map((role) => ({
  id: role.roleDefinitionId,
  name: role.name,
  category: role.category,
  detail: role.status === "supported" ? "Passes Lighthouse role checks" : role.status === "limited" ? "Managed identities only" : "Excluded from export"
}));
const visibleLimit = 40;

function RolePicker({ provider, options, value, importedLabel, note, onChange }: {
  provider: "GDAP" | "Lighthouse";
  options: RoleOption[];
  value?: string;
  importedLabel: string;
  note?: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = options.filter((option) => {
    const text = `${option.name} ${option.id} ${option.category ?? ""} ${option.detail}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const selected = options.find((option) => option.id === value);
  const firstMatches = matches.slice(0, visibleLimit);
  const visible = selected && !firstMatches.includes(selected) ? [selected, ...firstMatches] : firstMatches;

  return <div className="role-picker">
    <label className="field">
      <span>Search {provider} roles</span>
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Role name or ID" />
    </label>
    <label className="field">
      <span>{provider === "GDAP" ? "Delegated Entra role" : "Built-in Azure role"}</span>
      <select value={selected?.id ?? ""} onChange={(event) => {
        if (event.target.value) {
          onChange(event.target.value);
          setQuery("");
        }
      }}>
        {!selected && <option value="" disabled>{importedLabel ? `${importedLabel} · imported role` : "Select a role"}</option>}
        {visible.map((role) => <option value={role.id} key={role.id}>{role.name} · {role.category ? `${role.category} · ` : ""}{role.detail}</option>)}
      </select>
    </label>
    {matches.length > visibleLimit
      ? <small role="status">Showing the first {visibleLimit} of {matches.length} roles. Search to narrow the list.</small>
      : terms.length > 0 && <small role="status">{matches.length} {matches.length === 1 ? "match" : "matches"}</small>}
    {note && <small className="role-picker-note">{note}</small>}
  </div>;
}

export function GdapRolePicker({ mapping, onSelect }: { mapping: GdapMapping; onSelect: (role: GdapRole) => void }) {
  const selected = findGdapRole(mapping);
  return <RolePicker provider="GDAP" options={gdapOptions} value={selected?.templateId} importedLabel={mapping.role}
    note={selected?.templateId} onChange={(roleTemplateId) => {
      const role = findGdapRole({ roleTemplateId, role: "" });
      if (role) onSelect(role);
    }} />;
}

export function LighthouseRolePicker({ assignment, onSelect }: {
  assignment: LighthouseAssignment;
  onSelect: (role: { roleName: string; roleDefinitionId: string }) => void;
}) {
  const selected = findLighthouseRole(assignment.roleDefinitionId);
  return <RolePicker provider="Lighthouse" options={azureOptions} value={selected?.roleDefinitionId} importedLabel={assignment.roleName}
    note={selected?.reason ?? selected?.roleDefinitionId} onChange={(id) => {
      const role = findLighthouseRole(id);
      if (role) onSelect({ roleName: role.name, roleDefinitionId: role.roleDefinitionId });
    }} />;
}
