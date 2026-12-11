import { describe, expect, it } from "vitest";
import sampleYaml from "../../public/samples/fictional-blueprint.yaml?raw";
import { explicitCustomerAccess, resolveCustomerBlueprint } from "./customers";
import { freshSample } from "./sample";
import { parseBlueprint, serializeBlueprint } from "./serialization";

describe("blueprint serialization", () => {
  it("imports the downloadable sample as the same blueprint as the fictional fixture", () => {
    expect(parseBlueprint(sampleYaml, "fictional-blueprint.yaml")).toEqual(freshSample());
  });

  it.each(["json", "yaml"] as const)("round-trips %s without changing the model", (format) => {
    const blueprint = freshSample();
    const serialized = serializeBlueprint(blueprint, format);
    const parsed = parseBlueprint(serialized, `model.${format}`);
    expect(parsed).toEqual(blueprint);
  });

  it("upgrades a legacy YAML blueprint and preserves inherited access with exclusions", () => {
    const legacy = sampleYaml.replace(/^apiVersion: .*$/m, "apiVersion: accessblueprint.dev/v1alpha1");
    const migrated = parseBlueprint(legacy);
    const customer = migrated.customerProfiles![0];
    expect(migrated).toEqual(freshSample());
    expect(customer.accessSelection).toBeUndefined();
    expect(customer.excludedMappings.length).toBeGreaterThan(0);
    expect(serializeBlueprint(migrated, "yaml")).toMatch(/^apiVersion: accessblueprint\.dev\/v1\n/);
  });

  it("preserves explicit access in a legacy-version draft created before the format bump", () => {
    const blueprint = freshSample();
    const customer = blueprint.customerProfiles![0];
    customer.accessSelection = explicitCustomerAccess([blueprint.personas[0]]);
    const migrated = parseBlueprint(JSON.stringify({ ...blueprint, apiVersion: "accessblueprint.dev/v1alpha1" }), "draft.json");
    expect(migrated).toEqual(blueprint);
    const reloaded = parseBlueprint(serializeBlueprint(migrated, "yaml"));
    expect(resolveCustomerBlueprint(reloaded, reloaded.customerProfiles![0]).personas).toHaveLength(1);
  });

  it("rejects a document with a different API version", () => {
    const source = JSON.stringify({ ...freshSample(), apiVersion: "accessblueprint.dev/v99" });
    expect(() => parseBlueprint(source, "future.json")).toThrow(/Expected apiVersion/);
  });

  it("does not accept a list as a blueprint", () => {
    expect(() => parseBlueprint("- not\n- a\n- blueprint", "bad.yaml")).toThrow(/must be a JSON or YAML object/);
  });

  it("rejects a structurally incomplete group before it reaches the designer", () => {
    const blueprint = freshSample();
    const malformed = JSON.parse(JSON.stringify(blueprint)) as Record<string, unknown>;
    delete ((malformed.groups as Array<Record<string, unknown>>)[0]).pim;
    expect(() => parseBlueprint(JSON.stringify(malformed), "incomplete.json")).toThrow(/groups\[0\]\.pim must be an object/);
  });
});

