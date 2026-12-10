import { writeFile } from "node:fs/promises";

const azureRepo = "MicrosoftDocs/azure-docs";
const entraRepo = "MicrosoftDocs/entra-docs";
const gdapSources = [
  "https://learn.microsoft.com/en-us/partner-center/customers/gdap-least-privileged-roles-by-task",
  "https://learn.microsoft.com/en-us/partner-center/customers/gdap-supported-workloads",
  "https://learn.microsoft.com/en-us/partner-center/customers/gdap-faq"
];
const guid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${response.status} while reading ${url}`);
  return response.text();
}

async function revision(repository) {
  const { sha } = JSON.parse(await read(`https://api.github.com/repos/${repository}/commits/main`));
  if (!/^[0-9a-f]{40}$/i.test(sha ?? "")) throw new Error(`Missing revision for ${repository}`);
  return sha;
}

const [azureRevision, entraRevision, ...guidance] = await Promise.all([
  revision(azureRepo),
  revision(entraRepo),
  ...gdapSources.map(read)
]);
const azureRoot = `https://raw.githubusercontent.com/${azureRepo}/${azureRevision}/articles/role-based-access-control`;
const entraUrl = `https://raw.githubusercontent.com/${entraRepo}/${entraRevision}/docs/identity/role-based-access-control/permissions-reference.md`;
const [azureIndex, entraReference] = await Promise.all([read(`${azureRoot}/built-in-roles.md`), read(entraUrl)]);

const rows = new Map();
const listedAzureIds = new Set([...azureIndex.matchAll(new RegExp(`^> \\| .*? \\| (${guid}) \\|\\s*$`, "gim"))]
  .map(([, id]) => id.toLowerCase()));
let category = "";
for (const line of azureIndex.split(/\r?\n/)) {
  const heading = /^## (.+)$/.exec(line);
  if (heading) category = heading[1];
  const role = new RegExp(`^> \\| (?:<a [^>]+></a>)?\\[([^\\]]+)\\]\\(([^)]+)\\)\\s*\\|\\s*(.*?)\\s*\\|\\s*(${guid})\\s*\\|`, "i").exec(line);
  if (role) {
    const [, name, link, description, id] = role;
    const file = /^\.\/built-in-roles\/([a-z-]+\.md)#/.exec(link)?.[1];
    rows.set(id.toLowerCase(), { name, file, category, deprecated: /\b(deprecated|retired)\b/i.test(name + " " + description) });
  }
}

const permissionsById = new Map();
const files = [...new Set([...rows.values()].map(({ file }) => file).filter(Boolean))];
const details = await Promise.all(files.map((file) => read(`${azureRoot}/built-in-roles/${file}`)));
for (const document of details) {
  for (const [, json] of document.matchAll(/^\x60{3}json[ \t]*\r?\n([\s\S]*?)^\x60{3}/gm)) {
    const role = JSON.parse(json);
    if (role.roleType === "BuiltInRole" && Array.isArray(role.permissions)) {
      permissionsById.set(role.name.toLowerCase(), role.permissions);
    }
  }
}

const blockedPatterns = ["microsoft.authorization/*", "microsoft.authorization/*/write", "microsoft.authorization/*/delete"];
const blockedActions = ["roleAssignments", "roleDefinitions", "classicAdministrators", "locks", "denyAssignments"]
  .flatMap((resource) => ["write", "delete"].map((verb) => `microsoft.authorization/${resource.toLowerCase()}/${verb}`));
const patternCache = new Map();
function covers(pattern, action) {
  if (!patternCache.has(pattern)) {
    const regex = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    patternCache.set(pattern, new RegExp(`^${regex}$`, "i"));
  }
  return patternCache.get(pattern).test(action);
}

