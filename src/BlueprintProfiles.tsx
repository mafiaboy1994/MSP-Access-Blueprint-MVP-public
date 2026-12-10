export const startingProfiles = {
  managedAzure: {
    title: "Managed Azure example",
    description: "An editable reference design for service desk analysts, cloud engineers and other job functions at a fictional MSP.",
    features: ["26 GDAP roles, including CIPP's recommended set", "15 Lighthouse roles with separate standing and PIM groups", "General, UK-based and UK SC customer scopes"],
    action: "Use managed Azure example"
  },
  teamBased: {
    title: "Team-based MSP example",
    description: "A fictional access design built around separate Reader, Operator, Engineer and Admin activations for service teams.",
    features: ["PIM groups feeding shared GDAP role groups", "Separate CIPP and Azure Lighthouse paths", "Standard, Restricted and Secure staff policies"],
    action: "Use team-based example"
  },
  custom: {
    title: "Blank blueprint",
    description: "Start a custom design with an empty workspace. Add your own personas, groups, provider roles and customer access policies.",
    features: ["Build from scratch or start with a job function you can edit"],
    action: "Start blank"
  }
} as const;

export type StartingProfile = keyof typeof startingProfiles;

export function BlueprintProfiles({ onSelect }: { onSelect: (profile: StartingProfile) => void }) {
  return (
    <div className="starting-profiles">
      {(Object.keys(startingProfiles) as StartingProfile[]).map((id) => {
        const profile = startingProfiles[id];
        return (
          <section className="starting-profile" key={id}>
            <h2>{profile.title}</h2>
            <p>{profile.description}</p>
            <ul>{profile.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            <button type="button" className={`button ${id === "managedAzure" ? "primary" : "secondary"}`} onClick={() => onSelect(id)}>{profile.action}</button>
          </section>
        );
      })}
    </div>
  );
}
