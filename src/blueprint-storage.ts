import { parseBlueprint } from "./domain/serialization";
import type { Blueprint } from "./domain/types";

const storageKey = "msp-access-blueprint:v1";
const legacyStorageKey = "msp-access-blueprint:v1alpha1";
const browserStorage = () => window.localStorage;
type StorageProvider = () => Pick<Storage, "getItem" | "setItem">;

type LoadedBlueprint =
  | { blueprint: Blueprint; error: null }
  | { blueprint: null; error: "unavailable" | "unreadable" | null };

export function loadSavedBlueprint(getStorage: StorageProvider = browserStorage): LoadedBlueprint {
  let saved: string | null;
  try {
    const storage = getStorage();
    saved = storage.getItem(storageKey) ?? storage.getItem(legacyStorageKey);
  } catch {
    return { blueprint: null, error: "unavailable" };
  }
  if (!saved) return { blueprint: null, error: null };

  try {
    return { blueprint: parseBlueprint(saved, "saved-blueprint.json"), error: null };
  } catch {
    return { blueprint: null, error: "unreadable" };
  }
}

export function saveBlueprint(blueprint: Blueprint, getStorage: StorageProvider = browserStorage): boolean {
  try {
    getStorage().setItem(storageKey, JSON.stringify(blueprint));
    return true;
  } catch {
    return false;
  }
}
