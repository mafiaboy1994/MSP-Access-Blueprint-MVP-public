import { API_VERSION, BLUEPRINT_KIND, type Blueprint } from "./types";

export function createBlankBlueprint(): Blueprint {
  return {
    apiVersion: API_VERSION,
    kind: BLUEPRINT_KIND,
    metadata: { name: "custom-access-blueprint", description: "", version: "0.1.0" },
    settings: { offerName: "Managed service", offerDescription: "", managingTenantId: "", cloud: "public" },
    groups: [],
    personas: [],
    customerProfiles: [],
    accessPolicies: []
  };
}