function compatibility(id, permissions, deprecated) {
  if (id === "8e3af657-a8ff-443c-a75c-2fe8c4bcb635") return ["blocked", "Owner is unavailable in Azure Lighthouse."];
  if (id === "18d7d88d-d35e-4fb5-a5c3-7773c20a72d9") return ["limited", "Managed-identity role delegation only. This exporter does not model delegated role IDs."];
  if (deprecated) return ["blocked", "Microsoft flags this role as deprecated or retired."];
  if (!permissions?.length || permissions.some((permission) => !["actions", "notActions", "dataActions"].every(
    (field) => Array.isArray(permission[field]) && permission[field].every((item) => typeof item === "string")
  ))) return ["unreviewed", "The published permission definition is incomplete."];
  if (permissions.some(({ dataActions }) => dataActions.length)) return ["blocked", "The role contains DataActions."];
  for (const { actions, notActions } of permissions) {
    const broad = actions.find((action) => blockedPatterns.includes(action.toLowerCase()));
    const restricted = blockedActions.find((action) => actions.some((pattern) => covers(pattern, action))
      && !notActions.some((pattern) => covers(pattern, action)));
    if (broad || restricted) return ["blocked", `Restricted authorization action: ${broad ?? restricted}.`];
  }
  return ["supported"];
}

const azure = [...rows].map(([id, row]) => {
  const permissions = permissionsById.get(id);
  const [status, reason] = compatibility(id, permissions, row.deprecated);
  const grantsPortalRead = permissions?.some(({ actions, notActions }) =>
    actions.some((action) => action === "*" || action.toLowerCase() === "*/read") &&
    !notActions.some((action) => action === "*" || /\/read$/i.test(action) || action.endsWith("/*"))
  ) ?? false;
  return { name: row.name, roleDefinitionId: id, category: row.category, status, grantsPortalRead, ...(reason && { reason }) };
}).sort((a, b) => a.name.localeCompare(b.name) || a.roleDefinitionId.localeCompare(b.roleDefinitionId));

const normalize = (value) => value.toLowerCase().replace(/&amp;/g, "&").replace(/[^a-z0-9]+/g, " ").trim();
const gdapRoles = new Set(guidance.flatMap((page) => [
  ...[...page.matchAll(/permissions-reference#([a-z0-9-]+)["']/gi)].map(([, slug]) => normalize(slug)),
  ...[...page.matchAll(/<(?:td|li)>([^<\n]+)<\/(?:td|li)>/gi)].map(([, name]) => normalize(name))
]));
const entra = [...entraReference.matchAll(new RegExp(`^> \\| \\[([^\\]]+)\\]\\(#([^)]+)\\) \\| (.*?) \\| (${guid}) \\|\\s*$`, "gim"))]
  .map(([, name, slug, description, templateId]) => ({
    name,
    templateId,
    privileged: /privileged-label\.png/.test(description),
    gdapDocumented: gdapRoles.has(normalize(name)) || gdapRoles.has(normalize(slug))
  }));
if (azure.length < 500 || [...listedAzureIds].some((id) => !rows.has(id)) || permissionsById.size < azure.length * 0.9 || entra.length < 90 ||
    new Set(entra.map(({ templateId }) => templateId)).size !== entra.length ||
    entra.filter(({ gdapDocumented }) => gdapDocumented).length < 40) {
  throw new Error(`Unexpected catalogue size: ${azure.length} Azure roles, ${permissionsById.size} definitions and ${entra.length} Entra roles`);
}

const source = { azureRevision, entraRevision, gdapSources };
const renderRows = (name, values) => `  "${name}": [\n${values.map((value) => `    ${JSON.stringify(value)}`).join(",\n")}\n  ]`;
await writeFile(
  new URL("../src/domain/role-catalogue.json", import.meta.url),
  `{\n  "source": ${JSON.stringify(source)},\n${renderRows("azure", azure)},\n${renderRows("entra", entra)}\n}\n`
);
const eligible = azure.filter(({ status }) => status === "supported").length;
process.stdout.write(`Captured ${azure.length} Azure roles (${eligible} passing Lighthouse role checks) and ${entra.length} Entra roles.\n`);
