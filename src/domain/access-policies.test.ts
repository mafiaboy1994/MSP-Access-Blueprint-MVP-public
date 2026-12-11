import { describe, expect, it } from "vitest";
import { customerPolicyFindings, defaultAccessPolicies, groupStaffEligibility, policyCriteria } from "./access-policies";
import { compareBlueprints } from "./compare";
import { createCustomerBlueprintExport, resolveCustomerBlueprint } from "./customers";
import { lighthouseExportBlocker } from "./lighthouse";
import { accessReviewMarkdown, buildAccessReview } from "./report";
import { freshSample } from "./sample";
import { parseBlueprint, serializeBlueprint } from "./serialization";
import type { CustomerProfile } from "./types";

function samplePolicyPath() {
  const blueprint = freshSample();
  const support = blueprint.personas[0];
  const [reader] = support.lighthouse;
  support.groupIds = [reader.groupId];
  support.gdap = [];
  delete support.cipp;
  support.lighthouse = [reader];
  const profile: CustomerProfile = {
    id: "customer-policy-test", name: "Test customer", description: "",
    accessPolicyId: "policy-uk-staff", excludedMappings: [],
    excludedPersonaIds: blueprint.personas.slice(1).map(({ id }) => id)
  };
  blueprint.customerProfiles = [profile];
  blueprint.accessPolicies = structuredClone(defaultAccessPolicies);
  const [boundary, intermediate, personaGroup] = blueprint.groups;
  boundary.roleAssignable = false;
  intermediate.roleAssignable = false;
  boundary.staffAudience = "nested-only";
  intermediate.staffAudience = "nested-only";
  personaGroup.staffAudience = "uk-based";
  boundary.nestedGroupIds = [intermediate.id];
  intermediate.nestedGroupIds = [personaGroup.id];
  return { blueprint, profile, boundary, intermediate, personaGroup };
}

