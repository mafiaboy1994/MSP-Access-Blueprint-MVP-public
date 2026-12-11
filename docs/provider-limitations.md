# Provider limitations and validation basis

Last reviewed: **4 December 2026**. Platform behaviour changes. Re-check the linked primary documentation before using an exported artefact.

## Microsoft Entra groups and PIM

- A role-assignable group must be created with `isAssignableToRole`; the property is immutable. Membership must be assigned rather than dynamic. Microsoft documents a maximum of 500 role-assignable groups per tenant. The MVP reports dynamic role-assignable groups and models over 500 as errors. [Microsoft Learn: use groups to manage role assignments](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/groups-concept)
- Active group nesting is not supported inside a role-assignable group. An eligible group-to-group membership has different semantics and is not represented by this alpha schema. The MVP treats every `nestedGroupIds` entry as active membership. [Microsoft Learn: PIM for Groups](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/concept-pim-for-groups)
- Dynamic groups and groups synchronized from on-premises cannot be managed in PIM for Groups. The MVP can identify dynamic groups but does not model synchronization source. [Microsoft Learn: bring groups into PIM](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/groups-discover-groups)
- Approval-required PIM groups without an approver group generate an incomplete-setup warning. Verify the actual approvers, licensing, access reviews, notifications and policy enforcement in Entra. [Microsoft Learn: configure PIM for Groups settings](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/groups-role-settings)

## GDAP

- GDAP permissions are assigned to partner security groups for a customer-approved relationship. Microsoft documents an upper limit of 100 security groups per customer. The MVP counts unique mapped groups in the selected customer scope, or in the base blueprint when it has no customer profiles. It warns at 80 and reports more than 100 as an error. When profiles exist, a combined base count of 80 or more is informational. [Microsoft Learn: grant granular permissions to security groups](https://learn.microsoft.com/en-us/partner-center/gdap-assign-azure-ad-roles)
- The planning picker includes the built-in role snapshot from Microsoft Entra. Entries identify mentions in public Partner Center guidance and Microsoft’s privileged-role labels. Partner Center availability, workload support, and customer approval still need checking for each relationship. [Microsoft Entra role reference](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/permissions-reference) · [Microsoft Learn: GDAP FAQ](https://learn.microsoft.com/en-us/partner-center/gdap-faq)
- The designer records active nesting under GDAP-mapped groups and warns when a mapping uses a group with nested members. Verify the resulting access in each intended workload, including after PIM activation and expiry. Microsoft documents direct user membership on the GDAP group and PIM on that group. [Microsoft Learn: grant granular permissions to security groups](https://learn.microsoft.com/en-us/partner-center/gdap-assign-azure-ad-roles) · [Microsoft Learn: GDAP FAQ](https://learn.microsoft.com/en-us/partner-center/customers/gdap-faq)

## CIPP

- CIPP can use the same partner group-to-role pairs as Partner Center. Its GDAP workflow adds reusable role templates and customer invites. The blueprint's GDAP mappings are planning inputs for either tool. [CIPP GDAP management](https://docs.cipp.app/user-documentation/tenant/gdap-management) · [Partner Center group assignments](https://learn.microsoft.com/en-us/partner-center/customers/gdap-assign-microsoft-entra-roles)
- CIPP documents nesting a partner security group into its GDAP role groups. Its advanced feature for mapping existing groups supports one role per group. [CIPP invite guidance](https://docs.cipp.app/user-documentation/tenant/gdap-management/invites/add) · [Mapping an existing group](https://docs.cipp.app/user-documentation/tenant/gdap-management/role-templates/mappings/add)
- The `customRole` field in this MVP is descriptive application-role intent. It is not a CIPP import format, and no live CIPP role or permission is queried or verified.
- The project does not include or derive from CIPP source code. Any future reuse of CIPP code requires a separate licence review.

## Azure Lighthouse

- Lighthouse authorizations use managing-tenant principals and Azure built-in roles. Owner, custom roles and roles with `DataActions` are excluded from direct authorizations. User Access Administrator is exported only as a permanent authorization with a reviewed `delegatedRoleDefinitionIds` allow-list for managed identities. Microsoft documents Log Analytics Contributor for this specific use. The app records Log Analytics Reader separately for verification. [Role support](https://learn.microsoft.com/en-us/azure/lighthouse/concepts/tenants-users-roles) · [Managed identity authorization](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/deploy-policy-remediation)
- Eligible authorizations are not supported in national clouds, require a suitable PIM licence in the managing tenant, accept 30-minute to 8-hour activation durations, and cannot use User Access Administrator. [Microsoft Learn: create eligible authorizations](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/create-eligible-authorizations)
- A principal with an eligible role also needs permanent Reader access, or another supported built-in role that includes read access, to elevate through the Azure portal. The MVP checks the catalogue for a standing role with general read permissions and uses a conservative check when the role’s reads are narrower.
- Multiple eligible authorizations for the same role must use identical access policy settings. The MVP compares the represented MFA, duration and approval flags.
- Security groups, not Microsoft 365 groups, should be used for group authorizations. [Microsoft Learn: onboard a customer](https://learn.microsoft.com/en-us/azure/lighthouse/how-to/onboard-customer)
- The export uses the `2022-10-01` `Microsoft.ManagedServices/registrationDefinitions` and `registrationAssignments` resource API. [ARM template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.managedservices/2022-10-01/registrationdefinitions)

### Export limitations

- The app requires at least one Lighthouse mapping and no validation errors in the chosen scope before offering a base or customer ARM download.
- If an explicit customer profile selects fewer Lighthouse assignments than the base, export from the customer scope in Access review.
- The picker includes the Azure built-in role snapshot. Export emits authorizations that pass static checks. Direct Log Analytics Reader and Contributor stay in the review as separate setup items, alongside the unverified managed identity allow-list entries. The ARM review summary also lists these items. [Azure built-in roles](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles)
- Principal object IDs are zero-GUID placeholders keyed by the model's group IDs. Replace them during review.
- When approval is required, one parameterised approver principal is shared by the generated template. The model does not yet represent multiple approvers (Microsoft supports up to ten).
- The export targets subscription-scope onboarding only. Resource-group and management-group policy scenarios are outside v0.1.
- Role checks use the bundled snapshot. Review the current role definition and target environment before deployment.
- A successful model validation does not mean a template is authorized, complete or safe to deploy.

