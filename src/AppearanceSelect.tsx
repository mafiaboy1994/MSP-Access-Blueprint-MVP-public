import { useLayoutEffect, useState, type ChangeEvent } from "react";

const appearanceKey = "msp-access-blueprint:appearance";
type Appearance = "system" | "light" | "dark";

function readAppearance(): Appearance {
  try {
    const saved = window.localStorage.getItem(appearanceKey);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // The system preference still works when storage is unavailable.
  }
  return "system";
}

export function AppearanceSelect() {
  const [appearance, setAppearance] = useState(readAppearance);

  useLayoutEffect(() => {
    if (appearance !== "system") {
      document.documentElement.dataset.theme = appearance;
      return;
    }

    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystemTheme = () => {
      document.documentElement.dataset.theme = preference.matches ? "dark" : "light";
    };
    applySystemTheme();
    preference.addEventListener("change", applySystemTheme);
    return () => preference.removeEventListener("change", applySystemTheme);
  }, [appearance]);

  const changeAppearance = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.currentTarget.value as Appearance;
    setAppearance(next);
    try {
      window.localStorage.setItem(appearanceKey, next);
    } catch {
      // The selected theme remains active for the current page.
    }
  };

  return <label className="appearance-control">
    <span>Theme</span>
    <select value={appearance} onChange={changeAppearance}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>;
}