describe("customer access policies", () => {
  it("uses stable policy IDs and compares editable labels separately from requirements", () => {
    const { blueprint, profile } = samplePolicyPath();
    const renamed = structuredClone(blueprint);
    renamed.accessPolicies![1].name = "Local operations";
    expect(customerPolicyFindings(renamed, profile, resolveCustomerBlueprint(renamed, profile))).toEqual([]);
    expect(compareBlueprints(blueprint, renamed)).toEqual([
      expect.objectContaining({ kind: "Changed", category: "Customers", title: "Access policy · Local operations" })
    ]);
    expect(parseBlueprint(serializeBlueprint(renamed, "yaml"), "policy.yaml")).toEqual(renamed);
  });

  it("flags both a broad direct audience and an undeclared audience deep in the same group path", () => {
    const { blueprint, profile, boundary, intermediate, personaGroup } = samplePolicyPath();
    boundary.staffAudience = "approved";
    delete personaGroup.staffAudience;

    const errors = customerPolicyFindings(blueprint, profile, resolveCustomerBlueprint(blueprint, profile));
    expect(errors).toHaveLength(2);
    expect(errors[0].detail).toContain(`Lighthouse Reader via ${boundary.name}. Any approved staff`);
    expect(errors[1].detail).toContain(`${boundary.name} → ${intermediate.name} → ${personaGroup.name}`);
  });

  it("requires both declarations for a UK-based and SC policy", () => {
    const { blueprint, profile, personaGroup } = samplePolicyPath();
    profile.accessPolicyId = "policy-uk-sc-staff";
    const check = () => customerPolicyFindings(blueprint, profile, resolveCustomerBlueprint(blueprint, profile));
    expect(check()).toHaveLength(1);
    personaGroup.staffAudience = "sc-cleared";
    expect(check()).toHaveLength(1);
    personaGroup.staffAudience = "uk-based-sc";
    expect(check()).toEqual([]);
  });

  it("checks the resolved mappings and exposes policy findings in review exports", () => {
    const { blueprint, profile, personaGroup } = samplePolicyPath();
    personaGroup.staffAudience = "approved";
    const report = buildAccessReview(blueprint, profile);
    expect(report.findings).toContainEqual(expect.objectContaining({ provider: "Customer policy", severity: "error" }));
    expect(accessReviewMarkdown(report)).toContain("**Customer access policy** UK-based staff");
    profile.excludedMappings = [{ personaId: blueprint.personas[0].id, provider: "Lighthouse", id: blueprint.personas[0].lighthouse[0].id }];
    expect(buildAccessReview(blueprint, profile).findings.filter(({ provider }) => provider === "Customer policy")).toEqual([]);
  });

  it("reimports a scoped YAML with the selected policy and its custom requirements", () => {
    const { blueprint, profile } = samplePolicyPath();
    blueprint.staffAssurances = [
      { id: "induction", name: "Customer induction" },
      { id: "unrelated", name: "Unrelated assurance" }
    ];
    const policy = blueprint.accessPolicies!.find(({ id }) => id === profile.accessPolicyId)!;
    policy.criteria = {
      countryCodes: ["GB"], assuranceIds: [],
      countryRequirements: [{ countryCode: "GB", assuranceIds: ["induction"] }]
    };
    const originalReview = buildAccessReview(blueprint, profile);
    const exported = createCustomerBlueprintExport(blueprint, profile);
    const reopened = parseBlueprint(serializeBlueprint(exported, "yaml"));
    const [reopenedProfile] = reopened.customerProfiles!;
    const reopenedReview = buildAccessReview(reopened, reopenedProfile);

    expect(reopenedProfile).toEqual({ ...profile, excludedPersonaIds: [], excludedMappings: [] });
    expect(reopened.accessPolicies).toEqual([policy]);
    expect(reopened.staffAssurances).toEqual([blueprint.staffAssurances[0]]);
    expect(reopened.personas.map(({ id }) => id)).toEqual(originalReview.personas.map(({ id }) => id));
    expect(reopenedReview.staffPolicy).toBe(originalReview.staffPolicy);
    expect(reopenedReview.findings).toContainEqual(expect.objectContaining({ title: "Group audience does not meet the customer policy" }));
    expect(lighthouseExportBlocker(reopened, buildAccessReview(reopened).findings)).toContain("Group audience does not meet");
  });

  it("keeps older profiles usable and reports a missing policy reference", () => {
    const { blueprint, profile } = samplePolicyPath();
    delete blueprint.accessPolicies;
    delete profile.accessPolicyId;
    const imported = parseBlueprint(serializeBlueprint(blueprint, "json"), "legacy.json");
    expect(buildAccessReview(imported, imported.customerProfiles![0]).staffPolicy).toBe("No policy selected");
    profile.accessPolicyId = "missing";
    expect(buildAccessReview(blueprint, profile).findings).toContainEqual(expect.objectContaining({ title: "Customer access policy is unavailable" }));
  });

  it("uses one allowed base country and every required assurance across nested audiences", () => {
    const { blueprint, profile, personaGroup } = samplePolicyPath();
    blueprint.staffAssurances = [
      { id: "induction", name: "Customer induction complete" },
      { id: "contract", name: "Approved for the engagement" }
    ];
    blueprint.accessPolicies!.push({
      id: "europe-support", name: "Europe Support",
      criteria: { countryCodes: ["IE", "NL"], assuranceIds: ["induction", "contract"] }
    });
    profile.accessPolicyId = "europe-support";
    delete personaGroup.staffAudience;
    personaGroup.staffEligibility = { countryCodes: ["IE"], assuranceIds: ["induction", "contract"] };
    const check = () => customerPolicyFindings(blueprint, profile, resolveCustomerBlueprint(blueprint, profile));
    expect(check()).toEqual([]);
    expect(accessReviewMarkdown(buildAccessReview(blueprint, profile))).toContain("Staff based in Ireland, Netherlands");
    expect(parseBlueprint(serializeBlueprint(blueprint, "yaml"), "global.yaml")).toEqual(blueprint);

    personaGroup.staffEligibility.countryCodes.push("US");
    expect(check()[0].detail).toMatch(/Ireland, United States.*Customer induction complete/);
    personaGroup.staffEligibility.countryCodes = ["NL"];
    personaGroup.staffEligibility.assuranceIds.pop();
    expect(check()).toHaveLength(1);
  });

  it("preserves existing UK and SC policies when importing a legacy blueprint", () => {
    const { blueprint, profile, personaGroup } = samplePolicyPath();
    blueprint.accessPolicies = [
      { id: "existing", name: "Existing policy", requireUkBasedStaff: true, requireScClearance: true }
    ];
    profile.accessPolicyId = "existing";
    personaGroup.staffAudience = "uk-based-sc";
    const imported = parseBlueprint(serializeBlueprint(blueprint, "json"), "existing.json");
    expect(policyCriteria(imported.accessPolicies![0])).toEqual(groupStaffEligibility(imported.groups[2]));
    expect(buildAccessReview(imported, imported.customerProfiles![0]).findings.filter((item) => item.provider === "Customer policy")).toEqual([]);
  });

  it("flags unresolved custom assurances and invalid countries in an assigned policy", () => {
    const { blueprint, profile } = samplePolicyPath();
    blueprint.accessPolicies = [
      { id: "incomplete", name: "Incomplete policy", criteria: { countryCodes: ["ZZ"], assuranceIds: ["missing"] } }
    ];
    profile.accessPolicyId = "incomplete";
    expect(buildAccessReview(blueprint, profile).findings).toContainEqual(expect.objectContaining({
      severity: "error",
      title: "Customer access policy has unavailable requirements",
      detail: "Invalid staff country code ZZ. Unavailable staff assurance missing."
    }));
  });

  it("keeps UK SC and US Secret separate in a two-country customer policy", () => {
    const { blueprint, profile, intermediate, personaGroup } = samplePolicyPath();
    const usGroup = blueprint.groups[3];
    intermediate.nestedGroupIds.push(usGroup.id);
    personaGroup.staffAudience = "uk-based-sc";
    usGroup.staffEligibility = { countryCodes: ["US"], assuranceIds: ["assurance-us-secret"] };
    blueprint.accessPolicies!.push({
      id: "uk-us-support",
      name: "UK and US Support",
      criteria: {
        countryCodes: ["GB", "US"],
        assuranceIds: [],
        countryRequirements: [
          { countryCode: "GB", assuranceIds: ["assurance-sc-clearance"] },
          { countryCode: "US", assuranceIds: ["assurance-us-secret"] }
        ]
      }
    });
    profile.accessPolicyId = "uk-us-support";
    const imported = parseBlueprint(serializeBlueprint(blueprint, "yaml"), "uk-us.yaml");
    expect(imported).toEqual(blueprint);
    const check = () => customerPolicyFindings(blueprint, profile, resolveCustomerBlueprint(blueprint, profile));
    expect(check()).toEqual([]);
    expect(accessReviewMarkdown(buildAccessReview(blueprint, profile))).toContain("United States — US Secret clearance");

    usGroup.staffEligibility.assuranceIds = ["assurance-sc-clearance"];
    expect(check()).toEqual([expect.objectContaining({ severity: "error", detail: expect.stringContaining(usGroup.name) })]);
    usGroup.staffEligibility.assuranceIds = ["assurance-us-top-secret"];
    expect(check()).toHaveLength(1);
  });

  it("tracks country-specific changes and rejects rules outside the allowed countries", () => {
    const { blueprint, profile } = samplePolicyPath();
    const previous = structuredClone(blueprint);
    blueprint.accessPolicies![1].criteria!.countryRequirements = [{ countryCode: "US", assuranceIds: ["assurance-us-secret"] }];
    expect(compareBlueprints(previous, blueprint)).toEqual([
      expect.objectContaining({ fields: [{ name: "United States (US) assurances", before: undefined, after: "US Secret clearance" }] })
    ]);
    expect(buildAccessReview(blueprint, profile).findings).toContainEqual(expect.objectContaining({
      severity: "error",
      detail: expect.stringContaining("Add United States to the allowed staff countries")
    }));
  });
});
