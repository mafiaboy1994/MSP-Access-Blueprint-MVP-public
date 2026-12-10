import { useState } from "react";
import { countryCodes, countryName, type CustomerAccessCriteria, type StaffAssurance, type StaffCriteria } from "./domain";

const countries = countryCodes.map((code) => ({ code, name: countryName(code) }))
  .sort((left, right) => left.name.localeCompare(right.name));

function AssuranceFields({ title, ids, assurances, onChange }: {
  title: string;
  ids: string[];
  assurances: readonly StaffAssurance[];
  onChange: (ids: string[]) => void;
}) {
  const selected = new Set(ids);
  const unavailable = [...selected].filter((id) => !assurances.some((assurance) => assurance.id === id));
  return <fieldset className="staff-assurance-options">
    <legend>{title}</legend>
    {[...assurances, ...unavailable.map((id) => ({ id, name: `Unavailable assurance (${id})` }))].map(({ id, name }, index) => (
      <label className="review-checkbox" key={`${id}-${index}`}>
        <input type="checkbox" checked={selected.has(id)} onChange={(event) => onChange(
          event.target.checked ? [...selected, id] : ids.filter((item) => item !== id)
        )} />
        <span>{name || "Unnamed assurance"}</span>
      </label>
    ))}
  </fieldset>;
}

export function StaffCriteriaFields({ criteria, assurances, onChange }: {
  criteria: StaffCriteria;
  assurances: readonly StaffAssurance[];
  onChange: (criteria: StaffCriteria) => void;
}) {
  const selectedCountries = new Set(criteria.countryCodes);

  return <div className="staff-criteria">
    <label className="field">
      <span>Add staff country</span>
      <select value="" onChange={(event) => {
        if (event.target.value) onChange({ ...criteria, countryCodes: [...selectedCountries, event.target.value] });
      }}>
        <option value="">Choose a country or territory…</option>
        {countries.filter(({ code }) => !selectedCountries.has(code)).map(({ code, name }) => (
          <option value={code} key={code}>{name} ({code})</option>
        ))}
      </select>
    </label>
    {selectedCountries.size > 0 ? <div className="chip-list">
      {[...selectedCountries].map((code) => (
        <button type="button" className="chip removable" key={code} aria-label={`Remove ${countryName(code)}`}
          onClick={() => onChange({ ...criteria, countryCodes: criteria.countryCodes.filter((item) => item !== code) })}>
          {countryName(code)} <span aria-hidden="true">×</span>
        </button>
      ))}
    </div> : <p className="staff-criteria-note">Any staff base country.</p>}
    <AssuranceFields title="Staff assurances" ids={criteria.assuranceIds} assurances={assurances}
      onChange={(assuranceIds) => onChange({ ...criteria, assuranceIds })} />
  </div>;
}

export function CountryAssuranceFields({ criteria, assurances, onChange }: {
  criteria: CustomerAccessCriteria;
  assurances: readonly StaffAssurance[];
  onChange: (criteria: CustomerAccessCriteria) => void;
}) {
  const [selectedCode, setSelectedCode] = useState("");
  const branches = criteria.countryRequirements ?? [];
  const codes = [...new Set(criteria.countryCodes)];
  const countryCode = codes.includes(selectedCode) ? selectedCode : codes[0];
  if (!countryCode) return null;
  const country = countryName(countryCode);
  const ids = branches.find((branch) => branch.countryCode === countryCode)?.assuranceIds ?? [];

  return <details className="assurance-editor">
    <summary>Country-specific assurances</summary>
    <p>Set additional checks for staff based in each allowed country. Common assurances above apply to every country.</p>
    <div className="review-controls">
      <label className="field">
        <span>Staff country to configure</span>
        <select value={countryCode} onChange={(event) => setSelectedCode(event.target.value)}>
          {codes.map((code) => <option key={code} value={code}>{countryName(code)}</option>)}
        </select>
      </label>
      <AssuranceFields title={`Additional requirements for ${country}`} ids={ids} assurances={assurances} onChange={(assuranceIds) => {
        const remaining = branches.filter((item) => item.countryCode !== countryCode);
        const countryRequirements = assuranceIds.length ? [...remaining, { countryCode, assuranceIds }] : remaining;
        onChange({ ...criteria, countryRequirements });
      }} />
    </div>
  </details>;
}
