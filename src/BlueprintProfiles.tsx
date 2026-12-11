export const startingProfiles = {
  teamBased: {
    title: "Team-based MSP example",
    chooseIf: "you want to decide what each service team can do for each customer.",
    features: ["Eight teams with task-specific elevations", "Core, Operations and Security customer plans", "Select Contributor and CSP provisioning in Customers when needed"],
    action: "Use team-based example"
  },
  managedAzure: {
    title: "Azure Operations Quick Start",
    chooseIf: "you want to set up routine Azure support with Lighthouse and Entra PIM.",
    features: ["Inventory, monitoring and cost visibility", "Separate elevation for VM changes, monitoring changes and support requests", "Add GDAP and CIPP workloads through Add persona"],
    action: "Use Azure quick start"
  },
  governed: {
    title: "Governed MSP example",
    chooseIf: "your customers require approval for named staff and separate access groups.",
    features: ["Independent groups and approvers for named customers", "PIM ticket references and eligibility limits", "Partner Center paths for manual review"],
    action: "Use governed example"
  },
  operatingModel: {
    title: "Managed Services Operating Model",
    chooseIf: "you want to see how the full fictional MSP design fits together before designing your own.",
    features: ["26 GDAP roles, CIPP roles and shared Partner Center agent paths", "Nine service plans with specialist Azure access", "Download supported Lighthouse access and review separate setup items"],
    action: "Review operating model"
  },
  custom: {
    title: "Blank blueprint",
    chooseIf: "you already know the access you need or want to build the blueprint from scratch.",
    features: ["Add your own personas, roles and customer policies", "Use an editable job-function template when you need one"],
    action: "Start blank"
  }
} as const;

export type StartingProfile = keyof typeof startingProfiles;

const coverage = [
  ["Add one GDAP or CIPP workload", "In Designer, use Add persona → By job function. Start with the tasks the customer has agreed."],
  ["Teams, Sentinel, backup and networking", "Team-based MSP shows access by team and customer plan. Select optional changes such as broad Contributor in Customers."],
  ["Named staff approvals and separate approvers", "Governed MSP shows how to isolate access and approvals for individual customers."],
  ["CIPP platform roles and shared Partner Center agents", "Managed Services Operating Model shows the full group structure, including the Admin agent and Helpdesk agent paths."],
  ["Log Analytics and managed identity role assignment", "Team-based MSP includes planning groups. Managed Services Operating Model records the role mappings for review."]
] as const;

export function BlueprintProfiles({ onSelect }: { onSelect: (profile: StartingProfile) => void }) {
  return (
    <>
      <div className="starting-profiles">
        {(Object.keys(startingProfiles) as StartingProfile[]).map((id) => {
          const profile = startingProfiles[id];
          return (
            <section className="starting-profile" key={id}>
              <h2>{profile.title}</h2>
              <p><strong>Choose this if</strong> {profile.chooseIf}</p>
              <ul>{profile.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
              <button type="button" className={`button ${id === "teamBased" ? "primary" : "secondary"}`} onClick={() => onSelect(id)}>{profile.action}</button>
            </section>
          );
        })}
      </div>
      <details className="profile-coverage">
        <summary>Where to find specific access</summary>
        <div className="review-table-wrap">
          <table className="review-table">
            <thead><tr><th scope="col">I need to design or review</th><th scope="col">Where to start</th></tr></thead>
            <tbody>{coverage.map(([need, location]) => (
              <tr key={need}><th scope="row">{need}</th><td>{location}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}
