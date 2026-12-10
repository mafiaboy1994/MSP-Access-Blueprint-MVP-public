import type { AccessReview } from "./report";
import type { AccessGroup } from "./types";
import styles from "./visual-report.css?raw";

const providers = [
  { id: "CIPP", label: "CIPP", colour: "cipp" },
  { id: "GDAP", label: "Microsoft 365 GDAP", colour: "gdap" },
  { id: "Lighthouse", label: "Azure Lighthouse", colour: "lighthouse" }
] as const;

const htmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => htmlEntities[character]);

function membershipExample(groupId: string, groups: ReadonlyMap<string, AccessGroup>): AccessGroup[] {
  const target = groups.get(groupId);
  if (!target) return [];
  const pending = [[target]];
  const visited = new Set([target.id]);
  let directStaffPath = pending[0];
  for (const path of pending) {
    const current = path[path.length - 1];
    if (current.pim.enabled) return [...path].reverse();
    if (current.nestedGroupIds.length === 0 && directStaffPath.length === 1) directStaffPath = path;
    for (const childId of current.nestedGroupIds) {
      const child = groups.get(childId);
      if (!child || visited.has(childId)) continue;
      visited.add(childId);
      pending.push([...path, child]);
    }
  }
  return [...directStaffPath].reverse();
}

function describePaths(review: AccessReview) {
  const groups = new Map(review.model.groups.map((group) => [group.id, group]));
  return providers.flatMap(({ id, label, colour }) => {
    const example = review.mappings.find(({ provider, groupId }) => provider === id && groups.has(groupId));
    if (!example) return [];
    const path = membershipExample(example.groupId, groups);
    return [`<li class="path ${colour}">
      <h3>${label}</h3>
      <p class="subtext">${escapeHtml(example.personaName)}</p>
      <ol class="path-flow">
        ${path.map((group) => `<li><small>${group.pim.enabled ? "PIM membership" : group.id === example.groupId ? "Mapped group" : "Nested member"}</small><strong>${escapeHtml(group.name || group.id)}</strong></li>`).join("\n")}
        <li><small>Provider role</small><strong>${escapeHtml(example.role || "Unspecified role")}</strong><span>${escapeHtml(example.activation)}</span></li>
      </ol>
    </li>`];
  }).join("\n");
}

function findingsSummary(review: AccessReview) {
  const grouped = new Map<string, { count: number; label: string; severity: string }>();
  const findings = [
    ...review.findings,
    ...review.sharedAccess.map(() => ({ severity: "warning", provider: "Customer", title: "Shared group access" } as const))
  ];
  for (const severity of ["error", "warning", "info"]) {
    for (const issue of findings.filter((finding) => finding.severity === severity)) {
      const label = `${issue.provider} · ${issue.title}`;
      const key = JSON.stringify([severity, label]);
      const previous = grouped.get(key);
      grouped.set(key, { count: (previous?.count ?? 0) + 1, label, severity });
    }
  }
  return [...grouped.values()].map(({ count, label, severity }) => `<li>
    <span class="finding-kind ${severity}">${severity === "info" ? "Note" : severity === "error" ? "Error" : "Warning"}</span>
    <span>${escapeHtml(label)}</span><strong>${count}</strong>
  </li>`).join("\n");
}

export function accessReviewHtml(review: AccessReview): string {
  const { model, scope, staffPolicy, scopeNotes, personas, groups, mappings } = review;
  const [policyName, ...policyRequirements] = staffPolicy.split(" · ");
  const policyText = policyName === policyRequirements[0] ? policyRequirements.join(" · ") : staffPolicy;
  const metrics = [
    ["Personas", personas.length],
    ["Partner groups", groups.length],
    ["Groups with PIM", model.groups.filter(({ pim }) => pim.enabled).length],
    ["Role mappings", mappings.length]
  ] as const;
  const byProvider = providers.map((provider) => ({ ...provider, count: mappings.filter((mapping) => mapping.provider === provider.id).length }));
  const chartMax = Math.max(1, ...byProvider.map(({ count }) => count));
  const examples = describePaths(review);
  const findings = findingsSummary(review);
  const rolesByPersona = new Map<string, AccessReview["mappings"]>();
  for (const mapping of mappings) {
    const entries = rolesByPersona.get(mapping.personaId) ?? [];
    entries.push(mapping);
    rolesByPersona.set(mapping.personaId, entries);
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Access overview · ${escapeHtml(scope)}</title>
  <style>${styles}</style>
</head>
<body>
  <main>
    <header class="report-header">
      <p class="product">MSP Access Blueprint</p>
      <h1>Access overview</h1>
      <p class="scope">${escapeHtml(scope)}</p>
      <p class="subtext">${escapeHtml(model.metadata.name)} · Version ${escapeHtml(model.metadata.version)}</p>
    </header>
    <p class="print-hint">Use <strong>Print → Save as PDF</strong> in your browser to share a PDF.</p>

    <section class="summary" aria-label="Summary">
      <dl class="metrics">
        ${metrics.map(([label, count]) => `<div><dt>${label}</dt><dd>${count}</dd></div>`).join("\n")}
      </dl>
      <p class="note">This report describes planned access. Verify actual membership and access in each provider.</p>
      ${policyText || scopeNotes ? `<div class="policy">
        ${policyText ? `<h2>Staff eligibility</h2><p>${escapeHtml(policyText)}</p>` : ""}
        ${scopeNotes ? `<p>${escapeHtml(scopeNotes)}</p>` : ""}
      </div>` : ""}
    </section>

    <section aria-labelledby="coverage">
      <h2 id="coverage">Provider coverage</h2>
      <ul class="coverage-chart">
        ${byProvider.map(({ label, count, colour }) => `<li class="${colour}"><span>${label}</span><meter min="0" max="${chartMax}" value="${count}" aria-label="${label} role mappings"></meter><strong>${count}</strong></li>`).join("\n")}
      </ul>
    </section>

    <section aria-labelledby="findings">
      <h2 id="findings">Review findings</h2>
      ${findings ? `<ul class="findings">${findings}</ul>` : "<p>No validation findings for this scope.</p>"}
    </section>

    ${examples ? `<section aria-labelledby="paths">
      <h2 id="paths">Example access paths</h2>
      <ul class="paths">${examples}</ul>
      ${byProvider.some(({ id, count }) => id === "Lighthouse" && count > 0) ? `<p class="note">Lighthouse role access describes the assignment on the mapped group. Staff may activate temporary group membership through PIM.</p>` : ""}
    </section>` : ""}

    <section aria-labelledby="personas">
      <h2 id="personas">Planned roles by persona</h2>
      ${personas.length ? `<div class="table-frame"><table>
        <thead><tr><th scope="col">Persona</th>${providers.map(({ label }) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
        <tbody>${personas.map(({ id, name, level }) => `<tr>
          <th scope="row">${escapeHtml(name)}<span>${escapeHtml(level)}</span></th>
          ${providers.map(({ id: provider }) => {
            const roles = new Set(rolesByPersona.get(id)?.filter((entry) => entry.provider === provider).map(({ role }) => role || "Unspecified role"));
            return `<td>${roles.size ? escapeHtml([...roles].join(", ")) : "—"}</td>`;
          }).join("")}
        </tr>`).join("\n")}</tbody>
      </table></div>` : "<p>No personas in this scope.</p>"}
    </section>
  </main>
</body>
</html>
`;
}
