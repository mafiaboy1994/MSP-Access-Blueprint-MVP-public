import { useMemo, useState } from "react";
import { buildCustomerSetupChecklist, checklistItemKey, customerSetupChecklistMarkdown } from "./domain/customer-setup-checklist";
import { gdapSetupRoutes, type AccessReview, type GdapSetupRoute } from "./domain/report";

interface ChecklistProgress {
  route: GdapSetupRoute;
  completed: ReadonlySet<string>;
}

const initialProgress: ChecklistProgress = { route: "partner-center", completed: new Set() };

export function CustomerSetupChecklist({ profileId, review, onDownload }: {
  profileId?: string;
  review: AccessReview;
  onDownload: (text: string) => void;
}) {
  const [progressByCustomer, setProgressByCustomer] = useState<ReadonlyMap<string, ChecklistProgress>>(() => new Map());
  const { route, completed } = (profileId && progressByCustomer.get(profileId)) || initialProgress;
  const checklist = useMemo(() => profileId ? buildCustomerSetupChecklist(review, route) : undefined, [profileId, review, route]);

  if (!profileId || !checklist) return null;

  const update = (change: (current: ChecklistProgress) => ChecklistProgress) => setProgressByCustomer((current) =>
    new Map(current).set(profileId, change(current.get(profileId) ?? initialProgress)));
  const toggle = (key: string, checked: boolean) => update((current) => {
    const next = new Set(current.completed);
    if (checked) next.add(key);
    else next.delete(key);
    return { ...current, completed: next };
  });
  const items = checklist.sections.flatMap((section) => section.items);
  const checked = items.filter((item) => completed.has(checklistItemKey(item))).length;
  const findingNotes = [...new Set([
    ...checklist.findings.map(({ severity, title, detail }) => `${severity === "error" ? "Error" : "Warning"} · ${title}. ${detail}`),
    ...checklist.sharedAccess,
    ...(checklist.gdap?.cippConflicts ?? [])
  ])];

  return <section className="panel review-panel">
    <h2>Customer setup checklist</h2>
    <p>Work through the selected customer’s setup in order. Download a Markdown copy to keep checked items.</p>
    {items.length === 0 ? <p className="review-empty">Select access for this customer to generate setup steps.</p> : <>
      <div className="gdap-checklist-toolbar">
        {checklist.gdap && <><span>GDAP setup route</span><div className="view-switch" role="group" aria-label="GDAP setup route">
          {gdapSetupRoutes.map(({ id, name }) => <button type="button" key={id} className={route === id ? "active" : ""}
            aria-pressed={route === id} onClick={() => update((current) => ({ ...current, route: id }))}>{name}</button>)}
        </div></>}
        <span role="status">{checked} of {items.length} checked</span>
        <button type="button" className="button secondary" onClick={() => onDownload(customerSetupChecklistMarkdown(checklist, completed))}>
          Download setup checklist
        </button>
      </div>
      {findingNotes.length > 0 && <details className="gdap-setup gdap-checklist-findings">
        <summary>Findings to review</summary>
        <ul>{findingNotes.map((note) => <li key={note}>{note}</li>)}</ul>
      </details>}
      {checklist.sections.map(({ title, items: sectionItems }) => <details className="gdap-checklist-section" key={title}>
        <summary>{title} <span className="checklist-section-count">
          {sectionItems.filter((item) => completed.has(checklistItemKey(item))).length}/{sectionItems.length}
        </span></summary>
        {sectionItems.map((item) => {
          const key = checklistItemKey(item);
          return <label className="gdap-checklist-item" key={key}>
            <input type="checkbox" checked={completed.has(key)} onChange={(event) => toggle(key, event.target.checked)} />
            <span>{item.label}{item.detail && <small>{item.detail}</small>}</span>
          </label>;
        })}
      </details>)}
      {checklist.gdap && <a className="gdap-checklist-source" href={checklist.gdap.route.source} target="_blank" rel="noreferrer">
        {checklist.gdap.route.sourceLabel}
      </a>}
    </>}
  </section>;
}
