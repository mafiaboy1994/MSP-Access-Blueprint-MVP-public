# Architecture and scope

## Decision

MSP Access Blueprint v0.1 is a static React/TypeScript single-page application. Domain types, validation, customer access resolution, YAML/JSON serialization and Azure Lighthouse template generation are pure TypeScript modules. The compiled application can be served by Azure App Service on Windows, GitHub Pages or another static host. See [hosting](hosting.md).

## Trust boundary

```text
local YAML/JSON ──> browser parser ──> in-memory blueprint
                                         │
                                         ├──> validation findings
                                         ├──> relationship view
                                         ├──> customer access review and GDAP checklist
                                         └──> local file downloads
```

There are no tenant connections, OAuth flows, remote persistence calls or deployment calls. Browser local storage is the only automatic persistence mechanism.

## Provider separation

The common model does not pretend the providers share one authorization system:

- **Entra groups** carry partner identities and optional PIM-for-Groups intent.
- **CIPP** mappings are application-role design intent only.
- **GDAP** mappings associate partner security groups with customer-approved Entra directory roles.
- **Azure Lighthouse** assignments associate managing-tenant security groups with Azure built-in roles at a delegated scope.

Each provider is rendered and validated independently. Personas can reference groups for standing and eligible access. Customer exclusions resolve the base blueprint to the specified scope. Staff access policies check both direct and nested group eligibility declarations. The customer GDAP checklist uses retained GDAP mappings and their group memberships for either the Partner Center or CIPP setup path.

A customer YAML export materialises exclusions and includes the selected profile, its policy and the relevant assurance definitions. The same policy can be checked when the scoped design is imported again.

## Why not the proposed .NET engine yet?

The proposed .NET engine would create either a second client-side runtime or a hosted/installed component. Neither improves the v0.1 local design workflow enough to justify the additional distribution and security surface. Keeping deterministic functions in `src/domain` preserves a clear extraction seam.

Good triggers for a .NET engine later would be:

1. a signed command-line validator for CI pipelines;
2. read-only Microsoft Graph or Azure Resource Manager discovery;
3. organization policy packs and schema migration tooling; or
4. controlled deployments with approvals, audit records and rollback plans.

If a .NET engine is added, use shared fixture files and require TypeScript/.NET conformance tests before moving validation rules.

## Non-goals for v0.1

- Creating or changing Entra groups.
- Creating GDAP relationships or assignments.
- Reading or changing CIPP configuration.
- Deploying Azure Lighthouse templates.
- Validating a role against the live state of a tenant.
- Storing customer data in a hosted service.

