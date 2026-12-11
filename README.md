# MSP Access Blueprint

[Try the live demo](https://access-blueprint-designer.ebwsglobal.com/)

A credential-free, browser-based access model designer for Microsoft cloud service providers. It helps an MSP or CSP describe personas, partner-tenant groups and provider-specific role mappings across CIPP, GDAP, Microsoft Entra PIM and Azure Lighthouse.

The **Community preview** runs locally in your browser without a tenant connection. To try it, load the **Managed Azure example**, open **Access review**, and select a fictional customer to see the access it would receive.

> **Clean-room status:** this repository was created from scratch using public product documentation and fictional data. Before publishing it, confirm ownership and any employer approval required by your contract. Do not add customer exports, internal scripts, company naming standards or proprietary access policies.

## What works

- Create, edit and remove access personas.
- Model Entra security/Microsoft 365 groups, assigned/dynamic membership, nesting, role assignability and PIM settings.
- Associate partner groups with CIPP custom-role intent, GDAP Entra roles and Azure Lighthouse RBAC roles.
- Model permanent and eligible Lighthouse assignments with activation policy settings.
- Add Reader, Operator and Administrator groups to a persona and search the offline GDAP and Azure Lighthouse role catalogues.
- See a relationship map and continuous errors, warnings and provider notes.
- Compare blueprint versions, configure customer exclusions, and download visual or Markdown access reviews.
- Share partner groups between personas and add reusable workloads to existing personas.
- Import and export the native blueprint as local YAML or JSON.
- Export a parameterised, reviewable Azure Lighthouse subscription ARM template.
- Autosave the current model in browser local storage.
- Start from an editable job-function example, a team-based MSP example, or a blank blueprint.

## Five-minute start

Use Node.js 22.12 or a later 22.x release, matching the CI build.

```sh
npm install
npm run dev
```

Open the local address shown by Vite. Choose **Managed Azure example** for job-function personas, **Team-based MSP example** for access organised by team and activation tier, or **Blank blueprint** to start from scratch. Use **Import** to continue a saved YAML or JSON file. The browser autosaves one active blueprint. Use **Starting profiles** to choose a different starting point. Download your current YAML from the confirmation screen if you want to keep a copy before replacing it.

If browser storage is full or unavailable, you can keep editing in the open tab. Use **Export a copy** in the autosave notice to save the full blueprint as YAML. The app retries autosave when you edit again.

Use **Theme** in the header to choose **Light**, **Dark**, or **System**. Your browser remembers the selection.

Use **+** next to **Personas**, then choose **By job function** to search 25 starters such as Service Desk Analyst, SOC Analyst, Cloud Engineer and Service Delivery Manager. Each starter opens an editable draft with groups and provider role mappings. Review the mappings and set staff eligibility for your customer before selecting **Add to blueprint**. Use **By task** for a specific access need or **Blank persona** to start from scratch.

Job function starters use direct group membership. Where elevation is needed, enable eligible membership in the group that holds the provider role. The Managed Azure example also demonstrates separate staff groups nested inside provider groups. [Microsoft Entra governance guidance](https://learn.microsoft.com/en-us/entra/id-governance/best-practices-secure-id-governance#preventing-lateral-movement)

### Add a workload to a persona

Select an existing persona in **Designer** and choose **Add workload** under **Entra groups & PIM**. For example, **Sentinel Response** suggests Microsoft Sentinel Responder, **VM Operations** suggests Virtual Machine Contributor, and **GDAP Helpdesk** suggests Helpdesk Administrator.

Review and edit the proposed group, staff eligibility, PIM settings, and role mappings. If an existing group has the same provider role and assignment settings, you can explicitly reuse it. Review its existing roles, nested membership, and PIM settings before sharing it. Choose **Add to persona** to apply the draft. Customer profiles that include the persona inherit the new mappings. Use **Customers** for any exclusions and **Access review** to check the resulting plan.

### Managed Azure example

The fictional example uses the same job functions as the starter picker. The three customer audiences have distinct groups and editable access policies. The General example also includes Service Delivery Manager with a CIPP reporting role and Account Manager with a reporting group.

| Customer scope | Staff eligibility | Example Azure access |
| --- | --- | --- |
| General | Any approved staff | Standing Reader, with PIM elevation for monitoring or VM changes |
| UK-based | Approved staff based in the UK | Same role pattern through separate UK groups |
| UK SC | Approved staff based in the UK with SC clearance | Same role pattern through separate UK SC groups |

The **Service Desk Analyst** handles directory and helpdesk tasks. The **Azure Operations Engineer** has a separate monitoring group. See [Set up an Azure Lighthouse mapping](#set-up-an-azure-lighthouse-mapping) for the Designer steps.

Partner Center roles are assigned to dedicated GDAP groups. In each audience, **GDAP Helpdesk** holds **Helpdesk Administrator** and contains the PIM-enabled **Support Operator** group. **GDAP Directory Readers** holds **Directory Readers** and contains **Support Reader**. The design flags nested GDAP paths for testing in the intended workloads. CIPP Support has its own PIM group and fictional CIPP role name. [Partner Center security-group assignments](https://learn.microsoft.com/en-us/partner-center/gdap-assign-azure-ad-roles) · [Partner Center GDAP FAQ](https://learn.microsoft.com/en-us/partner-center/customers/gdap-faq)

Each audience includes **26 GDAP role mappings**, including all 15 roles in [CIPP's recommended role list](https://docs.cipp.app/setup/maintaining-cipp/recommended-roles).

| Persona | GDAP roles |
| --- | --- |
| Service Desk Analyst | Directory Readers, Helpdesk Administrator |
| Identity Administrator | User Administrator, Authentication Policy Administrator, Privileged Authentication Administrator, Privileged Role Administrator |
| Application and Domain Administrator | Application Administrator, Domain Name Administrator |
| Microsoft 365 Security Administrator | Security Administrator, Cloud App Security Administrator |
| Microsoft 365 Security Reviewer | Security Reader |
| Microsoft 365 Incident Responder | Security Operator |
| Endpoint Administrator | Cloud Device Administrator, Intune Administrator |
| Microsoft 365 Collaboration Administrator | Exchange Administrator, SharePoint Administrator, Teams Administrator, Teams Telephony Administrator, Teams Devices Administrator |
| Teams Communications Support Specialist | Teams Communications Support Engineer, Teams Communications Support Specialist |
| Billing Administrator | Billing Administrator |
| Licensing Specialist | License Administrator |
| Microsoft 365 Service Support Specialist | Service Support Administrator |
| Tenant Reviewer | Global Reader, Reports Reader |

Directory Readers uses a standing group. Each other role has a dedicated GDAP security group and a separate PIM eligibility group with approval, MFA and justification. Use **Customers** to exclude roles outside the agreed service, then verify the resulting plan in **Access review**. CIPP service account permissions are configured separately from staff eligibility. [Partner Center least-privileged roles by task](https://learn.microsoft.com/en-us/partner-center/customers/gdap-least-privileged-roles-by-task)

Each audience also has **15 Azure Lighthouse roles across 16 assignments**. Cloud Engineer and Azure Operations Engineer each use Reader.

| Persona | Standing access | Access through PIM for Groups |
| --- | --- | --- |
| Cloud Engineer | Reader | Virtual Machine Contributor |
| Azure Service Analyst | Monitoring Reader | — |
| Azure Operations Engineer | Reader | Monitoring Contributor, Support Request Contributor |
| SOC Analyst | Security Reader, Microsoft Sentinel Reader | Microsoft Sentinel Responder, Microsoft Sentinel Playbook Operator |
| Sentinel Engineer | — | Microsoft Sentinel Contributor |
| Azure Network Engineer | — | Network Contributor |
| Azure Backup and Recovery Engineer | — | Backup Contributor |
| FinOps Analyst | Cost Management Reader | — |
| Azure Resource Administrator | — | Contributor |
| Azure Delegation Administrator | — | Managed Services Registration Assignment Delete Role |

The Contributor and delegation removal mappings have distinct approval-based activation groups. The role picker shows Log Analytics Reader and Log Analytics Contributor as excluded because their published permissions contain `DataActions`. User Access Administrator through Lighthouse is limited to managed identity role assignment, which requires a delegation setting beyond the MVP schema. [Azure Monitor role definitions](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/monitor#log-analytics-reader) · [Microsoft Lighthouse role support](https://learn.microsoft.com/en-us/azure/lighthouse/concepts/tenants-users-roles#role-support-for-azure-lighthouse)

Use **Reader** for staff who need direct visibility and **Operator** for specific tasks such as VM changes, incident response or running approved playbooks. Add **Administrator** groups for specialist work such as changing Sentinel configuration or removing a Lighthouse delegation. SDMs and account managers can use the reporting personas. Review the Azure Service Analyst and FinOps Analyst access separately when they also need direct monitoring or cost access. [Microsoft Sentinel roles by task](https://learn.microsoft.com/en-us/azure/sentinel/roles#recommended-role-assignments-for-microsoft-sentinel-users)

Manage Entra group ownership as a separate responsibility for membership and governance. The Designer models membership and role mappings. Azure RBAC **Owner** is excluded from Lighthouse; use the narrowest supported role for each task. [Entra group membership and ownership policies](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/concept-pim-for-groups) · [Microsoft Lighthouse role support](https://learn.microsoft.com/en-us/azure/lighthouse/concepts/tenants-users-roles#role-support-for-azure-lighthouse)

The base blueprint combines all three example audiences. In **Access review**, choose one example customer before downloading a customer-specific template. Each example customer excludes the other audiences from its plan. Review the customer exclusions again when you add a persona or change its mappings.

### Team-based MSP example

Choose **Team-based MSP example** under **Starting profiles** to see how eight service teams can share provider role groups while keeping staff activation separate. Each persona represents one team's access bundle for one audience. Reader bundles also require PIM activation, and activating one tier does not activate another.

| Provider | Membership path after activation |
| --- | --- |
| GDAP | Staff PIM group → team bundle group → shared security group for one GDAP role |
| CIPP | Staff PIM group → shared application group for the intended CIPP role |
| Azure Lighthouse | Staff PIM group → shared security group with the delegated Azure role |

For example, **Security Operations · Operator · Secure** activates its own group for the GDAP Security Operator role and, under **Security** Azure coverage, Microsoft Sentinel Responder. **Cloud Engineering · Engineer** uses a separate activation for VM and backup operations. Service Delivery, Account Management and Pre-Sales use Reader bundles. Voice Engineering uses four independent tiers with GDAP and shared CIPP Reader navigation.

The example pairs three editable staff policies with three Azure coverage levels. **Standard** allows any approved staff, **Restricted** requires staff based in the UK, and **Secure** also requires UK Security Check (SC) clearance. Groups are separate for each audience. **Core** covers Azure visibility, costs and support requests. **Operations** adds monitoring changes, VM operations, backup and networking. **Security** adds Sentinel roles. These coverage levels are examples built with customer mapping exclusions. Review them when adding new mappings, which customer profiles inherit by default.

Select one of the nine fictional customer profiles in **Access review** to inspect its scoped mappings, open the GDAP checklist for Partner Center or CIPP, or download a parameterised Lighthouse template. Test the nested path in each target workload before, during and after activation. See [documented provider limitations](docs/provider-limitations.md).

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

Under **GDAP setup checklist**, choose **Partner Center** or **CIPP**. The checklist follows the retained GDAP mappings and nested memberships for that customer, so it includes the partner groups to create or reuse, each parent and child pairing, PIM activation settings, role assignments and verification steps. Check off work as you go and select **Download checklist** to keep a Markdown copy with the checked items. The browser checklist starts fresh when you leave the customer scope. CIPP-specific findings flag groups with multiple roles because the advanced existing-group mapping supports one role per group.

- **Partner Center.** Request the relationship with the roles the customer needs to approve. After approval, open that customer's admin relationship and assign the approved roles to the corresponding partner security groups. [Request a GDAP relationship](https://learn.microsoft.com/en-us/partner-center/customers/gdap-obtain-admin-permissions-to-manage-customer) · [Assign roles to partner groups](https://learn.microsoft.com/en-us/partner-center/customers/gdap-assign-microsoft-entra-roles)
- **CIPP.** Build a **Role Template** and review its **Group Mappings**. Use **Map an existing group (Advanced)** to reuse existing partner groups, with one role per group. Use the template for the customer invite and complete onboarding after approval. [CIPP Role Templates](https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates) · [Mapping existing groups](https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates/mappings/add) · [CIPP tenant onboarding](https://docs.cipp.app/setup/installation/gdap-invite-wizard)

GDAP mappings can be used without CIPP. The separate **CIPP** panel records custom application-role intent for teams using CIPP itself. The blueprint and review report document the plan for manual use in either tool.

## Review workflow

1. In **Compare**, import an earlier YAML or JSON file, or snapshot the current base before making edits. Matching IDs let the comparison distinguish edits from additions and removals. The comparison baseline stays in memory for the current session.
2. In **Customers**, create a profile and exclude any personas or provider mappings that should be left out. Juniper Harbour is a fictional example where Cloud Engineering retains Reader and excludes eligible Contributor. Each profile inherits subsequent base additions. Recheck exclusions when replacing a base mapping with a newly created one.
3. In the **Designer**, use **Link existing group** to reuse a partner group. Open **Group usage** to see which personas and mappings use it. Unlinking a group removes that persona's mappings to it. Removing a persona keeps its groups available to the rest of the blueprint.
4. In **Access review**, select the base blueprint or a customer. Choose **Download visual report** for a standalone HTML overview with staff eligibility, role coverage, example access paths and findings. Open it in a browser and use **Print → Save as PDF** to share a PDF. **Download Markdown report** includes detailed assignments, role activation settings, and PIM. **Download customer YAML** saves the resolved design and its selected customer profile. Both base and customer Lighthouse ARM downloads require at least one Lighthouse assignment and zero validation errors for the selected scope. Blueprint and review downloads are still available while you resolve findings.
5. Under **Add persona**, choose **By task** to review a suggested access draft with an explanation of its role choices. The Azure suggestions refer to [Azure built-in roles](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles) and [Lighthouse eligible authorizations](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/create-eligible-authorizations). The directory suggestion refers to [Partner Center's GDAP role guidance](https://learn.microsoft.com/en-us/partner-center/customers/gdap-least-privileged-roles-by-task).

Customer profiles represent planning exclusions within the same base settings and supported scope. Provider roles are assigned to groups, so a role can remain in the customer plan through another persona sharing the group or through a nested membership path. Customer review flags both patterns for verification in the intended workloads. Use the customer scope to check the per-customer GDAP group limit.

### Customer access policies

In **Customers → Manage access policies**, rename a preset or create a policy with its own allowed countries and staff assurances. Under **Manage staff assurances**, add reusable requirements such as customer induction or an organisation-specific clearance. Assign the named policy to a customer profile.

Staff may be based in **any one** of the selected countries, and must meet **all** selected assurances. Leaving countries empty permits any staff base country. For example, *Europe Support* can allow Ireland or the Netherlands and require customer induction. Countries use [ISO 3166-1 alpha-2 codes](https://www.iso.org/iso-3166-country-codes.html). The location describes where staff are based. Sign-in location policies are configured separately.

Existing UK-based and SC policies retain their rules and names when imported. The starting presets use the same editable fields as custom policies.

For UK and US customers, **Add policy from preset** includes UK-based SC, US-based Secret and US-based Top Secret policies. The built-in assurances also include UK Developed Vetting and US Confidential. For a customer that explicitly accepts multiple routes, choose the allowed countries, then use **Country-specific assurances** to require UK SC for United Kingdom staff and US Secret for United States staff. Common assurances, such as customer induction, apply to both routes. The checker matches the declared assurance by ID. It applies no automatic clearance equivalence or level substitution. See [UKSV clearance levels](https://www.gov.uk/government/publications/united-kingdom-security-vetting-clearance-levels) and [DCSA clearance eligibility](https://www.dcsa.mil/Trust-Decision-Adjudications/).

Use **Direct staff eligibility** on each group to record the countries and assurances that apply to everyone assigned directly to that group, including users who can activate PIM membership. Choose **Nested groups only** for a boundary group with no direct staff assignments. For each restricted audience, the review checks every retained provider-mapped group and its nested groups. Missing and broader declarations appear as errors with the affected group path and block the customer’s Lighthouse template export.

These checks assess the design recorded in the blueprint. Keep individual eligibility and vetting records in the appropriate staff systems and confirm real group membership separately. Full blueprint YAML and JSON keep all customer profiles, policies and exclusions. A customer YAML download keeps the selected profile, policy and relevant assurance definitions. The exclusions are already applied. Re-import the file and select its customer in **Access review** to review the scoped design.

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

The initial schema is `accessblueprint.dev/v1alpha1` with kind `MSPAccessBlueprint`. A blueprint contains:

```text
metadata + export settings
├── customer profiles (optional access policy and persona or mapping exclusions)
├── access policies (editable names and staff requirements)
└── personas
    ├── referenced Entra groups and PIM intent
    ├── CIPP custom-role intent
    ├── GDAP group-to-directory-role mappings
    └── Azure Lighthouse group-to-Azure-role assignments
```

See [the fictional YAML sample](public/samples/fictional-blueprint.yaml). The importer performs shape checks and the validator reports semantic findings. The alpha schema can change before v1.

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
- Contributions must be clean-room and based on public documentation or wholly fictional examples.
- No CIPP source code is included or copied. CIPP names here describe interoperability intent only.
- No telemetry is included.
- Security reports should follow [SECURITY.md](SECURITY.md).

This is an independent community project concept and is not affiliated with or endorsed by Microsoft or CIPP.

