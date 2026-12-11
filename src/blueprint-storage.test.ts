import { describe, expect, it } from "vitest";
import { loadSavedBlueprint, saveBlueprint } from "./blueprint-storage";
import { createBlankBlueprint } from "./domain/blueprint-profiles";

describe("blueprint autosave", () => {
  it("handles a browser that blocks access to local storage", () => {
    const blocked = () => { throw new DOMException("Storage is blocked", "SecurityError"); };

    expect(loadSavedBlueprint(blocked)).toEqual({ blueprint: null, error: "unavailable" });
    expect(saveBlueprint(createBlankBlueprint(), blocked)).toBe(false);
  });

  it("preserves the last good copy after a quota error and saves subsequent edits when storage recovers", () => {
    let persisted: string | null = null;
    let quotaExceeded = false;
    const getStorage = () => ({
      getItem: () => persisted,
      setItem: (_key: string, value: string) => {
        if (quotaExceeded) throw new DOMException("Storage is full", "QuotaExceededError");
        persisted = value;
      }
    });
    const original = createBlankBlueprint();
    const edited = { ...original, metadata: { ...original.metadata, name: "Updated blueprint" } };

    expect(saveBlueprint(original, getStorage)).toBe(true);
    quotaExceeded = true;
    expect(saveBlueprint(edited, getStorage)).toBe(false);
    expect(loadSavedBlueprint(getStorage).blueprint).toEqual(original);
    expect(edited.metadata.name).toBe("Updated blueprint");

    quotaExceeded = false;
    expect(saveBlueprint(edited, getStorage)).toBe(true);
    expect(loadSavedBlueprint(getStorage).blueprint).toEqual(edited);
  });

  it("distinguishes an unreadable stored blueprint from an empty browser", () => {
    const getStorage = (value: string | null) => () => ({ getItem: () => value, setItem: () => {} });

    expect(loadSavedBlueprint(getStorage("{ invalid JSON"))).toEqual({ blueprint: null, error: "unreadable" });
    expect(loadSavedBlueprint(getStorage(null))).toEqual({ blueprint: null, error: null });
  });

  it("opens a legacy autosave and writes the upgrade under the new key", () => {
    const original = createBlankBlueprint();
    const legacyJson = JSON.stringify({ ...original, apiVersion: "accessblueprint.dev/v1alpha1" });
    const saved = new Map([["msp-access-blueprint:v1alpha1", legacyJson]]);
    const getStorage = () => ({
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => { saved.set(key, value); }
    });
    expect(loadSavedBlueprint(getStorage).blueprint).toEqual(original);
    const edited = { ...original, metadata: { ...original.metadata, name: "Upgraded blueprint" } };
    expect(saveBlueprint(edited, getStorage)).toBe(true);
    expect(loadSavedBlueprint(getStorage).blueprint).toEqual(edited);
    expect(saved.get("msp-access-blueprint:v1alpha1")).toBe(legacyJson);

    saved.set("msp-access-blueprint:v1", "{ invalid JSON");
    expect(loadSavedBlueprint(getStorage)).toEqual({ blueprint: null, error: "unreadable" });
  });
});
