# MSP Access Blueprint

[Try the live demo](https://access-blueprint-designer.ebwsglobal.com/)

A credential-free, browser-based access model designer for Microsoft cloud service providers. It helps an MSP or CSP describe personas, partner-tenant groups and provider-specific role mappings across CIPP, GDAP, Microsoft Entra PIM and Azure Lighthouse.

The **Community preview** runs locally in your browser without a tenant connection. To try it, load the **Team-based MSP example**, open **Access review**, and select a fictional customer to see the access it would receive.

> The designer uses public product documentation. Bundled profiles use fictional group names and identifiers. The Managed Services Operating Model preserves the structure of a reference design with those details replaced. Keep customer exports, live identifiers and internal scripts out of the repository.

## What works

- Create, edit and remove access personas.
- Model Entra security/Microsoft 365 groups, assigned/dynamic membership, nesting, role assignability and PIM settings.
- Associate partner groups with CIPP custom-role intent, GDAP Entra roles and Azure Lighthouse RBAC roles.
- Model permanent and eligible Lighthouse assignments with activation policy settings.
- Add Reader, Operator and Administrator groups to a persona and search the offline GDAP and Azure Lighthouse role catalogues.
- See a relationship map and continuous errors, warnings and provider notes.
- Compare blueprint versions, select customer access, and download visual or Markdown access reviews.
- Share partner groups between personas and add reusable workloads to existing personas.
- Import and export the native blueprint as local YAML or JSON.
- Export a parameterised, reviewable Azure Lighthouse subscription ARM template.
- Autosave the current model in browser local storage.
- Start from an Azure quick start, a team-based example, a governed example, the advanced operating model, or a blank blueprint.

## Five-minute start

Use Node.js 22.12 or a later 22.x release, matching the CI build.

```sh
npm install
npm run dev
```

Open the local address shown by Vite and choose a starting profile.

| Profile | Choose this if you want to |
| --- | --- |
| Team-based MSP example | Set what each service team can do for each customer |
| Azure Operations Quick Start | Set up routine Azure support with Lighthouse and Entra PIM |
| Governed MSP example | Plan separate access groups and named staff approvals for individual customers |
| Managed Services Operating Model | Review a complete fictional design spanning teams, platform administration and Partner Center |
| Blank blueprint | Build around your own requirements or start from scratch |

Open **Where to find specific access** in the picker to find specialist workloads. Use **Add persona → By job function** to add one GDAP or CIPP workload to your current blueprint.

Use **Import** to continue a saved YAML or JSON file. The browser autosaves one active blueprint. Use **Starting profiles** to choose a different starting point. Download your current YAML from the confirmation screen if you want to keep a copy before replacing it.

If browser storage is full or unavailable, you can keep editing in the open tab. Use **Export a copy** in the autosave notice to save the full blueprint as YAML. The app retries autosave when you edit again.

Use **Theme** in the header to choose **Light**, **Dark**, or **System**. Your browser remembers the selection.

Use **+** next to **Personas**, then choose **By job function** to search 25 starters such as Service Desk Analyst, SOC Analyst, Cloud Engineer and Service Delivery Manager. Each starter opens an editable draft with groups and provider role mappings. Review the mappings and set staff eligibility for your customer before selecting **Add to blueprint**. Use **By task** for a specific access need or **Blank persona** to start from scratch.

Job function starters use direct group membership. Where elevation is needed, enable eligible membership in the group that holds the provider role. The Azure Operations Quick Start also demonstrates separate staff groups nested inside provider groups. [Microsoft Entra governance guidance](https://learn.microsoft.com/en-us/entra/id-governance/best-practices-secure-id-governance#preventing-lateral-movement)

### Add a workload to a persona

Select an existing persona in **Designer** and choose **Add workload** under **Entra groups & PIM**. For example, **Sentinel Response** suggests Microsoft Sentinel Responder, **VM Operations** suggests Virtual Machine Contributor, and **GDAP Helpdesk** suggests Helpdesk Administrator.

Review and edit the proposed group, staff eligibility, PIM settings, and role mappings. If an existing group has the same provider role and assignment settings, you can explicitly reuse it. Review its existing roles, nested membership, and PIM settings before sharing it. Choose **Add to persona** to apply the draft. Use **Customers** to select new mappings for each explicit customer profile, then check the resulting plan in **Access review**. Previously saved inheritance profiles include new mappings automatically.

### Azure Operations Quick Start

Choose this profile to design Azure access around individual jobs. The General, UK-based and UK SC example customers each start with four personas for cloud engineering, Azure operations, service monitoring and FinOps.

| Routine visibility | Controlled changes |
| --- | --- |
| Azure Reader, Monitoring Reader and Cost Management Reader | Virtual Machine Contributor, Monitoring Contributor and Support Request Contributor through separate PIM groups |

Each approval-required activation references a fictional approver group. Review the group membership and select your approvers when configuring Entra. CSP commerce, Azure Manager, Azure Helpdesk and delegation removal are available to select separately in **Customers**. Use **Add persona** to add a GDAP or CIPP job function when the customer contract calls for it.

### Team-based MSP example

Use this profile when staff work in service teams and the contract defines the coverage you provide. Staff policies describe who can access the customer. **Standard** permits any approved staff, **UK-based** requires staff based in the UK, and **Secure** additionally requires UK Security Check (SC) clearance.

| Coverage | Included access |
| --- | --- |
| Core | Read-only CIPP navigation, directory and reporting access, password support, Azure inventory, monitoring and cost reads, and Azure support requests |
| Operations | Core plus separate user and endpoint administration, Teams call-quality support, and Azure monitoring, VM, backup and network changes |
| Security | Operations plus Microsoft 365 security review and response, Sentinel review and response, and approved playbook execution |

Password Support demonstrates PIM directly on the group that holds the GDAP role. Reporting demonstrates how separate staff groups can share one GDAP target. Validate each nested path in the target workload before activation, while active, and after expiry. Review and select exceptions in **Customers**. Examples include broad Contributor, Teams administration, CSP provisioning and Sentinel configuration. Managed identity role assignment and Log Analytics groups are planning entries for a separate verified access path.

### Governed MSP example

Use this profile when individual customers require named staff approvals. The two **Restricted** customers have independent policy requirements, staff groups, mapped groups and PIM approvers. Secure illustrates UK SC eligibility. The PIM examples use ticket references, activation windows and eligibility limits. Configure approvers and verify staff evidence in the relevant system. PIM records the ticket reference for audit.

FinOps uses Entra Billing Administrator and records billing-only CIPP role intent. Verify the actual CIPP actions and customer scope before binding the group. CSP commerce, support and provisioning are separate manual Partner Center paths.

### Managed Services Operating Model

Use this advanced reference to review the full group graph for Standard, Restricted and Secure across Foundation, Essentials and Advanced. It includes 26 GDAP roles, CIPP platform roles, shared Partner Center agent paths and specialist Azure access. It preserves the fictionalised reference inventory, membership paths, activation policies and service plan authorizations. Restricted means named approval for the example customer. The three plan variants share that customer's named approval requirement.

Shared Partner Center Admin and Helpdesk agent paths require separate review of the live customer bindings. Five activation groups have unrecorded PIM policies. All nine plans can export their supported Lighthouse authorizations, including reviewed managed identity role assignments. Access review and the ARM review summary list access that needs separate setup. The Standard plans include direct Log Analytics roles, and the managed identity allow-lists in all nine plans record Log Analytics Reader for separate verification. Blueprint and report downloads retain the full access design.

### Set up an Azure Lighthouse mapping

Open **Designer → Cloud Engineer · UK SC** to follow the fictional example. To build the same pattern for a custom persona, use **Add group** to create each group in the blueprint or **Link existing group** to reuse one you already modelled.

1. **Set up the staff group.** Set `SG-EXAMPLE-UK-SC-Engineering-Operator` to **Security** and **Assigned**. Under **Direct staff eligibility**, declare the staff requirements for your customer policy. Turn on **Managed with PIM for Groups** and set the activation duration, approval, MFA, and justification. The example uses two hours.
2. **Nest the staff group in the role group.** On `SG-EXAMPLE-UK-SC-LH-Compute`, use an assigned security group with **Assignable to Entra roles** off. Choose **Nested groups only** under **Direct staff eligibility**. Under **Active nested groups**, add the Engineering Operator group from step 1. [Entra group nesting](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/concept-pim-for-groups#privileged-identity-management-and-group-nesting)
3. **Map the role.** In **Azure Lighthouse**, choose **Add Lighthouse assignment**. Select `SG-EXAMPLE-UK-SC-LH-Compute` as the **Partner group**, choose **Virtual Machine Contributor**, and set **Access** to **Permanent**. The Azure role stays assigned to the parent group while each user's PIM membership is temporary. The persona's standing Reader assignment uses `SG-EXAMPLE-UK-SC-Engineering-Reader` directly.
4. **Review the customer scope.** In **Access review**, choose the UK SC customer. Check the role under **Provider mappings** and the membership path under **Group membership and PIM**. The subscription ARM template exports Lighthouse assignments with placeholder group IDs. Create the groups, configure nesting, and set up PIM in Entra separately. Verify access before activation, while active, and after expiry. [Lighthouse onboarding](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/onboard-customer#troubleshooting)

Choose **Eligible** when you want staff to activate the Lighthouse role itself. This uses the activation settings on the Lighthouse mapping and requires a permanent Reader-equivalent role on the same mapped group for Azure portal activation. [Lighthouse eligible authorizations](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/create-eligible-authorizations)

### Access levels and role catalogues

In the Designer, use **Add group** and **Group access level** when a persona needs a specific level. **Add missing access levels** creates groups for each absent Reader, Operator and Administrator level. Operator and Administrator groups from that action start with PIM, MFA, approval and justification settings to review. Choose provider roles explicitly for each group.

The GDAP picker searches Microsoft's Entra built-in roles and shows where roles appear in Partner Center guidance. Verify availability and customer approval for the specific relationship and workload. The Azure picker shows Microsoft’s published built-in roles and their status against the Lighthouse role checks. It keeps incompatible and limited-use roles visible for planning. Exports include only roles that pass the checks. See [provider limitations](docs/provider-limitations.md).

The app loads the checked-in catalogue from `src/domain/role-catalogue.json`. Maintainers can run `npm run refresh:roles` to rebuild it from Microsoft’s public sources. The output records the reference revisions. The static app makes no network requests to refresh roles.

### Using a GDAP plan in Partner Center or CIPP

In **Access review**, choose a customer scope. The **Provider mappings** table shows which partner security group should receive each GDAP role. The downloaded access review explains both setup paths.

Under **Customer setup checklist**, choose **Partner Center** or **CIPP** as the GDAP setup route. CIPP-specific findings flag groups with multiple roles because the advanced existing-group mapping supports one role per group.

- **Partner Center.** Request the relationship with the roles the customer needs to approve. After approval, open that customer's admin relationship and assign the approved roles to the corresponding partner security groups. [Request a GDAP relationship](https://learn.microsoft.com/en-us/partner-center/customers/gdap-obtain-admin-permissions-to-manage-customer) · [Assign roles to partner groups](https://learn.microsoft.com/en-us/partner-center/customers/gdap-assign-microsoft-entra-roles)
- **CIPP.** Build a **Role Template** and review its **Group Mappings**. Use **Map an existing group (Advanced)** to reuse existing partner groups, with one role per group. Use the template for the customer invite and complete onboarding after approval. [CIPP Role Templates](https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates) · [Mapping existing groups](https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates/mappings/add) · [CIPP tenant onboarding](https://docs.cipp.app/setup/installation/gdap-invite-wizard)

GDAP mappings can be used without CIPP. The separate **CIPP** panel records custom application-role intent for teams using CIPP itself. The blueprint and review report document the plan for manual use in either tool.

### Customer setup checklist

In **Access review**, select a customer and open the checklist sections in order. They cover scope and approvals, Entra groups and PIM, GDAP and shared Partner Center paths, CIPP application access, Lighthouse, and any access requiring separate setup. The checklist follows that customer's selected access and shows validation and shared-access findings alongside the steps.

Check off work in the browser and select **Download setup checklist** to keep a single Markdown copy. Progress is tracked separately for each customer while you stay in **Access review**, including when you switch between customer scopes.

## Review workflow

1. In **Compare**, import an earlier YAML or JSON file, or snapshot the current base before making edits. Matching IDs let the comparison distinguish edits from additions and removals. The comparison baseline stays in memory for the current session.
2. In **Customers**, create a profile and select the personas and provider mappings approved for that customer. New profiles begin with an empty selection. New or changed mappings need explicit selection. Existing inheritance profiles keep their saved behaviour. Use **Keep current access as an explicit selection** to convert a profile without changing its current scope.
3. In the **Designer**, use **Link existing group** to reuse a partner group. Open **Group usage** to see which personas and mappings use it. Unlinking a group removes that persona's mappings to it. Removing a persona keeps its groups available to the rest of the blueprint.
4. In **Access review**, select the base blueprint or a customer. Choose **Download visual report** for a standalone HTML overview with staff eligibility, role coverage, example access paths and findings. Open it in a browser and use **Print → Save as PDF** to share a PDF. **Download Markdown report** includes detailed assignments, role activation settings, and PIM. **Download customer YAML** saves the resolved design and its selected customer profile. Lighthouse ARM downloads require at least one assignment and zero validation errors for the selected scope. When an explicit customer profile selects fewer Lighthouse assignments than the base, choose the customer before downloading ARM. Blueprint and review downloads are still available while you resolve findings.
5. Under **Add persona**, choose **By task** to review a suggested access draft with an explanation of its role choices. The Azure suggestions refer to [Azure built-in roles](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles) and [Lighthouse eligible authorizations](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/create-eligible-authorizations). The directory suggestion refers to [Partner Center's GDAP role guidance](https://learn.microsoft.com/en-us/partner-center/customers/gdap-least-privileged-roles-by-task).

Customer profiles record the plan for each customer within the same base settings and supported scope. Provider roles are assigned to groups, so a role can remain in the customer plan through another persona sharing the group or through a nested membership path. Customer review flags both patterns for verification in the intended workloads. Use the customer scope to check the per-customer GDAP group limit.

### Customer access policies

In **Customers → Manage access policies**, rename a preset or create a policy with its own allowed countries and staff assurances. Under **Manage staff assurances**, add reusable requirements such as customer induction or an organisation-specific clearance. Assign the named policy to a customer profile.

Staff may be based in **any one** of the selected countries, and must meet **all** selected assurances. Leaving countries empty permits any staff base country. For example, *Europe Support* can allow Ireland or the Netherlands and require customer induction. Countries use [ISO 3166-1 alpha-2 codes](https://www.iso.org/iso-3166-country-codes.html). The location describes where staff are based. Sign-in location policies are configured separately.

Existing UK-based and SC policies retain their rules and names when imported. The starting presets use the same editable fields as custom policies.

For UK and US customers, **Add policy from preset** includes UK-based SC, US-based Secret and US-based Top Secret policies. The built-in assurances also include UK Developed Vetting and US Confidential. For a customer that explicitly accepts multiple routes, choose the allowed countries, then use **Country-specific assurances** to require UK SC for United Kingdom staff and US Secret for United States staff. Common assurances, such as customer induction, apply to both routes. The checker matches the declared assurance by ID. It applies no automatic clearance equivalence or level substitution. See [UKSV clearance levels](https://www.gov.uk/government/publications/united-kingdom-security-vetting-clearance-levels) and [DCSA clearance eligibility](https://www.dcsa.mil/Trust-Decision-Adjudications/).

Use **Direct staff eligibility** on each group to record the countries and assurances that apply to everyone assigned directly to that group, including users who can activate PIM membership. Choose **Nested groups only** for a boundary group with no direct staff assignments. For each restricted audience, the review checks every retained provider-mapped group and its nested groups. Missing and broader declarations appear as errors with the affected group path and block the customer’s Lighthouse template export.

These checks assess the design recorded in the blueprint. Keep individual eligibility and vetting records in the appropriate staff systems and confirm real group membership separately. Full blueprint YAML and JSON keep all customer profiles, policies and access selections. A customer YAML download keeps the resolved access, selected profile, policy and relevant assurance definitions. Re-import the file and select its customer in **Access review** to review the scoped design.

Run all checks with:

```sh
npm run check
```

## Safety boundary

The application has no authentication code, Microsoft Graph client, CIPP client, Azure SDK or network API. Imported files are parsed in the browser. Exports are downloaded through the browser. The Lighthouse export:

- uses the stable `Microsoft.ManagedServices` `2022-10-01` resource API;
- keeps the managing tenant ID parameterised when it is not supplied;
- uses zero-GUID placeholders for group and approver object IDs;
- omits roles excluded by the bundled Lighthouse role checks; and
- is a review artefact, not a deployment action.

Validate every role, principal, scope and policy with the customer and current Microsoft documentation before deployment. See [provider limitations](docs/provider-limitations.md).

## Native document

New exports use `accessblueprint.dev/v1` with kind `MSPAccessBlueprint`. Version 1 imports existing `v1alpha1` blueprints and preserves their customer access settings. Any blueprint exported from this release uses the new format. Open those exports in MSP Access Blueprint 1.0.0 or later. The older app rejects the new format because it cannot interpret explicit customer access selections.

The browser loads a legacy autosave if there is no current autosave. It writes upgrades to the version 1 storage key and leaves the legacy autosave available to older builds.

A blueprint contains:

```text
metadata + export settings
├── customer profiles (optional policy, explicit access selections or inherited access with exclusions)
├── access policies (editable names and staff requirements)
└── personas
    ├── referenced Entra groups and PIM intent
    ├── CIPP custom-role intent
    ├── GDAP group-to-directory-role mappings
    └── Azure Lighthouse group-to-Azure-role assignments
```

See [the fictional YAML sample](public/samples/fictional-blueprint.yaml). The importer checks document structure and the validator reports access and export findings.

## Architecture decision: TypeScript before .NET

The original concept proposed React for the UI and a .NET/C# validation and export engine. The Community preview uses pure TypeScript for the engine under `src/domain`:

- A static host can serve the built app without an application server.
- Customer design data stays in the browser.
- Contributors can use one toolchain.
- Validation and export functions are covered by tests, which can support a later .NET port or shared conformance suite.

A .NET engine becomes worthwhile when the project adds a trusted CLI, server-side policy packs, read-only discovery or controlled deployment workflows. More detail is in [the architecture note](docs/architecture.md).

## Static hosting

`npm run build` produces static files in `dist/`. The relative asset paths support hosting at a site root or under a GitHub Pages repository path.

- GitHub Pages hosts the public demo. **Publish public demo** runs automatically on pushes to `main` and can also be run manually.
- Azure App Service hosts the invite-only preview through Microsoft Entra. It is currently stopped on Free F1. CI attempts to deploy the preview only on a push to `main` with `AZURE_PREVIEW_ENABLED` set to `true`.

See the [hosting guide](docs/hosting.md) for publishing and preview operations.

## Repository map

```text
src/App.tsx                 React designer
src/domain/                 schema, sample, validation and exporters
src/**/*.test.ts            domain tests
public/samples/             downloadable fictional data
docs/provider-limitations.md reviewed product constraints and sources
docs/architecture.md        scope and design decisions
docs/hosting.md             static builds and Azure App Service ZIP deployment
.github/workflows/ci.yml    CI checks and optional Azure preview deployment
.github/workflows/pages.yml GitHub Pages publication from main
```

## Project policy

- The repository includes the [MIT licence](LICENSE). Contributors must have the right to publish their submissions.
- Use public documentation or publication-approved reference designs. Use fictional identifiers in bundled profiles.
- No CIPP source code is included or copied. CIPP names here describe interoperability intent only.
- No telemetry is included.
- Security reports should follow [SECURITY.md](SECURITY.md).

This is an independent community project concept and is not affiliated with or endorsed by Microsoft or CIPP.

