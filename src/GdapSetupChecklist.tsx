import { useMemo, useState } from "react";
import { buildGdapSetupChecklist, gdapChecklistMarkdown } from "./domain/gdap-checklist";
import { gdapSetupRoutes, type AccessReview, type GdapSetupRoute } from "./domain/report";

export function GdapSetupChecklist({ review, onDownload }: {
  review: AccessReview;
  onDownload: (text: string, route: GdapSetupRoute) => void;
}) {
  const [route, setRoute] = useState<GdapSetupRoute>("partner-center");
  const [completed, setCompleted] = useState<ReadonlySet<string>>(() => new Set());
  const checklist = useMemo(() => buildGdapSetupChecklist(review, route), [review, route]);
  const toggle = (id: string, checked: boolean) => setCompleted((current) => {
    const next = new Set(current);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  });

  if (!checklist) return <section className="panel review-panel">
    <h2>GDAP setup checklist</h2>
    <p>No GDAP role mappings are in scope for this customer.</p>
  </section>;

  const items = checklist.sections.flatMap((section) => section.items);
  const checked = items.filter(({ id }) => completed.has(id)).length;
  return <section className="panel review-panel gdap-checklist">
    <h2>GDAP setup checklist</h2>
    <p>Prepare the GDAP groups and assignments for {checklist.scope}. Download a copy to keep your checked items.</p>
    <div className="gdap-checklist-toolbar">
      <div className="view-switch" role="group" aria-label="GDAP setup path">
        {gdapSetupRoutes.map(({ id, name }) => <button type="button" key={id} className={route === id ? "active" : ""}
          aria-pressed={route === id} onClick={() => setRoute(id)}>{name}</button>)}
      </div>
      <span role="status">{checked} of {items.length} checked</span>
      <button type="button" className="button secondary" onClick={() => onDownload(gdapChecklistMarkdown(checklist, completed), route)}>Download checklist</button>
    </div>
    {(checklist.findings.length > 0 || checklist.cippConflicts.length > 0) && <details className="gdap-setup gdap-checklist-findings">
      <summary>Findings to review before setup</summary>
      <ul>
        {checklist.findings.map(({ id, title, detail, severity }) => <li key={id}><b>{severity === "error" ? "Error" : "Warning"} · {title}</b>. {detail}</li>)}
        {checklist.cippConflicts.map((detail) => <li key={detail}><b>CIPP mapping limit</b>. {detail}</li>)}
      </ul>
    </details>}
    {checklist.sections.map(({ title, items: sectionItems }) => <fieldset className="gdap-checklist-section" key={title}>
      <legend>{title}</legend>
      {sectionItems.map(({ id, label, detail }) => <label className="gdap-checklist-item" key={id}>
        <input type="checkbox" checked={completed.has(id)} onChange={(event) => toggle(id, event.target.checked)} />
        <span>{label}{detail && <small>{detail}</small>}</span>
      </label>)}
    </fieldset>)}
    <a className="gdap-checklist-source" href={checklist.route.source} target="_blank" rel="noreferrer">{checklist.route.sourceLabel}</a>
  </section>;
}
